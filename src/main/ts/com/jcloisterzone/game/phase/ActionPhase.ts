import { List, Vector } from "../../../../io/vavr/SeqTypes.js";
import { HashSet, type Set } from "../../../../io/vavr/Set.js";
import { Tuple2 } from "../../../../io/vavr/Tuple.js";
import type { ClassToken } from "../../../../lang/Class.js";
import { Flag } from "../state/Flag.js";
import { PointsExpression } from "../../event/PointsExpression.js";
import type { PlayerAction } from "../../action/PlayerAction.js";
import { Abbot } from "../../figure/Abbot.js";
import { BigFollower } from "../../figure/BigFollower.js";
import { Builder } from "../../figure/Builder.js";
import { Mayor } from "../../figure/Mayor.js";
import type { Meeple } from "../../figure/Meeple.js";
import { Phantom } from "../../figure/Phantom.js";
import { Pig } from "../../figure/Pig.js";
import { Ringmaster } from "../../figure/Ringmaster.js";
import { Shepherd } from "../../figure/Shepherd.js";
import { MiniFollower } from "../../figure/MiniFollower.js";
import { SmallFollower } from "../../figure/SmallFollower.js";
import { Wagon } from "../../figure/Wagon.js";
import type { Position } from "../../board/Position.js";
import type { BoardPointer } from "../../board/pointer/BoardPointer.js";
import type { FeaturePointer } from "../../board/pointer/FeaturePointer.js";
import { ScorePositionsFeaturePointer } from "../../board/pointer/ScorePositionsFeaturePointer.js";
import { isInstanceOfRangeFeature } from "../../feature/RangeFeature.js";
import { Tower } from "../../feature/Tower.js";
import { TokenPlacedEvent } from "../../event/TokenPlacedEvent.js";
import { PlayEventMeta } from "../../event/PlayEvent.js";
import { TowerCapability } from "../capability/TowerCapability.js";
import { TowerCapturePhase } from "./TowerCapturePhase.js";
import { Donkey } from "../../figure/neutral/Donkey.js";
import { Fairy } from "../../figure/neutral/Fairy.js";
import { BlackFairy } from "../../figure/neutral/BlackFairy.js";
import type { NeutralFigure } from "../../figure/neutral/NeutralFigure.js";
import { BridgeCapability } from "../capability/BridgeCapability.js";
import { TunnelCapability } from "../capability/TunnelCapability.js";
import { LittleBuildingsCapability } from "../capability/LittleBuildingsCapability.js";
import type { Token } from "../Token.js";
import { PlaceTokenMessage } from "../../io/message/PlaceTokenMessage.js";
import { MoveNeutralFigureMessage } from "../../io/message/MoveNeutralFigureMessage.js";
import { ScoreAcrobatsMessage } from "../../io/message/ScoreAcrobatsMessage.js";
import { ScoreAcrobatsAction } from "../../action/ScoreAcrobatsAction.js";
import { ReturnMeepleMessage } from "../../io/message/ReturnMeepleMessage.js";
import { ReturnMeepleAction } from "../../action/ReturnMeepleAction.js";
import { MeepleAction } from "../../action/MeepleAction.js";
import { LittleBuildingAction } from "../../action/LittleBuildingAction.js";
import { TowerPieceAction } from "../../action/TowerPieceAction.js";
import { BridgeAction } from "../../action/BridgeAction.js";
import { TunnelAction } from "../../action/TunnelAction.js";
import { FairyNextToAction } from "../../action/FairyNextToAction.js";
import { FairyOnTileAction } from "../../action/FairyOnTileAction.js";
import { DonkeyAction } from "../../action/DonkeyAction.js";
import { PassMessage } from "../../io/message/PassMessage.js";
import { ReturnMeepleSource } from "../ReturnMeepleSource.js";
import { Acrobats } from "../../feature/Acrobats.js";
import { AcrobatsCapability } from "../capability/AcrobatsCapability.js";
import { PrincessCapability } from "../capability/PrincessCapability.js";
import { RobbersSonCapability } from "../capability/RobbersSonCapability.js";
import { FestivalCapability } from "../capability/FestivalCapability.js";
import { CurdCheeseCapability, type CurdCheeseModel } from "../capability/CurdCheeseCapability.js";
import { CurdCheeseAction } from "../../action/CurdCheeseAction.js";
import { City } from "../../feature/City.js";
import { UndeployMeeple } from "../../reducers/UndeployMeeple.js";
import { AddPoints } from "../../reducers/AddPoints.js";
import { ReceivedPoints } from "../../event/ScoreEvent.js";
import type { MeeplePointer } from "../../board/pointer/MeeplePointer.js";
import { Rule } from "../Rule.js";
import { PlaceBridge } from "../../reducers/PlaceBridge.js";
import { PlaceTunnel } from "../../reducers/PlaceTunnel.js";
import { PlaceLittleBuilding } from "../../reducers/PlaceLittleBuilding.js";
import { MoveNeutralFigure } from "../../reducers/MoveNeutralFigure.js";
import type { RandomGenerator } from "../../random/RandomGenerator.js";
import { ActionsState } from "../state/ActionsState.js";
import type { GameState } from "../state/GameState.js";
import { AbstractActionPhase } from "./AbstractActionPhase.js";
import { type PhaseHandler } from "./Phase.js";
import type { Phase } from "./Phase.js";
import type { StepResult } from "./StepResult.js";

/** The main action phase: deploy a meeple or pass. */
const ACROBATS_CLS = AcrobatsCapability as unknown as ClassToken<AcrobatsCapability>;

export class ActionPhase extends AbstractActionPhase {
  static readonly simpleName = "ActionPhase";

  private readonly towerCapturePhase: TowerCapturePhase;

  constructor(random: RandomGenerator, defaultNext: Phase | null) {
    super(random, defaultNext);
    this.towerCapturePhase = new TowerCapturePhase(random, defaultNext);
  }

  enter(state: GameState): StepResult {
    if (
      state.getFlags().contains(Flag.ACTION_PHASE_DONE) ||
      state.getFlags().contains(Flag.POST_WOOD_ACTION_STARTED)
    ) {
      // Action phase already done, or a phase after it has already started — this is the
      // rewinded phase after a Tower "random pay"; skip.
      return this.next(state);
    }

    const player = state.getTurnPlayer()!;

    // Olomouc Curd Cheese: the placed tile joined a city holding a waiting cheese to followers —
    // the player must first choose one follower of the joined city (any owner) to leave with it.
    // Re-entered after each such return, so every waiting cheese takes one follower.
    const joined = CurdCheeseCapability.pendingJoin(state);
    if (joined !== null) {
      const options = CurdCheeseCapability.followerOptions(state, joined, null);
      const action = new ReturnMeepleAction(options, ReturnMeepleSource.CURD_CHEESE);
      state = state.setPlayerActions(new ActionsState(player, action as unknown as PlayerAction<unknown>, false));
      return this.promote(state);
    }

    // A Mini Meeple awarded THIS turn may not be played yet — but only the awarded one. If the
    // player also has a Mini that did not come from this turn's award (they already held one, or
    // they bought a captured one back from a tower), Minis stay on offer. Both flags are set by
    // MiniMeepleCapability / PayRansom and cleared at the turn part end.
    const flags = state.getFlags();
    const miniBlocked =
      flags.contains(Flag.MINI_MEEPLE_AWARDED) && !flags.contains(Flag.MINI_IN_SUPPLY);
    const allTypes = [SmallFollower, BigFollower, MiniFollower, Phantom, Abbot, Wagon, Mayor, Builder, Pig, Shepherd, Ringmaster];
    const meepleTypes: Vector<ClassToken<Meeple>> = Vector.ofAll(
      (miniBlocked ? allTypes.filter((t) => t !== MiniFollower) : allTypes) as unknown as ClassToken<Meeple>[],
    );

    const actions = this.prepareMeepleActions(state, meepleTypes);

    // NB: Java's ActionPhase sets canPass=false when a gamblers-luck shield was placed this
    // turn, but the reference jar's goldens show canPass=true there — so pass stays allowed
    // (matching the authoritative jar, not the source line).
    state = state.setPlayerActions(new ActionsState(player, actions, true));

    for (const cap of state.getCapabilities().toSeq()) {
      state = cap.onActionPhaseEntered(state);
    }

    // Princess: when the rule is "must", the princess return is the only available action.
    if (
      state.getCapabilities().contains(PrincessCapability as never) &&
      state.getStringRule(Rule.PRINCESS_ACTION) === "must"
    ) {
      const princessAction = state
        .getPlayerActions()!
        .getActions()
        .find(
          (a) =>
            a instanceof ReturnMeepleAction &&
            (a as ReturnMeepleAction).getReturnMeepleSource() === ReturnMeepleSource.PRINCESS,
        )
        .getOrNull();
      if (princessAction !== null) {
        state = state.setPlayerActions(new ActionsState(player, Vector.of(princessAction), false));
      }
    }
    // Robber's Son: same mandatory-action handling as Princess, but on roads.
    if (
      state.getCapabilities().contains(RobbersSonCapability as never) &&
      state.getStringRule(Rule.ROBBERS_SON_ACTION) === "must"
    ) {
      const robbersSonAction = state
        .getPlayerActions()!
        .getActions()
        .find(
          (a) =>
            a instanceof ReturnMeepleAction &&
            (a as ReturnMeepleAction).getReturnMeepleSource() === ReturnMeepleSource.ROBBERS_SON,
        )
        .getOrNull();
      if (robbersSonAction !== null) {
        state = state.setPlayerActions(new ActionsState(player, Vector.of(robbersSonAction), false));
      }
    }
    state = state.setPlayerActions(state.getPlayerActions()!.reorderActions());

    if (state.getPlayerActions()!.getActions().isEmpty()) {
      state = this.clearActions(state);
      return this.next(state);
    }
    return this.promote(state);
  }

  handlePlaceToken(state: GameState, msg: PlaceTokenMessage): StepResult {
    const player = state.getActivePlayer()!;
    const token = msg.getToken()!;
    // the token and where it goes must be what was offered (each branch asks offeredAction)
    if (token instanceof LittleBuildingsCapability.LittleBuilding) {
      this.offeredAction(state, LittleBuildingAction, (a) => this.hasOption(a, token) && a.getPosition().equals(msg.getPointer()));
    } else if (token instanceof TowerCapability.TowerToken) {
      const ptr = msg.getPointer() as FeaturePointer;
      this.offeredAction(state, TowerPieceAction, (a) => a.getToken() === token && this.hasOption(a, ptr.getPosition()));
      if (!(state.getFeature(ptr) instanceof Tower)) throw new Error("Not a tower: " + ptr.toString());
    } else if (token instanceof BridgeCapability.BridgeToken) {
      this.offeredAction(state, BridgeAction, (a) => this.hasOption(a, msg.getPointer()));
    } else if (token instanceof TunnelCapability.Tunnel) {
      this.offeredAction(state, TunnelAction, (a) => a.getToken() === token && this.hasOption(a, msg.getPointer()));
    }
    state = state.mapPlayers((ps) => ps.addTokenCount(player.getIndex(), token as Token, -1));

    if (token instanceof LittleBuildingsCapability.LittleBuilding) {
      state = new PlaceLittleBuilding(token, msg.getPointer() as Position).apply(state);
      state = this.clearActions(state);
      return this.next(state);
    }
    if (token instanceof TowerCapability.TowerToken) {
      return this.handlePlaceTower(state, msg, token);
    }
    if (token instanceof BridgeCapability.BridgeToken) {
      state = new PlaceBridge(msg.getPointer() as FeaturePointer).apply(state);
      state = this.clearActions(state);
      return this.enter(state);
    }
    if (token instanceof CurdCheeseCapability.CurdCheeseToken) {
      return this.handlePlaceCurdCheese(state, msg, token);
    }
    if (token instanceof TunnelCapability.Tunnel) {
      state = new PlaceTunnel(token, msg.getPointer() as FeaturePointer).apply(state);
      state = this.clearActions(state);
      return this.enter(state);
    }
    throw new Error("token placement is not allowed: " + token.name());
  }

  private handlePlaceTower(
    state: GameState,
    msg: PlaceTokenMessage,
    token: TowerCapability.TowerToken,
  ): StepResult {
    const ptr = msg.getPointer() as FeaturePointer;
    let tower = state.getFeature(ptr) as Tower;
    tower = tower.addPiece(token);
    state = state.putFeature(ptr, tower);
    // a piece that captures (regular / black): what the tower reaches now, for the history
    let reach = token === TowerCapability.TowerToken.WHITE_TOWER_PIECE ? null : TowerCapturePhase.reachOf(state, ptr, token);
    if (reach !== null) {
      // …and the meeples that stand in it now (the history draws them as they stood)
      const range = reach.range;
      const meeples: { meeple: Meeple; at: FeaturePointer }[] = [];
      for (const t of state.getDeployedMeeples()) {
        if (range.some((p) => p.equals(t._2.getPosition()))) meeples.push({ meeple: t._1, at: t._2 });
      }
      reach = { ...reach, meeples };
    }
    state = state.appendEvent(
      new TokenPlacedEvent(PlayEventMeta.createWithActivePlayer(state), token, ptr, null, null, reach),
    );
    state = this.clearActions(state);
    if (token === TowerCapability.TowerToken.WHITE_TOWER_PIECE) {
      return this.next(state);
    }
    return this.next(state, this.towerCapturePhase);
  }

  /** Olomouc Curd Cheese put into an EMPTY city instead of a meeple: it waits there for the next
   *  follower. (An occupied city takes the cheese through its follower's return —
   *  handleCurdCheeseReturn.) The supply count was already lowered by handlePlaceToken. */
  private handlePlaceCurdCheese(
    state: GameState,
    msg: PlaceTokenMessage,
    token: CurdCheeseCapability.CurdCheeseToken,
  ): StepResult {
    const fp = msg.getPointer() as FeaturePointer;
    const action = state
      .getPlayerActions()!
      .getActions()
      .find((a) => a instanceof CurdCheeseAction)
      .getOrNull() as CurdCheeseAction | null;
    if (action === null || action.getOptions().find((o) => fp.equals(o)).isEmpty()) {
      throw new Error("Invalid Curd Cheese placement " + fp.toString());
    }
    state = state.addFlag(Flag.CURD_CHEESE_USED);
    state = state.appendEvent(new TokenPlacedEvent(PlayEventMeta.createWithActivePlayer(state), token, fp));
    state = state.mapCapabilityModel<CurdCheeseModel>(CurdCheeseCapability as never, (m) => m.add(fp));
    state = this.clearActions(state);
    return this.next(state);
  }

  handleMoveNeutralFigure(state: GameState, msg: MoveNeutralFigureMessage): StepResult {
    const ptr = msg.getTo();
    const fig = state.getNeutralFigures().getById(msg.getFigureId()!);
    // the figure and its target must be what was offered
    const offered = (a: { getFigureId(): string; getOptions(): Iterable<unknown> }): boolean =>
      a.getFigureId() === msg.getFigureId() && this.hasOption(a, ptr);
    const isOffered = (cls: abstract new (...args: any[]) => { getFigureId(): string; getOptions(): Iterable<unknown> }): boolean =>
      state.getPlayerActions()!.getActions().find((a) => a instanceof cls && offered(a as never)).isDefined();
    if (fig instanceof Fairy || fig instanceof BlackFairy) {
      if (!isOffered(FairyNextToAction) && !isOffered(FairyOnTileAction)) throw new Error("Move is not offered (fairy)");
    } else if (fig instanceof Donkey) {
      if (!isOffered(DonkeyAction)) throw new Error("Move is not offered (donkey)");
    }
    if (fig instanceof Fairy || fig instanceof BlackFairy) {
      state = new MoveNeutralFigure(
        fig as unknown as NeutralFigure<BoardPointer>,
        ptr,
        state.getActivePlayer(),
      ).apply(state);
      state = this.clearActions(state);
      return this.next(state);
    }
    if (fig instanceof Donkey) {
      state = new MoveNeutralFigure(
        fig as unknown as NeutralFigure<BoardPointer>,
        ptr,
        state.getActivePlayer(),
      ).apply(state);
      state = this.clearActions(state);
      return this.next(state);
    }
    // Only the fairies and the donkey move in this phase (the Count, dragon, mage and
    // witch have their own phases): any other figure is a move that was never offered.
    throw new Error("Illegal neutral figure move");
  }

  handleReturnMeeple(state: GameState, msg: ReturnMeepleMessage): StepResult {
    const ptr = msg.getPointer()!;
    const meeple = state
      .getDeployedMeeples()
      .find((m) => ptr.match(m._1))
      .map((t) => t._1)
      .getOrNull();
    if (meeple === null) throw new Error("Pointer doesn't match any meeple");
    const source = msg.getReturnMeepleSource()!;
    const actionsPlayer = state.getPlayerActions()!.getPlayer();

    let assignAbbotScore: { getStructurePoints(s: GameState, completed: boolean): PointsExpression } | null = null;

    if (source === ReturnMeepleSource.CURD_CHEESE) {
      return this.handleCurdCheeseReturn(state, ptr, meeple);
    }

    switch (source) {
      case ReturnMeepleSource.PRINCESS:
      case ReturnMeepleSource.ROBBERS_SON: {
        const action = state
          .getPlayerActions()!
          .getActions()
          .find(
            (a) =>
              a instanceof ReturnMeepleAction &&
              (a as ReturnMeepleAction).getReturnMeepleSource() === source,
          )
          .getOrNull() as ReturnMeepleAction | null;
        if (action === null) throw new Error("Return meeple is not allowed");
        if ((action.getOptions() as Set<MeeplePointer>).contains(ptr)) {
          state = state.addFlag(Flag.NO_PHANTOM);
        } else {
          throw new Error("Pointer doesn't match return action");
        }
        break;
      }
      case ReturnMeepleSource.FESTIVAL: {
        if (!state.getLastPlaced()!.getTile().hasModifier(FestivalCapability.FESTIVAL)) {
          throw new Error("Festival return is not allowed");
        }
        // only a meeple the festival offered (the player's own)
        this.offeredAction(state, ReturnMeepleAction, (a) => a.getReturnMeepleSource() === source && this.hasOption(a, ptr));
        break;
      }
      case ReturnMeepleSource.ABBOT_RETURN: {
        this.offeredAction(state, ReturnMeepleAction, (a) => a.getReturnMeepleSource() === source && this.hasOption(a, ptr));
        if (!meeple.getPlayer().equals(actionsPlayer) || !(meeple instanceof Abbot)) {
          throw new Error("Not abbot owner");
        }
        assignAbbotScore = state.getFeature(ptr.asFeaturePointer()) as unknown as {
          getStructurePoints(s: GameState, completed: boolean): PointsExpression;
        };
        break;
      }
      case ReturnMeepleSource.TRAP: {
        if (!meeple.getPlayer().equals(actionsPlayer)) {
          throw new Error("Not owner");
        }
        // only when a trap offered it, and only a meeple it offered
        this.offeredAction(state, ReturnMeepleAction, (a) => a.getReturnMeepleSource() === source && this.hasOption(a, ptr));
        break;
      }
      default:
        throw new Error("Return meeple is not allowed");
    }

    state = new UndeployMeeple(meeple, true, source).apply(state);
    state = this.clearActions(state);

    if (assignAbbotScore !== null) {
      // counted as an unfinished monastery / garden is, but named for what it is: an Abbot's
      // score (`monastery.abbot`, `shrine.abbot`, `garden.abbot`), not an incomplete feature
      const counted = assignAbbotScore.getStructurePoints(state, false);
      const points = new PointsExpression(counted.getName().replace(/\.incomplete$/, "") + ".abbot", counted.getItems());
      // as a regular score of the garden / monastery does (ScoreFeature): the tiles that were
      // counted and the Abbot that earned them, so the history shows both after the Abbot left
      const fp = ptr.asFeaturePointer();
      const source = isInstanceOfRangeFeature(assignAbbotScore)
        ? new ScorePositionsFeaturePointer(
            fp,
            HashSet.ofAll(assignAbbotScore.getRangeTilesWithFeature(state).map((t) => t.getPosition())),
          )
        : fp;
      const rp = new ReceivedPoints(
        points,
        meeple.getPlayer(),
        source,
        List.of(new Tuple2(meeple as Abbot, fp)),
      );
      state = new AddPoints(rp, false).apply(state);
    }
    return this.next(state);
  }

  /** The follower chosen to leave with a Curd Cheese — two cases, told apart by the city:
   *   - a city with a WAITING cheese (joined to followers by the placed tile): that cheese goes with
   *     the follower, then the turn's actions are offered as usual (or the next joined cheese);
   *   - otherwise the player is putting their own cheese into an occupied city (like Princess, the
   *     choice of the follower IS the placement): the cheese leaves their supply, goes to the
   *     follower's owner (back to the player for their own follower), and the action phase is over
   *     (a Phantom may still follow). */
  private handleCurdCheeseReturn(state: GameState, ptr: MeeplePointer, meeple: Meeple): StepResult {
    const action = state
      .getPlayerActions()!
      .getActions()
      .find(
        (a) =>
          a instanceof ReturnMeepleAction &&
          (a as ReturnMeepleAction).getReturnMeepleSource() === ReturnMeepleSource.CURD_CHEESE,
      )
      .getOrNull() as ReturnMeepleAction | null;
    if (action === null || !(action.getOptions() as Set<MeeplePointer>).contains(ptr)) {
      throw new Error("Pointer doesn't match Curd Cheese return action");
    }
    const fp = ptr.asFeaturePointer();
    const city = state.getFeature(fp) as City;
    const waiting = CurdCheeseCapability.cheesesIn(state, city)[0] ?? null;
    if (waiting !== null) {
      state = CurdCheeseCapability.driveOut(state, meeple, waiting);
      state = this.clearActions(state);
      return this.enter(state);
    }
    const player = state.getActivePlayer()!;
    const token = CurdCheeseCapability.CurdCheeseToken.CURD_CHEESE;
    state = state.mapPlayers((ps) => ps.addTokenCount(player.getIndex(), token, -1));
    state = state.addFlag(Flag.CURD_CHEESE_USED);
    state = state.appendEvent(new TokenPlacedEvent(PlayEventMeta.createWithActivePlayer(state), token, fp));
    state = CurdCheeseCapability.driveOut(state, meeple, null);
    state = this.clearActions(state);
    return this.next(state);
  }

  handleScoreAcrobats(state: GameState, msg: ScoreAcrobatsMessage): StepResult {
    const fp = msg.getPointer()!;
    const valid = state
      .getPlayerActions()!
      .getActions()
      .find((a) => a instanceof ScoreAcrobatsAction && (a as ScoreAcrobatsAction).getOptions().contains(fp))
      .getOrNull();
    if (valid === null) throw new Error("Invalid SCORE_ACROBATS");
    const acrobatsCap = state.getCapabilities().get(ACROBATS_CLS) as AcrobatsCapability;
    state = acrobatsCap.scoreAcrobats(state, state.getFeature(fp) as Acrobats, true);
    state = this.clearActions(state);
    return this.next(state);
  }

  /** Passing the main action also declines a phantom that was on offer: record it via
   *  NO_PHANTOM so PhantomPhase doesn't re-offer it. Only set the flag when a Phantom deploy
   *  was actually among the offered actions — otherwise the phantom must not be blocked.
   *  (NO_PHANTOM is otherwise reserved for Princess / Robber's Son returns.) */
  override handlePass(state: GameState, msg: PassMessage): StepResult {
    if (!state.getPlayerActions()!.isPassAllowed()) {
      throw new Error("Pass is not allowed");
    }
    const phantomOffered = state
      .getPlayerActions()!
      .getActions()
      .find(
        (a) =>
          a instanceof MeepleAction &&
          (a as MeepleAction).getMeepleType() === (Phantom as unknown as ClassToken<Meeple>),
      )
      .isDefined();
    state = this.clearActions(state);
    if (phantomOffered) {
      state = state.addFlag(Flag.NO_PHANTOM);
    }
    return this.next(state);
  }

  protected override messageHandlers(): Map<Function, PhaseHandler> {
    const m = super.messageHandlers();
    m.set(PlaceTokenMessage, this.handlePlaceToken);
    m.set(MoveNeutralFigureMessage, this.handleMoveNeutralFigure);
    m.set(ScoreAcrobatsMessage, this.handleScoreAcrobats);
    m.set(ReturnMeepleMessage, this.handleReturnMeeple);
    return m;
  }
}
