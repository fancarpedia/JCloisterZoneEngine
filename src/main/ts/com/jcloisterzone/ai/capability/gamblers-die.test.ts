// Gamblers' Luck: Medium and Hard judge every move by the same die, the one closest to the average
// (round 33); Easy leaves the die to the random of the search.
import { describe, expect, it } from "vitest";
import { DiceSixRollEvent } from "../../event/DiceSixRollEvent.js";
import type { GameState } from "../../game/state/GameState.js";
import { GamblersLuckCapability } from "../../game/capability/GamblersLuckCapability.js";
import { playAiGame } from "./ai-game.test-helper.js";
import { AiCapabilities } from "./index.js";

describe("the die the search rolls", () => {
  it("is a 1 after a tile with a shield, and none after another tile", { timeout: 60_000 }, async () => {
    const states: GameState[] = [];
    await playAiGame("gamblers", ["easy", "easy"], 3, { maxMoves: 120, onState: (s) => void states.push(s) });
    const medium = AiCapabilities.assemble(states[0]!, "medium");
    const easy = AiCapabilities.assemble(states[0]!, "easy");
    const capability = states[0]!.getCapabilities().get(GamblersLuckCapability as never) as unknown as GamblersLuckCapability;
    let shields = 0;
    for (const state of states) {
      expect(easy.turnEndRandom(state)).toBeNull();
      const random = medium.turnEndRandom(state);
      if (state.getLastPlaced() === null || !capability.hasPlacedTileGamblersLuckShields(state)) {
        expect(random).toBeNull();
        continue;
      }
      expect(Math.trunc(random! * 6) + 1).toBe(1);
      shields += 1;
    }
    expect(shields).toBeGreaterThan(0);
    // the game did roll dice
    expect(states.some((s) => s.getEvents().exists((e) => e instanceof DiceSixRollEvent))).toBe(true);
  });
});
