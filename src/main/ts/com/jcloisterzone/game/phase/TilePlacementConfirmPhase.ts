import type { ClassToken } from "../../../../lang/Class.js";
import { TilePlacementConfirmAction } from "../../action/TilePlacementConfirmAction.js";
import type { TilePlacementConfirmMessage } from "../../io/message/TilePlacementConfirmMessage.js";
import { TilePlacementConfirmMessage as TilePlacementConfirmMessageClass } from "../../io/message/TilePlacementConfirmMessage.js";
import type { RandomGenerator } from "../../random/RandomGenerator.js";
import { MeteoriteCapability } from "../capability/MeteoriteCapability.js";
import { RoyalPrivilegesCapability } from "../capability/RoyalPrivilegesCapability.js";
import { ActionsState } from "../state/ActionsState.js";
import { Flag } from "../state/Flag.js";
import type { GameState } from "../state/GameState.js";
import { Phase, type PhaseHandler } from "./Phase.js";
import type { StepResult } from "./StepResult.js";

const METEORITE_CLS = MeteoriteCapability as unknown as ClassToken<MeteoriteCapability>;

/** After placing a tile, asks the turn player to confirm it (Meteorites, Royal Privileges). For a
 *  crater tile the confirm rolls the meteorite-impact die; for a tile laid on a royal privilege
 *  token it reveals the token (kind + rotation from the confirm's fresh random) and scores it.
 *  Other tiles skip straight through. */
export class TilePlacementConfirmPhase extends Phase {
  static readonly simpleName = "TilePlacementConfirmPhase";

  constructor(random: RandomGenerator, defaultNext: Phase | null) {
    super(random, defaultNext);
  }

  enter(state: GameState): StepResult {
    const placed = state.getLastPlaced()!;
    const crater = placed.getTile().hasModifier(MeteoriteCapability.CRATER);
    const privilege = RoyalPrivilegesCapability.boardTokenAt(state, placed.getPosition()) !== null;
    if (!crater && !privilege) {
      return this.next(state);
    }
    return this.promote(
      state.setPlayerActions(new ActionsState(state.getTurnPlayer()!, new TilePlacementConfirmAction(privilege), false)),
    );
  }

  handleTilePlacementConfirm(state: GameState, msg: TilePlacementConfirmMessage): StepResult {
    // the privilege token is evaluated first ("the game is paused, the token evaluated first"),
    // turned the way the player chose (the choice is the confirmation)
    if (RoyalPrivilegesCapability.boardTokenAt(state, state.getLastPlaced()!.getPosition()) !== null) {
      const rotation = msg.getRotation();
      if (rotation !== null && !(Number.isInteger(rotation) && rotation >= 0 && rotation <= 3)) {
        throw new Error("Invalid royal privilege rotation " + String(rotation));
      }
      state = RoyalPrivilegesCapability.reveal(state, this.getRandom(), rotation);
    }
    if (state.hasCapability(METEORITE_CLS)) {
      state = (state.getCapabilities().get(METEORITE_CLS) as MeteoriteCapability).confirmedTilePlacement(state);
    }
    // Confirming commits to the tile as it lies — the meteorite die is rolled against this exact
    // placement — so it may no longer be turned.
    state = state.addFlag(Flag.TILE_ROTATION_DISALLOWED);
    state = this.clearActions(state);
    return this.next(state);
  }

  protected override messageHandlers(): Map<Function, PhaseHandler> {
    const m = super.messageHandlers();
    m.set(TilePlacementConfirmMessageClass, this.handleTilePlacementConfirm);
    return m;
  }
}
