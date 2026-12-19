// Whole games with the expansions whose moves the AI had to learn (AiPlayer.getPossibleActions
// and the select() of the actions): Exp. 3, 6, 8, 9 and 10, each with its AiCapabilities.
import { describe, it, expect } from "vitest";
import { playAiGame } from "./ai-game.test-helper.js";
import { AiCapabilities } from "./index.js";

const types = (moves: Array<{ type: string }>) => new Set(moves.map((m) => m.type));

describe("the AI can make the moves of every expansion it is being taught", () => {
  it("King & Robber: plays to the end", { timeout: 600_000 }, async () => {
    expect((await playAiGame("kr", ["easy", "easy"], 1)).over).toBe(true);
  });

  it("The Count of Carcassonne: plays to the end, enters the city and moves the Count", { timeout: 600_000 }, async () => {
    const game = await playAiGame("count", ["easy", "easy"], 2);
    expect(game.over).toBe(true);
    const quarter = game.moves.filter(
      (m) => m.type === "DEPLOY_MEEPLE" && String((m.payload.pointer as { location: string }).location).startsWith("QUARTER"),
    );
    expect(quarter.length).toBeGreaterThan(0);
    expect(types(game.moves)).toContain("MOVE_NEUTRAL_FIGURE");
  });

  it("Bridges, Castles & Bazaars: plays to the end, picks bazaar tiles and builds castles", { timeout: 600_000 }, async () => {
    const game = await playAiGame("bcb", ["easy", "easy"], 1);
    expect(game.over).toBe(true);
    expect(types(game.moves)).toContain("BAZAAR_BID"); // the pick of a tile is a bid of 0
    const bids = game.moves.filter((m) => m.type === "BAZAAR_BID").map((m) => m.payload.price);
    expect(bids.every((price) => price === 0), "the AI does not bid points").toBe(true);
    expect(game.moves.some((m) => m.type === "PLACE_TOKEN" && m.payload.token === "CASTLE")).toBe(true);
  });

  it("Hills & Sheep: plays to the end, places the shepherd and decides about the flock", { timeout: 600_000 }, async () => {
    const game = await playAiGame("hs", ["easy", "easy"], 1);
    expect(game.over).toBe(true);
    expect(types(game.moves)).toContain("SHEPHERD_CONFIRM");
    expect(types(game.moves)).toContain("FLOCK_EXPAND_OR_SCORE");
  });

  it("Under the Big Top: plays to the end", { timeout: 600_000 }, async () => {
    expect((await playAiGame("bigtop", ["easy", "easy"], 1)).over).toBe(true);
  });

  it("The Princess & the Dragon: plays its first hundred moves and moves the fairy and the dragon", { timeout: 600_000 }, async () => {
    const game = await playAiGame("pd", ["easy", "easy"], 1, { maxMoves: 100 });
    expect(game.moves.length).toBe(100);
    expect(types(game.moves)).toContain("MOVE_NEUTRAL_FIGURE");
  });
});

describe("the AI is offered for these expansions, every piece on its own", () => {
  const BASE = { "small-follower": 7, farmers: true };
  const ok = (elements: Record<string, unknown>, rules: Record<string, unknown> = {}) =>
    AiCapabilities.support({ ...BASE, ...elements }, rules);

  it("Exp. 6 the Count, with every way the Count moves", () => {
    for (const move of ["by-player", "clockwise", "follow-meeple"]) {
      expect(ok({ count: 1 }, { "count-move": move, "coc-final-scoring": "any-district" }).ok, move).toBe(true);
    }
  });

  it("Exp. 8 bridges, castles and the bazaar (with and without the auction)", () => {
    for (const elements of [{ bridge: 3 }, { castle: 3 }, { bazaar: true }, { bridge: 3, castle: 3, bazaar: true }]) {
      expect(ok(elements).ok, JSON.stringify(elements)).toBe(true);
    }
    expect(ok({ bazaar: true }, { "bazaar-no-auction": true }).ok).toBe(true);
  });

  it("Exp. 9 shepherd, hills and vineyards", () => {
    for (const elements of [{ shepherd: 1 }, { hill: true }, { vineyard: true }]) {
      expect(ok(elements).ok, JSON.stringify(elements)).toBe(true);
    }
    expect(ok({ hill: true }, { "hill-tiebreaker": "number-of-followers" }).ok).toBe(true);
  });

  it("Exp. 10 big top, acrobats and the ringmaster", () => {
    for (const elements of [{ "big-top": 1 }, { acrobats: true }, { ringmaster: 1 }]) {
      expect(ok(elements).ok, JSON.stringify(elements)).toBe(true);
    }
  });

  it("Exp. 3 dragon, fairy, princess and the magic portal, with their rules", () => {
    for (const elements of [{ dragon: 1 }, { fairy: 1 }, { princess: true }, { portal: true }]) {
      expect(ok(elements).ok, JSON.stringify(elements)).toBe(true);
    }
    expect(
      ok({ dragon: 1, fairy: 1, princess: true }, { "dragon-move": "after-scoring", "fairy-placement": "on-tile", "princess-action": "must" }).ok,
    ).toBe(true);
  });
});
