// The small and the fan expansions: the AI can make every move the engine asks for (whole games,
// or their first moves where a game is long), and is offered for every piece on its own.
import { describe, it, expect } from "vitest";
import { playAiGame } from "./ai-game.test-helper.js";
import { AiCapabilities } from "./index.js";
import { MeepleAction } from "../../action/MeepleAction.js";
import { SmallFollower } from "../../figure/SmallFollower.js";
import { PhantomPhase } from "../../game/phase/PhantomPhase.js";
import type { GameState } from "../../game/state/GameState.js";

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

  it("for every player: a piece with one level is played at it by all three", () => {
    for (const level of ["easy", "medium", "hard"] as const) {
      const s = AiCapabilities.support({ ...BASE, gold: true, obelisk: 1, phantom: 1, mage: 1 }, {}, level);
      expect(s.ok).toBe(true);
      expect(s.capabilities.find((c) => c.id === "obelisk")!.level).toBe(1);
      // gold: Medium and Hard also count the gold still on the board
      expect(s.capabilities.find((c) => c.id === "gold")!.level).toBe(level === "easy" ? 1 : 2);
      // the mage has a second level for the look-ahead players
      expect(s.capabilities.find((c) => c.id === "mage-witch")!.level).toBe(level === "easy" ? 1 : 2);
    }
  });

  it("not for the private hand of tiles and not for the cooperative game", () => {
    expect(AiCapabilities.support({ ...BASE, "pre-draw": 2 }).elements).toEqual(["pre-draw"]);
    expect(AiCapabilities.support({ ...BASE, "keep-building": true }).elements).toEqual(["keep-building"]);
  });
});

describe("the second levels of the expansions", () => {
  const opts = { timeout: 900_000 };

  it("are defined where medium and hard know more than easy", () => {
    const m = Object.fromEntries(AiCapabilities.manifest().capabilities.map((c) => [c.id, c]));
    // a finer rating, or (the last five) the rating of level 1 and what the look-ahead leaves out
    for (const id of ["tower", "dragon", "fairy", "donkey", "mage-witch", "little-buildings"]) {
      expect(m[id]!.levels, id).toEqual([1, 2]);
      expect(m[id]!.players, id).toEqual({ easy: 1, medium: 2, hard: 2 });
    }
    // level 2 measured worse (round 17; the shepherd round 24): all play level 1
    expect(m.shepherd!.players).toEqual({ easy: 1, medium: 1, hard: 1 });
    expect(m["black-fairy"]!.levels).toEqual([1, 2]);
    expect(m["black-fairy"]!.players).toEqual({ easy: 1, medium: 1, hard: 1 });
    // a piece with nothing more to know has one level
    expect(m.ferry!.levels).toEqual([1]);
    expect(m.ferry!.players).toEqual({ easy: 1, medium: 1, hard: 1 });
  });

  // the judgement of medium, without its look-ahead (fast): what the second levels know
  it("Hills & Sheep at medium: the flock is grown or scored by the bag", opts, async () => {
    const game = await playAiGame("hs", ["medium", "medium"], 1, { maxMoves: 150, lookahead: false });
    expect(game.moves.some((m) => m.type === "FLOCK_EXPAND_OR_SCORE")).toBe(true);
  });

  it("The Princess & the Dragon at medium: plays its first sixty moves", opts, async () => {
    expect((await playAiGame("pd", ["medium", "medium"], 1, { maxMoves: 60, lookahead: false })).moves.length).toBe(60);
  });

  it("Under the Big Top at medium: the ringmaster is played, and not onto a field (round 26)", opts, async () => {
    const game = await playAiGame("bigtop", ["medium", "medium"], 1, { maxMoves: 120, lookahead: false });
    const placed = game.moves.filter((m) => m.type === "DEPLOY_MEEPLE" && String(m.payload.meepleId).includes("ringmaster"));
    expect(placed.length).toBeGreaterThan(0);
    for (const m of placed) expect((m.payload.pointer as { feature: string }).feature).not.toBe("Field");
  });

  it("the Courier at medium: hardly a farmer while the game is young (round 28)", opts, async () => {
    const game = await playAiGame("courier", ["medium", "medium"], 2, { maxMoves: 120, lookahead: false });
    const placed = game.moves.filter((m) => m.type === "DEPLOY_MEEPLE");
    const farmers = placed.filter((m) => (m.payload.pointer as { feature: string }).feature === "Field");
    expect(placed.length).toBeGreaterThan(10);
    expect(farmers.length).toBeLessThanOrEqual(1); // at level 1: 4 of 28
  });

  it("gardens and hills at medium: the abbot plays level 2 (round 25) and the game goes on", opts, async () => {
    const game = await playAiGame("abbothill", ["medium", "medium"], 1, { maxMoves: 80, lookahead: false });
    expect(game.moves.length).toBe(80);
    expect(game.moves.some((m) => m.type === "DEPLOY_MEEPLE" && String(m.payload.meepleId).includes("abbot"))).toBe(true);
  });

  it("Family Feud at medium: plays its first sixty moves (farmers level 3 rates fields like level 1)", opts, async () => {
    expect((await playAiGame("families", ["medium", "medium"], 1, { maxMoves: 60, lookahead: false })).moves.length).toBe(60);
  });

  it("the phantom at medium goes second: in the turn's first placement only where no normal follower can go (round 23)", opts, async () => {
    const before: GameState[] = [];
    let last: GameState | null = null;
    const game = await playAiGame("phantom", ["medium", "medium"], 7, {
      maxMoves: 150,
      lookahead: false,
      onState: (s) => {
        if (last !== null) before.push(last);
        last = s;
      },
    });
    let phantomFirst = 0;
    let phantomSecond = 0;
    game.moves.forEach((m, i) => {
      if (m.type !== "DEPLOY_MEEPLE" || !String(m.payload.meepleId).includes("phantom")) return;
      const state = before[i - 1];
      if (state === undefined) return;
      if (state.getPhase() instanceof PhantomPhase) {
        phantomSecond++;
        return;
      }
      phantomFirst++;
      const ptr = m.payload.pointer as { position: [number, number]; location: string };
      for (const a of state.getPlayerActions()!.getActions()) {
        if (!(a instanceof MeepleAction) || (a.getMeepleType() as unknown) !== (SmallFollower as unknown)) continue;
        for (const fp of a.getOptions()) {
          const same = fp.getPosition().x === ptr.position[0] && fp.getPosition().y === ptr.position[1] &&
            fp.getLocation()?.toString() === ptr.location;
          expect(same).toBe(false);
        }
      }
    });
    expect(phantomSecond).toBeGreaterThan(0);
    expect(phantomFirst + phantomSecond).toBeGreaterThan(0);
  });

  it("Bridges, Castles & Bazaars at medium: plays its first eighty moves", opts, async () => {
    expect((await playAiGame("bcb", ["medium", "medium"], 1, { maxMoves: 80, lookahead: false })).moves.length).toBe(80);
  });
});

describe("the look-ahead of medium with the expansions", () => {
  it("does not search the opponent's donkey, mage, fairy and little buildings", () => {
    const assembly = (elements: Record<string, unknown>) =>
      AiCapabilities.support({ "small-follower": 7, ...elements }, {}, "medium").capabilities;
    expect(assembly({ mage: 1 }).find((c) => c.id === "mage-witch")!.level).toBe(2);
    expect(assembly({ donkey: 1 }).find((c) => c.id === "donkey")!.level).toBe(2);
    expect(assembly({ fairy: 1 }).find((c) => c.id === "fairy")!.level).toBe(2);
  });

  it("village life at medium: plays its first thirty moves", { timeout: 900_000 }, async () => {
    expect((await playAiGame("village", ["medium", "medium"], 3, { maxMoves: 30 })).moves.length).toBe(30);
  });

  it("the flier at medium: plays its first forty moves (a die roll ends the plan)", { timeout: 900_000 }, async () => {
    expect((await playAiGame("flier", ["medium", "medium"], 3, { maxMoves: 40 })).moves.length).toBe(40);
  });
});
