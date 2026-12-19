import type { ClassToken } from "../../../../lang/Class.js";
import type { Arr, List } from "../../../../io/vavr/SeqTypes.js";
import type { Position } from "../../board/Position.js";
import type { FeaturePointer } from "../../board/pointer/FeaturePointer.js";
import { Castle } from "../../feature/Castle.js";
import type { Structure } from "../../feature/Structure.js";
import { Tower } from "../../feature/Tower.js";
import { BigFollower } from "../../figure/BigFollower.js";
import { Follower } from "../../figure/Follower.js";
import type { Capability } from "../../game/Capability.js";
import { TowerCapability } from "../../game/capability/TowerCapability.js";
import { ActionPhase } from "../../game/phase/ActionPhase.js";
import { TowerCapturePhase } from "../../game/phase/TowerCapturePhase.js";
import { Flag } from "../../game/state/Flag.js";
import type { GameState } from "../../game/state/GameState.js";
import { PayRansomMessage } from "../../io/message/PayRansomMessage.js";
import type { ReplayableMessage } from "../../io/message/ReplayableMessage.js";
import type { Player } from "../../Player.js";
import type { AiCapability, AiCapabilityLevel } from "./AiCapabilities.js";
import type { AiContext } from "./AiContext.js";
import { AiTuning } from "./AiTuning.js";

/**
 * The Tower (element `tower`) and the Black Tower fan expansion (element `black-tower`: black
 * floors that capture diagonally, white floors that cap a tower).
 *
 * What every level needs to know (see /ai-towers/tower-strategy.md of the project):
 *  - towers belong to nobody. Whoever places the next floor captures, in the reach of the tower
 *    as it will be THEN: its height + 1, straight for a regular floor, diagonal for a black
 *    one, and only if that player still has a floor of that colour;
 *  - a tower is closed by a follower on top or by a white floor. The white floor is for good.
 *    The follower closes it only while it stands there, and it can itself be captured from
 *    another tower - then the tower is open again;
 *  - ransom (3 points, once a turn) is not a player action of the engine: the capability adds
 *    it to the moves (`options`).
 *
 * level 1 - the three simple ratings: a prisoner is worth something to the jailer and costs its
 *           owner; a follower in the reach of a tower is in danger (by what it stands to lose);
 *           a floor in the supply is worth a little, so it is not thrown away.
 * level 2 - the same three, judged finer: the danger of a follower by how likely the capture is
 *           (how many towers reach it, how many floors the opponents have left) and by what its
 *           owner really loses without it (the majority, or only a spare follower); a prisoner
 *           without counting the missing follower twice (level 2's supply rating already does);
 *           the last floors worth more than the first, so some are kept for the end; a follower
 *           on top of a tower costs a follower for the rest of the game, so a white floor is
 *           preferred to close a tower.
 * Easy plays level 1, Medium and Hard play level 2.
 */

const T = TowerCapability.TowerToken;
const TOWER_CLS = TowerCapability as unknown as ClassToken<Capability<Arr<List<Follower>>>>;

AiTuning.define({
  towerPrisoner: 2.0, // a prisoner, for the jailer (the ransom to expect)
  towerPrisonerOwn: 2.5, // a prisoner, for its owner (a follower missing, or 3 points)
  towerThreatOwn: 0.35, // share of what my threatened follower stands to lose (the opponent moves next)
  towerThreatOther: 0.15, // ...and of what an opponent's does
  towerThreatMin: 1.0, // the least a threatened follower stands to lose (itself)
  towerFloor: 0.4, // a regular or black floor in the supply
  towerWhiteFloor: 0.3, // a white floor in the supply
  // level 2
  towerMPrisoner: 1.5, // a prisoner, for the jailer
  towerMPrisonerOwn: 1.5, // a prisoner, for its owner, on top of the supply rating
  towerMThreatOwn: 0.5, // share of my threatened follower's stake, times the odds of the capture
  towerMThreatOther: 0.25, // ...and of an opponent's
  towerMHit: 0.6, // odds that an open tower in reach is used against the follower
  towerMFloor: 0.9, // the last floor in the supply; each further one is worth `towerMFloorDecay` of the one before
  towerMFloorDecay: 0.8,
  towerMCloser: 1.0, // a follower on top of a tower never comes back: dearer than a white floor
});

// ---------------------------------------------------------------- the towers of a position

/** A tower on the board, as the danger map needs it. */
export interface TowerInfo {
  pos: Position;
  height: number;
  /** A white floor on top: closed for good. */
  capped: boolean;
  /** The follower on top (it closes the tower while it stands there), or null. */
  closer: Follower | null;
}

/** How many floors a player has left. */
export interface Floors {
  regular: number;
  black: number;
  white: number;
}

/** The towers and floors of a position, computed once per rated position. */
export class TowerMap {
  readonly towers: TowerInfo[] = [];
  readonly floors: Floors[] = [];
  /** Is the follower closing this tower itself in the reach of another, open tower? */
  private readonly closerThreatened = new Map<TowerInfo, boolean>();

  constructor(private readonly state: GameState) {
    const onTop = new Map<string, Follower>();
    for (const t of state.getDeployedMeeples()) {
      if (t._2.getFeature() === (Tower as unknown as ClassToken) && t._1 instanceof Follower) {
        onTop.set(key(t._2.getPosition()), t._1);
      }
    }
    for (const tower of state.getFeatures(Tower)) {
      const pos = tower.getPlace().getPosition();
      this.towers.push({
        pos,
        height: tower.getPieces().size(),
        capped: tower.matchLastPiece(T.WHITE_TOWER_PIECE),
        closer: onTop.get(key(pos)) ?? null,
      });
    }
    const ps = state.getPlayers();
    for (const player of ps.getPlayers()) {
      const i = player.getIndex();
      this.floors[i] = {
        regular: ps.getPlayerTokenCount(i, T.TOWER_PIECE),
        black: ps.getPlayerTokenCount(i, T.BLACK_TOWER_PIECE),
        white: ps.getPlayerTokenCount(i, T.WHITE_TOWER_PIECE),
      };
    }
  }

  /**
   * Can the NEXT floor on this tower take a follower of `owner` standing at `pos`? The tower
   * then has one floor more. It needs a player other than the owner who still has a floor of
   * the colour whose reach covers `pos`: regular = the row and the column, black = the
   * diagonals; the tower's own tile is in both.
   */
  nextFloorReaches(tower: TowerInfo, owner: Player, pos: Position): boolean {
    if (tower.capped) return false;
    const straight = TowerCapturePhase.inReach(true, tower.pos, tower.height + 1, pos);
    const diagonal = TowerCapturePhase.inReach(false, tower.pos, tower.height + 1, pos);
    if (!straight && !diagonal) return false;
    for (let i = 0; i < this.floors.length; i++) {
      if (i === owner.getIndex()) continue;
      const f = this.floors[i]!;
      if ((straight && f.regular > 0) || (diagonal && f.black > 0)) return true;
    }
    return false;
  }

  /**
   * How much a follower of `owner` at `pos` is in danger of being captured: 1 when an open
   * tower reaches it with its next floor; 0.5 when only a tower does that is closed by a
   * follower which can itself be captured (two floors away: first the closer, then this one);
   * 0 when no tower does.
   */
  threat(owner: Player, pos: Position, self: Follower | null = null): number {
    let threat = 0;
    for (const tower of this.towers) {
      if (!this.nextFloorReaches(tower, owner, pos)) continue;
      if (tower.closer === null) return 1;
      // a follower on a tower does not threaten itself: its tower is closed by it
      if (tower.closer === self) continue;
      if (this.isCloserThreatened(tower)) threat = 0.5;
    }
    return threat;
  }

  /** Can the follower on top of this tower be taken from another tower that is open now? */
  isCloserThreatened(tower: TowerInfo): boolean {
    if (tower.closer === null) return false;
    let known = this.closerThreatened.get(tower);
    if (known === undefined) {
      known = false;
      const owner = tower.closer.getPlayer();
      for (const other of this.towers) {
        if (other === tower || other.closer !== null) continue;
        if (this.nextFloorReaches(other, owner, tower.pos)) {
          known = true;
          break;
        }
      }
      this.closerThreatened.set(tower, known);
    }
    return known;
  }
}

function key(pos: Position): string {
  return pos.x + "," + pos.y;
}

/** The prisons: for each jailer (by player index) the followers held. */
function prisons(state: GameState): Arr<List<Follower>> | null {
  return state.getCapabilityModel<Arr<List<Follower>>>(TOWER_CLS);
}

// ---------------------------------------------------------------- the moves

/**
 * Ransom: on its own turn, in the action phase, once a turn and with 3 points, the player may
 * buy back a prisoner. One candidate per jailer and follower type: prisoners of one type are
 * interchangeable. The search weighs "pay, and maybe place it" against every other move.
 */
function ransomOptions(state: GameState, player: Player): ReplayableMessage[] {
  if (!(state.getPhase() instanceof ActionPhase)) return [];
  const turn = state.getTurnPlayer();
  if (turn === null || turn.getIndex() !== player.getIndex()) return [];
  if (state.hasFlag(Flag.RANSOM_PAID)) return [];
  if (state.getPlayers().getScore().get(player.getIndex()) < TowerCapability.RANSOM_POINTS) return [];
  const model = prisons(state);
  if (model === null) return [];
  const result: ReplayableMessage[] = [];
  for (let jailer = 0; jailer < model.length(); jailer++) {
    const seen: unknown[] = [];
    for (const follower of model.get(jailer)) {
      if (follower.getPlayer().getIndex() !== player.getIndex()) continue;
      const type = (follower as object).constructor;
      if (seen.includes(type)) continue;
      seen.push(type);
      result.push(new PayRansomMessage(follower.getId()) as unknown as ReplayableMessage);
    }
  }
  return result;
}

// ---------------------------------------------------------------- level 1

/** A prisoner: the jailer can expect the ransom, the owner misses a follower (or 3 points).
 *  Worth less as the game ends: a prisoner held at the end scores nothing. */
function ratePrisoners(ctx: AiContext): number {
  const model = prisons(ctx.state);
  if (model === null) return 0.0;
  const time = ctx.timeFactor(6);
  if (time <= 0) return 0.0;
  const ps = ctx.state.getPlayers();
  let r = 0.0;
  for (let jailer = 0; jailer < model.length(); jailer++) {
    for (const follower of model.get(jailer)) {
      const big = (follower as object).constructor === BigFollower ? 1.5 : 1.0;
      r += ctx.ptsforPlayer(ps.getPlayer(jailer), time * AiTuning.tune.towerPrisoner!);
      r += ctx.ptsforPlayer(follower.getPlayer(), -time * big * AiTuning.tune.towerPrisonerOwn!);
    }
  }
  return r;
}

/**
 * What the owner loses when this follower is captured: the points of its feature as they are
 * rated now, when it is the owner's only follower there and the owner holds the feature;
 * otherwise (and at least) the follower itself.
 */
function stakeOf(ctx: AiContext, follower: Follower, fp: FeaturePointer): number {
  const min = AiTuning.tune.towerThreatMin!;
  const feature = ctx.state.getFeaturePartOf(fp);
  if (feature === null || feature instanceof Tower) return min;
  const owner = follower.getPlayer();
  const own = (feature as unknown as Structure)
    .getFollowers(ctx.state)
    .filter((f) => f.getPlayer().getIndex() === owner.getIndex())
    .size();
  if (own !== 1) return min;
  const cr = ctx.completables.get(feature);
  if (cr !== undefined) {
    if (!cr.getOwners().contains(owner)) return min;
    return Math.max(min, ctx.completablePoints(cr));
  }
  const field = ctx.fields.get(feature);
  if (field !== undefined) {
    if (!field.getOwners().contains(owner)) return min;
    return Math.max(min, field.getFeaturePointsForPlayer(owner)!.getPoints());
  }
  return min;
}

/** Every follower a tower can take with its next floor is in danger, by what it would lose.
 *  Mine count more: the opponent moves next. */
function rateThreats(ctx: AiContext, map: TowerMap): number {
  if (map.towers.length === 0) return 0.0;
  let r = 0.0;
  for (const t of ctx.state.getDeployedMeeples()) {
    const follower = t._1;
    if (!(follower instanceof Follower)) continue;
    const fp = t._2;
    if (ctx.state.getFeature(fp) instanceof Castle) continue;
    const owner = follower.getPlayer();
    const threat = map.threat(owner, fp.getPosition(), follower);
    if (threat === 0) continue;
    const mine = owner.getIndex() === ctx.me.getIndex();
    const weight = mine ? AiTuning.tune.towerThreatOwn! : AiTuning.tune.towerThreatOther!;
    r += ctx.ptsforPlayer(owner, -threat * weight * stakeOf(ctx, follower, fp));
  }
  return r;
}

/** A floor in the supply is worth a little (it is the next capture), nothing at the very end. */
function rateFloors(ctx: AiContext, map: TowerMap): number {
  const time = ctx.timeFactor(4);
  if (time <= 0) return 0.0;
  let r = 0.0;
  for (const player of ctx.state.getPlayers().getPlayers()) {
    const f = map.floors[player.getIndex()]!;
    const value = AiTuning.tune.towerFloor! * (f.regular + f.black) + AiTuning.tune.towerWhiteFloor! * f.white;
    r += ctx.ptsforPlayer(player, time * value);
  }
  return r;
}

function rateTowersEasy(ctx: AiContext): number {
  // EXPERIMENT ONLY: without the rating the AI still makes tower moves, when the other
  // ratings like them (scripts/ai-match.mjs --a-off / --b-off tower)
  if (AiTuning.off.has("tower")) return 0.0;
  const map = new TowerMap(ctx.state);
  let r = 0.0;
  r += ratePrisoners(ctx);
  r += rateThreats(ctx, map);
  r += rateFloors(ctx, map);
  return r;
}

const level1: AiCapabilityLevel = {
  options: ransomOptions,
  terms: [{ order: 100, name: "tower", rate: rateTowersEasy }],
};

// ---------------------------------------------------------------- level 2

/** The prisoner again, but the follower missing from its owner's supply is already rated by
 *  level 2's supply curve (an empty supply is very expensive there): here only the ransom. */
function ratePrisonersMedium(ctx: AiContext): number {
  const model = prisons(ctx.state);
  if (model === null) return 0.0;
  const time = ctx.timeFactor(6);
  if (time <= 0) return 0.0;
  const ps = ctx.state.getPlayers();
  let r = 0.0;
  for (let jailer = 0; jailer < model.length(); jailer++) {
    for (const follower of model.get(jailer)) {
      r += ctx.ptsforPlayer(ps.getPlayer(jailer), time * AiTuning.tune.towerMPrisoner!);
      r += ctx.ptsforPlayer(follower.getPlayer(), -time * AiTuning.tune.towerMPrisonerOwn!);
    }
  }
  return r;
}

/**
 * What the owner really loses without this follower: nothing but the follower when the owner
 * keeps the feature anyway; half of the feature when it becomes shared; all of it when it is
 * lost - and more when an opponent takes it over.
 */
function stakeOfMedium(ctx: AiContext, follower: Follower, fp: FeaturePointer): number {
  const min = AiTuning.tune.towerThreatMin!;
  const feature = ctx.state.getFeaturePartOf(fp);
  if (feature === null || feature instanceof Tower) return min;
  const owner = follower.getPlayer();
  let points: number;
  const cr = ctx.completables.get(feature);
  const field = cr === undefined ? ctx.fields.get(feature) : undefined;
  if (cr !== undefined) {
    if (!cr.getOwners().contains(owner)) return min;
    points = ctx.completablePoints(cr);
  } else if (field !== undefined) {
    if (!field.getOwners().contains(owner)) return min;
    points = field.getFeaturePointsForPlayer(owner)!.getPoints();
  } else {
    return min;
  }
  // the powers on the feature without this follower
  const structure = feature as unknown as Structure;
  let mine = 0;
  const others = new Map<number, number>();
  for (const f of structure.getFollowers(ctx.state)) {
    if (f === follower) continue;
    const power = f.getPower(ctx.state, feature as never);
    const idx = f.getPlayer().getIndex();
    if (idx === owner.getIndex()) mine += power;
    else others.set(idx, (others.get(idx) ?? 0) + power);
  }
  let best = 0;
  for (const v of others.values()) best = Math.max(best, v);
  let share: number;
  if (mine > best) share = 0.0; // still the owner's alone
  else if (mine === best && mine > 0) share = 0.5; // shared from then on
  else if (best > 0) share = 1.5; // lost, and an opponent scores it
  else share = 1.0; // lost, nobody scores it
  return Math.max(min, share * points);
}

/** How likely a follower of `owner` at `pos` is captured soon: every tower that reaches it
 *  with its next floor adds its odds; an opponent short of floors is less of a danger. */
function captureOdds(map: TowerMap, owner: Player, pos: Position, self: Follower): number {
  let safe = 1.0;
  const hit = AiTuning.tune.towerMHit!;
  for (const tower of map.towers) {
    if (!map.nextFloorReaches(tower, owner, pos)) continue;
    if (tower.closer === null) safe *= 1 - hit;
    else if (tower.closer !== self && map.isCloserThreatened(tower)) safe *= 1 - hit * hit;
  }
  if (safe === 1.0) return 0.0;
  // the floors the opponents have left (any colour that captures): few floors are saved up
  let floors = 0;
  for (let i = 0; i < map.floors.length; i++) {
    if (i === owner.getIndex()) continue;
    floors = Math.max(floors, map.floors[i]!.regular + map.floors[i]!.black);
  }
  return (1 - safe) * Math.min(1, 0.4 + 0.2 * floors);
}

function rateThreatsMedium(ctx: AiContext, map: TowerMap): number {
  if (map.towers.length === 0) return 0.0;
  let r = 0.0;
  for (const t of ctx.state.getDeployedMeeples()) {
    const follower = t._1;
    if (!(follower instanceof Follower)) continue;
    const fp = t._2;
    if (ctx.state.getFeature(fp) instanceof Castle) continue;
    const owner = follower.getPlayer();
    const odds = captureOdds(map, owner, fp.getPosition(), follower);
    if (odds === 0) continue;
    const mine = owner.getIndex() === ctx.me.getIndex();
    const weight = mine ? AiTuning.tune.towerMThreatOwn! : AiTuning.tune.towerMThreatOther!;
    r += ctx.ptsforPlayer(owner, -odds * weight * stakeOfMedium(ctx, follower, fp));
  }
  return r;
}

/** The floors: the fewer are left, the more each is worth - the strongest captures come late
 *  (a farmer just before the final scoring), so the last floors are not for small targets. */
function rateFloorsMedium(ctx: AiContext, map: TowerMap): number {
  const time = ctx.timeFactor(4);
  if (time <= 0) return 0.0;
  const last = AiTuning.tune.towerMFloor!;
  const decay = AiTuning.tune.towerMFloorDecay!;
  let r = 0.0;
  for (const player of ctx.state.getPlayers().getPlayers()) {
    const f = map.floors[player.getIndex()]!;
    const n = f.regular + f.black;
    const value = (last * (1 - Math.pow(decay, n))) / (1 - decay) + AiTuning.tune.towerWhiteFloor! * f.white;
    r += ctx.ptsforPlayer(player, time * value);
  }
  return r;
}

/** A follower on top of a tower stays there to the end of the game (unless it is captured): it
 *  closes the tower at the price of a follower. A white floor does the same for less. */
function rateClosersMedium(ctx: AiContext, map: TowerMap): number {
  const time = ctx.timeFactor(6);
  if (time <= 0) return 0.0;
  let r = 0.0;
  for (const tower of map.towers) {
    if (tower.closer === null) continue;
    r += ctx.ptsforPlayer(tower.closer.getPlayer(), -time * AiTuning.tune.towerMCloser!);
  }
  return r;
}

function rateTowersMedium(ctx: AiContext): number {
  if (AiTuning.off.has("tower")) return 0.0;
  // EXPERIMENT ONLY: level 2's tower rating switched back to level 1's
  if (AiTuning.off.has("tower-medium")) return rateTowersEasy(ctx);
  const map = new TowerMap(ctx.state);
  let r = 0.0;
  r += ratePrisonersMedium(ctx);
  r += rateThreatsMedium(ctx, map);
  r += rateFloorsMedium(ctx, map);
  r += rateClosersMedium(ctx, map);
  return r;
}

const level2: AiCapabilityLevel = {
  options: ransomOptions,
  terms: [{ order: 100, name: "tower", rate: rateTowersMedium }],
};

export const TowerAiCapability: AiCapability = {
  id: "tower",
  elements: ["tower", "black-tower"],
  levels: { 1: level1, 2: level2 },
  players: { easy: 1, medium: 2, hard: 2 },
};
