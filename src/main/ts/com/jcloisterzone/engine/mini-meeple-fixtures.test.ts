// Mini Meeples (fan expansion) — wikicarpedia.com/car/Mini_Meeples_(Fan_Expansion) — as
// test-runner fixtures.
//
// Every test here builds a game the way a saved `.jcz` is built (real tile sets, per-tile counts in
// `tiles`, a forced draw order with `endTurn`, the set elements expanded as jcz.test.ts expands
// them), records every move, and ends with `.jcz` assertions the runner checks (`<Player> has N
// points`, `Available actions: …`). They are checked here as well. MINI_WRITE_JCZ=1 writes them to
// engine-tests/mini-meeple/*.jcz (run by jcz.test.ts and by the FanCloisterZone Test Runner).
//
// The unit tests of the figure / capability stay in mini-meeple.test.ts.
//
// Boards: `start` tiles are preplaced without legality checks (the edges must still match), so a
// ring of 8 BA/L (monastery, field on every edge) around an empty square makes a hole; whoever
// fills it earns a Mini. Nobody stands on the monasteries, so they never score.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { DOMParser } from "@xmldom/xmldom";
import { afterAll, describe, it, expect } from "vitest";
import { setDomParserFactory, type XmlDOMParser } from "../XmlUtils.js";
import { Engine } from "./Engine.js";

setDomParserFactory(() => new DOMParser() as unknown as XmlDOMParser);

const REPO = process.cwd();
const XMLS_DIR = join(REPO, "xmls");
const DIR = "mini-meeple";

/** the XML file of a set id, resolved as jcz.test.ts resolves it */
function setXmlFile(key: string): string {
  const base = key.split(":")[0].split("/")[0];
  const underscored = base.replace(/-/g, "_") + ".xml";
  return existsSync(join(XMLS_DIR, underscored)) ? underscored : base + ".xml";
}

// ---- the set → elements / rules expansion of jcz.test.ts (MUST match it) ----
const SET_ELEMENTS: Record<string, string[]> = {
  "wind-roses": ["wind-rose"],
  darmstadt: ["church"],
  monasteries: ["monastery"],
  river: ["river"],
  flier: ["flier"],
  "corn-circles": ["corn-circle"],
  "russian-promos": ["russian-trap"],
};
const ELEMENT_XMLS: Record<string, string> = { "kingdom-palace": "the-kingdoms.xml", abbey: "abbey_and_mayor.xml" };

function xmlFiles(sets: Record<string, number>, elements: Record<string, unknown>): string[] {
  const files = new Set(Object.keys(sets).map(setXmlFile));
  for (const [el, file] of Object.entries(ELEMENT_XMLS)) {
    if (elements[el] !== undefined && elements[el] !== null && elements[el] !== false) files.add(file);
  }
  return [...files].map((f) => readFileSync(resolve(join(XMLS_DIR, f)), "utf8"));
}

function expandElements(sets: Record<string, number>, elements: Record<string, unknown>, xmls: string[]) {
  const out = { ...elements };
  const ids = Object.keys(sets).map((k) => k.split(":")[0].split("/")[0]);
  for (const [prefix, keys] of Object.entries(SET_ELEMENTS)) {
    if (ids.includes(prefix)) for (const k of keys) if (!(k in out)) out[k] = true;
  }
  for (const xml of xmls) {
    for (const m of xml.matchAll(/<enforces\s+element="([^"]+)"/g)) if (!(m[1] in out)) out[m[1]] = true;
  }
  return out;
}

function expandRules(sets: Record<string, number>, rules: Record<string, unknown>, elements: Record<string, unknown>) {
  const out = { ...rules };
  const ids = Object.keys(sets).map((k) => k.split(":")[0].split("/")[0]);
  if (ids.includes("labyrinth") && !("labyrinth-variant" in out)) out["labyrinth-variant"] = "advanced";
  if ("count" in elements && !("coc-final-scoring" in out)) out["coc-final-scoring"] = "market-only";
  if (("king" in elements || "robber" in elements) && !("king-and-robber-scoring" in out)) {
    out["king-and-robber-scoring"] = "default";
  }
  if ("little-buildings" in elements && !("little-buildings-scoring" in out)) out["little-buildings-scoring"] = "3/2/1";
  if ("meteorite" in elements && !("meteorite-impact" in out)) out["meteorite-impact"] = "standard";
  if ("tunnel" in elements && !("tunnelize-other-expansions" in out)) out["tunnelize-other-expansions"] = true;
  if ("tunnel" in elements && !("more-tunnel-tokens" in out)) out["more-tunnel-tokens"] = "3/2";
  return out;
}

type State = Record<string, unknown>;
type Ptr = { position: [number, number]; feature: string; location: string };
type Item = Record<string, unknown> & { type: string; meeple?: string; options?: unknown[] };
type PlayerState = { points: number; meeples: Record<string, [number, string]> };
/** a start tile: [tile, x, y, rotation] */
type Tile = [string, number, number, string?];
type Msg = { type: string; payload: Record<string, unknown>; player?: number; clock?: number };

/** the 8 BA/L around (cx, cy): (cx, cy) is a hole */
const ring = (cx: number, cy: number): Tile[] => {
  const out: Tile[] = [];
  for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) if (dx || dy) out.push(["BA/L", cx + dx, cy + dy]);
  return out;
};
/** start tiles without duplicates (later ones win) */
const board = (...parts: Tile[][]): Tile[] => {
  const m = new Map<string, Tile>();
  for (const t of parts.flat()) m.set(`${t[1]},${t[2]}`, t);
  return [...m.values()];
};

// Same descriptors as jcz.test.ts (describeAction) and the client recorder.
const ACTION_QUALIFIERS = ["meeple", "tileId", "token", "source", "figureId"] as const;
function describeAction(item: Item): string {
  for (const key of ACTION_QUALIFIERS) {
    const v = item[key];
    if (typeof v === "string" || typeof v === "number") return `${item.type},${v}`;
  }
  return item.type;
}

interface GameOpts {
  sets?: Record<string, number>;
  /** the tiles drawn, in order; the game ends after the last one (`endTurn`) */
  draw: string[];
  start: Tile[];
  elements?: Record<string, unknown>;
  rules?: Record<string, unknown>;
  players?: string[];
  initialRandom?: number;
  /** tiles in the pack beyond the drawn ones (one goes under every hill tile) */
  extra?: string[];
}

type Jcz = Record<string, unknown> & {
  initialRandom: number;
  setup: Record<string, unknown> & { sets: Record<string, number>; elements?: Record<string, unknown> };
  players: Array<{ name: string; slot: number }>;
  gameAnnotations?: Record<string, unknown>;
  replay: Msg[];
  test?: { description?: string; assertions?: string[] };
};

const FIXTURES: Array<{ name: string; jcz: Jcz }> = [];

class Game {
  private readonly engine = new Engine(() => "");
  private readonly base: Jcz;
  private readonly replay: Msg[] = [];
  readonly names: string[];
  state: State = {};

  /** a new game, or (`jcz`) an existing fixture replayed so far, to be continued */
  constructor(opts: GameOpts | Jcz) {
    let jcz: Jcz;
    if ("replay" in opts) {
      jcz = opts;
    } else {
      const sets = opts.sets ?? { "basic:1": 1 };
      // per-tile counts: just the tiles this game uses (start tiles come out of the pack too); the
      // sets' other tiles stay in the pack, but the forced draw order and `endTurn` mean they are
      // never drawn
      const tiles: Record<string, number> = {};
      for (const t of [...opts.draw, ...(opts.extra ?? []), ...opts.start.map((s) => s[0])]) tiles[t] = (tiles[t] ?? 0) + 1;
      jcz = {
        appVersion: "7.3.7",
        gameId: "",
        name: "",
        initialRandom: opts.initialRandom ?? 0.5191767944266055,
        created: "2026-12-08T00:00:00.000Z",
        clock: 0,
        setup: {
          sets,
          tiles,
          elements: { "small-follower": 7, farmers: true, "mini-follower": 5, ...(opts.elements ?? {}) },
          rules: opts.rules ?? {},
          timer: null,
          start: opts.start.map(([tile, x, y, r]) => ({
            tile,
            x,
            y,
            rotation: ["R0", "R90", "R180", "R270"].indexOf(r ?? "R0") * 90,
          })),
          options: {},
        },
        players: (opts.players ?? ["Alice", "Betty"]).map((name, slot) => ({ name, slot })),
        gameAnnotations: { drawOrder: opts.draw, endTurn: opts.draw.length },
        replay: [],
      };
    }
    this.base = jcz;
    this.names = jcz.players.map((p) => p.name);
    const sets = jcz.setup.sets;
    const xmls = xmlFiles(sets, jcz.setup.elements ?? {});
    const elements = expandElements(sets, jcz.setup.elements ?? {}, xmls);
    (this.engine as unknown as { tileDefinitions: string[] }).tileDefinitions = xmls;
    this.engineSend({
      type: "GAME_SETUP",
      payload: {
        initialRandom: jcz.initialRandom,
        players: jcz.players.length,
        playerSlots: jcz.players.map((p) => p.slot),
        gameAnnotations: jcz.gameAnnotations ?? null,
        sets,
        tiles: (jcz.setup.tiles as unknown) ?? null,
        elements,
        rules: expandRules(sets, (jcz.setup.rules as Record<string, unknown>) ?? {}, elements),
        start: jcz.setup.start,
      },
    });
    if (this.state.type === "ERROR") throw new Error(JSON.stringify(this.state));
    for (const m of jcz.replay) this.send({ type: m.type, payload: m.payload, player: m.player });
  }

  private engineSend(msg: unknown): State {
    this.state = JSON.parse(this.engine.processInput(JSON.stringify(msg))!) as State;
    return this.state;
  }

  /** a move, recorded for the fixture */
  send(msg: Msg): State {
    this.replay.push(msg);
    const s = this.engineSend(msg);
    if (s.type === "ERROR" || (s as { error?: unknown }).error) throw new Error(`${msg.type}: ${JSON.stringify(s).slice(0, 600)}`);
    return s;
  }

  /** any message, by the active player */
  msg(type: string, payload: Record<string, unknown> = {}): State {
    return this.send({ type, payload, player: this.player });
  }

  get player(): number {
    return (this.state.action as { player: number }).player;
  }

  get phase(): string {
    return String(this.state.phase);
  }

  items(): Item[] {
    const action = this.state.action as { items?: Item[] } | null;
    return action?.items ?? [];
  }

  actions(): string[] {
    return this.items().map(describeAction);
  }

  item(type: string, extra: (i: Item) => boolean = () => true): Item | undefined {
    return this.items().find((i) => i.type === type && extra(i));
  }

  place(x: number, y: number, tileId = "BA/L", rotation = "R0"): State {
    return this.msg("PLACE_TILE", { tileId, rotation, position: [x, y] });
  }

  meepleOptions(meeple: string): Ptr[] {
    return (this.item("Meeple", (i) => i.meeple === meeple)?.options ?? []) as Ptr[];
  }

  /** deploy the figure on its first option (at (x, y) / on that feature when given) */
  deploy(meeple: string, at?: [number, number], feature?: string): State {
    const opts = this.meepleOptions(meeple).filter(
      (o) => (!at || (o.position[0] === at[0] && o.position[1] === at[1])) && (!feature || o.feature === feature),
    );
    if (opts.length === 0) throw new Error(`no ${meeple} option at ${String(at)} ${feature}: ${JSON.stringify(this.items())}`);
    const id = this.players()[this.player].meeples[meeple][1];
    return this.msg("DEPLOY_MEEPLE", { pointer: opts[0], meepleId: id });
  }

  pass(): State {
    return this.msg("PASS");
  }

  commit(): State {
    return this.msg("COMMIT", { random: 0.0 });
  }

  /** finish the turn: pass whatever is offered, commit, until the next tile (or game over) */
  endTurn(): State {
    for (let i = 0; i < 10 && this.phase !== "TilePhase" && this.phase !== "GameOverPhase"; i++) {
      const action = this.state.action as { canPass?: boolean } | null;
      if (action?.canPass && this.items().length > 0) this.pass();
      else this.commit();
    }
    return this.state;
  }

  placeAndEnd(x: number, y: number, tileId = "BA/L", rotation = "R0"): State {
    this.place(x, y, tileId, rotation);
    return this.endTurn();
  }

  players(): PlayerState[] {
    return this.state.players as PlayerState[];
  }

  points(i: number): number {
    return this.players()[i].points;
  }

  /** Minis this player holds in supply */
  minis(i: number): number {
    return this.players()[i].meeples.MiniFollower?.[0] ?? 0;
  }

  dump(): string {
    return JSON.stringify({ phase: this.phase, action: this.state.action, players: this.state.players }).slice(0, 3000);
  }

  /**
   * Check the `.jcz` assertions on the state now (as jcz.test.ts checks them) and keep the game as
   * the test-runner fixture `engine-tests/mini-meeple/<name>.jcz`. Lines the runner does not check
   * (documentation) may follow the checked ones; they are kept as they are.
   */
  fixture(name: string, description: string, assertions: string[], documentation: string[] = []): void {
    for (const a of assertions) {
      const score = /^(.+?) has (-?\d+) points?$/.exec(a);
      const acts = /^Available actions?:(.*)$/i.exec(a);
      if (score) {
        expect(this.points(this.names.indexOf(score[1])), a).toBe(parseInt(score[2], 10));
      } else if (acts) {
        const body = acts[1].trim();
        const want = body === "none" ? [] : body.split(";").map((x) => x.trim());
        expect([...this.actions()].sort(), a).toEqual([...want].sort());
      } else {
        throw new Error("not a test-runner assertion: " + a);
      }
    }
    let clock = 0;
    const { test: _t, replay: _r, clock: _c, ...rest } = this.base;
    FIXTURES.push({
      name,
      jcz: {
        ...rest,
        gameId: this.base.gameId || name,
        clock: 1000 * (this.replay.length + 1),
        test: { description, assertions: [...assertions, ...documentation] },
        replay: this.replay.map((m) => ({ ...m, clock: (clock += 1000) })),
      } as Jcz,
    });
  }
}

const fixturePath = (name: string) => join(REPO, "engine-tests", DIR, `${name}.jcz`);
/**
 * An existing fixture, with only its first `moves` replay messages: the part recorded before these
 * tests extended it (so a rerun extends the original again, not its own output).
 */
const loadFixture = (name: string, moves?: number): Jcz => {
  const jcz = JSON.parse(readFileSync(fixturePath(name), "utf8")) as Jcz;
  return moves === undefined ? jcz : { ...jcz, replay: jcz.replay.slice(0, moves) };
};

afterAll(() => {
  if (!process.env.MINI_WRITE_JCZ) return;
  for (const f of FIXTURES) writeFileSync(fixturePath(f.name), JSON.stringify(f.jcz, null, 2) + "\n");
});

const MINI = "Meeple,MiniFollower";
const SMALL = "Meeple,SmallFollower";

// =================================================================================================
// A1–A7, A13 — earning a Mini (existing fixtures extended to the next turn)
// =================================================================================================

describe("earning a Mini Meeple", () => {
  it("A1 hole-award: the Mini earned by filling a hole is offered on the next turn", () => {
    const g = new Game(loadFixture("hole-award", 3));
    expect(g.minis(0)).toBe(1);
    g.place(2, 0); // next turn, an ordinary placement
    g.fixture(
      "hole-award",
      "Mini Meeple awarded for filling a hole; NOT deployable in the same turn, offered on the next one",
      ["Alice has 0 points", `Available actions: ${SMALL}; ${MINI}`],
    );
  });

  it("A3 a Mini already in supply stays playable in the turn a 2nd one is earned", () => {
    const g = new Game({ start: board(ring(0, 0), ring(3, 0)), draw: ["BA/L", "BA/L"], players: ["Alice"] });
    g.placeAndEnd(0, 0); // 1st Mini
    g.place(3, 0); // 2nd Mini, the 1st is in supply
    expect(g.minis(0)).toBe(2);
    g.fixture(
      "mini-already-in-supply-stays-playable",
      "Alice holds a Mini and earns a 2nd one: the one she already had is offered in the award turn",
      ["Alice has 0 points", `Available actions: ${SMALL}; ${MINI}`],
      ["Alice has 2 MiniFollower in supply"],
    );
  });

  it("A4 no-award-abbey: an abbey into a hole earns nothing", () => {
    const g = new Game(loadFixture("no-award-abbey", 3));
    expect(g.minis(0)).toBe(0);
    g.place(2, 0);
    g.fixture("no-award-abbey", "No Mini Meeple for placing an abbey into a hole: none offered on the next turn", [
      `Available actions: ${SMALL}`,
    ]);
  });

  it("A5 no-award-plain-placement: an ordinary placement earns nothing", () => {
    const g = new Game(loadFixture("no-award-plain-placement", 3));
    expect(g.minis(0)).toBe(0);
    g.place(-2, 0);
    g.fixture(
      "no-award-plain-placement",
      "No Mini Meeple for a placement that does not fill a hole: none offered on the next turn",
      [`Available actions: ${SMALL}`],
    );
  });

  it("A6 award-cap: with cap 1 the 2nd hole earns nothing while the 1st Mini is deployed", () => {
    // the original replay filled both holes passing; replay its 1st turn, then deploy the Mini,
    // then fill the 2nd hole
    const g = new Game(loadFixture("award-cap", 3));
    expect(g.minis(0)).toBe(1);
    g.place(2, 0);
    g.deploy("MiniFollower", [2, 0], "Monastery");
    g.endTurn();
    g.place(4, 0); // the 2nd hole
    g.endTurn();
    g.place(2, 1); // next turn
    g.fixture(
      "award-cap",
      "Mini Meeple awards stop at the per-game cap (1): the 1st hole earns one (deployed), the 2nd earns nothing",
      ["Alice has 0 points", `Available actions: ${SMALL}`],
    );
  });

  it("A7 hole-award-from-hand: the Mini earned with a pre-drawn tile is offered on the next turn", () => {
    const g = new Game(loadFixture("hole-award-from-hand", 3));
    expect(g.actions()).toEqual(["PreDrawPlace"]);
    g.msg("PLACE_PREDRAWN", { tileId: "BA/L", rotation: "R0", position: [2, 0] });
    g.fixture(
      "hole-award-from-hand-next-turn",
      "Mini Meeple earned with a pre-drawn hand tile that filled a hole is offered on the next turn",
      ["Alice has 0 points", `Available actions: ${SMALL}; ${MINI}`],
    );
  });

  it("A13 mini-meeple-not-on-tower: the runner checks the offered actions", () => {
    const g = new Game(loadFixture("mini-meeple-not-on-tower", 4));
    const old = loadFixture("mini-meeple-not-on-tower");
    g.fixture(
      "mini-meeple-not-on-tower",
      old.test!.description!,
      ["Alice has 0 points", `Available actions: ${SMALL}; ${MINI}; TowerPiece,TOWER_PIECE`],
      old.test!.assertions!.filter((a) => !/points|^Available/.test(a)),
    );
  });
});

// =================================================================================================
// A8–A12 — a Mini counts half a follower
// =================================================================================================

// Three holes (0,0), (3,0), (6,0) for Betty to earn Minis, and a city around (3,4) built from arms
// (BA/C turned to face (3,4)) and a centre tile that completes it. BA/L at (2..4,2), (2,3), (4,3)
// and (2,5) let every arm be placed on its own.
const CITY_BOARD = board(ring(0, 0), ring(3, 0), ring(6, 0), [
  ["BA/L", 2, 2],
  ["BA/L", 3, 2],
  ["BA/L", 4, 2],
  ["BA/L", 2, 3],
  ["BA/L", 4, 3],
  ["BA/L", 2, 5],
]);
const W_ARM: [number, number] = [2, 4];
const E_ARM: [number, number] = [4, 4];
const N_ARM: [number, number] = [3, 3];
const S_ARM: [number, number] = [3, 5];
const CENTRE: [number, number] = [3, 4];
/** where Alice puts her tiles when she has nothing to do (never a hole) */
const NEUTRAL: Array<[number, number]> = [[-2, 0], [-2, -1], [-2, 1], [-3, 0], [-3, -1], [-3, 1]];

describe("a Mini Meeple counts half a follower", () => {
  it("A8 one small follower ties two Minis: both score the city", () => {
    const g = new Game({
      start: CITY_BOARD,
      draw: ["BA/L", "BA/L", "BA/L", "BA/L", "BA/C", "BA/C", "BA/L", "BA/C", "BA/Ccc"],
    });
    g.placeAndEnd(...NEUTRAL[0]);
    g.placeAndEnd(0, 0); // Betty: Mini 1
    g.placeAndEnd(...NEUTRAL[1]);
    g.placeAndEnd(3, 0); // Betty: Mini 2
    expect(g.minis(1)).toBe(2);
    g.place(...W_ARM, "BA/C", "R90");
    g.deploy("SmallFollower", W_ARM, "City");
    g.endTurn();
    g.place(...E_ARM, "BA/C", "R270");
    g.deploy("MiniFollower", E_ARM, "City");
    g.endTurn();
    g.placeAndEnd(...NEUTRAL[2]);
    g.place(...N_ARM, "BA/C", "R180");
    g.deploy("MiniFollower", N_ARM, "City");
    g.endTurn();
    g.placeAndEnd(...CENTRE, "BA/Ccc"); // Alice completes the 4-tile city
    g.fixture("majority-half-tie", "Completed city: Alice 1 small follower (1), Betty 2 Minis (0.5 + 0.5): a tie, both score 8", [
      "Alice has 8 points",
      "Betty has 8 points",
    ]);
  });

  it("A9 one Mini loses to one small follower", () => {
    const g = new Game({ start: CITY_BOARD, draw: ["BA/L", "BA/L", "BA/C", "BA/C", "BA/CFc.1"] });
    g.placeAndEnd(...NEUTRAL[0]);
    g.placeAndEnd(0, 0); // Betty: Mini
    g.place(...W_ARM, "BA/C", "R90");
    g.deploy("SmallFollower", W_ARM, "City");
    g.endTurn();
    g.place(...E_ARM, "BA/C", "R270");
    g.deploy("MiniFollower", E_ARM, "City");
    g.endTurn();
    g.placeAndEnd(...CENTRE, "BA/CFc.1"); // Alice completes the 3-tile city
    g.fixture("majority-half-lose", "Completed city: Alice 1 small follower (1) beats Betty's 1 Mini (0.5): Alice 6, Betty 0", [
      "Alice has 6 points",
      "Betty has 0 points",
    ]);
  });

  it("A10 a Mini alone owns its road", () => {
    const g = new Game({ start: CITY_BOARD, draw: ["BA/L", "BA/L", "BA/L", "BA/LR", "BA/LR"] });
    g.placeAndEnd(...NEUTRAL[0]);
    g.placeAndEnd(0, 0); // Betty: Mini
    g.placeAndEnd(...NEUTRAL[1]);
    g.place(...W_ARM, "BA/LR", "R270"); // road to the east
    g.deploy("MiniFollower", W_ARM, "Road");
    g.endTurn();
    g.placeAndEnd(...CENTRE, "BA/LR", "R90"); // Alice closes the 2-tile road
    g.fixture("mini-alone-owns", "Completed road with only Betty's Mini on it: Betty scores the road (2)", [
      "Alice has 0 points",
      "Betty has 2 points",
    ]);
  });

  it("A11 a large meeple (2) beats three Minis (1.5)", () => {
    const g = new Game({
      sets: { "basic:1": 1, "inns-and-cathedrals:1": 1 },
      elements: { "big-follower": 1, cathedral: false, inn: false },
      start: CITY_BOARD,
      draw: ["BA/L", "BA/L", "BA/L", "BA/L", "BA/L", "BA/L", "BA/C", "BA/C", "BA/L", "BA/C", "BA/L", "BA/C", "BA/Cccc+"],
    });
    for (const [i, hole] of ([[0, 0], [3, 0], [6, 0]] as Array<[number, number]>).entries()) {
      g.placeAndEnd(...NEUTRAL[i]);
      g.placeAndEnd(...hole); // Betty: a Mini
    }
    expect(g.minis(1)).toBe(3);
    g.place(...W_ARM, "BA/C", "R90");
    g.deploy("BigFollower", W_ARM, "City");
    g.endTurn();
    g.place(...E_ARM, "BA/C", "R270");
    g.deploy("MiniFollower", E_ARM, "City");
    g.endTurn();
    g.placeAndEnd(...NEUTRAL[3]);
    g.place(...N_ARM, "BA/C", "R180");
    g.deploy("MiniFollower", N_ARM, "City");
    g.endTurn();
    g.placeAndEnd(...NEUTRAL[4]);
    g.place(...S_ARM, "BA/C", "R0");
    g.deploy("MiniFollower", S_ARM, "City");
    g.endTurn();
    g.placeAndEnd(...CENTRE, "BA/Cccc+"); // Alice completes the 5-tile city with a pennant
    g.fixture("mini-vs-large", "Completed city: Alice's large meeple (2) beats Betty's 3 Minis (1.5): Alice 12, Betty 0", [
      "Alice has 12 points",
      "Betty has 0 points",
    ]);
  });

  it("A12 a tie of 1 against 2 Minis is broken by a Mini on a hill", () => {
    const g = new Game({
      sets: { "basic:1": 1, "hills-and-sheep:1": 1 },
      elements: { hill: true },
      rules: { "hill-tiebreaker": "at-least-one-follower" },
      start: CITY_BOARD,
      draw: ["BA/L", "BA/L", "BA/L", "BA/L", "BA/C", "HS/CFR.h", "BA/L", "BA/C", "BA/Ccc"],
      extra: ["BA/L"], // under the hill
    });
    g.placeAndEnd(...NEUTRAL[0]);
    g.placeAndEnd(0, 0); // Betty: Mini 1
    g.placeAndEnd(...NEUTRAL[1]);
    g.placeAndEnd(3, 0); // Betty: Mini 2
    g.place(...W_ARM, "BA/C", "R90");
    g.deploy("SmallFollower", W_ARM, "City");
    g.endTurn();
    g.place(...E_ARM, "HS/CFR.h", "R270"); // a hill, the city to the west
    g.deploy("MiniFollower", E_ARM, "City");
    g.endTurn();
    g.placeAndEnd(...NEUTRAL[2]);
    g.place(...N_ARM, "BA/C", "R180");
    g.deploy("MiniFollower", N_ARM, "City");
    g.endTurn();
    g.placeAndEnd(...CENTRE, "BA/Ccc");
    g.fixture(
      "mini-hill-tiebreak",
      "Completed city: Alice 1 small follower, Betty 2 Minis (a tie, 1 : 1), one of Betty's Minis on a hill: Betty wins the tie",
      ["Alice has 0 points", "Betty has 8 points"],
    );
  });
});

// =================================================================================================
// A14, A15, A18, A20 — a Mini with other expansions (Alice alone; she earns a Mini at (0,0) first)
// =================================================================================================

/** the features a figure is offered, as "Feature@x,y" */
const offered = (g: Game, meeple: string): string[] =>
  g.meepleOptions(meeple).map((o) => `${o.feature}@${o.position[0]},${o.position[1]}`);

describe("a Mini Meeple with other expansions", () => {
  it("A14 a Mini may be deployed with a flying machine", () => {
    const g = new Game({
      sets: { "basic:1": 1, "flier:1": 1 },
      start: ring(0, 0),
      draw: ["BA/L", "FL/F.o"],
      players: ["Alice"],
    });
    g.placeAndEnd(0, 0); // a Mini
    g.place(2, 0, "FL/F.o");
    expect(offered(g, "MiniFollower")).toContain("FlyingMachine@2,0");
    g.fixture("mini-flier", "Alice holds a Mini and places a flying machine tile: the Mini is offered, with the flier", [
      "Alice has 0 points",
      `Available actions: ${SMALL}; ${MINI}`,
    ], ["Meeple MiniFollower options: {Field,NL.NR.EL.ER.SL.SR.WL.WR,[2,0]}; {FlyingMachine,I,[2,0]}"]);
  });

  it("A15 a Mini may be deployed through a magic portal", () => {
    const g = new Game({
      sets: { "basic:1": 1, "princess-and-dragon:1": 1 },
      elements: { portal: true },
      start: ring(0, 0),
      draw: ["BA/L", "DG/RRR.g"],
      players: ["Alice"],
    });
    g.placeAndEnd(0, 0); // a Mini
    g.place(-2, 0, "DG/RRR.g", "R90"); // roads N, S, W; field towards the board
    // through the portal: the monasteries of the ring, away from the placed tile
    expect(offered(g, "MiniFollower")).toContain("Monastery@1,1");
    g.fixture("mini-magic-portal", "Alice holds a Mini and places a magic portal tile: the Mini is offered, also through the portal", [
      "Alice has 0 points",
      `Available actions: ${SMALL}; ${MINI}`,
    ]);
  });

  it("A18 a small city with 4 gates that fills a hole earns a Mini", () => {
    const g = new Game({
      sets: { "basic:1": 1, "the-city-gates": 1 },
      start: ring(0, 0),
      draw: ["the-city-gates/gggg", "BA/L"],
      players: ["Alice"],
    });
    g.placeAndEnd(0, 0, "the-city-gates/gggg");
    expect(g.minis(0)).toBe(1);
    g.place(2, 0);
    g.fixture("mini-city-gates-hole", "A city-gates tile (small city, 4 gates) fills a hole: Mini offered on the next turn", [
      "Alice has 0 points",
      `Available actions: ${SMALL}; ${MINI}`,
    ]);
  });

  it("A20 a Mini is never offered an acrobats space", () => {
    const g = new Game({
      sets: { "basic:1": 1, "under-the-big-top-c1": 1 },
      elements: { acrobats: true },
      start: board(ring(0, 0), [["ubtc1/ffrf.ac", 2, 0]]),
      draw: ["BA/L", "BA/L"],
      players: ["Alice"],
    });
    g.placeAndEnd(0, 0); // a Mini
    g.place(2, -1); // next to the acrobats space at (2,0)
    expect(offered(g, "SmallFollower")).toContain("Acrobats@2,0");
    expect(offered(g, "MiniFollower")).not.toContain("Acrobats@2,0");
    g.fixture(
      "mini-not-acrobat",
      "Alice holds a Mini and places a tile next to an acrobats space: only the small follower is offered the acrobats space (WICA ruling 2026-12-08)",
      ["Alice has 0 points", `Available actions: ${SMALL}; ${MINI}`],
      [
        "Meeple SmallFollower options: {Monastery,I,[2,-1]}; {Field,NL.NR.EL.ER.SL.SR.WL.WR,[2,-1]}; {Acrobats,I,[2,0]}",
        "Meeple MiniFollower options: {Monastery,I,[2,-1]}; {Field,NL.NR.EL.ER.SL.SR.WL.WR,[2,-1]}",
      ],
    );
  });
});

// =================================================================================================
// A16, A17, A19, A21, A22 — a Mini comes back, or is used in a phase of its own
// =================================================================================================

/** a tower piece on the tower at (x, y) */
const towerPiece = (g: Game, x: number, y: number) =>
  g.msg("PLACE_TOKEN", { token: "TOWER_PIECE", pointer: { position: [x, y], feature: "Tower", location: "I" } });

/** capture the follower with this id (offered by the tower just raised) */
function capture(g: Game, meepleId: string): State {
  const opts = (g.item("CaptureFollower")?.options ?? []) as Array<{ meepleId: string }>;
  const opt = opts.find((o) => o.meepleId === meepleId);
  if (!opt) throw new Error(`cannot capture ${meepleId}: ${JSON.stringify(g.items())}`);
  return g.msg("CAPTURE_FOLLOWER", { pointer: opt });
}

describe("a Mini Meeple comes back, or is used in a phase of its own", () => {
  it("A16 a captured Mini is bought back with a ransom of 3 and offered again", () => {
    const g = new Game({
      sets: { "basic:1": 1, "tower:1": 1 },
      elements: { tower: 1 },
      start: ring(0, 0),
      draw: ["BA/L", "TO/F", "BA/C", "BA/L", "BA/C", "BA/L", "BA/L", "BA/L", "BA/L"],
    });
    g.placeAndEnd(0, 0); // Alice: a Mini
    g.placeAndEnd(2, 0, "TO/F"); // Betty: a tower foundation
    g.place(0, -2, "BA/C"); // Alice: a city, to have points for the ransom
    g.deploy("SmallFollower", [0, -2], "City");
    g.endTurn();
    g.placeAndEnd(-2, 0); // Betty
    g.placeAndEnd(0, -3, "BA/C", "R180"); // Alice completes the city: 4 points
    g.placeAndEnd(-2, 1); // Betty
    g.place(2, -1);
    g.deploy("MiniFollower", [2, -1], "Monastery"); // Alice's Mini next to the tower
    g.endTurn();
    g.place(-2, -1); // Betty
    towerPiece(g, 2, 0); // height 1: (2,-1) is in range
    capture(g, "0.mini.1");
    g.endTurn();
    expect(g.minis(0)).toBe(0); // in Betty's prison
    g.msg("PAY_RANSOM", { meepleId: "0.mini.1" }); // Alice, before placing her tile
    g.place(-3, 0);
    expect(g.minis(0)).toBe(1);
    g.fixture(
      "mini-tower-ransom",
      "Betty captures Alice's Mini with a tower; Alice pays the ransom (3 of her 4 points to Betty) and the Mini is offered again in her turn",
      ["Alice has 1 points", "Betty has 3 points", `Available actions: ${SMALL}; ${MINI}; TowerPiece,TOWER_PIECE`],
    );
  });

  it("A22 a captured Mini is exchanged for a captured small follower", () => {
    const g = new Game({
      sets: { "basic:1": 1, "tower:1": 1 },
      elements: { tower: 1 },
      start: ring(0, 0),
      draw: ["BA/L", "TO/F", "BA/L", "BA/L", "BA/L", "BA/L", "BA/L"],
    });
    g.placeAndEnd(0, 0); // Alice: a Mini
    g.placeAndEnd(2, 0, "TO/F"); // Betty: a tower foundation
    g.place(2, -1);
    g.deploy("MiniFollower", [2, -1], "Monastery"); // Alice's Mini next to the tower
    g.endTurn();
    g.place(3, 0);
    g.deploy("SmallFollower", [3, 0], "Monastery"); // Betty's follower next to the tower
    g.endTurn();
    g.place(-2, 0); // Alice
    towerPiece(g, 2, 0); // height 1
    capture(g, "1.small.1"); // Alice holds Betty's follower
    g.endTurn();
    g.place(-2, 1); // Betty
    towerPiece(g, 2, 0); // height 2
    capture(g, "0.mini.1"); // Betty captures the Mini: the prisoners are exchanged
    g.endTurn();
    expect(g.minis(0)).toBe(1); // the Mini is back
    expect(g.players()[1].meeples.SmallFollower[0]).toBe(7); // so is Betty's follower
    g.place(-2, -1); // Alice
    g.fixture(
      "mini-tower-exchange",
      "Alice holds Betty's small follower; Betty captures Alice's Mini: the prisoners are exchanged and Alice's Mini is offered again",
      ["Alice has 0 points", "Betty has 0 points", `Available actions: ${SMALL}; ${MINI}; TowerPiece,TOWER_PIECE`],
    );
  });

  it("A17 a Mini eaten by the dragon returns to its owner and does not count as a new award", () => {
    const g = new Game({
      sets: { "basic:1": 1, "princess-and-dragon:1": 1 },
      elements: { dragon: 1, "mini-follower": 1 },
      rules: { "dragon-move": "after-scoring" },
      start: board(ring(0, 0), ring(3, 0)),
      draw: ["BA/L", "DG/F.v", "BA/L", "DG/C.d", "BA/L", "BA/L"],
      players: ["Alice"],
    });
    g.placeAndEnd(0, 0); // a Mini (the cap is 1)
    g.placeAndEnd(-2, 0, "DG/F.v"); // the volcano: the dragon enters at (-2,0)
    g.place(-2, 1);
    g.deploy("MiniFollower", [-2, 1], "Monastery");
    g.endTurn();
    g.place(-3, 0, "DG/C.d", "R270"); // a dragon tile: the dragon moves
    g.pass();
    g.commit(); // the dragon moves after scoring ("dragon-move": "after-scoring")
    // the dragon's 1st step eats the Mini at (-2,1); the rest of its flight goes wherever it can
    for (let i = 0; i < 6 && g.phase === "DragonMovePhase"; i++) {
      const item = g.items()[0];
      const opts = (item.options ?? []) as Array<[number, number]>;
      const to = i === 0 ? [-2, 1] : opts[0];
      g.msg("MOVE_NEUTRAL_FIGURE", { figureId: item.figureId, to });
    }
    g.endTurn();
    expect(g.minis(0)).toBe(1); // eaten, back in Alice's supply
    g.placeAndEnd(3, 0); // a 2nd hole: the cap (1) is reached, nothing earned
    expect(g.minis(0)).toBe(1);
    expect(Object.keys(g.players()[0].meeples)).toContain("MiniFollower");
    g.place(-2, -1);
    g.fixture(
      "mini-dragon-eaten",
      "The dragon eats Alice's Mini: it returns to her supply; filling a 2nd hole (cap 1) earns no 2nd Mini; the Mini is offered",
      ["Alice has 0 points", `Available actions: ${SMALL}; ${MINI}`],
      ["Alice has 1 MiniFollower in supply"],
    );
  });

  it("A19 a crop circle (deploy) offers the Mini as well", () => {
    const g = new Game({
      sets: { "basic:1": 1, "corn-circles/1": 1 },
      start: ring(0, 0),
      draw: ["BA/L", "BA/LR", "CC.1/Rr"],
      players: ["Alice"],
    });
    g.placeAndEnd(0, 0); // a Mini
    g.place(2, 0, "BA/LR", "R270"); // a road going east
    g.deploy("SmallFollower", [2, 0], "Road");
    g.endTurn();
    g.place(0, -2, "CC.1/Rr", "R180"); // a road crop circle
    g.pass();
    g.commit();
    g.msg("CIRCLE_REMOVE_OR_DEPLOY", { value: "DEPLOY" });
    g.fixture("mini-corn-circle", "Road crop circle, deploy: Alice (follower on a road, a Mini in supply) is offered the Mini too", [
      "Alice has 0 points",
      `Available actions: ${SMALL}; ${MINI}`,
    ]);
  });

  it("A21 a Mini earned with the 1st tile of a builder double turn is offered with the 2nd tile", () => {
    const g = new Game({
      sets: { "basic:1": 1, "traders-and-builders:1": 1 },
      elements: { builder: 1 },
      start: ring(0, 0).filter(([, x, y]) => !(x === 1 && y === 0)),
      draw: ["BA/RFr", "BA/RFr", "BA/LR", "BA/L"],
      players: ["Alice"],
    });
    g.place(1, 0, "BA/RFr"); // a road W-E, towards the empty hole
    g.deploy("SmallFollower", [1, 0], "Road");
    g.endTurn();
    g.place(2, 0, "BA/RFr"); // the road goes on
    g.deploy("Builder", [2, 0], "Road");
    g.endTurn();
    g.place(0, 0, "BA/LR", "R270"); // fills the hole AND extends the builder's road
    expect(g.minis(0)).toBe(1);
    expect(g.actions()).not.toContain(MINI); // not in the turn part that earned it
    g.endTurn();
    g.place(2, -1); // the 2nd tile of the double turn
    g.fixture(
      "mini-builder-second-tile",
      "Alice fills a hole with a tile extending her builder's road: the Mini is offered with the 2nd tile of the double turn (WICA ruling 2026-12-08)",
      ["Alice has 0 points", `Available actions: ${SMALL}; ${MINI}`],
    );
  });
});
