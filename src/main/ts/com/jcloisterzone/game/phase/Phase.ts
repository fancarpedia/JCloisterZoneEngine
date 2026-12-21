import type { RandomGenerator } from "../../random/RandomGenerator.js";
import { CommitMessage } from "../../io/message/CommitMessage.js";
import type { Message } from "../../io/message/Message.js";
import { PassMessage } from "../../io/message/PassMessage.js";
import { PayRansomMessage } from "../../io/message/PayRansomMessage.js";
import { PayRansom } from "../../reducers/PayRansom.js";
import { PlaceTileMessage } from "../../io/message/PlaceTileMessage.js";
import { PlacePreDrawnMessage } from "../../io/message/PlacePreDrawnMessage.js";
import { TilePlacementConfirmMessage } from "../../io/message/TilePlacementConfirmMessage.js";
import { legalRotations } from "../../engine/TileRotation.js";
import { RoyalPrivilegesCapability } from "../capability/RoyalPrivilegesCapability.js";
import { MessageNotHandledException } from "../MessageNotHandledException.js";
import { Flag } from "../state/Flag.js";
import type { GameState } from "../state/GameState.js";
import type { RewindActionContainer } from "./RewindActionContainer.js";
import { StepResult } from "./StepResult.js";

/** A phase message handler: (state, message) -> StepResult. Bound via call(this,...). */
export type PhaseHandler = (state: GameState, message: any) => StepResult;

/**
 * Base for game phases. Phases form a linked chain (defaultNext).
 *
 * Java dispatched messages to {@code @PhaseMessageHandler} methods via
 * reflection; here each phase declares an explicit handler registry in
 * {@link messageHandlers} (keyed by message constructor, exact-match). The
 * cross-phase {@code instanceof} check in handlePass is replaced by the
 */
export abstract class Phase {
  private readonly random: RandomGenerator;
  private defaultNext: Phase | null;
  private readonly rewindActionContainer: RewindActionContainer | null;

  constructor(
    random: RandomGenerator,
    defaultNext: Phase | null,
    rewindActionContainer: RewindActionContainer | null = null,
  ) {
    this.random = random;
    this.defaultNext = defaultNext;
    this.rewindActionContainer = rewindActionContainer;
  }

  getDefaultNext(): Phase | null {
    return this.defaultNext;
  }

  setDefaultNext(defaultNext: Phase | null): void {
    this.defaultNext = defaultNext;
  }

  next(state: GameState, phase?: Phase): StepResult {
    return new StepResult(state, phase !== undefined ? phase : this.defaultNext);
  }

  abstract enter(state: GameState): StepResult;

  protected promote(state: GameState): StepResult {
    return new StepResult(state.setPhase(this), null);
  }

  protected clearActions(state: GameState): GameState {
    return state.setPlayerActions(null);
  }

  getRandom(): RandomGenerator {
    return this.random;
  }

  toString(): string {
    return (this.constructor as { simpleName?: string }).simpleName ?? this.constructor.name;
  }

  // --- message dispatch (replaces reflection over @PhaseMessageHandler) ---

  /** Message-class -> handler. Subclasses extend super.messageHandlers(). */
  protected messageHandlers(): Map<Function, PhaseHandler> {
    return new Map<Function, PhaseHandler>([
      [PassMessage, this.handlePass],
      [PayRansomMessage, this.handlePayRansom],
    ]);
  }

  /** PAY_RANSOM is allowed in any phase: free a captured follower. When a Tower "random
   *  pay" happens after the wood action but before it has been confirmed (and before a
   *  post-wood follow-up has begun), the turn rewinds back to the Action / Phantom phase
   *  so the freed follower can be (re)deployed; otherwise the current action is re-offered. */
  handlePayRansom(state: GameState, msg: PayRansomMessage): StepResult {
    state = new PayRansom(msg.getMeepleId()).apply(state);

    if (this.rewindActionContainer !== null) {
      let target: Phase | null = null;
      if (state.hasFlag(Flag.WOOD_ACTION_CONFIRMED)) {
        // No Rewind
      } else if (state.hasFlag(Flag.POST_WOOD_ACTION_STARTED)) {
        // No Rewind
      } else if (state.hasFlag(Flag.PHANTOM_PHASE_DONE)) {
        // No Rewind
      } else if (state.hasFlag(Flag.ACTION_PHASE_DONE)) {
        target = this.rewindActionContainer.getPhantomPhase();
      } else {
        target = this.rewindActionContainer.getActionPhase();
      }
      state = this.clearActions(state);
      if (target !== null) return this.next(state, target);
    }
    return this.promote(state);
  }

  /** Applies a message to this phase (exact message-class match). */
  dispatchMessage(state: GameState, message: Message): StepResult {
    // Royal Privileges: a tile laid over a face-down token is not placed yet - the token is
    // revealed first. The placement is held back and the player asked for the token's rotation;
    // that confirmation reveals the token and then applies the held-back placement here, as if it
    // had just been sent (in whichever phase laid the tile: drawn, pre-drawn, from the supply, …).
    if (message instanceof TilePlacementConfirmMessage && RoyalPrivilegesCapability.getPending(state) !== null) {
      const revealed = RoyalPrivilegesCapability.revealPending(state, this.getRandom(), message.getRotation());
      state = revealed.state;
      message = revealed.message as Message;
    } else if (message instanceof PlaceTileMessage || message instanceof PlacePreDrawnMessage) {
      const pos = message.getPosition();
      const rot = message.getRotation();
      const tileId = message.getTileId();
      if (
        pos !== null &&
        rot !== null &&
        tileId !== null &&
        RoyalPrivilegesCapability.boardTokenAt(state, pos) !== null &&
        // only a legal placement waits for the reveal; an illegal one is refused by its handler
        legalRotations(state, tileId, pos).some((r) => r.ordinal() === rot.ordinal())
      ) {
        return this.promote(RoyalPrivilegesCapability.deferPlacement(state, pos, message));
      }
    }
    const handler = this.messageHandlers().get((message as object).constructor as Function);
    if (!handler) {
      throw new MessageNotHandledException(
        `MessageCommand ${(message as object).constructor.name} hasn't been handled by ${this} phase.`,
      );
    }
    let res = handler.call(this, state, message);
    const commited = message instanceof CommitMessage;
    if (res.getState().isCommited() !== commited) {
      res = new StepResult(res.getState().setCommited(commited), res.getNext());
    }
    return res;
  }

  /** The offered action of class `cls` (that also passes `pred`). A move that was never offered is
   *  refused: a handler that acts on a pointer, a figure or a value sent by a client asks here
   *  first, so a changed client cannot play what the game did not offer. */
  protected offeredAction<A extends object>(
    state: GameState,
    cls: abstract new (...args: any[]) => A,
    pred?: (action: A) => boolean,
  ): A {
    const actions = state.getPlayerActions();
    if (actions !== null) {
      for (const a of actions.getActions()) {
        if (a instanceof cls && (pred === undefined || pred(a as A))) return a as A;
      }
    }
    throw new Error(`Move is not offered (${(cls as { simpleName?: string }).simpleName ?? cls.name})`);
  }

  /** Whether `option` is among the action's options (the same object, or equal by `equals`). */
  protected hasOption(action: { getOptions(): Iterable<unknown> | null }, option: unknown): boolean {
    const options = action.getOptions();
    if (options === null || option === null || option === undefined) return false;
    for (const o of options) {
      if (o === option) return true;
      if (o !== null && typeof (o as { equals?: unknown }).equals === "function") {
        if ((o as { equals(x: unknown): boolean }).equals(option)) return true;
      }
    }
    return false;
  }

  handlePass(state: GameState, msg: PassMessage): StepResult {
    if (!state.getPlayerActions()!.isPassAllowed()) {
      throw new Error("Pass is not allowed");
    }
    state = this.clearActions(state);
    return this.next(state);
  }

}
