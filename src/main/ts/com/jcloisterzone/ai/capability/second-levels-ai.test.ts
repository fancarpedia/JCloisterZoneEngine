// The second levels added for Medium and Hard where an expansion pays by something the first
// level does not see before it is scored: the shrine's challenge, vineyards (with gardens and
// the abbot), the abbey's holes, the hill's tie-break, the abbot of a special monastery,
// watchtowers and churches; the gold still lying on the board; the big follower kept for a fight;
// the King and the Robber that a bigger open city or road can still take.
import { describe, it, expect } from "vitest";
import { playAiGame } from "./ai-game.test-helper.js";
import { AiCapabilities } from "./index.js";
import { AiTuning } from "./AiTuning.js";

const SECOND = ["abbey", "big-follower", "church", "gold", "hill", "king", "monastery", "robber", "shrine", "vineyard", "watchtower"];

describe("second levels for what is paid only when scored", () => {
  const opts = { timeout: 600_000 };

  it("are played by Medium and Hard, not by Easy", () => {
    const m = Object.fromEntries(AiCapabilities.manifest().capabilities.map((c) => [c.id, c]));
    for (const id of SECOND) {
      expect(m[id]!.levels, id).toEqual([1, 2]);
      expect(m[id]!.players, id).toEqual({ easy: 1, medium: 2, hard: 2 });
    }
  });

  it("a level can be tried against the one below it (experiment only)", () => {
    const shrine = AiCapabilities.all().find((c) => c.id === "shrine")!;
    expect(AiCapabilities.resolve(shrine, "medium").level).toBe(2);
    AiTuning.tune["level:shrine"] = 1;
    try {
      expect(AiCapabilities.resolve(shrine, "medium").level).toBe(1);
    } finally {
      delete AiTuning.tune["level:shrine"];
    }
    expect(AiCapabilities.resolve(shrine, "medium").level).toBe(2);
  });

  const abbots = (moves: Array<{ type: string; payload: Record<string, unknown> }>) =>
    moves.filter((m) => JSON.stringify(m.payload).includes("AS_ABBOT")).length;

  it("special monasteries: Medium takes the abbot's place, Easy does not see what it pays", opts, async () => {
    const medium = await playAiGame("monasteries", ["medium", "medium"], 2, { lookahead: false });
    expect(medium.over).toBe(true);
    expect(abbots(medium.moves)).toBeGreaterThan(0);
    const easy = await playAiGame("monasteries", ["easy", "easy"], 2);
    expect(abbots(easy.moves)).toBe(0);
  });

  for (const config of ["cult", "abbotvine", "am", "hs", "watchtower", "church", "gold", "inns", "kr"]) {
    it(`${config}: Medium plays the game to the end by its judgement`, opts, async () => {
      const game = await playAiGame(config, ["medium", "medium"], 4, { lookahead: false });
      expect(game.over).toBe(true);
    });
  }

  it("the Cult: Hard plays its first moves", opts, async () => {
    const game = await playAiGame("cult", ["hard", "easy"], 5, { maxMoves: 16 });
    expect(game.moves.length).toBeGreaterThan(0);
  });
});
