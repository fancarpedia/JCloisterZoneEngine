import { HashSet } from "../../../../io/vavr/Set.js";
import { Vector } from "../../../../io/vavr/SeqTypes.js";
import type { Seq } from "../../../../io/vavr/Seq.js";
import type { Arr } from "../../../../io/vavr/SeqTypes.js";
import { simpleName } from "../../../../lang/Class.js";
import { LaPorxadaAnswerAction } from "../../action/LaPorxadaAnswerAction.js";
import { LaPorxadaOptionAction } from "../../action/LaPorxadaOptionAction.js";
import { LaPorxadaSwapAction } from "../../action/LaPorxadaSwapAction.js";
import type { PlayerAction } from "../../action/PlayerAction.js";
import { ReturnMeepleAction } from "../../action/ReturnMeepleAction.js";
import { MeeplePointer } from "../../board/pointer/MeeplePointer.js";
import { LaPorxadaOptionEvent } from "../../event/LaPorxadaOptionEvent.js";
import { LaPorxadaSwapRefusedEvent } from "../../event/LaPorxadaSwapRefusedEvent.js";
import { PlacementCause } from "../../event/PlacementCause.js";
import { PlayEventMeta } from "../../event/PlayEvent.js";
import type { Follower } from "../../figure/Follower.js";
import type { Meeple } from "../../figure/Meeple.js";
import { LaPorxadaAnswerMessage } from "../../io/message/LaPorxadaAnswerMessage.js";
import { LaPorxadaOptionMessage } from "../../io/message/LaPorxadaOptionMessage.js";
import { LaPorxadaSwapMessage } from "../../io/message/LaPorxadaSwapMessage.js";
import type { PassMessage } from "../../io/message/PassMessage.js";
import { ReturnMeepleMessage } from "../../io/message/ReturnMeepleMessage.js";
import { DeployMeeple } from "../../reducers/DeployMeeple.js";
import { UndeployMeeple } from "../../reducers/UndeployMeeple.js";
import { ReturnMeepleSource } from "../ReturnMeepleSource.js";
import { LaPorxadaCapability, type LaPorxadaPendingSwap } from "../capability/LaPorxadaCapability.js";
import { ActionsState } from "../state/ActionsState.js";
import type { GameState } from "../state/GameState.js";
import { Phase, type PhaseHandler } from "./Phase.js";
import type { StepResult } from "./StepResult.js";

/**
 * La Porxada — right after the La Porxada tile is placed (before the meeple step) its player chooses
 * SWAP, BONUS or nothing (pass). SWAP: they pick a pair of followers (or pass); the other player
 * accepts (the followers change places) or refuses and removes one of their own followers on the
 * board from the game. See LaPorxadaCapability for the rules.
 */
export class LaPorxadaPhase extends Phase {
  static readonly simpleName = "LaPorxadaPhase";

  enter(state: GameState): StepResult {
    const city = LaPorxadaCapability.placedCity(state);
    const model = LaPorxadaCapability.model(state);
    // one tile, chosen once
    if (city === null || model.city !== null) return this.next(state);
    state = LaPorxadaCapability.setModel(state, { ...model, city });
    const player = state.getTurnPlayer()!;
    let actions: Vector<PlayerAction<unknown>> = Vector.empty();
    if (LaPorxadaCapability.swapOptions(state, player).length > 0) {
      actions = actions.append(new LaPorxadaOptionAction("SWAP") as unknown as PlayerAction<unknown>) as typeof actions;
    }
    actions = actions.append(new LaPorxadaOptionAction("BONUS") as unknown as PlayerAction<unknown>) as typeof actions;
    return this.promote(state.setPlayerActions(new ActionsState(player, actions, true)));
  }

  private currentAction(state: GameState): PlayerAction<unknown> | null {
    const actions = state.getPlayerActions();
    if (actions === null || actions.getActions().isEmpty()) return null;
    return actions.getActions().head();
  }

  private chosen(state: GameState, option: "SWAP" | "BONUS" | null): GameState {
    const model = LaPorxadaCapability.model(state);
    state = LaPorxadaCapability.setModel(state, { ...model, option });
    const player = state.getTurnPlayer()!;
    return state.appendEvent(
      new LaPorxadaOptionEvent(PlayEventMeta.createWithActivePlayer(state), player, option, model.city!.getPosition()),
    );
  }

  handleOption(state: GameState, msg: LaPorxadaOptionMessage): StepResult {
    const option = msg.getValue();
    const offered = state
      .getPlayerActions()!
      .getActions()
      .exists((a) => a instanceof LaPorxadaOptionAction && a.getOption() === option);
    if (!offered) throw new Error("IllegalState: La Porxada option " + option + " is not offered");
    state = this.chosen(state, option);
    if (option === "BONUS") return this.next(this.clearActions(state));
    const player = state.getTurnPlayer()!;
    const action = new LaPorxadaSwapAction(LaPorxadaCapability.swapOptions(state, player));
    return this.promote(state.setPlayerActions(new ActionsState(player, action as unknown as PlayerAction<unknown>, true)));
  }

  handleSwap(state: GameState, msg: LaPorxadaSwapMessage): StepResult {
    const action = this.currentAction(state);
    if (!(action instanceof LaPorxadaSwapAction)) throw new Error("IllegalState: no La Porxada swap offered");
    const pair = action.getPairs().find((p) => p.own.equals(msg.getOwn()) && p.other.equals(msg.getOther()));
    if (pair === undefined) throw new Error("IllegalState: this La Porxada swap is not allowed");
    const model = LaPorxadaCapability.model(state);
    state = LaPorxadaCapability.setModel(state, { ...model, pending: pair });
    const other = LaPorxadaCapability.meepleAt(state, pair.other)!.getPlayer();
    const answer = new LaPorxadaAnswerAction(pair);
    return this.promote(state.setPlayerActions(new ActionsState(other, answer as unknown as PlayerAction<unknown>, false)));
  }

  handleAnswer(state: GameState, msg: LaPorxadaAnswerMessage): StepResult {
    const model = LaPorxadaCapability.model(state);
    const pair = model.pending;
    if (pair === null || !(this.currentAction(state) instanceof LaPorxadaAnswerAction)) {
      throw new Error("IllegalState: no La Porxada swap to answer");
    }
    const own = LaPorxadaCapability.meepleAt(state, pair.own)!;
    const other = LaPorxadaCapability.meepleAt(state, pair.other)!;
    if (msg.isAccept()) {
      state = LaPorxadaCapability.setModel(state, { ...model, pending: null });
      state = this.swap(state, own, other, pair);
      return this.next(this.clearActions(state));
    }
    // refused: both followers as they stood, then the refusing player removes one of theirs
    state = state.appendEvent(
      new LaPorxadaSwapRefusedEvent(
        PlayEventMeta.createWithActivePlayer(state),
        own.getPlayer(),
        other.getPlayer(),
        { type: simpleName(own.constructor as never), from: pair.own.asFeaturePointer() },
        { type: simpleName(other.constructor as never), from: pair.other.asFeaturePointer() },
      ),
    );
    const options = LaPorxadaCapability.swappableFollowers(state, other.getPlayer());
    const remove = new ReturnMeepleAction(HashSet.ofAll(options), ReturnMeepleSource.LA_PORXADA);
    return this.promote(
      state.setPlayerActions(new ActionsState(other.getPlayer(), remove as unknown as PlayerAction<unknown>, false)),
    );
  }

  /** Both followers change places — two moves (the history shows them; whatever reacts to a follower
   *  entering a feature, e.g. a waiting Curd Cheese, sees them). A fairy stays where it stands and
   *  now belongs to the follower swapped in. */
  private swap(state: GameState, own: Meeple, other: Meeple, pair: LaPorxadaPendingSwap): GameState {
    const cause = PlacementCause.rule("la-porxada-swap");
    state = new DeployMeeple(own, pair.other.asFeaturePointer()).withCause(cause).apply(state);
    // (a waiting Curd Cheese may have driven the first one out — the second still moves)
    if (state.getDeployedMeeples().get(other).isDefined()) {
      state = new DeployMeeple(other, pair.own.asFeaturePointer()).withCause(cause).apply(state);
    }
    return this.rebindFairies(state, own.getId(), other.getId());
  }

  private rebindFairies(state: GameState, a: string, b: string): GameState {
    let nf = state.getNeutralFigures();
    const swapped = (ptr: unknown): MeeplePointer | null => {
      if (!(ptr instanceof MeeplePointer)) return null;
      const id = ptr.getMeepleId();
      if (id !== a && id !== b) return null;
      return new MeeplePointer(ptr.asFeaturePointer(), id === a ? b : a);
    };
    const fairy = swapped(nf.getFairyDeployment());
    if (fairy !== null) {
      const deployed = nf.getDeployedNeutralFigures();
      nf = nf.setDeployedNeutralFigures(deployed.put(nf.getFairy()!, fairy) as typeof deployed);
    }
    const blackFairy = swapped(nf.getBlackFairyDeployment());
    if (blackFairy !== null) {
      const deployed = nf.getDeployedNeutralFigures();
      nf = nf.setDeployedNeutralFigures(deployed.put(nf.getBlackFairy()!, blackFairy) as typeof deployed);
    }
    return nf === state.getNeutralFigures() ? state : state.setNeutralFigures(nf);
  }

  /** The refusing player's follower leaves the game for good: off the board, and out of their
   *  followers (it never returns to the supply). */
  handleReturnMeeple(state: GameState, msg: ReturnMeepleMessage): StepResult {
    if (msg.getReturnMeepleSource() !== ReturnMeepleSource.LA_PORXADA) {
      throw new Error("IllegalState: unexpected return meeple source");
    }
    const action = this.currentAction(state);
    if (!(action instanceof ReturnMeepleAction) || !action.getOptions().contains(msg.getPointer()!)) {
      throw new Error("IllegalState: this follower cannot be removed");
    }
    const meeple = LaPorxadaCapability.meepleAt(state, msg.getPointer()!)!;
    state = new UndeployMeeple(meeple, true, ReturnMeepleSource.LA_PORXADA).apply(state);
    const index = meeple.getPlayer().getIndex();
    const all = state.getPlayers().getFollowers();
    const mine = all.get(index);
    state = state.mapPlayers((ps) =>
      ps.setFollowers(all.update(index, mine.filter((f) => f.getId() !== meeple.getId()) as Seq<Follower>) as Arr<Seq<Follower>>),
    );
    const model = LaPorxadaCapability.model(state);
    state = LaPorxadaCapability.setModel(state, { ...model, pending: null });
    return this.next(this.clearActions(state));
  }

  override handlePass(state: GameState, _msg: PassMessage): StepResult {
    const action = this.currentAction(state);
    // choosing neither option
    if (action instanceof LaPorxadaOptionAction) {
      return this.next(this.clearActions(this.chosen(state, null)));
    }
    // SWAP chosen, but no swap asked for after all ("may")
    if (action instanceof LaPorxadaSwapAction) {
      return this.next(this.clearActions(state));
    }
    throw new Error("IllegalState: the La Porxada answer cannot be passed");
  }

  protected override messageHandlers(): Map<Function, PhaseHandler> {
    const m = super.messageHandlers();
    m.set(LaPorxadaOptionMessage, this.handleOption);
    m.set(LaPorxadaSwapMessage, this.handleSwap);
    m.set(LaPorxadaAnswerMessage, this.handleAnswer);
    m.set(ReturnMeepleMessage, this.handleReturnMeeple);
    return m;
  }
}
