// The "Hard AI" (HardAiPlayer): the player above Medium. Its strength is measured with
// scripts/ai-match.mjs (see the class comment); here: it plays legal moves, it is assembled from
// the capabilities like every player, and the tile pack tells its look-ahead every kind of tile
// a draw can bring.
import { describe, it, expect } from "vitest";
import { RandomGenerator } from "../random/RandomGenerator.js";
import { AI_LEVELS } from "./AiLevel.js";
import { AiCapabilities } from "./capability/index.js";
import { playAiGame } from "./capability/ai-game.test-helper.js";

describe("the hard AI", () => {
  it("is the player above medium", () => {
    expect(AI_LEVELS).toEqual(["easy", "medium", "hard"]);
    expect(AiCapabilities.manifest().levels).toEqual(["easy", "medium", "hard"]);
  });

  it("plays every capability at the level the capability gives it: never below medium's", () => {
    for (const c of AiCapabilities.all()) {
      const played = AiCapabilities.resolve(c, "hard");
      expect(played.player, c.id).toBe("hard");
      expect(played.level, c.id).toBe(c.players.hard);
      expect(played.def, c.id).toBe(c.levels[c.players.hard]);
      expect(played.level, c.id).toBeGreaterThanOrEqual(AiCapabilities.resolve(c, "medium").level);
    }
  });

  it("basic game: plays its first moves against medium", { timeout: 600_000 }, async () => {
    const game = await playAiGame("basic", ["hard", "medium"], 1, { maxMoves: 16 });
    expect(game.moves.length).toBe(16);
  });

  it("a game with expansions (tower): plays its first moves", { timeout: 600_000 }, async () => {
    const game = await playAiGame("tower", ["hard", "easy"], 2, { maxMoves: 12 });
    expect(game.moves.length).toBe(12);
  });
});

describe("the kinds of tile a draw can bring", () => {
  it("each kind once, with its count, and a random that draws exactly it", async () => {
    const game = await playAiGame("basic", ["easy", "easy"], 1, { maxMoves: 8 });
    const pack = game.state.getTilePack()!;
    const kinds = pack.getDrawKinds();
    expect(new Set(kinds.map((k) => k.id)).size).toBe(kinds.length);
    expect(kinds.reduce((n, k) => n + k.count, 0)).toBe(pack.size());
    for (const kind of kinds) {
      const random = new RandomGenerator(0);
      random.setRandom(kind.random);
      expect(pack.drawTile(random)._1.getId()).toBe(kind.id);
    }
  });
});
