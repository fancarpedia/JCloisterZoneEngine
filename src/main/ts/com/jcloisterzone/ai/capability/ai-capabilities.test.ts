// The AiCapabilities helper: which level of a capability each AI player plays, how the AI of a game is assembled from the
// elements switched on, the support query and the manifest.
import { describe, it, expect } from "vitest";
import { PassMessage } from "../../io/message/PassMessage.js";
import type { ReplayableMessage } from "../../io/message/ReplayableMessage.js";
import { AiAssembly, type AiCapability, type AiCapabilityLevel } from "./AiCapabilities.js";
import type { AiContext } from "./AiContext.js";
import { AiCapabilities } from "./index.js";

const oneLevel: AiCapability = {
  id: "one-level",
  elements: ["x"],
  levels: { 1: { terms: [] } },
  players: { easy: 1, medium: 1, hard: 1 },
};
const twoLevels: AiCapability = {
  id: "two-levels",
  elements: ["y"],
  levels: { 1: {}, 2: {} },
  players: { easy: 1, medium: 1, hard: 2 },
};
const manyLevels: AiCapability = {
  id: "many-levels",
  elements: ["z"],
  levels: { 1: {}, 4: {}, 10: {} },
  players: { easy: 1, medium: 4, hard: 10 },
};

const ids = (elements: Record<string, unknown>) =>
  AiCapabilities.select((id) => elements[id], "medium").map((r) => r.capability.id);

describe("the level of a capability", () => {
  it("one level: every player plays it", () => {
    for (const player of ["easy", "medium", "hard"] as const) {
      expect(AiCapabilities.resolve(oneLevel, player).level).toBe(1);
      expect(AiCapabilities.resolve(oneLevel, player).def).toBe(oneLevel.levels[1]);
      expect(AiCapabilities.resolve(oneLevel, player).player).toBe(player);
    }
  });

  it("two levels: the capability says who plays which (medium may play what easy plays)", () => {
    expect(AiCapabilities.resolve(twoLevels, "easy").level).toBe(1);
    expect(AiCapabilities.resolve(twoLevels, "medium").level).toBe(1);
    expect(AiCapabilities.resolve(twoLevels, "hard").level).toBe(2);
    expect(AiCapabilities.resolve(twoLevels, "hard").def).toBe(twoLevels.levels[2]);
  });

  it("the numbers are the capability's own: easy 1, medium 4, hard 10", () => {
    expect(AiCapabilities.resolve(manyLevels, "easy").level).toBe(1);
    expect(AiCapabilities.resolve(manyLevels, "medium").level).toBe(4);
    expect(AiCapabilities.resolve(manyLevels, "medium").def).toBe(manyLevels.levels[4]);
    expect(AiCapabilities.resolve(manyLevels, "hard").level).toBe(10);
    expect(AiCapabilities.levelsOf(manyLevels)).toEqual([1, 4, 10]);
  });

  it("nothing falls down: a player without a defined level is an error", () => {
    const noHard = { ...twoLevels, players: { easy: 1, medium: 2 } } as unknown as AiCapability;
    expect(() => AiCapabilities.check(noHard)).toThrow(/hard/);
    const missing: AiCapability = { ...twoLevels, players: { easy: 1, medium: 2, hard: 3 } };
    expect(() => AiCapabilities.check(missing)).toThrow(/hard/);
    expect(() => AiCapabilities.resolve(missing, "hard")).toThrow(/hard/);
    const noOne = { ...twoLevels, levels: { 2: {} }, players: { easy: 2, medium: 2, hard: 2 } } as unknown as AiCapability;
    expect(() => AiCapabilities.check(noOne)).toThrow(/level 1/);
    expect(() => AiCapabilities.check(manyLevels)).not.toThrow();
  });

  it("every registered capability defines level 1 and a level for every player", () => {
    for (const c of AiCapabilities.all()) {
      expect(c.levels[1], c.id).toBeDefined();
      expect(() => AiCapabilities.check(c), c.id).not.toThrow();
      // a stronger player never plays a lower level than a weaker one
      expect(c.players.medium, c.id).toBeGreaterThanOrEqual(c.players.easy);
      expect(c.players.hard, c.id).toBeGreaterThanOrEqual(c.players.medium);
      // easy is the legacy heuristic everywhere
      expect(c.players.easy, c.id).toBe(1);
    }
  });

  it("the registered levels: who has a second level, and who plays it", () => {
    const m = Object.fromEntries(AiCapabilities.manifest().capabilities.map((c) => [c.id, c]));
    // round 23: phantom level 2 (the phantom goes second); round 25: abbot level 2 (a good monastery
    // rather than waiting for a garden); round 26: ringmaster off the fields, opponents' acrobats
    // next to the big top; round 28: followers are worth more with the courier;
    // round 29: every move is judged by the average animal token
    for (const id of ["core", "builder", "traders", "tower", "dragon", "phantom", "abbot", "ringmaster", "acrobats", "courier", "big-top"]) {
      expect(m[id]!.levels, id).toEqual([1, 2]);
      expect(m[id]!.players, id).toEqual({ easy: 1, medium: 2, hard: 2 });
    }
    // round 21: level 3 rates the fields like level 1 in Family Feud
    expect(m.farmers!.levels).toEqual([1, 2, 3]);
    expect(m.farmers!.players).toEqual({ easy: 1, medium: 3, hard: 3 });
    // round 24: shepherd level 2 lost 38.9 % against level 1, every player plays level 1
    expect(m.shepherd!.levels).toEqual([1, 2]);
    expect(m.shepherd!.players).toEqual({ easy: 1, medium: 1, hard: 1 });
    expect(m.inn!.levels).toEqual([1]);
    expect(m.inn!.players).toEqual({ easy: 1, medium: 1, hard: 1 });
    const two = Object.keys(m).filter((id) => m[id]!.levels.length > 1).sort();
    expect(two).toEqual([
      "abbey", "abbot", "acrobats", "big-follower", "big-top", "black-fairy", "builder", "church",
      "core", "courier", "donkey", "dragon", "fairy", "farmers", "flier", "gamblersluck", "gold",
      "hill", "king", "little-buildings", "mage-witch", "meteorite", "monastery", "phantom",
      "ringmaster", "robber", "royal-privileges", "shepherd", "shrine", "tower", "traders", "vineyard",
      "watchtower",
    ]);
  });
});

describe("the AI of a game is assembled from its elements", () => {
  it("base game without farmers: the core alone", () => {
    expect(ids({ "small-follower": 7 })).toEqual(["core"]);
  });

  it("base game with farmers", () => {
    expect(ids({ "small-follower": 7, farmers: true })).toEqual(["core", "farmers"]);
  });

  it("the big follower without the Inns & Cathedrals tiles", () => {
    expect(ids({ "small-follower": 7, farmers: true, "big-follower": 1 })).toEqual(["core", "farmers", "big-follower"]);
  });

  it("a subset of Inns & Cathedrals: inns, no cathedrals, no big follower", () => {
    expect(ids({ "small-follower": 7, inn: true, cathedral: false, "big-follower": 0 })).toEqual(["core", "inn"]);
  });

  it("an element switched off is not part of the AI", () => {
    expect(ids({ "small-follower": 7, farmers: false, builder: 0, traders: null })).toEqual(["core"]);
  });
});

describe("the support query", () => {
  it("a setup of claimed elements can have AI players, at the level each capability has", () => {
    const s = AiCapabilities.support({ "small-follower": 7, farmers: true, "big-follower": 1, builder: 1 }, {}, "medium");
    expect(s.ok).toBe(true);
    expect(s.elements).toEqual([]);
    expect(s.capabilities).toEqual([
      { id: "core", level: 2 },
      { id: "farmers", level: 3 },
      { id: "big-follower", level: 2 },
      { id: "builder", level: 2 },
    ]);
  });

  it("an unclaimed element is named", () => {
    const s = AiCapabilities.support({ "small-follower": 7, "pre-draw": 2, "keep-building": false });
    expect(s.ok).toBe(false);
    expect(s.elements).toEqual(["pre-draw"]);
  });

  it("the dragon is offered since it has its moves and the fairy", () => {
    const s = AiCapabilities.support({ "small-follower": 7, dragon: 1, fairy: 1 }, { "dragon-move": "after-scoring" });
    expect(s.ok).toBe(true);
    expect(s.capabilities.map((c) => c.id)).toEqual(expect.arrayContaining(["dragon", "fairy"]));
  });

  it("rules: only those played at any value are claimed", () => {
    const s = AiCapabilities.support(
      { "small-follower": 7 },
      { "tiny-city-scoring": "2", "labyrinth-variant": "advanced", "a-rule-of-tomorrow": "x" },
    );
    expect(s.rules).toEqual(["a-rule-of-tomorrow"]);
  });
});

describe("the manifest", () => {
  it("lists the elements and rules the client offered the AI for before AiCapabilities, and the towers", () => {
    const m = AiCapabilities.manifest();
    expect(m.levels).toEqual(["easy", "medium", "hard"]);
    // FanCloisterZone src/renderer/utils/ai-support.js: AI_ELEMENT_KEYS + AI_ELEMENT_IDS, AI_RULE_KEYS
    expect([...m.elements].sort()).toEqual(
      [
        "small-follower", "big-follower", "builder", "pig", "pig-herd", "traders", "farmers", "cathedral",
        "inn", "shrine", "well", "waterfall", "river", "wind-rose", "labyrinth", "church",
        // added since, each with its own AiCapability
        "tower", "black-tower", "abbey", "barn", "mayor", "wagon", "king", "robber", "count", "bridge", "castle", "bazaar", "shepherd", "hill", "vineyard", "big-top", "acrobats", "ringmaster", "dragon", "fairy", "princess", "portal",
        // the small and the fan expansions
        "garden", "abbot", "phantom", "mage", "witch", "gold", "ferry", "tunnel", "festival", "siege", "escape",
        "families", "robbers-son", "la-porxada", "flowers", "marketplace", "donkey", "windmill", "meteorite",
        "fishhut", "fishermen", "watchtower", "courier", "corn-circle", "flier", "russian-trap", "yaga", "gamblersluck",
        "monastery", "cleric", "serf", "kingdom-palace", "bards-lute", "decinsky-sneznik", "little-buildings",
        "obelisk", "mini-follower", "curd-cheese", "royal-privileges", "black-fairy",
      ].sort(),
    );
    expect([...m.rules].sort()).toEqual(["barn-placement", "bazaar-no-auction", "coc-final-scoring", "count-move", "dragon-move", "fairy-placement", "hill-tiebreaker", "inn-and-cathedral-final-scoring", "king-and-robber-scoring", "labyrinth-variant", "princess-action", "tiny-city-scoring", "vineyards-for-garden", "wagon-move",
      "tunnelize-other-expansions", "more-tunnel-tokens", "festival-return", "espace-variant", "robbers-son-action",
      "meteorite-impact", "gamblers-luck-mayor-table", "keep-monasteries", "serf-variant", "bards-notes-stack",
      "little-buildings-scoring", "royal-privileges-redeal", "black-fairy-placement"].sort());
    // the two the AI is not offered for: a private hand of tiles, and the cooperative game
    expect(m.elements).not.toContain("pre-draw");
    expect(m.elements).not.toContain("keep-building");
  });
});

describe("an assembly", () => {
  const level = (def: AiCapabilityLevel, id: string): AiCapability => ({
    id,
    levels: { 1: def },
    players: { easy: 1, medium: 1, hard: 1 },
  });
  const resolved = (c: AiCapability) => AiCapabilities.resolve(c, "easy");

  it("sums the terms by their order, whatever capability they come from", () => {
    const seen: string[] = [];
    const term = (order: number, name: string) => ({ order, name, rate: () => (seen.push(name), 0) });
    const a = new AiAssembly("easy", [
      resolved(level({ terms: [term(10, "a10"), term(30, "a30")] }, "a")),
      resolved(level({ terms: [term(20, "b20"), term(30, "b30")] }, "b")),
    ]);
    for (const t of a.terms) t.rate(null as unknown as AiContext);
    expect(seen).toEqual(["a10", "b20", "a30", "b30"]);
  });

  it("folds the extensions of a point in the order of the capabilities", () => {
    const a = new AiAssembly("easy", [
      resolved(level({ extend: { p: (_c, v) => v + 1 } }, "a")),
      resolved(level({ extend: { p: (_c, v) => v * 10 } }, "b")),
    ]);
    expect(a.fold("p", null as unknown as AiContext, 1, [])).toBe(20);
    expect(a.fold("nobody", null as unknown as AiContext, 1, [])).toBe(1);
    expect(a.levelOf("a")).toBe(1);
    expect(a.levelOf("nobody")).toBe(0);
  });

  it("collects the extra moves and the look-ahead filters", () => {
    const pass = new PassMessage() as unknown as ReplayableMessage;
    const a = new AiAssembly("easy", [
      resolved(level({ options: () => [pass] }, "a")),
      resolved(level({ lookahead: { keepOpponentOption: (_s, m) => m !== pass } }, "b")),
    ]);
    expect(a.options(null as never, null as never)).toEqual([pass]);
    expect(a.keepOpponentOption(null as never, pass)).toBe(false);
    expect(a.keepOpponentOption(null as never, {} as ReplayableMessage)).toBe(true);
  });
});
