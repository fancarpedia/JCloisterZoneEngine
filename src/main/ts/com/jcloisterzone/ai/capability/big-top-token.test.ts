// Under the Big Top: Medium and Hard judge every move by the same animal token, the unused one
// closest to the average (round 29); Easy leaves the token to the random of the search.
import { describe, expect, it } from "vitest";
import type { GameState } from "../../game/state/GameState.js";
import { BigTopCapability } from "../../game/capability/BigTopCapability.js";
import { playAiGame } from "./ai-game.test-helper.js";
import { AiCapabilities } from "./index.js";

describe("the animal token the search turns over", () => {
  it("is the unused token closest to the average", { timeout: 60_000 }, async () => {
    const states: GameState[] = [];
    await playAiGame("bigtop", ["easy", "easy"], 3, { maxMoves: 80, onState: (s) => void states.push(s) });
    const medium = AiCapabilities.assemble(states[0]!, "medium");
    const easy = AiCapabilities.assemble(states[0]!, "easy");
    let checked = 0;
    for (const state of states) {
      expect(easy.turnEndRandom(state)).toBeNull();
      const random = medium.turnEndRandom(state);
      if (state.getNeutralFigures().getBigTopDeployment() === null) {
        expect(random).toBeNull();
        continue;
      }
      const tokens = state.getCapabilities().get(BigTopCapability as never) as unknown as BigTopCapability;
      const points = tokens.getUnusedTokens(state).map((t) => t.points);
      const average = points.reduce((a, b) => a + b, 0) / points.length;
      const drawn = points[Math.trunc(random! * points.length)]!;
      const distance = (p: number) => Math.abs(p - average);
      expect(distance(drawn)).toBe(Math.min(...points.map(distance)));
      checked += 1;
    }
    expect(checked).toBeGreaterThan(0);
  });
});
