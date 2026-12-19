// The small and the fan expansions: the AI can make every move the engine asks for (whole games,
// or their first moves where a game is long), and is offered for every piece on its own.
import { describe, it, expect } from "vitest";
import { playAiGame } from "./ai-game.test-helper.js";
import { AiCapabilities } from "./index.js";

const has = (moves: Array<{ type: string; payload: Record<string, unknown> }>, type: string, token?: string) =>
  moves.some((m) => m.type === type && (token === undefined || m.payload.token === token));

describe("the AI makes the moves of the small and the fan expansions", () => {
  const opts = { timeout: 600_000 };

  it("gold: plays to the end and puts the gold pieces", opts, async () => {
    const game = await playAiGame("gold", ["easy", "easy"], 3);
    expect(game.over).toBe(true);
    expect(has(game.moves, "PLACE_TOKEN", "GOLD")).toBe(true);
  });

  it("ferries: plays to the end and places ferries", opts, async () => {
    const game = await playAiGame("ferry", ["easy", "easy"], 3);
    expect(game.over).toBe(true);
    expect(has(game.moves, "PLACE_TOKEN", "FERRY")).toBe(true);
  });

  it("tunnel: plays to the end", opts, async () => {
    expect((await playAiGame("tunnel", ["easy", "easy"], 3)).over).toBe(true);
  });

  it("crop circles: plays to the end and decides between adding and taking back", opts, async () => {
    const game = await playAiGame("corn", ["easy", "easy"], 3);
    expect(game.over).toBe(true);
    expect(has(game.moves, "CIRCLE_REMOVE_OR_DEPLOY")).toBe(true);
  });

  it("bards: plays to the end and places the notes", opts, async () => {
    const game = await playAiGame("bards", ["easy", "easy"], 3);
    expect(game.over).toBe(true);
    expect(has(game.moves, "PLACE_TOKEN", "BARDS_NOTE")).toBe(true);
  });

  it("little buildings: plays to the end and builds", opts, async () => {
    const game = await playAiGame("little", ["easy", "easy"], 3);
    expect(game.over).toBe(true);
    expect(has(game.moves, "PLACE_TOKEN", "LB_TOWER")).toBe(true);
  });

  it("curd cheese: plays to the end", opts, async () => {
    expect((await playAiGame("cheese", ["easy", "easy"], 3)).over).toBe(true);
  });

  it("the flier: plays to the end, though the flight is a die roll inside the turn", opts, async () => {
    expect((await playAiGame("flier", ["easy", "easy"], 3)).over).toBe(true);
  });

  it("meteorites: plays to the end, though the blast is a die roll inside the turn", opts, async () => {
    expect((await playAiGame("meteorite", ["easy", "easy"], 3)).over).toBe(true);
  });

  it("village life: plays its first sixty moves and moves the donkey", opts, async () => {
    const game = await playAiGame("village", ["easy", "easy"], 3, { maxMoves: 60 });
    expect(game.moves.length).toBe(60);
    expect(has(game.moves, "MOVE_NEUTRAL_FIGURE")).toBe(true);
  });

  for (const config of [
    "garden", "phantom", "festival", "siege", "families", "robbersson", "porxada", "fishhut", "fishermen",
    "watchtower", "courier", "russian", "gamblers", "monasteries", "cleric", "kingdoms", "sneznik", "obelisk",
    "mini", "privileges", "blackfairy", "mage",
  ]) {
    it(`${config}: plays its first forty moves`, opts, async () => {
      const game = await playAiGame(config, ["easy", "easy"], 3, { maxMoves: 40 });
      expect(game.moves.length).toBe(40);
    });
  }
});

describe("the AI is offered for every piece of the small and the fan expansions", () => {
  const BASE = { "small-follower": 7, farmers: true };

  it("each on its own", () => {
    for (const element of [
      "garden", "abbot", "phantom", "mage", "witch", "gold", "ferry", "tunnel", "festival", "siege", "escape",
      "families", "robbers-son", "la-porxada", "flowers", "marketplace", "donkey", "windmill", "meteorite",
      "fishhut", "fishermen", "watchtower", "courier", "corn-circle", "flier", "russian-trap", "gamblersluck",
      "monastery", "cleric", "serf", "kingdom-palace", "bards-lute", "decinsky-sneznik", "little-buildings",
      "obelisk", "mini-follower", "curd-cheese", "royal-privileges", "black-fairy",
    ]) {
      expect(AiCapabilities.support({ ...BASE, [element]: 1 }).ok, element).toBe(true);
    }
  });

  it("at every level: a level a piece does not define falls down to easy", () => {
    for (const level of ["easy", "medium", "combo"] as const) {
      const s = AiCapabilities.support({ ...BASE, gold: true, obelisk: 1, phantom: 1, mage: 1 }, {}, level);
      expect(s.ok).toBe(true);
      expect(s.capabilities.find((c) => c.id === "gold")!.level).toBe("easy");
      // medium asks the mage for medium and gets easy; combo gets its combo level
      expect(s.capabilities.find((c) => c.id === "mage-witch")!.level).toBe(level === "combo" ? "combo" : "easy");
    }
  });

  it("not for the private hand of tiles and not for the cooperative game", () => {
    expect(AiCapabilities.support({ ...BASE, "pre-draw": 2 }).elements).toEqual(["pre-draw"]);
    expect(AiCapabilities.support({ ...BASE, "keep-building": true }).elements).toEqual(["keep-building"]);
  });
});

describe("the medium levels of the expansions", () => {
  const opts = { timeout: 900_000 };

  it("are defined where medium knows more than easy", () => {
    const levels = Object.fromEntries(AiCapabilities.manifest().capabilities.map((c) => [c.id, c.levels]));
    for (const id of ["tower", "shepherd", "dragon"]) {
      expect(levels[id], id).toEqual(["easy", "medium"]);
    }
    // combo: the rating of the level below, and what the look-ahead leaves out
    for (const id of ["fairy", "donkey", "mage-witch", "black-fairy", "little-buildings"]) {
      expect(levels[id], id).toEqual(["easy", "combo"]);
    }
    // a piece with nothing more to know at medium falls down to easy
    expect(levels.gold).toEqual(["easy"]);
  });

  it("Hills & Sheep at medium: the flock is grown or scored by the bag", opts, async () => {
    const game = await playAiGame("hs", ["medium", "medium"], 1, { maxMoves: 150 });
    expect(game.moves.some((m) => m.type === "FLOCK_EXPAND_OR_SCORE")).toBe(true);
  });

  it("The Princess & the Dragon at medium: plays its first sixty moves", opts, async () => {
    expect((await playAiGame("pd", ["medium", "medium"], 1, { maxMoves: 60 })).moves.length).toBe(60);
  });

  it("Bridges, Castles & Bazaars at medium: plays its first eighty moves", opts, async () => {
    expect((await playAiGame("bcb", ["medium", "medium"], 1, { maxMoves: 80 })).moves.length).toBe(80);
  });
});

describe("the combo look-ahead with the expansions", () => {
  it("does not search the opponent's donkey, mage, fairy and little buildings", () => {
    const assembly = (elements: Record<string, unknown>) =>
      AiCapabilities.support({ "small-follower": 7, ...elements }, {}, "combo").capabilities;
    expect(assembly({ mage: 1 }).find((c) => c.id === "mage-witch")!.level).toBe("combo");
    expect(assembly({ donkey: 1 }).find((c) => c.id === "donkey")!.level).toBe("combo");
    expect(assembly({ fairy: 1 }).find((c) => c.id === "fairy")!.level).toBe("combo");
  });

  it("village life at combo: plays its first thirty moves", { timeout: 900_000 }, async () => {
    expect((await playAiGame("village", ["combo", "combo"], 3, { maxMoves: 30 })).moves.length).toBe(30);
  });

  it("the flier at combo: plays its first forty moves (a die roll ends the plan)", { timeout: 900_000 }, async () => {
    expect((await playAiGame("flier", ["combo", "combo"], 3, { maxMoves: 40 })).moves.length).toBe(40);
  });
});
