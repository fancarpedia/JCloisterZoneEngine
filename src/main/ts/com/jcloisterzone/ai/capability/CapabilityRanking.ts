import type { GameState } from "../../game/state/GameState.js";
import type { Player } from "../../Player.js";
import type { GameStateRanking } from "../GameStateRanking.js";
import { type AiAssembly, type AiLevel } from "./AiCapabilities.js";
import { AiContext } from "./AiContext.js";
import { AiCapabilities } from "./index.js";

/**
 * The ranking of a position from `me`'s side at an AI level: the sum of the rating terms of the
 * AiCapabilities of the game, each at the level it is played at. The capabilities are picked
 * with the first position rated (a ranking serves one game).
 */
export class CapabilityRanking implements GameStateRanking {
  protected readonly me: Player;
  readonly level: AiLevel;
  private assembly: AiAssembly | null = null;

  constructor(me: Player, level: AiLevel) {
    this.me = me;
    this.level = level;
  }

  getAssembly(state: GameState): AiAssembly {
    if (this.assembly === null) this.assembly = AiCapabilities.assemble(state, this.level);
    return this.assembly;
  }

  apply(state: GameState): number {
    const assembly = this.getAssembly(state);
    const ctx = new AiContext(state, this.me, assembly);
    assembly.prepare(ctx);
    let ranking = 0.0;
    for (const term of assembly.terms) ranking += term.rate(ctx);
    return ranking;
  }
}
