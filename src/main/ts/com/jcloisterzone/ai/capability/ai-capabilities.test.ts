// The AiCapabilities helper: the level fallback, how the AI of a game is assembled from the
// elements switched on, the support query and the manifest.
import { describe, it, expect } from "vitest";
import { PassMessage } from "../../io/message/PassMessage.js";
import type { ReplayableMessage } from "../../io/message/ReplayableMessage.js";
import { AiAssembly, type AiCapability, type AiCapabilityLevel } from "./AiCapabilities.js";
import type { AiContext } from "./AiContext.js";
import { AiCapabilities } from "./index.js";

const onlyEasy: AiCapability = { id: "only-easy", elements: ["x"], levels: { easy: { terms: [] } } };
const easyMedium: AiCapability = {
  id: "easy-medium",
  elements: ["y"],
  levels: { easy: {}, medium: {} },
};
const allThree: AiCapability = {
  id: "all-three",
  elements: ["z"],
  levels: { easy: {}, medium: {}, combo: {} },
};

const ids = (elements: Record<string, unknown>) =>
  AiCapabilities.select((id) => elements[id], "medium").map((r) => r.capability.id);

describe("the level of a capability", () => {
  it("easy only: medium and combo play it at easy", () => {
    expect(AiCapabilities.resolve(onlyEasy, "easy").level).toBe("easy");
    expect(AiCapabilities.resolve(onlyEasy, "medium").level).toBe("easy");
    expect(AiCapabilities.resolve(onlyEasy, "combo").level).toBe("easy");
    expect(AiCapabilities.resolve(onlyEasy, "combo").def).toBe(onlyEasy.levels.easy);
  });

  it("easy and medium: combo plays it at medium, easy stays easy", () => {
    expect(AiCapabilities.resolve(easyMedium, "combo").level).toBe("medium");
    expect(AiCapabilities.resolve(easyMedium, "combo").def).toBe(easyMedium.levels.medium);
    expect(AiCapabilities.resolve(easyMedium, "medium").level).toBe("medium");
    expect(AiCapabilities.resolve(easyMedium, "easy").level).toBe("easy");
  });

  it("all three: every level plays its own", () => {
    expect(AiCapabilities.resolve(allThree, "combo").level).toBe("combo");
    expect(AiCapabilities.resolve(allThree, "combo").asked).toBe("combo");
  });

  it("every registered capability defines easy", () => {
    for (const c of AiCapabilities.all()) expect(c.levels.easy, c.id).toBeDefined();
  });

  it("the registered levels: core and farmers have a medium, a combo only where the look-ahead needs one", () => {
    const levels = Object.fromEntries(AiCapabilities.manifest().capabilities.map((c) => [c.id, c.levels]));
    expect(levels.core).toEqual(["easy", "medium"]);
    expect(levels.farmers).toEqual(["easy", "medium"]);
    expect(levels.builder).toEqual(["easy", "medium"]);
    expect(levels.traders).toEqual(["easy", "medium"]);
    expect(levels["big-follower"]).toEqual(["easy"]);
    const combo = Object.keys(levels).filter((id) => levels[id]!.includes("combo")).sort();
    expect(combo).toEqual(["black-fairy", "donkey", "fairy", "little-buildings", "mage-witch"]);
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
    const s = AiCapabilities.support({ "small-follower": 7, farmers: true, "big-follower": 1, builder: 1 }, {}, "combo");
    expect(s.ok).toBe(true);
    expect(s.elements).toEqual([]);
    expect(s.capabilities).toEqual([
      { id: "core", level: "medium" },
      { id: "farmers", level: "medium" },
      { id: "big-follower", level: "easy" },
      { id: "builder", level: "medium" },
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
    expect(m.levels).toEqual(["easy", "medium", "combo"]);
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
        "fishhut", "fishermen", "watchtower", "courier", "corn-circle", "flier", "russian-trap", "gamblersluck",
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
  const level = (def: AiCapabilityLevel, id: string): AiCapability => ({ id, levels: { easy: def } });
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
