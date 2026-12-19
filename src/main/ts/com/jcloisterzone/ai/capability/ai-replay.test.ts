// The AI plays as recorded: whole AI self-play games on fixed seeds, recorded before the AI was
// reworked into AiCapabilities (engine-tests/ai/, scripts/ai-record.mjs), are replayed here. Every
// move must be the same and every position must be ranked with the very same number - the
// capabilities sum their ratings in the order the old rankings did, so not even rounding differs.
//
// The recordings are of the judgement alone, without a look-ahead (the "medium" of then was the
// plain turn search with the ratings that are the medium player's levels now), so they are
// replayed with `lookahead: false`.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it, expect } from "vitest";
import { Player } from "../../Player.js";
import type { AiLevel } from "../AiLevel.js";
import { playAiGame } from "./ai-game.test-helper.js";
import { CapabilityRanking } from "./CapabilityRanking.js";

const DIR = join(process.cwd(), "engine-tests", "ai");

interface Recording {
  level: AiLevel;
  config: string;
  players: number;
  seed: number;
  score: number[];
  moves: unknown[];
  rankings: number[][];
}

async function replay(rec: Recording): Promise<{ score: number[]; moves: unknown[]; rankings: number[][] }> {
  const seats = Array.from({ length: rec.players }, (_, i) => i);
  const judges = seats.map((i) => new CapabilityRanking(new Player(i), rec.level));
  const rankings: number[][] = [];
  const game = await playAiGame(rec.config, seats.map(() => rec.level), rec.seed, {
    lookahead: false,
    onState: (state) => rankings.push(judges.map((j) => j.apply(state))),
  });
  return { score: game.score, moves: game.moves, rankings };
}

describe("the AI plays as recorded", () => {
  const files = readdirSync(DIR).filter((f) => f.endsWith(".json"));
  it("has recordings", () => {
    expect(files.length).toBeGreaterThan(0);
  });
  for (const file of files) {
    it(file, { timeout: 300_000 }, async () => {
      const rec = JSON.parse(readFileSync(join(DIR, file), "utf8")) as Recording;
      const now = await replay(rec);
      // JSON round trip: the recording was written the same way
      expect(JSON.parse(JSON.stringify(now.moves))).toEqual(rec.moves);
      expect(now.rankings).toEqual(rec.rankings);
      expect(now.score).toEqual(rec.score);
    });
  }
});
