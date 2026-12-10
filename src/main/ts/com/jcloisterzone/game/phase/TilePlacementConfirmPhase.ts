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

/** After placing a tile, asks the turn player to confirm it (Meteorites): for a crater tile the
 *  confirm rolls the meteorite-impact die. Other tiles skip straight through. (A tile laid on a
 *  Royal Privilege token is confirmed BEFORE it is placed - the token is revealed first; see
 *  Phase.dispatchMessage.) */
export class TilePlacementConfirmPhase extends Phase {
  static readonly simpleName = "TilePlacementConfirmPhase";

  constructor(random: RandomGenerator, defaultNext: Phase | null) {
    super(random, defaultNext);
  }

  enter(state: GameState): StepResult {
    const placed = state.getLastPlaced()!;
    if (!placed.getTile().hasModifier(MeteoriteCapability.CRATER)) {
      return this.next(state);
    }
    // Only a crater laid on a Royal Privilege token skips the confirmation: choosing the token's
    // rotation confirmed it (the reveal cannot be undone), so the impact die is rolled at once.
    // Every other crater is confirmed as usual.
    if (RoyalPrivilegesCapability.revealedAt(state, placed.getPosition())) {
      return this.next(this.confirm(state));
    }
    return this.promote(
      state.setPlayerActions(new ActionsState(state.getTurnPlayer()!, new TilePlacementConfirmAction(), false)),
    );
  }

  handleTilePlacementConfirm(state: GameState, _msg: TilePlacementConfirmMessage): StepResult {
    state = this.confirm(state);
    // Confirming commits to the tile as it lies — the meteorite die is rolled against this exact
    // placement — so it may no longer be turned.
    state = state.addFlag(Flag.TILE_ROTATION_DISALLOWED);
    state = this.clearActions(state);
    return this.next(state);
  }

  /** Roll the meteorite-impact die for the crater tile just placed. */
  private confirm(state: GameState): GameState {
    if (state.hasCapability(METEORITE_CLS)) {
      state = (state.getCapabilities().get(METEORITE_CLS) as MeteoriteCapability).confirmedTilePlacement(state);
    }
    return state;
  }

  protected override messageHandlers(): Map<Function, PhaseHandler> {
    const m = super.messageHandlers();
    m.set(TilePlacementConfirmMessageClass, this.handleTilePlacementConfirm);
    return m;
  }
}
