import { HashSet } from "../../../../io/vavr/Set.js";
import type { Position } from "../../board/Position.js";
import type { BoardPointer } from "../../board/pointer/BoardPointer.js";
import { PlayEventMeta } from "../../event/PlayEvent.js";
import { TokenPlacedEvent } from "../../event/TokenPlacedEvent.js";
import { RoyalPrivilegeAction } from "../../action/RoyalPrivilegeAction.js";
import type { PlayerAction } from "../../action/PlayerAction.js";
import type { PlaceTokenMessage } from "../../io/message/PlaceTokenMessage.js";
import { PlaceTokenMessage as PlaceTokenMessageClass } from "../../io/message/PlaceTokenMessage.js";
import type { RandomGenerator } from "../../random/RandomGenerator.js";
import { RoyalPrivilegesCapability, type RoyalPrivilegesModel } from "../capability/RoyalPrivilegesCapability.js";
import { ActionsState } from "../state/ActionsState.js";
import type { GameState } from "../state/GameState.js";
import { Phase, type PhaseHandler } from "./Phase.js";
import type { StepResult } from "./StepResult.js";

const CLS = RoyalPrivilegesCapability as never;

/**
 * Royal Privileges, the last step of every turn part (after the Courier): each player whose score
 * marker stopped on or crossed a non-empty pile since the turn part began lays that pile's top token
 * on the board — in turn order from the turn player. The queue is fixed when the phase is first
 * entered, so the placement points never trigger another placement.
 */
export class RoyalPrivilegePlacementPhase extends Phase {
  static readonly simpleName = "RoyalPrivilegePlacementPhase";

  constructor(random: RandomGenerator, defaultNext: Phase | null) {
    super(random, defaultNext);
  }

  enter(state: GameState): StepResult {
    let model = state.getCapabilityModel<RoyalPrivilegesModel>(CLS);
    if (model.queue === null) {
      const now = RoyalPrivilegesCapability.scores(state);
      const n = now.length;
      const first = state.getTurnPlayer()!.getIndex();
      const queue: Array<{ player: number; from: number; to: number }> = [];
      for (let k = 0; k < n; k++) {
        const i = (first + k) % n;
        const from = model.turnStart[i] ?? 0;
        if (now[i] > from) queue.push({ player: i, from, to: now[i] });
      }
      model = { ...model, queue };
      state = state.setCapabilityModel<RoyalPrivilegesModel>(CLS, model);
    }
    while (model.queue!.length > 0) {
      const item = model.queue![0];
      const pile = RoyalPrivilegesCapability.crossedPile(item.from, item.to, model.piles);
      const options = pile === null ? [] : RoyalPrivilegesCapability.placementOptions(state);
      if (pile === null || options.length === 0) {
        // nothing to take, or nowhere to lay it: the token stays on the scoring board
        model = { ...model, queue: model.queue!.slice(1) };
        state = state.setCapabilityModel<RoyalPrivilegesModel>(CLS, model);
        continue;
      }
      const action = new RoyalPrivilegeAction(HashSet.ofAll(options), pile);
      const player = state.getPlayers().getPlayer(item.player);
      return this.promote(
        state.setPlayerActions(new ActionsState(player, action as unknown as PlayerAction<unknown>, false)),
      );
    }
    return this.next(state);
  }

  handlePlaceToken(state: GameState, msg: PlaceTokenMessage): StepResult {
    if (msg.getToken() !== RoyalPrivilegesCapability.RoyalPrivilegeToken.ROYAL_PRIVILEGE) {
      throw new Error("Illegal royal privilege token");
    }
    const actions = state.getPlayerActions();
    const action = actions?.getActions().find((a) => a instanceof RoyalPrivilegeAction).getOrNull() as
      | RoyalPrivilegeAction
      | null;
    const pos = msg.getPointer() as Position;
    if (action === null || !action.getOptions().contains(pos)) {
      throw new Error("Invalid royal privilege placement " + String(pos));
    }
    const player = actions!.getPlayer();
    // the score move that earned it (the queue's head), for the history's scoring board (TS-only)
    const item = state.getCapabilityModel<RoyalPrivilegesModel>(CLS).queue![0];
    const scoreTrack = {
      from: item.from,
      to: item.to,
      pile: RoyalPrivilegesCapability.PILE_PLACES[action.getPile()]!,
    };
    state = this.clearActions(state);
    state = state.mapCapabilityModel<RoyalPrivilegesModel>(CLS, (m) => ({ ...m, queue: m.queue!.slice(1) }));
    // the history shows the laid token with the score move that earned it (before the points it
    // brings, which place() appends)
    state = state.appendEvent(
      new TokenPlacedEvent(
        PlayEventMeta.createWithPlayer(player),
        RoyalPrivilegesCapability.RoyalPrivilegeToken.ROYAL_PRIVILEGE,
        pos as unknown as BoardPointer,
        null,
        scoreTrack,
      ),
    );
    state = RoyalPrivilegesCapability.place(state, player, action.getPile(), pos);
    return this.enter(state);
  }

  protected override messageHandlers(): Map<Function, PhaseHandler> {
    const m = super.messageHandlers();
    m.set(PlaceTokenMessageClass, this.handlePlaceToken);
    return m;
  }
}
