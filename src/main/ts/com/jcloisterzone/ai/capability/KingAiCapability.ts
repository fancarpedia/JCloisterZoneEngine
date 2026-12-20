import { City } from "../../feature/City.js";
import { Road } from "../../feature/Road.js";
import { BiggestFeatureAward } from "../../game/BiggestFeatureAward.js";
import { CountCapability } from "../../game/capability/CountCapability.js";
import { KingCapability } from "../../game/capability/KingCapability.js";
import { RobberCapability } from "../../game/capability/RobberCapability.js";
import { Rule } from "../../game/Rule.js";
import type { Tuple2 } from "../../../../io/vavr/Tuple.js";
import type { Player } from "../../Player.js";
import type { GameState } from "../../game/state/GameState.js";
import type { AiCapability } from "./AiCapabilities.js";
import type { AiContext } from "./AiContext.js";
import { AiTuning } from "./AiTuning.js";

/**
 * The King of King & Robber (element `king`): the token goes to whoever completes the biggest
 * city so far. The engine hands it over; the AI has to know what holding it is worth, in every
 * value of the rule `king-and-robber-scoring`:
 *  - default: at the end 1 point for every completed city on the board;
 *  - 10/20: 10 points at the end;
 *  - 15/40: 15 points at the end, 40 for the King and the Robber together;
 *  - continuously: 1 point at once for every city completed from now on, nothing at the end.
 *
 * level 1 - one rating: the token is worth what it would pay at the end, less while the game is
 *           young (it can still be taken by a bigger city).
 *
 * level 2 - who can still take it: an open city as big as the biggest completed one takes the
 *           token for whoever completes it. Such a city, by the odds that it is completed,
 *           moves the worth of the token from the holder to its owners (who mostly complete
 *           their own city) and a little to everybody else. So the AI grows and closes its
 *           own big city for the token, and does not count on a token that a bigger open city
 *           is about to take.
 *
 * The Robber (RobberAiCapability) is the same for roads, and uses the ratings of this file.
 * Easy plays level 1, Medium and Hard play level 2.
 */

AiTuning.define({
  awardKeep: 0.5, // odds of still holding the King / Robber at the end, seen from early in the game
  awardPerTile: 0.2, // cities (or roads) completed per tile still to come: for `continuously`
  awardOwnerCloses: 0.7, // level 2: how often a city that takes the token is completed by an owner
});

function completedCities(state: GameState): number {
  let n = state.getFeatures(City).filter((c) => c.isCompleted(state)).size();
  // the City of Carcassonne counts as a completed city
  if (state.hasCapability(CountCapability as never)) n += 1;
  return n;
}

function completedRoads(state: GameState): number {
  return state.getFeatures(Road).filter((r) => r.isCompleted(state)).size();
}

/** What the token of `award` pays `holder` if kept to the end (for `continuously`: from now on). */
function awardPoints(ctx: AiContext, award: BiggestFeatureAward, holder: Player): number {
  const ps = ctx.state.getPlayers();
  const rule = ctx.state.getStringRule(Rule.KING_AND_ROBBER_SCORING);
  if (rule === "continuously") return AiTuning.tune.awardPerTile! * ctx.state.getTilePack()!.totalSize();
  if (rule === "10/20") return 10;
  if (rule === "15/40") {
    const other = award === BiggestFeatureAward.KING ? BiggestFeatureAward.ROBBER : BiggestFeatureAward.KING;
    // both together pay 40: each half of it
    return ps.getPlayerTokenCount(holder.getIndex(), other) > 0 ? 20 : 15;
  }
  return award === BiggestFeatureAward.KING ? completedCities(ctx.state) : completedRoads(ctx.state);
}

/** Odds of still holding the token at the end: sure at the end, `awardKeep` twenty turns before. */
function keepOdds(ctx: AiContext): number {
  // paid as it goes: what is still to come needs no keeping
  if (ctx.state.getStringRule(Rule.KING_AND_ROBBER_SCORING) === "continuously") return 1.0;
  return 1 - (1 - AiTuning.tune.awardKeep!) * ctx.timeFactor(20);
}

/** What holding `award` is worth to its holder in this position. */
export function rateAward(ctx: AiContext, award: BiggestFeatureAward): number {
  // EXPERIMENT ONLY: without it the King and the Robber are won only by accident
  if (AiTuning.off.has("award")) return 0.0;
  const holder = ctx.state.getPlayers().getPlayerWithToken(award);
  if (holder === null) return 0.0;
  return ctx.ptsforPlayer(holder, keepOdds(ctx) * awardPoints(ctx, award, holder));
}

/** Level 2: the worth of the token shared by who holds it and who can still take it. */
export function rateAwardProspects(ctx: AiContext, award: BiggestFeatureAward): number {
  if (AiTuning.off.has("award")) return 0.0;
  const state = ctx.state;
  const players = state.getPlayers().getPlayers().toArray();
  const holder = state.getPlayers().getPlayerWithToken(award);
  const king = award === BiggestFeatureAward.KING;
  const record = state.getCapabilityModel<Tuple2<unknown, number>>((king ? KingCapability : RobberCapability) as never)._2;
  // the odds of each player to hold the token in the end
  const odds: number[] = players.map((p) => (holder !== null && p.getIndex() === holder.getIndex() ? 1.0 : 0.0));
  const features: Iterable<City | Road> = king ? state.getFeatures(City) : state.getFeatures(Road);
  for (const f of features) {
    // completed, it is bigger than now by one tile at least
    if (!f.isOpen(state) || f.getTilePositions().size() < record) continue;
    const p = ctx.completeProbability(f);
    if (p <= 0) continue;
    const owners = new Set<number>();
    for (const o of f.getOwners(state)) owners.add(o.getIndex());
    const ownerShare = owners.size === 0 ? 0 : owners.size === players.length ? 1 : AiTuning.tune.awardOwnerCloses!;
    for (let i = 0; i < players.length; i++) {
      const closes = owners.has(players[i]!.getIndex())
        ? ownerShare / owners.size
        : (1 - ownerShare) / (players.length - owners.size);
      odds[i] = (1 - p) * odds[i]! + p * closes;
    }
  }
  const keep = keepOdds(ctx);
  let r = 0.0;
  for (let i = 0; i < players.length; i++) {
    if (odds[i]! > 0) r += ctx.ptsforPlayer(players[i]!, odds[i]! * keep * awardPoints(ctx, award, players[i]!));
  }
  return r;
}

export const KingAiCapability: AiCapability = {
  id: "king",
  elements: ["king"],
  rules: ["king-and-robber-scoring"],
  levels: {
    1: { terms: [{ order: 130, name: "king", rate: (ctx) => rateAward(ctx, BiggestFeatureAward.KING) }] },
    2: { terms: [{ order: 130, name: "king", rate: (ctx) => rateAwardProspects(ctx, BiggestFeatureAward.KING) }] },
  },
  players: { easy: 1, medium: 2, hard: 2 },
};
