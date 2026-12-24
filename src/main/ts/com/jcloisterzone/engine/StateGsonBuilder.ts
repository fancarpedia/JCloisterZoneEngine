import { simpleName } from "../../../lang/Class.js";
import type { ClassToken } from "../../../lang/Class.js";
import type { Map as VMap } from "../../../io/vavr/Map.js";
import type { Tuple2 } from "../../../io/vavr/Tuple.js";
import type { Capability } from "../game/Capability.js";
import type { Token } from "../game/Token.js";
import { GoldminesCapability } from "../game/capability/GoldminesCapability.js";
import { commonSupply } from "./CommonSupply.js";
import { GamblersLuckCapability } from "../game/capability/GamblersLuckCapability.js";
import { BazaarCapability } from "../game/capability/BazaarCapability.js";
import type { BazaarCapabilityModel } from "../game/capability/BazaarCapabilityModel.js";
import { TunnelCapability } from "../game/capability/TunnelCapability.js";
import type { PlacedTunnelToken } from "../game/state/PlacedTunnelToken.js";
import { FerriesCapability } from "../game/capability/FerriesCapability.js";
import type { FerriesCapabilityModel } from "../game/capability/FerriesCapabilityModel.js";
import { DragonCapability } from "../game/capability/DragonCapability.js";
import { DragonMovePhase } from "../game/phase/DragonMovePhase.js";
import { RussianPromosTrapPhase } from "../game/phase/RussianPromosTrapPhase.js";
import { GameOverPhase } from "../game/phase/GameOverPhase.js";
import { ScoringPhase } from "../game/phase/ScoringPhase.js";
import { TilePhase } from "../game/phase/TilePhase.js";
import { CleanUpTurnPhase } from "../game/phase/CleanUpTurnPhase.js";
import { CleanUpTurnPartPhase } from "../game/phase/CleanUpTurnPartPhase.js";
import type { Phase } from "../game/phase/Phase.js";
import { FinalScoring } from "../reducers/FinalScoring.js";
import { MoveDragonAction } from "../action/MoveDragonAction.js";
import { Dragon } from "../figure/neutral/Dragon.js";
import { KingCapability } from "../game/capability/KingCapability.js";
import { SerfCapability, type SerfModel } from "../game/capability/SerfCapability.js";
import { ClericCapability, type ClericModel } from "../game/capability/ClericCapability.js";
import { LittleBuildingsCapability } from "../game/capability/LittleBuildingsCapability.js";
import { RobberCapability } from "../game/capability/RobberCapability.js";
import { SheepCapability } from "../game/capability/SheepCapability.js";
import { HillCapability } from "../game/capability/HillCapability.js";
import { TowerCapability } from "../game/capability/TowerCapability.js";
import { Rule } from "../game/Rule.js";
import type { Arr, List, Vector } from "../../../io/vavr/SeqTypes.js";
import type { Follower } from "../figure/Follower.js";
import type { Location } from "../board/Location.js";
import { Position } from "../board/Position.js";
import type { Rotation } from "../board/Rotation.js";
import { FeaturePointer } from "../board/pointer/FeaturePointer.js";
import { MeeplePointer } from "../board/pointer/MeeplePointer.js";
import { ScoreMeeplePositionsPointer } from "../board/pointer/ScoreMeeplePositionsPointer.js";
import { ScorePositionsFeaturePointer } from "../board/pointer/ScorePositionsFeaturePointer.js";
import { ScoreSourceFeaturePointer } from "../board/pointer/ScoreSourceFeaturePointer.js";
import { ScoreKingdomPointer } from "../board/pointer/ScoreKingdomPointer.js";
import { KingdomPalaceCapability, type KingdomPalaceModel } from "../game/capability/KingdomPalaceCapability.js";
import type { BoardPointer } from "../board/pointer/BoardPointer.js";
import { DoubleTurnEvent } from "../event/DoubleTurnEvent.js";
import { DragonBlockedEvent } from "../event/DragonBlockedEvent.js";
import { RoyalPrivilegesRedealtEvent } from "../event/RoyalPrivilegesRedealtEvent.js";
import { BuilderUsedEvent } from "../event/BuilderUsedEvent.js";
import { MeepleDeployed } from "../event/MeepleDeployed.js";
import { MeepleReturned } from "../event/MeepleReturned.js";
import { CastleCreated } from "../event/CastleCreated.js";
import { FlierRollEvent } from "../event/FlierRollEvent.js";
import { FlierDiceRollEvent } from "../event/FlierDiceRollEvent.js";
import { DiceSixRollEvent } from "../event/DiceSixRollEvent.js";
import { TileAuctionedEvent } from "../event/TileAuctionedEvent.js";
import { NeutralFigureMoved } from "../event/NeutralFigureMoved.js";
import { NeutralFigureReturned } from "../event/NeutralFigureReturned.js";
import type { PlayEvent } from "../event/PlayEvent.js";
import type { PlacementCause } from "../event/PlacementCause.js";
import { PlayerTurnEvent } from "../event/PlayerTurnEvent.js";
import { ScoreEvent } from "../event/ScoreEvent.js";
import { TileDiscardedEvent } from "../event/TileDiscardedEvent.js";
import { MeepleAwardedEvent } from "../event/MeepleAwardedEvent.js";
import { TilePlacedEvent } from "../event/TilePlacedEvent.js";
import { TokenPlacedEvent } from "../event/TokenPlacedEvent.js";
import { TokenReceivedEvent } from "../event/TokenReceivedEvent.js";
import { TokenRemovedEvent } from "../event/TokenRemovedEvent.js";
import { FollowerCaptured } from "../event/FollowerCaptured.js";
import { RansomPaidEvent } from "../event/RansomPaidEvent.js";
import { PrisonersExchangeEvent } from "../event/PrisonersExchangeEvent.js";
import { CoopGameLostEvent } from "../event/CoopGameLostEvent.js";
import { KeepBuildingCapability } from "../game/capability/KeepBuildingCapability.js";
import { Field } from "../feature/Field.js";
import { Tower } from "../feature/Tower.js";
import { isInstanceOfScoreable } from "../feature/Scoreable.js";
import { ConfirmAction } from "../action/ConfirmAction.js";
import { PreDrawPlaceAction } from "../action/PreDrawPlaceAction.js";
import { BazaarSelectTileAction } from "../action/BazaarSelectTileAction.js";
import { BazaarBidAction } from "../action/BazaarBidAction.js";
import { BazaarSelectBuyOrSellAction } from "../action/BazaarSelectBuyOrSellAction.js";
import { CornCircleSelectDeployOrRemoveAction } from "../action/CornCircleSelectDeployOrRemoveAction.js";
import { DonkeyAction } from "../action/DonkeyAction.js";
import { GoldPieceAction } from "../action/GoldPieceAction.js";
import { BardsLuteAction } from "../action/BardsLuteAction.js";
import { BardsLuteCapability } from "../game/capability/BardsLuteCapability.js";
import { CurdCheeseCapability } from "../game/capability/CurdCheeseCapability.js";
import { CurdCheeseAction } from "../action/CurdCheeseAction.js";
import { LaPorxadaOptionAction } from "../action/LaPorxadaOptionAction.js";
import { LaPorxadaSwapAction } from "../action/LaPorxadaSwapAction.js";
import { LaPorxadaAnswerAction } from "../action/LaPorxadaAnswerAction.js";
import { LaPorxadaOptionEvent } from "../event/LaPorxadaOptionEvent.js";
import { LaPorxadaSwapRefusedEvent } from "../event/LaPorxadaSwapRefusedEvent.js";
import { RoyalPrivilegesCapability } from "../game/capability/RoyalPrivilegesCapability.js";
import { RoyalPrivilegeAction } from "../action/RoyalPrivilegeAction.js";
import { PlaceTokenConfirmAction } from "../action/PlaceTokenConfirmAction.js";
import { ShepherdPlacementConfirmAction } from "../action/ShepherdPlacementConfirmAction.js";
import { TilePlacementConfirmAction } from "../action/TilePlacementConfirmAction.js";
import { TunnelAction } from "../action/TunnelAction.js";
import { FerriesAction } from "../action/FerriesAction.js";
import { ScoreAcrobatsAction } from "../action/ScoreAcrobatsAction.js";
import { ScoreFirstAction } from "../action/ScoreFirstAction.js";
import { FairyNextToAction } from "../action/FairyNextToAction.js";
import { FairyOnTileAction } from "../action/FairyOnTileAction.js";
import { NeutralFigureAction } from "../action/NeutralFigureAction.js";
import { RemoveMageOrWitchAction } from "../action/RemoveMageOrWitchAction.js";
import { FlockAction } from "../action/FlockAction.js";
import { BridgeAction } from "../action/BridgeAction.js";
import { CastleAction } from "../action/CastleAction.js";
import { LittleBuildingAction } from "../action/LittleBuildingAction.js";
import { MeepleAction } from "../action/MeepleAction.js";
import type { PlayerAction } from "../action/PlayerAction.js";
import { ReturnMeepleAction } from "../action/ReturnMeepleAction.js";
import { AbbeyCapability } from "../game/capability/AbbeyCapability.js";
import { TilePlacementAction } from "../action/TilePlacementAction.js";
import { TowerPieceAction } from "../action/TowerPieceAction.js";
import { CaptureFollowerAction } from "../action/CaptureFollowerAction.js";
import { SelectPrisonerToExchangeAction } from "../action/SelectPrisonerToExchangeAction.js";
import { Flag } from "../game/state/Flag.js";
import { tileRotationContext } from "./TileRotation.js";
import type { GameState } from "../game/state/GameState.js";
import type { Game } from "./Game.js";

/**
 * Serializes a {@link Game} to the JSON the FanCloisterZone client renders.
 * Port of the top-level structure of Java `StateGsonBuilder.GameSerializer`.
 * The golden-diff harness (state-parity.test.ts) checks the JSON against the captured goldens.
 */
/** Gson omits null object-fields by default; mirror that so JSON matches the jar.
 *  (Null elements inside arrays are kept — Gson keeps those too.) */
function stripNulls(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(stripNulls);
  if (v !== null && typeof v === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, val] of Object.entries(v as Record<string, unknown>)) {
      if (val === null || val === undefined) continue;
      out[k] = stripNulls(val);
    }
    return out;
  }
  return v;
}

const SHEEP_CLS = SheepCapability as unknown as ClassToken<SheepCapability>;
const GOLD_CLS = GoldminesCapability as unknown as ClassToken<Capability<VMap<Position, number>>>;
const TUNNEL_CLS = TunnelCapability as unknown as ClassToken<Capability<VMap<FeaturePointer, PlacedTunnelToken>>>;
const DRAGON_CLS = DragonCapability as unknown as ClassToken<Capability<Vector<Position>>>;
const FERRIES_CLS = FerriesCapability as unknown as ClassToken<Capability<FerriesCapabilityModel>>;

export class StateGsonBuilder {
  serializeGame(game: Game): string {
    return JSON.stringify(stripNulls(this.buildGame(game)));
  }

  private buildGame(game: Game): Record<string, unknown> {
    const state = game.getState();
    const players = state.getPlayers();
    const phase = state.getPhase();
    const actions = state.getPlayerActions();
    const tilePack = state.getTilePack();

    return {
      players: this.players(state),
      tilePack: {
        size: tilePack?.totalSize() ?? 0,
        underHills: tilePack?.getHiddenUnderHills() ?? 0,
      },
      placedTiles: this.placedTiles(state),
      discardedTiles: state.getDiscardedTiles().toArray().map((t) => t.getId()),
      deployedMeeples: this.deployedMeeples(state),
      neutralFigures: this.neutralFigures(state),
      tokens: this.tokens(state),
      // TS-only: the pieces lying in the common supply (the client's strip under the tile pack)
      commonSupply: commonSupply(state),
      sheep: this.sheep(state),
      features: this.features(state),
      phase:
        phase === null
          ? null
          : phase instanceof RussianPromosTrapPhase
            ? "CommitPhase"
            : simpleName(phase.constructor as ClassToken),
      turnPlayer: players.getTurnPlayerIndex(),
      action:
        actions === null
          ? null
          : {
              player: actions.getPlayer().getIndex(),
              canPass: actions.isPassAllowed(),
              items: actions
                .getActions()
                .toArray()
                .map((a) => this.withForbiddenPlacements(state, a, this.serializeAction(a))),
            },
      history: this.playEvents(state),
      flags: {
        ...(state.hasFlag(Flag.RANSOM_PAID) ? { ransomPaid: true } : {}),
        // the client's "rotate the placed tile" control is hidden while this is set
        ...(state.hasFlag(Flag.TILE_ROTATION_DISALLOWED) ? { tileRotationDisallowed: true } : {}),
        // Mini Meeple: the turn player's Mini earned (or bought back) in this turn part cannot be played
        // yet, and they had none in supply before — the client marks it as not usable (ActionPhase)
        ...(state.hasFlag(Flag.MINI_MEEPLE_AWARDED) && !state.hasFlag(Flag.MINI_IN_SUPPLY) ? { miniBlocked: true } : {}),
      },
      undo: { allowed: game.isUndoAllowed(), depth: game.getUndoDepth() },
      // Present only while the tile already on the board may still be turned. The client needs no
      // memory of its own for the "rotate the placed tile" action, so the option survives a
      // reload, a reconnect and a game loaded from a save.
      tileRotation: this.tileRotation(game),
      bazaar: this.bazaar(state),
      coop: this.coop(state),
    };
  }

  /** Keep Building (cooperative variant) outcome — null unless the variant is active.
   *  `lost` becomes true (with the losing player's index) the moment a turn ends without
   *  either coop condition met; on a normal game end it stays false = everyone won. */
  private coop(state: GameState): unknown {
    if (!state.hasCapability(KeepBuildingCapability)) return null;
    const loser = state.getCapabilityModel<number | null>(
      KeepBuildingCapability as unknown as ClassToken<Capability<number | null>>,
    );
    return { lost: loser !== null && loser !== undefined, loser: loser ?? null };
  }

  /** Bazaar supply (when an auction is in progress / supply unresolved). */
  private bazaar(state: GameState): unknown {
    const model = state.getCapabilityModel<BazaarCapabilityModel>(
      BazaarCapability as unknown as ClassToken<Capability<BazaarCapabilityModel>>,
    );
    if (model === null || model === undefined || model.getSupply() === null) return null;
    const supply = model.getSupply()!;
    const out: Array<Record<string, unknown>> = [];
    for (let idx = 0; idx < supply.length(); idx++) {
      const bi = supply.get(idx);
      const item: Record<string, unknown> = {
        tile: bi.getTile().getId(),
        price: bi.getCurrentPrice(),
        bidder: bi.getCurrentBidder() === null ? null : bi.getCurrentBidder()!.getIndex(),
        owner: bi.getOwner() === null ? null : bi.getOwner()!.getIndex(),
      };
      if (model.getAuctionedItemIndex() !== null && idx === model.getAuctionedItemIndex()) {
        item.selectedBy = model.getTileSelectingPlayer()!.getIndex();
      }
      out.push(item);
    }
    return out;
  }

  /** Neutral figure placements (port of serializeNeutralFigures). */
  private neutralFigures(state: GameState): Record<string, unknown> {
    const out: Record<string, unknown> = {};
    const nf = state.getNeutralFigures();
    const dragonPos = nf.getDragonDeployment();
    if (dragonPos !== null) {
      const data: Record<string, unknown> = { position: this.pos(dragonPos) };
      if (state.getPhase() instanceof DragonMovePhase) {
        const visited = state.getCapabilityModel<Vector<Position>>(DRAGON_CLS);
        data.visited = visited.toArray().map((p) => this.pos(p));
        data.remaining = DragonCapability.DRAGON_MOVES - visited.length();
      }
      out.dragon = data;
    }
    const fairyPtr = nf.getFairyDeployment();
    if (fairyPtr !== null) out.fairy = { placement: this.boardPtr(fairyPtr) };
    const blackFairyPtr = nf.getBlackFairyDeployment();
    if (blackFairyPtr !== null) out["black-fairy"] = { placement: this.boardPtr(blackFairyPtr) };
    const magePtr = nf.getMageDeployment();
    if (magePtr !== null) out.mage = { placement: this.boardPtr(magePtr) };
    const witchPtr = nf.getWitchDeployment();
    if (witchPtr !== null) out.witch = { placement: this.boardPtr(witchPtr) };
    const donkeyPtr = nf.getDonkeyDeployment();
    if (donkeyPtr !== null) out.donkey = { placement: this.pos(donkeyPtr) };
    const countPtr = nf.getCountDeployment();
    if (countPtr !== null) out.count = { placement: this.boardPtr(countPtr) };
    const bigTopPos = nf.getBigTopDeployment();
    if (bigTopPos !== null) out.bigtop = { placement: this.pos(bigTopPos) };
    const courierPtr = nf.getCourierDeployment();
    if (courierPtr !== null) out.courier = { placement: this.boardPtr(courierPtr) };
    return out;
  }

  /** Placed board tokens (port of serializeTokens). Only the ported expansions. */
  private tokens(state: GameState): Record<string, unknown> {
    const out: Record<string, unknown> = {};
    // Little Buildings — placed token positions, grouped by type (non-empty only)
    if (state.hasCapability(LittleBuildingsCapability as unknown as ClassToken<Capability<unknown>>)) {
      const model = state.getCapabilityModel<VMap<Position, LittleBuildingsCapability.LittleBuilding>>(
        LittleBuildingsCapability as unknown as ClassToken<
          Capability<VMap<Position, LittleBuildingsCapability.LittleBuilding>>
        >,
      );
      const buckets = new Map<string, Array<[number, number]>>();
      for (const t of model) {
        const name = t._2.name();
        (buckets.get(name) ?? buckets.set(name, []).get(name)!).push(this.pos(t._1));
      }
      for (const lb of LittleBuildingsCapability.LittleBuilding.values()) {
        const arr = buckets.get(lb.name());
        if (arr && arr.length > 0) out[lb.name()] = arr;
      }
    }
    // Bards of Carcassonne — the notes on the board (feature pointers), when the capability is present
    if (state.hasCapability(BardsLuteCapability as never)) {
      out[BardsLuteCapability.BardsLuteToken.BARDS_NOTE.name()] = [...BardsLuteCapability.getNotes(state)].map((fp) =>
        this.boardPtr(fp),
      );
    }
    // Olomouc Curd Cheese — the cheeses waiting in cities (feature pointers)
    if (state.hasCapability(CurdCheeseCapability as never)) {
      out[CurdCheeseCapability.CurdCheeseToken.CURD_CHEESE.name()] = [...CurdCheeseCapability.getCheeses(state)].map(
        (fp) => this.boardPtr(fp),
      );
    }
    // Royal Privileges — face-down tokens on the board ([x,y]), the scoring-board piles (place ->
    // count) and every reveal so far (position, kind, rotation). A face-down token's kind is never
    // in the state: it is drawn when revealed.
    {
      const rp = RoyalPrivilegesCapability.getModel(state);
      if (rp !== null) {
        out[RoyalPrivilegesCapability.RoyalPrivilegeToken.ROYAL_PRIVILEGE.name()] = rp.board.map((b) => this.pos(b.pos));
        out.ROYAL_PRIVILEGE_PILES = Object.fromEntries(
          RoyalPrivilegesCapability.PILE_PLACES.map((place, i) => [String(place), rp.piles[i]]),
        );
        out.ROYAL_PRIVILEGE_REVEALED = rp.revealed.map((r) => ({
          position: this.pos(r.pos),
          type: r.type,
          rotation: r.rotation,
        }));
        // a tile laid on a token, held back until the token is revealed (the player is choosing
        // the token's rotation): shaped like a placed tile, so the client can show it lying there
        if (rp.pending) {
          const msg = rp.pending.message as { getTileId(): string | null; getRotation(): Rotation | null };
          out.ROYAL_PRIVILEGE_PENDING = {
            position: this.pos(rp.pending.pos),
            rotation: this.rotationToPrimitive(msg.getRotation()!),
            id: msg.getTileId(),
          };
        }
      }
    }
    // Goldmines — gold token placements (emitted, possibly empty, when capability present)
    if (state.hasCapability(GOLD_CLS)) {
      const gold = state.getCapabilityModel<VMap<Position, number>>(GOLD_CLS);
      out[GoldminesCapability.GoldToken.GOLD.name()] = gold
        .toArray()
        .map((t) => ({ position: this.pos(t._1), count: t._2 }));
    }
    // Tunnels — placed tunnel tokens, grouped by "<TOKEN>.<playerIndex>"
    if (state.hasCapability(TUNNEL_CLS)) {
      const tunnels = state.getCapabilityModel<VMap<FeaturePointer, PlacedTunnelToken>>(TUNNEL_CLS);
      const groups = new Map<string, unknown[]>();
      for (const t of tunnels) {
        if (t._2 === null) continue;
        const key = t._2.getToken().name() + "." + t._2.getPlayerIndex();
        (groups.get(key) ?? groups.set(key, []).get(key)!).push(this.boardPtr(t._1));
      }
      for (const [k, v] of groups) out[k] = v;
    }
    // Gambler's Luck — rolled shield tokens grouped by token kind (non-empty only)
    {
      const glModel = state.getCapabilityModel<
        VMap<FeaturePointer, Tuple2<GamblersLuckCapability.GamblersLuckShieldToken, number>>
      >(
        GamblersLuckCapability as unknown as ClassToken<
          Capability<VMap<FeaturePointer, Tuple2<GamblersLuckCapability.GamblersLuckShieldToken, number>>>
        >,
      );
      if (glModel !== null && glModel !== undefined) {
        const buckets = new Map<string, unknown[]>();
        for (const t of glModel) {
          const entry = {
            position: this.pos(t._1.getPosition()),
            location: t._1.getLocation()!.toString(),
            extraRotation: t._2._2,
            feature: "GamblersLuckShield",
          };
          const name = t._2._1.name();
          (buckets.get(name) ?? buckets.set(name, []).get(name)!).push(entry);
        }
        for (const tok of GamblersLuckCapability.GamblersLuckShieldToken.values()) {
          const arr = buckets.get(tok.name());
          if (arr && arr.length > 0) out[tok.name()] = arr;
        }
      }
    }
    // Ferries — placed ferry tokens under "FERRY" (emitted even when empty)
    if (state.hasCapability(FERRIES_CLS)) {
      const model = state.getCapabilityModel<FerriesCapabilityModel>(FERRIES_CLS);
      out[FerriesCapability.FerryToken.FERRY.name()] = model
        .getFerries()
        .toArray()
        .map((fp) => this.boardPtr(fp));
    }
    return out;
  }

  /** Sheep (Hills & Sheep) — bag size + each flock's feature/position/tokens. */
  private sheep(state: GameState): unknown {
    if (!state.hasCapability(SHEEP_CLS)) return null;
    const cap = state.getCapabilities().get(SHEEP_CLS) as SheepCapability;
    const flocks: unknown[] = [];
    for (const t of cap.getModel(state).getPlacedTokens()) {
      const fp = t._1;
      flocks.push({
        feature: simpleName(fp.getFeature()!),
        position: this.pos(fp.getPosition()),
        location: this.loc(fp.getLocation()),
        tokens: t._2.toArray().map((tok) => tok.name()),
      });
    }
    return { bagSize: cap.getBagConent(state).length(), flocks };
  }

  private players(state: GameState): unknown[] {
    const ps = state.getPlayers();
    const score = ps.getScore();
    const followers = ps.getFollowers();
    const specials = ps.getSpecialMeeples();
    const tokenArr = ps.getTokens();
    const turn = ps.getTurnPlayerIndex();
    const count = ps.getPlayers().size();
    const prisoners = state.hasCapability(TowerCapability as unknown as ClassToken<Capability<unknown>>)
      ? state.getCapabilityModel<Arr<List<Follower>>>(
          TowerCapability as unknown as ClassToken<Capability<Arr<List<Follower>>>>,
        )
      : null;

    // TS-only: potential final score — what each player would have if the game ended right
    // now. Final scoring is a pure reducer over the immutable state, so we run it on a
    // throwaway copy and read the resulting scores without affecting the real game. Once the
    // game is actually over, final scoring has already been applied, so reuse the real score
    // (re-running would double-apply capability bonuses like King/Robber/gold).
    const finalScore =
      state.getPhase() instanceof GameOverPhase
        ? score
        : new FinalScoring().apply(state).getPlayers().getScore();

    // TS-only: the points this turn part still scores once it is confirmed (the features its tile
    // completed, with the followers placed on them now) — the client shows them as "+N" by the
    // score beside the potential final score
    const turnScore = this.turnScore(state);

    const out: unknown[] = [];
    for (let i = 0; i < count; i++) {
      const meeples: Record<string, [number, string]> = {};
      this.groupSupply(state, followers.get(i), meeples);
      this.groupSupply(state, specials.get(i), meeples);
      const player: Record<string, unknown> = {
        points: score.get(i),
        finalPoints: finalScore.get(i),
        tokens: this.playerTokens(state, tokenArr.get(i), i),
        meeples,
      };
      // (also +0: scored for and against alike, e.g. a road and a Black Fairy)
      if (turnScore !== null && (turnScore.score.get(i) !== score.get(i) || turnScore.scored.has(i))) {
        player.turnPoints = turnScore.score.get(i) - score.get(i);
      }
      if (prisoners !== null) player.captured = this.capturedFor(prisoners.get(i));
      if (turn !== null && turn === i) player.turn = true;
      out.push(player);
    }
    return out;
  }

  /**
   * The scores once this turn part's scoring has run (ScoringPhase, a pure reducer over the
   * immutable state: run on a throwaway copy, as the potential final score), while it is still to
   * come: the tile of this turn part is placed (no TilePhase before it) and the scoring has not run
   * yet (no clean-up before it). `scored`: the players it scores for (or against). null otherwise,
   * or when it cannot be worked out.
   */
  private turnScore(state: GameState): { score: Arr<number>; scored: globalThis.Set<number> } | null {
    const phase = state.getPhase() as Phase | null;
    if (phase === null || phase instanceof TilePhase || phase instanceof ScoringPhase || phase instanceof GameOverPhase) return null;
    let next = phase.getDefaultNext();
    for (let steps = 0; next !== null && steps < 64; steps++) {
      if (next instanceof TilePhase || next instanceof CleanUpTurnPartPhase || next instanceof CleanUpTurnPhase) return null;
      if (next instanceof ScoringPhase) {
        try {
          const after = next.enter(state).getState();
          const scored = new globalThis.Set<number>();
          for (const ev of after.getEvents().toArray().slice(state.getEvents().toArray().length)) {
            if (!(ev instanceof ScoreEvent)) continue;
            for (const rp of ev.getPoints()) scored.add(rp.getPlayer().getIndex());
          }
          return { score: after.getPlayers().getScore(), scored };
        } catch {
          return null;
        }
      }
      next = next.getDefaultNext();
    }
    return null;
  }

  /** { TOKEN_NAME: {count, [fp,size for KING/ROBBER]} } — port of serializePlayers tokens. */
  private playerTokens(state: GameState, tokens: VMap<Token, number>, playerIdx: number): Record<string, unknown> {
    const out: Record<string, unknown> = {};
    for (const t of tokens) {
      const name = t._1.name();
      const obj: Record<string, unknown> = { count: t._2 };
      if (name === "KING") {
        const m = state.getCapabilityModel<Tuple2<FeaturePointer | null, number>>(
          KingCapability as unknown as ClassToken<Capability<Tuple2<FeaturePointer | null, number>>>,
        );
        obj.fp = this.boardPtr(m._1);
        obj.size = m._2;
      } else if (name === "ROBBER") {
        const m = state.getCapabilityModel<Tuple2<FeaturePointer | null, number>>(
          RobberCapability as unknown as ClassToken<Capability<Tuple2<FeaturePointer | null, number>>>,
        );
        obj.fp = this.boardPtr(m._1);
        obj.size = m._2;
      } else if (name === "CLERIC") {
        // TS-only, Cleric and Serf: the cloisters its holder scored during the game (the count
        // another player must beat), and their tiles
        const m = state.getCapabilityModel<ClericModel>(ClericCapability as never);
        if (m) {
          obj.size = m.cloisters[playerIdx];
          obj.positions = (m.cloisterTiles[playerIdx] ?? []).map((p) => this.pos(p));
        }
      } else if (name === "SERF" && SerfCapability.isBarnVariant(state)) {
        // TS-only, Cleric and Serf (barn variant): the farmers the barn that won it removed — the
        // count another barn must beat — with that barn and those farmers
        const m = state.getCapabilityModel<SerfModel>(SerfCapability as never);
        if (m && m.barn !== null) {
          obj.size = m.barnRecord;
          obj.barn = this.fp(m.barn);
          obj.meeples = m.barnMeeples.map((r) => ({ type: r.type, player: r.player, ...(this.fp(r.from) as Record<string, unknown>) }));
        }
      } else if (name === "SERF") {
        // TS-only, Cleric and Serf (farmers variant): the completed cities of the farm that won it,
        // counted as it was established — the size another farm must beat
        const m = state.getCapabilityModel<SerfModel>(SerfCapability as never);
        if (m) {
          obj.fp = this.boardPtr(m.farm);
          obj.size = m.farmRecord;
          obj.involved = m.farmCities.map((fp) => this.fp(fp));
          // the farm as it was established (it may have grown since)
          obj.places = m.farmPlaces.map((fp) => this.place(fp));
        }
      } else if (name === "KINGDOM_PALACE") {
        // Kingdoms: which palace tile (= the player's colour) the supply holds
        const m = state.getCapabilityModel<KingdomPalaceModel>(KingdomPalaceCapability as never);
        const tile = m ? m.getTile(playerIdx) : null;
        if (tile !== null) obj.tile = tile.getId();
      }
      out[name] = obj;
    }
    return out;
  }

  /** Captured prisoners grouped by (figure class, owner) → {id,type,player,count}. */
  private capturedFor(prisoners: List<Follower>): unknown[] {
    const groups = new Map<string, { id: string; type: string; player: number; count: number }>();
    for (const f of prisoners) {
      const type = simpleName(f.constructor as ClassToken);
      const owner = f.getPlayer().getIndex();
      const key = `${type}/${owner}`;
      const g = groups.get(key);
      if (g) g.count++;
      else groups.set(key, { id: f.getId(), type, player: owner, count: 1 });
    }
    return [...groups.values()];
  }

  /** group in-supply meeples by class → { SimpleName: [count, sampleId] }. */
  private groupSupply(
    state: GameState,
    seq: Iterable<{ isInSupply(s: GameState): boolean; getId(): string; constructor: Function }>,
    into: Record<string, [number, string]>,
  ): void {
    const groups = new Map<string, { count: number; id: string }>();
    for (const f of seq) {
      if (!f.isInSupply(state)) continue;
      const name = simpleName(f.constructor as ClassToken);
      const g = groups.get(name);
      if (g) g.count++;
      else groups.set(name, { count: 1, id: f.getId() });
    }
    for (const [name, g] of groups) into[name] = [g.count, g.id];
  }

  private tileRotation(game: Game): unknown {
    const ctx = tileRotationContext(game);
    if (ctx === null) {
      return null;
    }
    return {
      position: this.pos(ctx.position),
      rotation: this.rotationToPrimitive(ctx.rotation),
      rotations: ctx.rotations.map((r) => this.rotationToPrimitive(r)),
      tileId: ctx.tileId,
    };
  }

  private placedTiles(state: GameState): unknown[] {
    const out: unknown[] = [];
    for (const t of state.getPlacedTiles()) {
      const pt = t._2;
      out.push({
        position: this.pos(pt.getPosition()),
        rotation: this.rotationToPrimitive(pt.getRotation()),
        id: pt.getTile().getId(),
      });
    }
    return out;
  }

  private deployedMeeples(state: GameState): unknown[] {
    const out: unknown[] = [];
    for (const t of state.getDeployedMeeples()) {
      const m = t._1;
      const fp: FeaturePointer = t._2;
      const feat = fp.getFeature();
      out.push({
        id: m.getId(),
        type: simpleName(m.constructor as ClassToken),
        player: m.getPlayer().getIndex(),
        position: this.pos(fp.getPosition()),
        feature: feat === null ? null : simpleName(feat),
        location: this.loc(fp.getLocation()),
      });
    }
    return out;
  }

  /** Port of serializeFeatures — the board feature graph (drives the client's
   *  feature highlighting / score overlays). */
  private features(state: GameState): unknown[] {
    const out: unknown[] = [];
    for (const f of state.getFeatures()) {
      const item: Record<string, unknown> = {
        type: simpleName(f.constructor as ClassToken),
        places: f
          .getPlaces()
          .toArray()
          .map((fp) => [fp.getPosition().x, fp.getPosition().y, this.loc(fp.getLocation())]),
      };
      if (f instanceof Tower) {
        const pieces = f.getPieces();
        item.height = pieces.size();
        item.lastPiece = pieces.size() > 0 ? pieces.last().toString() : null;
      }
      if (isInstanceOfScoreable(f)) {
        const owners: number[] = [];
        for (const p of f.getOwners(state)) owners.push(p.getIndex());
        item.owners = owners;
      }
      if (f instanceof Field) {
        let cities = f.getAdjoiningCities().size();
        if (f.isAdjoiningCityOfCarcassonne()) cities++;
        item.cities = cities;
      }
      out.push(item);
    }
    return out;
  }

  /** A feature place as the client's features list has them: [x, y, location]. */
  private place(fp: FeaturePointer): [number, number, string] {
    return [fp.getPosition().x, fp.getPosition().y, this.loc(fp.getLocation()) as string];
  }

  /** Port of serializePlayEvents — groups the event log into turns; the "points"
   *  events carry the scoring breakdown (name + items: count/name/points). */
  private playEvents(state: GameState): unknown[] {
    const events: Array<Record<string, unknown>> = [];
    let turn = 0;
    let playerIdx: number | null = null;
    let turnEvents: Array<Record<string, unknown>> | null = null;
    let hasTurn = false;
    let beforeFinal = false;
    let volcanoTile = false;
    let dragonPath: Array<[number, number]> | null = null;
    // a Builder's double turn, shown the moment it is granted (the tile extended the builder's
    // feature) in the part that granted it; once the second part has opened, its tile (or its
    // discard) is noted on it as soon as it is placed
    let builderTurn: Record<string, unknown> | null = null;
    let secondPartOpen = false;

    // Hills & Sheep majority tie-break mode (game-wide, constant): how a player's `hills`
    // count is to be read — "number-of-followers" counts hill meeples toward the majority,
    // "at-least-one-follower" only breaks ties. null when Hills is not in the game.
    const hillMode: string | null = state.hasCapability(HillCapability)
      ? state.getStringRule(Rule.HILL_TIEBREAKER) === "number-of-followers"
        ? "number-of-followers"
        : "at-least-one-follower"
      : null;

    for (const ev of state.getEvents()) {
      if (ev instanceof PlayerTurnEvent) playerIdx = ev.getPlayer().getIndex();
      if (ev instanceof BuilderUsedEvent) {
        builderTurn = {
          type: "double-turn",
          cause: "builder",
          player: ev.getBuilder().getPlayer().getIndex(),
          builder: {
            meeple: simpleName(ev.getBuilder().constructor as ClassToken),
            ...(this.fp(ev.getPointer()) as Record<string, unknown>),
          },
          tile: this.pos(ev.getTilePosition()),
        };
        secondPartOpen = false;
        if (hasTurn && turnEvents !== null) turnEvents.push(builderTurn);
        continue;
      }
      if (ev instanceof PlayerTurnEvent || ev instanceof DoubleTurnEvent) {
        turnEvents = [];
        events.push({ turn: ++turn, player: playerIdx, events: turnEvents });
        hasTurn = true;
        dragonPath = null;
        // TS-only: a Builder's second part was announced in the first (builderTurn); its tile
        // will be noted there
        if (ev instanceof DoubleTurnEvent && builderTurn !== null) {
          secondPartOpen = true;
        } else if (ev instanceof DoubleTurnEvent && ev.getCause() === "river-volcano") {
          // the river ended in its volcano lake (the dragon enters the game): its placer goes again
          const lake = ev.getTilePosition();
          turnEvents.push({
            type: "double-turn",
            cause: "river-volcano",
            player: playerIdx,
            tile: lake === null ? null : this.pos(lake),
          });
        }
        if (!(ev instanceof DoubleTurnEvent && builderTurn !== null)) builderTurn = null;
        continue;
      }
      if (!hasTurn || turnEvents === null) continue; // events before first turn

      if (ev instanceof TilePlacedEvent) {
        turnEvents.push({
          type: "tile-placed",
          tile: ev.getTile().getId(),
          position: this.pos(ev.getPosition()),
          rotation: this.rotationToPrimitive(ev.getRotation()),
          // TS-only: a tile won at the Bazaar, placed from the supply (stripped in parity)
          ...(ev.getSource() !== null ? { source: ev.getSource() } : {}),
        });
        volcanoTile = ev.getTile().getTileModifiers().contains(DragonCapability.VOLCANO);
        // the tile of a Builder's second part: noted on the double turn that granted it
        if (builderTurn !== null && secondPartOpen) {
          builderTurn.secondTile = this.pos(ev.getPosition());
          builderTurn = null;
        }
      } else if (ev instanceof TileDiscardedEvent) {
        turnEvents.push({ type: "tile-discarded", tile: ev.getTile().getId() });
        if (builderTurn !== null && secondPartOpen) {
          builderTurn.secondDiscarded = true;
          builderTurn = null;
        }
      } else if (ev instanceof ScoreEvent) {
        if (ev.isFinal() && turn !== -1) {
          turn = -1;
          turnEvents = [];
          events.push({ finalScoring: true, events: turnEvents });
        }
        const points = ev.getPoints().toArray().map((rp) => {
          const entry: Record<string, unknown> = {
            player: rp.getPlayer().getIndex(),
            points: rp.getPoints(),
            name: rp.getExpression().getName(),
            items: rp.getExpression().getItems().toArray().map((it) => ({
              count: it.getCount(),
              name: it.getName(),
              points: it.getPoints(),
            })),
            ptr: this.boardPtr(rp.getSource()),
          };
          // TS-only enrichment (not emitted by Java): the original positions of the
          // followers that earned these points, so the UI can show them after the
          // meeples are returned to supply. Stripped in the parity test.
          const meeples = rp.getMeeples();
          if (!meeples.isEmpty()) {
            entry.meeples = meeples.toArray().map((t) => {
              const feat = t._2.getFeature();
              return {
                type: simpleName(t._1.constructor as ClassToken),
                player: t._1.getPlayer().getIndex(),
                position: this.pos(t._2.getPosition()),
                feature: feat === null ? null : simpleName(feat),
                location: this.loc(t._2.getLocation()),
              };
            });
          }
          // TS-only: what else was counted (a watchtower's monasteries / roads / cities / coat-of-arms
          // segments, and the followers of a meeple watchtower) — highlighted in another colour.
          const involved = rp.getInvolved();
          if (involved.length > 0) {
            entry.involved = involved.map((fp) => {
              const feat = fp.getFeature();
              return {
                position: this.pos(fp.getPosition()),
                feature: feat === null ? null : simpleName(feat),
                location: this.loc(fp.getLocation()),
              };
            });
          }
          // TS-only: a field score's counted cities and castles (one pointer each) — the history
          // lights them with the field, as it does the cities of a Kingdoms score (ptr.cities)
          const cities = rp.getCities();
          if (cities.length > 0) {
            entry.cities = cities.map((fp) => this.fp(fp));
          }
          // TS-only: whole tiles counted (the wind rose a wind-rose bonus was measured from)
          const involvedTiles = rp.getInvolvedTiles();
          if (involvedTiles.length > 0) {
            entry.involvedTiles = involvedTiles.map((p) => this.pos(p));
          }
          const involvedMeeples = rp.getInvolvedMeeples();
          if (involvedMeeples.length > 0) {
            entry.involvedMeeples = involvedMeeples.map((t) => {
              const feat = t._2.getFeature();
              return {
                type: simpleName(t._1.constructor as ClassToken),
                player: t._1.getPlayer().getIndex(),
                position: this.pos(t._2.getPosition()),
                feature: feat === null ? null : simpleName(feat),
                location: this.loc(t._2.getLocation()),
              };
            });
          }
          // TS-only: the feature's majority race (winners = owners) — the "2nd expression".
          const majority = rp.getMajority();
          if (!majority.isEmpty()) {
            entry.majority = majority.toArray().map((m) => ({
              player: m.player.getIndex(),
              power: m.power,
              hills: m.hills,
              winner: m.winner,
            }));
            if (hillMode !== null) entry.hillMode = hillMode;
          }
          // TS-only: a score summing several features (the Courier's) — each feature's own source
          // and followers, for the history to light them all
          const parts = rp.getParts();
          if (parts.length > 0) {
            entry.parts = parts.map((part) => ({
              name: part.getExpression().getName(),
              points: part.getPoints(),
              ptr: this.boardPtr(part.getSource()),
              meeples: part.getMeeples().toArray().map((t) => {
                const feat = t._2.getFeature();
                return {
                  type: simpleName(t._1.constructor as ClassToken),
                  player: t._1.getPlayer().getIndex(),
                  position: this.pos(t._2.getPosition()),
                  feature: feat === null ? null : simpleName(feat),
                  location: this.loc(t._2.getLocation()),
                };
              }),
            }));
          }
          return entry;
        });
        turnEvents.push({ type: "points", points });
      } else if (ev instanceof MeepleDeployed) {
        const data: Record<string, unknown> = {
          type: "meeple-deployed",
          meeple: simpleName(ev.getMeeple().constructor as ClassToken),
          player: ev.getMeeple().getPlayer().getIndex(),
          to: this.boardPtr(ev.getPointer()),
        };
        if (ev.getMovedFrom() !== null) data.from = this.boardPtr(ev.getMovedFrom());
        // TS-only: a wagon moving on after its feature scored was returned and deployed again —
        // the history shows it as moved from where it stood
        else if (ev.getReturnedFrom() !== null) data.from = this.boardPtr(ev.getReturnedFrom());
        this.putCause(data, ev.getCause());
        // TS-only: deployed onto another tile through this tile's Magic Portal
        const portal = ev.getPortal();
        if (portal !== null) data.portal = this.pos(portal);
        // TS-only: the meeples it joined on its feature (a crop circle's extra follower)
        const alongside = ev.getAlongside();
        if (alongside.length > 0) {
          data.alongside = alongside.map(([m, fp]) => {
            const feat = fp.getFeature();
            return {
              type: simpleName(m.constructor as ClassToken),
              player: m.getPlayer().getIndex(),
              position: this.pos(fp.getPosition()),
              feature: feat === null ? null : simpleName(feat),
              location: this.loc(fp.getLocation()),
            };
          });
        }
        turnEvents.push(data);
      } else if (ev instanceof MeepleReturned) {
        // forced returns always; a scoring return only when the game itself caused it (flock or
        // windmill/obelisk/… scored), so the history tells why that meeple left
        if (ev.isForced() || ev.getCause() !== null) {
          const data: Record<string, unknown> = {
            type: "meeple-returned",
            meeple: simpleName(ev.getMeeple().constructor as ClassToken),
            player: ev.getMeeple().getPlayer().getIndex(),
            source: ev.getReturnMeepleSource() === null ? null : String(ev.getReturnMeepleSource()),
            forced: ev.isForced(),
            from: this.boardPtr(ev.getFrom()),
          };
          this.putCause(data, ev.getCause());
          const cause = ev.getCause();
          if (cause !== null && cause.type === "rule" && cause.name === "castles-before-final-scoring" && !beforeFinal) {
            // TS-only: the castle knights sent home before the final scoring (castle rules) are a
            // step of their own between the last turn and the final scoring, not the last move
            beforeFinal = true;
            turnEvents = [];
            events.push({ beforeFinalScoring: true, events: turnEvents });
          }
          turnEvents.push(data);
        }
      } else if (ev instanceof TokenReceivedEvent) {
        const data: Record<string, unknown> = {
          type: "token-received",
          player: ev.getPlayer().getIndex(),
          token: ev.getToken().name(),
          count: ev.getCount(),
        };
        const positions = ev.getSourcePositions();
        if (positions !== null) {
          data.positions = positions.toArray().map((p) => this.pos(p));
          // TS-only: the pieces taken off each tile. Stripped in parity.
          const counts = ev.getSourceCounts();
          if (counts !== null) data.golds = counts.map(([p, count]) => ({ position: this.pos(p), count }));
        } else {
          const feat = ev.getSourceFeature() as { getPlaces(): { head(): FeaturePointer } } | null;
          data.feature = feat === null ? null : this.fp(feat.getPlaces().head());
        }
        // TS-only (Cleric and Serf holder tiles): what it was won with, the barn and the farmers it
        // removed. Stripped in parity.
        if (ev.getWonWith() !== null) data.wonWith = ev.getWonWith();
        const barn = ev.getSourceBarn();
        if (barn !== null) data.barn = this.fp(barn);
        const removed = ev.getSourceMeeples();
        if (removed !== null) data.meeples = removed.map((m) => ({ type: m.type, player: m.player, ...this.fp(m.from) }));
        const involved = ev.getSourceInvolved();
        if (involved !== null) data.involved = involved.map((fp) => this.fp(fp));
        const places = ev.getSourcePlaces();
        if (places !== null) data.places = places.map((fp) => this.place(fp));
        turnEvents.push(data);
      } else if (ev instanceof RoyalPrivilegesRedealtEvent) {
        // TS-only: the turned-over Royal Privilege tokens were dealt again (stripped in parity)
        const piles: Record<string, number> = {};
        ev.getPiles().forEach((n, i) => {
          piles[String(RoyalPrivilegesCapability.PILE_PLACES[i])] = n;
        });
        turnEvents.push({
          type: "royal-privileges-redealt",
          reason: ev.getReason(),
          trigger: this.pos(ev.getTrigger()),
          player: ev.getPlayer(),
          piles,
          count: ev.getCount(),
        });
      } else if (ev instanceof DragonBlockedEvent) {
        // TS-only: the Fairy stopped the dragon before its 6 steps (stripped in parity)
        turnEvents.push({
          type: "dragon-blocked",
          figure: state.getNeutralFigures().getFairy()?.getId() ?? "fairy.1",
          dragon: this.pos(ev.getDragonPosition()),
          fairy: this.pos(ev.getFairyPosition()),
          steps: ev.getSteps(),
        });
      } else if (ev instanceof TokenPlacedEvent) {
        const data: Record<string, unknown> = {
          type: "token-placed",
          token: ev.getToken().name(),
          to: this.boardPtr(ev.getPointer()),
        };
        // laid by another player than the turn's (a Royal Privilege earned by someone else's
        // score): who laid it (TS-only)
        const placer = ev.getMetadata().getTriggeringPlayerIndex();
        if (placer !== null && placer !== playerIdx) data.player = placer;
        this.putCause(data, ev.getCause());
        // Royal Privileges: the score move that earned the token (TS-only)
        const track = ev.getScoreTrack();
        if (track !== null) data.scoreTrack = { from: track.from, to: track.to, pile: track.pile };
        // a capturing tower piece: the tower's height and the placed tiles in its reach then (TS-only)
        const reach = ev.getReach();
        if (reach !== null) {
          data.height = reach.height;
          data.range = reach.range.map((p) => this.pos(p));
          // the meeples that stood in its reach then, where they stood
          if (reach.meeples) {
            data.meeples = reach.meeples.map((m) => ({
              type: simpleName(m.meeple.constructor as ClassToken),
              player: m.meeple.getPlayer().getIndex(),
              ...this.fp(m.at),
            }));
          }
        }
        turnEvents.push(data);
      } else if (ev instanceof NeutralFigureMoved) {
        if (volcanoTile) {
          // a volcano tile summons the dragon — that move is not part of a dragon path. It is shown
          // as a plain neutral move carrying its cause (the volcano tile placed), so the history
          // tells why the dragon appeared there.
          volcanoTile = false;
          if (ev.getCause() !== null) {
            const entry: Record<string, unknown> = {
              type: "neutral-moved",
              figure: ev.getNeutralFigure().getId(),
              from: this.boardPtr(ev.getFrom()),
              to: this.boardPtr(ev.getTo()),
            };
            this.putCause(entry, ev.getCause());
            turnEvents.push(entry);
          }
        } else if (ev.getNeutralFigure() instanceof Dragon) {
          if (dragonPath === null) {
            dragonPath = [this.pos(ev.getFrom() as Position), this.pos(ev.getTo() as Position)];
            turnEvents.push({
              type: "dragon-moved",
              figure: ev.getNeutralFigure().getId(),
              path: dragonPath,
            });
          } else {
            dragonPath.push(this.pos(ev.getTo() as Position));
          }
        } else {
          // non-dragon neutral move. Java emitted getTo() for BOTH from and to; the TS engine is
          // authoritative now and sends the real origin (null on a first placement), so the UI can
          // show where the figure came from (e.g. the courier's previous spot).
          const entry: Record<string, unknown> = {
            type: "neutral-moved",
            figure: ev.getNeutralFigure().getId(),
            from: this.boardPtr(ev.getFrom()),
            to: this.boardPtr(ev.getTo()),
          };
          // TS-only: the meeple the figure was placed next to (captured at move time), so the UI can
          // still render it after it is removed, without parsing the meeple id. Stripped in parity.
          const host = ev.getHostMeeple();
          if (host !== null) {
            entry.hostMeeple = {
              type: simpleName(host.constructor as ClassToken),
              player: host.getPlayer().getIndex(),
            };
          }
          // TS-only: who moved it (the player choosing where the Count goes), so the UI can say
          // "Moved by …" when there is no cause. Stripped in parity.
          const mover = ev.getMetadata().getTriggeringPlayerIndex();
          if (mover !== null) entry.player = mover;
          this.putCause(entry, ev.getCause());
          turnEvents.push(entry);
        }
      } else if (ev instanceof FlierRollEvent) {
        turnEvents.push({
          type: "flier-roll",
          distance: ev.getDistance(),
          flierPosition: this.pos(ev.getPosition()),
        });
      } else if (ev instanceof FlierDiceRollEvent) {
        turnEvents.push({
          type: "flierdice-roll",
          value: ev.getValue(),
          action: ev.getType(),
          positions: ev.getPositions().toArray().map((p) => this.pos(p)),
        });
      } else if (ev instanceof TileAuctionedEvent) {
        turnEvents.push({
          type: "tile-auctioned",
          tile: ev.getTile().getId(),
          option: ev.getOption(),
          points: ev.getPoints(),
          auctioneer: ev.getAuctioneer().getIndex(),
          bidder: ev.getBidder() === null ? null : ev.getBidder()!.getIndex(),
        });
      } else if (ev instanceof DiceSixRollEvent) {
        turnEvents.push({
          type: "dicesix-roll",
          value: ev.getValue(),
          action: ev.getType(),
          positions: ev.getPositions().toArray().map((p) => this.pos(p)),
        });
      } else if (ev instanceof NeutralFigureReturned) {
        turnEvents.push({
          type: "neutral-returned",
          figure: simpleName(ev.getNeutralFigure().constructor as ClassToken),
          source: ev.getFrom() === null ? null : (ev.getFrom() as { toString(): string }).toString(),
          from: this.boardPtr(ev.getFrom()),
        });
      } else if (ev instanceof CastleCreated) {
        const edge = ev.getCastle().getEdge();
        const entry: Record<string, unknown> = {
          type: "castle-created",
          positions: [this.pos(edge.getP1()), this.pos(edge.getP2())],
        };
        // TS-only: who established it (their castle token flies from their supply onto it in the
        // client). Stripped in parity.
        const builder = ev.getMetadata().getTriggeringPlayerIndex();
        if (builder !== null) entry.player = builder;
        turnEvents.push(entry);
      } else if (ev instanceof TokenRemovedEvent) {
        const data: Record<string, unknown> = {
          type: "token-removed",
          token: ev.getToken().name(),
          count: ev.getCount(),
          forced: ev.getForced(),
          from: this.boardPtr(ev.getPointer()),
        };
        this.putCause(data, ev.getCause());
        turnEvents.push(data);
      } else if (ev instanceof FollowerCaptured) {
        turnEvents.push({
          type: "meeple-captured",
          meeple: simpleName(ev.getFollower().constructor as ClassToken),
          player: ev.getFollower().getPlayer().getIndex(),
          from: this.boardPtr(ev.getFrom()),
          // the tower that captured it (whose piece was placed), so the client can point at it
          ...(ev.getTower() ? { tower: this.boardPtr(ev.getTower()!) } : {}),
          // TS-only: the piece that captured (TOWER_PIECE / BLACK_TOWER_PIECE), the tower's height
          // and the placed tiles in its reach then — the history shows the board as it was
          ...(ev.getReach()
            ? {
                piece: ev.getReach()!.piece,
                height: ev.getReach()!.height,
                range: ev.getReach()!.range.map((p) => this.pos(p)),
              }
            : {}),
        });
      } else if (ev instanceof RansomPaidEvent) {
        turnEvents.push({
          type: "ransom-paid",
          follower: simpleName(ev.getMeeple().constructor as ClassToken),
          prisoner: ev.getMeeple().getPlayer().getIndex(),
          jailer: ev.getJailer().getIndex(),
        });
      } else if (ev instanceof PrisonersExchangeEvent) {
        // NB: mirrors the jar — Gson writes both type/player onto `first`, leaving the
        // second element an empty object.
        const first = {
          type: simpleName(ev.getSecond().constructor as ClassToken),
          player: ev.getSecond().getPlayer().getIndex(),
        };
        // `followers`: BOTH followers freed by the exchange, each back to its owner (the client
        // shows them behind prison bars). `exchange` is kept as it was for older clients.
        const freed = (f: Follower) => ({
          type: simpleName(f.constructor as ClassToken),
          player: f.getPlayer().getIndex(),
        });
        turnEvents.push({
          type: "prisoners-exchange",
          exchange: [first, {}],
          followers: [freed(ev.getFirst()), freed(ev.getSecond())],
        });
      } else if (ev instanceof MeepleAwardedEvent) {
        turnEvents.push({
          type: "meeple-awarded",
          player: ev.getPlayer().getIndex(),
          meeple: simpleName(ev.getMeeple().constructor as ClassToken),
          position: this.pos(ev.getPosition()),
        });
      } else if (ev instanceof LaPorxadaOptionEvent) {
        turnEvents.push({
          type: "la-porxada-option",
          player: ev.getPlayer().getIndex(),
          option: ev.getOption(),
          position: this.pos(ev.getPosition()),
        });
      } else if (ev instanceof LaPorxadaSwapRefusedEvent) {
        turnEvents.push({
          type: "la-porxada-refused",
          player: ev.getPlayer().getIndex(),
          refusedBy: ev.getRefusedBy().getIndex(),
          own: { type: ev.getOwn().type, player: ev.getPlayer().getIndex(), ...this.fp(ev.getOwn().from) },
          other: { type: ev.getOther().type, player: ev.getRefusedBy().getIndex(), ...this.fp(ev.getOther().from) },
        });
      } else if (ev instanceof CoopGameLostEvent) {
        // Keep Building (coop variant): this player's turn met neither condition — all lose.
        turnEvents.push({ type: "coop-lost", player: ev.getPlayer().getIndex() });
      }
    }
    return events;
  }

  /** TS-only: what triggered a place/move/return no player chose directly (see PlacementCause).
   *  Written only when present; stripped in the parity test. */
  private putCause(entry: Record<string, unknown>, cause: PlacementCause | null): void {
    if (cause === null) return;
    switch (cause.type) {
      case "tile-placed":
        entry.cause = { type: cause.type, position: this.pos(cause.position) };
        break;
      case "meeple-deployed":
        entry.cause = {
          type: cause.type,
          pointer: this.boardPtr(cause.pointer),
          meeple: {
            id: cause.meeple.getId(),
            type: simpleName(cause.meeple.constructor as ClassToken),
            player: cause.meeple.getPlayer().getIndex(),
          },
        };
        break;
      case "figure-moved":
        entry.cause = { type: cause.type, figure: cause.figureId, pointer: this.boardPtr(cause.pointer) };
        break;
      case "feature-scored":
        entry.cause = { type: cause.type, rule: cause.rule, pointers: cause.pointers.map((p) => this.boardPtr(p)) };
        break;
      case "rule":
        entry.cause = { type: cause.type, name: cause.name };
        break;
    }
  }

  private boardPtr(p: BoardPointer | null): unknown {
    if (p === null) return null;
    // ScorePositionsFeaturePointer → Gson reflection: {featurePointer, positions}
    if (p instanceof ScorePositionsFeaturePointer) {
      return {
        featurePointer: this.fp(p.asFeaturePointer()),
        positions: p.getPositions().toArray().map((pos) => this.pos(pos)),
      };
    }
    // ScoreKingdomPointer → {featurePointer, fields, cities, coc}: the capital, the fields touching
    // it and the cities those fields touch (the counted ones), for the history highlight
    if (p instanceof ScoreKingdomPointer) {
      return {
        featurePointer: this.fp(p.asFeaturePointer()),
        fields: p.getFields().map((fp) => this.fp(fp)),
        cities: p.getCities().map((fp) => this.fp(fp)),
        ...(p.isCityOfCarcassonne() ? { coc: true } : {}),
      };
    }
    // ScoreSourceFeaturePointer → {featurePointer, source}: the castle plus the feature whose
    // points it took, so the client can highlight both
    if (p instanceof ScoreSourceFeaturePointer) {
      return {
        featurePointer: this.fp(p.asFeaturePointer()),
        source: this.fp(p.getSource()),
      };
    }
    // ScoreMeeplePositionsPointer → Gson reflection: {featurePointer, meepleId, positions}
    if (p instanceof ScoreMeeplePositionsPointer) {
      return {
        featurePointer: this.fp(p.asFeaturePointer()),
        meepleId: p.getMeepleId(),
        positions: p.getPositions().toArray().map((pos) => this.pos(pos)),
      };
    }
    if (p instanceof FeaturePointer) return this.fp(p);
    // MeeplePointer → Gson reflection: {featurePointer, meepleId}
    if (p instanceof MeeplePointer) {
      return { featurePointer: this.fp(p.asFeaturePointer()), meepleId: p.getMeepleId() };
    }
    if (p instanceof Position) return this.pos(p);
    return null;
  }

  /**
   * Serialize one player action (port of the per-action serializers).
   *
   * Public because the `.jcz` test harness asserts on action items (`Available actions:` in
   * jcz.test.ts) and must see exactly what the client sees. It needs no Game — only `this.fp`
   * and `this.pos` — so a bare `new StateGsonBuilder()` is enough to call it.
   */
  /** A tile placement also lists the spots a rule forbids, with the reasons (the client's red
   *  crosses, GameState.getForbiddenTilePlacements); only for the client's state, not the AI. */
  private withForbiddenPlacements(
    state: GameState,
    action: PlayerAction<unknown>,
    json: Record<string, unknown>,
  ): Record<string, unknown> {
    if (!(action instanceof TilePlacementAction)) return json;
    // the abbey goes into holes (AbstractAbbeyPhase), not where its edges fit
    if (action.getTile().getId() === AbbeyCapability.ABBEY_TILE_ID) return json;
    const forbidden = state.getForbiddenTilePlacements(action.getTile());
    if (forbidden.length === 0) return json;
    return {
      ...json,
      forbidden: forbidden.map((f) => ({
        position: this.pos(f.position),
        reasons: f.reasons,
        // why each rotation the tile fits in is forbidden, e.g. { "0": "River", "180": "River" }
        rotations: Object.fromEntries(f.rotations.map((r) => [this.rotationToPrimitive(r.rotation), r.reason])),
      })),
    };
  }

  serializeAction(action: PlayerAction<unknown>): Record<string, unknown> {
    if (action instanceof TilePlacementAction) {
      const byPos = new Map<
        string,
        { pos: Position; rots: number[]; bridges: Record<number, unknown> }
      >();
      for (const opt of action.getOptions()) {
        const p = opt.getPosition();
        const key = `${p.x},${p.y}`;
        let g = byPos.get(key);
        if (!g) {
          g = { pos: p, rots: [], bridges: {} };
          byPos.set(key, g);
        }
        const rot = this.rotationToPrimitive(opt.getRotation());
        g.rots.push(rot);
        // A rotation that is only legal because a bridge is auto-placed carries a
        // mandatoryBridge. Emit it keyed by rotation so the client can warn the player
        // and preview the bridge. Its position may differ from the tile position
        // (adjacent-tile case), so serialize the full FeaturePointer.
        const bridge = opt.getMandatoryBridge();
        if (bridge !== null) {
          g.bridges[rot] = this.fp(bridge);
        }
      }
      const options = [...byPos.values()].map((g) => {
        const o: Record<string, unknown> = {
          position: this.pos(g.pos),
          rotations: g.rots.slice().sort((a, b) => a - b),
        };
        if (Object.keys(g.bridges).length > 0) {
          o.bridges = g.bridges;
        }
        return o;
      });
      return { type: "TilePlacement", tileId: action.getTile().getId(), options };
    }
    if (action instanceof MeepleAction) {
      const json: Record<string, unknown> = {
        type: "Meeple",
        meeple: simpleName(action.getMeepleType()),
        options: [...action.getOptions()].map((fp) => this.fp(fp)),
      };
      const origin = action.getOrigin();
      if (origin !== null) json.origin = this.fp(origin);
      return json;
    }
    if (action instanceof FlockAction) {
      const mp = action.getShepherdPointer();
      return {
        type: "Flock",
        meepleId: mp.getMeepleId(),
        position: this.pos(mp.getPosition()),
        feature: "Field",
        location: this.loc(mp.getLocation()),
      };
    }
    if (action instanceof ReturnMeepleAction) {
      return {
        type: "ReturnMeeple",
        source: action.getReturnMeepleSource().name(),
        options: [...action.getOptions()].map((ptr) => this.boardPtr(ptr)),
      };
    }
    if (action instanceof LittleBuildingAction) {
      return {
        type: "LittleBuilding",
        options: [...action.getOptions()].map((lb) => lb.name()),
        position: this.pos(action.getPosition()),
      };
    }
    if (action instanceof FairyNextToAction) {
      return {
        type: "MoveFairyNextTo",
        figureId: action.getFigureId(),
        options: [...action.getOptions()].map((ptr) => this.boardPtr(ptr)),
      };
    }
    if (action instanceof FairyOnTileAction) {
      return {
        type: "MoveFairyOnTile",
        figureId: action.getFigureId(),
        options: [...action.getOptions()].map((pos) => this.pos(pos)),
      };
    }
    if (action instanceof NeutralFigureAction) {
      return {
        type: "NeutralFigure",
        figureId: action.getFigure().getId(),
        options: [...action.getOptions()].map((ptr) => this.boardPtr(ptr)),
      };
    }
    if (action instanceof RemoveMageOrWitchAction) {
      return {
        type: "RemoveMageOrWitch",
        options: [...action.getOptions()].map((fig) => fig.getId()),
      };
    }
    if (action instanceof TowerPieceAction) {
      return {
        type: "TowerPiece",
        token: action.getToken().name(),
        options: [...action.getOptions()].map((pos) => this.pos(pos)),
      };
    }
    if (action instanceof CaptureFollowerAction) {
      return {
        type: "CaptureFollower",
        options: [...action.getOptions()].map((ptr) => this.boardPtr(ptr)),
      };
    }
    if (action instanceof SelectPrisonerToExchangeAction) {
      return {
        type: "SelectPrisonerToExchange",
        options: [...action.getOptions()].map((f) => ({
          type: simpleName(f.constructor as ClassToken),
          id: f.getId(),
        })),
      };
    }
    if (action instanceof BridgeAction) {
      return {
        type: "Bridge",
        options: [...action.getOptions()].map((ptr) => this.boardPtr(ptr)),
      };
    }
    if (action instanceof CastleAction) {
      return {
        type: "Castle",
        options: [...action.getOptions()].map((ptr) => this.boardPtr(ptr)),
      };
    }
    if (action instanceof CornCircleSelectDeployOrRemoveAction) {
      return {
        type: "CornCircleSelectDeployOrRemove",
        featureType: simpleName(action.getCornType()),
      };
    }
    if (action instanceof BazaarSelectTileAction) {
      return { type: "BazaarSelectTile", noAuction: action.getNoAuction() };
    }
    if (action instanceof BazaarBidAction) {
      return { type: "BazaarBid" };
    }
    if (action instanceof BazaarSelectBuyOrSellAction) {
      return { type: "BazaarSelectBuyOrSell" };
    }
    if (action instanceof ConfirmAction) {
      return { type: "Confirm" };
    }
    if (action instanceof PreDrawPlaceAction) {
      // opaque "place a tile from your pre-draw hand"; the client lists its own held tiles
      return { type: "PreDrawPlace" };
    }
    if (action instanceof PlaceTokenConfirmAction) {
      return { type: "PlaceTokenConfirm" };
    }
    if (action instanceof ShepherdPlacementConfirmAction) {
      // Java's Gson reflects this field-less action to an empty object.
      return {};
    }
    if (action instanceof TilePlacementConfirmAction) {
      // field-less action — Java's default Gson reflection emits an empty object. TS-only: a tile on
      // a Royal Privilege token asks for the token's rotation instead of a plain confirmation.
      return action.isRoyalPrivilege() ? { royalPrivilege: true } : {};
    }
    if (action instanceof BardsLuteAction) {
      return {
        type: "BardsLute",
        token: action.getToken().name(),
        options: [...action.getOptions()].map((fp) => this.boardPtr(fp)),
      };
    }
    // La Porxada: one item per option (SWAP / BONUS; passing chooses neither)
    if (action instanceof LaPorxadaOptionAction) {
      return { type: "LaPorxadaOption", option: action.getOption() };
    }
    // La Porxada: every legal swap — one of the player's followers and the ones it may change with
    if (action instanceof LaPorxadaSwapAction) {
      const byOwn = new Map<string, { own: unknown; others: unknown[] }>();
      for (const p of action.getPairs()) {
        const key = p.own.getMeepleId()!;
        if (!byOwn.has(key)) byOwn.set(key, { own: this.boardPtr(p.own), others: [] });
        byOwn.get(key)!.others.push(this.boardPtr(p.other));
      }
      return { type: "LaPorxadaSwap", options: [...byOwn.values()] };
    }
    // La Porxada: the other player answers the swap asked for (both followers)
    if (action instanceof LaPorxadaAnswerAction) {
      return { type: "LaPorxadaAnswer", own: this.boardPtr(action.getSwap().own), other: this.boardPtr(action.getSwap().other) };
    }
    if (action instanceof CurdCheeseAction) {
      return {
        type: "CurdCheese",
        token: action.getToken().name(),
        options: [...action.getOptions()].map((fp) => this.boardPtr(fp)),
      };
    }
    if (action instanceof RoyalPrivilegeAction) {
      return {
        type: "RoyalPrivilege",
        token: RoyalPrivilegesCapability.RoyalPrivilegeToken.ROYAL_PRIVILEGE.name(),
        pile: RoyalPrivilegesCapability.PILE_PLACES[action.getPile()],
        options: [...action.getOptions()].map((pos) => this.pos(pos)),
      };
    }
    if (action instanceof GoldPieceAction) {
      return {
        type: "GoldPiece",
        options: [...action.getOptions()].map((pos) => this.pos(pos)),
      };
    }
    if (action instanceof DonkeyAction) {
      return {
        type: "MoveDonkeyOnTile",
        figureId: action.getFigureId(),
        options: [...action.getOptions()].map((pos) => this.pos(pos)),
      };
    }
    if (action instanceof TunnelAction) {
      return {
        type: "Tunnel",
        token: action.getToken().name(),
        options: [...action.getOptions()].map((fp) => this.boardPtr(fp)),
      };
    }
    if (action instanceof FerriesAction) {
      return {
        type: "Ferries",
        options: [...action.getOptions()].map((fp) => this.boardPtr(fp)),
      };
    }
    if (action instanceof ScoreAcrobatsAction) {
      return {
        type: "ScoreAcrobats",
        options: [...action.getOptions()].map((fp) => this.boardPtr(fp)),
      };
    }
    // which contested completed feature the turn player scores first (castles: whichever is
    // scored first is the one the castle takes)
    if (action instanceof ScoreFirstAction) {
      return {
        type: "ScoreFirst",
        options: [...action.getOptions()].map((fp) => this.boardPtr(fp)),
      };
    }
    if (action instanceof MoveDragonAction) {
      return {
        type: "MoveDragon",
        figureId: action.getFigureId(),
        options: [...action.getOptions()].map((pos) => this.pos(pos)),
      };
    }
    // Fallback (SelectFeature family, ...): name w/o "Action".
    // Actions without their own serializer above send just their type.
    return { type: simpleName(action.constructor as ClassToken).replace(/Action$/, "") };
  }

  private fp(fp: FeaturePointer): Record<string, unknown> {
    const feat = fp.getFeature();
    return {
      position: this.pos(fp.getPosition()),
      location: this.loc(fp.getLocation()),
      feature: feat === null ? null : simpleName(feat),
    };
  }

  private pos(p: Position): [number, number] {
    return [p.x, p.y];
  }
  private loc(l: Location | null): string | null {
    return l === null ? null : l.toString();
  }
  private rotationToPrimitive(rot: Rotation): number {
    return rot.ordinal() * 90;
  }
}
