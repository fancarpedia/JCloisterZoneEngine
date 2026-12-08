// The Obelisk (fan expansion) — wikicarpedia.com/car/The_Obelisk_(Fan_Expansion) — and little
// buildings scored by the special figures that score an area of tiles (Obelisk, Windmill,
// Děčínský Sněžník).
//
// Every test here is ALSO a test-runner fixture: the game is set up the way a saved `.jcz` is
// (real tile sets, per-tile counts in `tiles`, a forced draw order with `endTurn`), every move is
// recorded, and each test ends with `.jcz` assertions (`<Player> has N points`,
// `Available actions: …`) that are checked here as well. Setting OBELISK_WRITE_JCZ=1 writes them
// to engine-tests/obelisk/*.jcz and engine-tests/little-bulldings/*.jcz (run by jcz.test.ts and by
// the FanCloisterZone Test Runner).
//
// Boards are built from `start` (preplaced without legality checks, but the edges must still
// match) plus a forced draw order, so nothing depends on the shuffle. BA/L is a monastery with one
// field over the whole tile: it fits anywhere at R0, and every corner of it is a field corner.
// Nobody stands on the monasteries, so they never score. The obelisk always goes on the junction
// north-west of (0,0); its 4×4 area is x, y ∈ −2…1 (Obelisk.RANGE_POSITIONS).
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { DOMParser } from "@xmldom/xmldom";
import { afterAll, describe, it, expect } from "vitest";
import { setDomParserFactory, type XmlDOMParser } from "../XmlUtils.js";
import { Engine } from "./Engine.js";

setDomParserFactory(() => new DOMParser() as unknown as XmlDOMParser);

const REPO = process.cwd();
const XMLS_DIR = join(REPO, "xmls");
const NAMES = ["Alice", "Bob"];

/** the XML file of a set id, resolved as jcz.test.ts resolves it */
function setXmlFile(key: string): string {
  const base = key.split(":")[0].split("/")[0];
  const underscored = base.replace(/-/g, "_") + ".xml";
  return existsSync(join(XMLS_DIR, underscored)) ? underscored : base + ".xml";
}

type State = Record<string, unknown>;
type Ptr = { position: [number, number]; feature: string; location: string };
type Item = Record<string, unknown> & { type: string; meeple?: string; source?: string; options?: unknown[] };
type PointsEntry = { player: number; points: number; name: string } & Record<string, unknown>;
type PlayerState = { points: number; meeples: Record<string, [number, string]>; tokens: Record<string, { count: number }> };
type Turn = { turn: number; player: number; events: Array<Record<string, unknown> & { type: string }> };
/** a start tile: [tile, x, y, rotation] */
type Tile = [string, number, number, string?];
type Msg = { type: string; payload: Record<string, unknown>; player?: number };

/** every position of the obelisk area (junction north-west of (0,0)) */
const AREA: Array<[number, number]> = [];
for (let x = -2; x <= 1; x++) for (let y = -2; y <= 1; y++) AREA.push([x, y]);
/** BA/L on every area position but the given ones */
const areaExcept = (...skip: Array<[number, number]>): Tile[] =>
  AREA.filter(([x, y]) => !skip.some(([sx, sy]) => sx === x && sy === y)).map(([x, y]) => ["BA/L", x, y] as Tile);

/** a 4-tile junction around the NW corner of (0,0), the 4th tile placed by player 0 */
const JUNCTION: Tile[] = [["BA/L", -1, -1], ["BA/L", 0, -1], ["BA/L", -1, 0]];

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
  addons?: Record<string, number>;
  /** the tiles drawn, in order; the game ends after the last one (`endTurn`) */
  draw: string[];
  start: Tile[];
  elements?: Record<string, unknown>;
  rules?: Record<string, unknown>;
  players?: number;
  initialRandom?: number;
}

const FIXTURES: Array<{ dir: string; name: string; jcz: Record<string, unknown> }> = [];

class Game {
  private readonly engine: Engine;
  private readonly setup: Record<string, unknown>;
  private readonly playersCount: number;
  private readonly initialRandom: number;
  private readonly annotations: Record<string, unknown>;
  private readonly replay: Msg[] = [];
  state: State;

  constructor(opts: GameOpts) {
    this.engine = new Engine(() => "");
    const sets = opts.sets ?? { "basic:1": 1 };
    // per-tile counts: just the tiles this game uses (the start tiles come out of the pack too);
    // the sets' other tiles stay in the pack, but the forced draw order and `endTurn` mean they
    // are never drawn
    const tiles: Record<string, number> = {};
    for (const t of [...opts.draw, ...opts.start.map((s) => s[0])]) tiles[t] = (tiles[t] ?? 0) + 1;
    this.playersCount = opts.players ?? 2;
    this.initialRandom = opts.initialRandom ?? 0.5191767944266055;
    this.annotations = { drawOrder: opts.draw, endTurn: opts.draw.length };
    this.setup = {
      sets,
      tiles,
      elements: { "small-follower": 7, farmers: true, obelisk: 1, ...(opts.elements ?? {}) },
      rules: opts.rules ?? {},
      timer: null,
      start: opts.start.map(([tile, x, y, r]) => ({
        tile,
        x,
        y,
        rotation: ["R0", "R90", "R180", "R270"].indexOf(r ?? "R0") * 90,
      })),
      options: {},
      ...(opts.addons ? { addons: opts.addons } : {}),
    };
    (this.engine as unknown as { tileDefinitions: string[] }).tileDefinitions = Object.keys(sets).map((k) =>
      readFileSync(resolve(join(XMLS_DIR, setXmlFile(k))), "utf8"),
    );
    this.state = this.engineSend({
      type: "GAME_SETUP",
      payload: {
        initialRandom: this.initialRandom,
        players: this.playersCount,
        playerSlots: [...Array(this.playersCount).keys()],
        gameAnnotations: this.annotations,
        sets,
        tiles,
        elements: this.setup.elements,
        rules: this.setup.rules,
        start: this.setup.start,
      },
    });
    if (this.state.type === "ERROR") throw new Error(JSON.stringify(this.state));
  }

  private engineSend(msg: unknown): State {
    this.state = JSON.parse(this.engine.processInput(JSON.stringify(msg))!) as State;
    return this.state;
  }

  /** a move, recorded for the fixture */
  send(msg: Msg): State {
    this.replay.push(msg);
    return this.engineSend(msg);
  }

  get player(): number {
    return (this.state.action as { player: number }).player;
  }

  items(): Item[] {
    const action = this.state.action as { items?: Item[] } | null;
    return action?.items ?? [];
  }

  /** the action descriptors offered now, as the `.jcz` `Available actions:` line lists them */
  actions(): string[] {
    return this.items().map(describeAction);
  }

  /** the `Available actions:` assertion for what is offered now */
  availableActions(): string {
    return `Available actions: ${this.actions().join("; ") || "none"}`;
  }

  item(type: string, extra: (i: Item) => boolean = () => true): Item | undefined {
    return this.items().find((i) => i.type === type && extra(i));
  }

  place(x: number, y: number, tileId = "BA/L", rotation = "R0"): State {
    return this.send({ type: "PLACE_TILE", payload: { tileId, rotation, position: [x, y] }, player: this.player });
  }

  meepleOptions(meeple: string): Ptr[] {
    return (this.item("Meeple", (i) => i.meeple === meeple)?.options ?? []) as Ptr[];
  }

  /** deploy the figure on its first option (at (x, y) / on that feature when given) */
  deploy(meeple: string, at?: [number, number], feature?: string): State {
    const opts = this.meepleOptions(meeple).filter(
      (o) => (!at || (o.position[0] === at[0] && o.position[1] === at[1])) && (!feature || o.feature === feature),
    );
    if (opts.length === 0) throw new Error(`no ${meeple} option at ${String(at)}: ${JSON.stringify(this.items())}`);
    const id = this.players()[this.player].meeples[meeple][1];
    return this.send({ type: "DEPLOY_MEEPLE", payload: { pointer: opts[0], meepleId: id }, player: this.player });
  }

  obelisk(at: [number, number] = [0, 0]): State {
    return this.deploy("Obelisk", at);
  }

  /** a little building on the tile just placed */
  building(token: "LB_SHED" | "LB_HOUSE" | "LB_TOWER"): State {
    const item = this.item("LittleBuilding")!;
    return this.send({ type: "PLACE_TOKEN", payload: { token, pointer: item.position }, player: this.player });
  }

  pass(): State {
    return this.send({ type: "PASS", payload: {}, player: this.player });
  }

  commit(): State {
    return this.send({ type: "COMMIT", payload: { random: 0.0 }, player: this.player });
  }

  /** finish the turn: pass whatever is offered, commit, until the next tile (or game over) */
  endTurn(): State {
    for (let i = 0; i < 10 && this.state.phase !== "TilePhase" && this.state.phase !== "GameOverPhase"; i++) {
      const action = this.state.action as { canPass?: boolean } | null;
      if (action?.canPass && this.items().length > 0) this.pass();
      else this.commit();
    }
    return this.state;
  }

  /** place a tile and end the turn without doing anything else */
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

  inSupply(i: number, meeple: string): number {
    return this.players()[i].meeples[meeple]?.[0] ?? 0;
  }

  deployed(id: string): boolean {
    return JSON.stringify(this.state.deployedMeeples ?? []).includes(`"${id}"`);
  }

  where(id: string): { feature: string; position: [number, number] } | undefined {
    return (this.state.deployedMeeples as Array<{ id: string; feature: string; position: [number, number] }>).find(
      (m) => m.id === id,
    );
  }

  /** every points entry in the whole history */
  allPoints(): PointsEntry[] {
    return (this.state.history as Turn[])
      .flatMap((t) => t.events)
      .filter((e) => e.type === "points")
      .flatMap((e) => e.points as PointsEntry[]);
  }

  /**
   * Check the `.jcz` assertions on the state now (as jcz.test.ts checks them) and keep the game
   * as the test-runner fixture `engine-tests/<dir>/<name>.jcz`.
   */
  fixture(dir: string, name: string, description: string, assertions: string[]): void {
    for (const a of assertions) {
      const score = /^(.+?) has (-?\d+) points?$/.exec(a);
      const acts = /^Available actions?:(.*)$/i.exec(a);
      if (score) {
        expect(this.points(NAMES.indexOf(score[1])), a).toBe(parseInt(score[2], 10));
      } else if (acts) {
        const body = acts[1].trim();
        const want = body === "none" ? [] : body.split(";").map((x) => x.trim());
        expect([...this.actions()].sort(), a).toEqual([...want].sort());
      } else {
        throw new Error("not a test-runner assertion: " + a);
      }
    }
    let clock = 0;
    FIXTURES.push({
      dir,
      name,
      jcz: {
        appVersion: "7.3.0-alpha.1",
        gameId: name,
        name: "",
        initialRandom: this.initialRandom,
        created: "2026-12-08T00:00:00.000Z",
        clock: 1000 * (this.replay.length + 1),
        test: { description, assertions },
        setup: this.setup,
        players: NAMES.slice(0, this.playersCount).map((n, slot) => ({ name: n, slot })),
        gameAnnotations: this.annotations,
        replay: this.replay.map((m) => ({ ...m, clock: (clock += 1000) })),
      },
    });
  }
}

afterAll(() => {
  if (!process.env.OBELISK_WRITE_JCZ) return;
  for (const f of FIXTURES) {
    writeFileSync(join(REPO, "engine-tests", f.dir, `${f.name}.jcz`), JSON.stringify(f.jcz, null, 2) + "\n");
  }
});

const LB = "little-bulldings";
const OB = "obelisk";

// ---------------------------------------------------------------------------------------------
// Part A — little buildings for the special figures that score an area
// ---------------------------------------------------------------------------------------------

describe("Little buildings on a special figure's area (Part A)", () => {
  /** 13 area tiles preplaced; (1,0), (0,0) and (1,1) are played */
  const fullArea = (rules: Record<string, unknown>, extraDraw: string[] = []) =>
    new Game({
      start: areaExcept([0, 0], [1, 1], [1, 0]),
      draw: ["BA/L", "BA/L", "BA/L", ...extraDraw, "BA/L"],
      elements: { "little-buildings": 1 },
      rules,
    });

  it("L1 obelisk completed with a shed in the area (1/1/1): 16 tiles + 1 building = 17", () => {
    const g = fullArea({ "little-buildings-scoring": "1/1/1" });
    g.place(1, 0);
    g.building("LB_SHED"); // Alice's own shed in the area
    g.endTurn();
    g.placeAndEnd(-3, 0); // Bob, outside the area
    g.place(0, 0);
    g.obelisk();
    g.endTurn();
    g.placeAndEnd(1, 1); // Bob places the 16th tile
    const lb = g.allPoints().filter((p) => p.player === 0 && JSON.stringify(p).includes("little-buildings"));
    expect(lb).toHaveLength(1); // one bonus line, for the obelisk's owner
    expect(lb[0].points).toBe(1);
    expect(lb[0].name).toBe("obelisk");
    g.fixture(LB, "lb-obelisk-completed", "Obelisk completed with a shed in its area (1/1/1): 16 tiles + 1 = 17", [
      "Alice has 17 points",
      "Bob has 0 points",
    ]);
  });

  it("L2 obelisk incomplete at the end, 9 tiles + a house (3/2/1): 9 + 2 = 11", () => {
    const g = new Game({
      start: [...JUNCTION, ["BA/L", -2, -2], ["BA/L", -2, -1], ["BA/L", -2, 0], ["BA/L", -1, -2]],
      draw: ["BA/L", "BA/L", "BA/L"],
      elements: { "little-buildings": 1 },
      rules: { "little-buildings-scoring": "3/2/1" },
    });
    g.place(1, -1);
    g.building("LB_HOUSE");
    g.endTurn();
    g.placeAndEnd(-3, 0); // Bob, outside the area
    g.place(0, 0);
    g.obelisk();
    g.endTurn(); // last tile: final scoring
    expect(g.state.phase).toBe("GameOverPhase");
    expect(g.allPoints().find((p) => p.player === 0 && JSON.stringify(p).includes("little-buildings"))?.name).toBe(
      "obelisk.incomplete",
    );
    g.fixture(LB, "lb-obelisk-final-scoring", "Obelisk incomplete at the end, 9 tiles + a house (3/2/1): 9 + 2 = 11", [
      "Alice has 11 points",
      "Bob has 0 points",
    ]);
  });

  it("L3 only the buildings inside the area count: 16 + 1 (the one outside does not)", () => {
    const g = fullArea({ "little-buildings-scoring": "1/1/1" }, ["BA/L"]);
    g.place(1, 0);
    g.building("LB_SHED"); // inside
    g.endTurn();
    g.place(2, 0);
    g.building("LB_HOUSE"); // Bob's, just outside the area (x = 2)
    g.endTurn();
    g.place(0, 0);
    g.obelisk();
    g.endTurn();
    g.placeAndEnd(1, 1);
    g.fixture(LB, "lb-obelisk-outside-area", "Obelisk: a building just outside its area does not count: 16 + 1 = 17", [
      "Alice has 17 points",
      "Bob has 0 points",
    ]);
  });

  it("L4 an opponent's building in the area counts too (buildings belong to no one): 16 + 1", () => {
    const g = new Game({
      start: areaExcept([0, 0], [1, 1], [1, 0]),
      draw: ["BA/L", "BA/L", "BA/L", "BA/L"],
      elements: { "little-buildings": 1 },
      rules: { "little-buildings-scoring": "1/1/1" },
    });
    g.place(0, 0);
    g.obelisk();
    g.endTurn();
    g.place(1, 0);
    g.building("LB_TOWER"); // Bob's tower in Alice's obelisk area
    g.endTurn();
    g.placeAndEnd(-3, 0);
    g.placeAndEnd(1, 1); // Bob completes the area
    g.fixture(LB, "lb-obelisk-opponents-building", "Obelisk: the opponent's building in its area counts for the obelisk: 16 + 1 = 17", [
      "Alice has 17 points",
      "Bob has 0 points",
    ]);
  });

  it("L5 Děčínský Sněžník completed (5 tiles) with a tower (3/2/1): 5 + 3 = 8", () => {
    const g = new Game({
      start: [["BA/L", -1, 0], ["BA/L", 0, -1]],
      draw: ["BA/L", "BA/L", "BA/L", "BA/L"],
      elements: { obelisk: 0, "decinsky-sneznik": 1, "little-buildings": 1 },
      rules: { "little-buildings-scoring": "3/2/1" },
    });
    g.place(0, 0);
    g.deploy("DecinskySneznik", [0, 0]);
    g.endTurn();
    g.place(1, 0);
    g.building("LB_TOWER"); // Bob's tower next to it
    g.endTurn();
    g.placeAndEnd(2, 0); // outside the range
    g.placeAndEnd(0, 1); // Bob places the 5th tile
    g.fixture(LB, "lb-decinsky-sneznik-completed", "Děčínský Sněžník completed (5 tiles) with a tower (3/2/1): 5 + 3 = 8", [
      "Alice has 8 points",
      "Bob has 0 points",
    ]);
  });

  it("L6 Děčínský Sněžník incomplete at the end: 0, no little-building points either", () => {
    const g = new Game({
      start: [["BA/L", -1, 0], ["BA/L", 0, -1]],
      draw: ["BA/L", "BA/L"],
      elements: { obelisk: 0, "decinsky-sneznik": 1, "little-buildings": 1 },
      rules: { "little-buildings-scoring": "3/2/1" },
    });
    g.place(0, 0);
    g.deploy("DecinskySneznik", [0, 0]);
    g.endTurn();
    g.place(1, 0);
    g.building("LB_TOWER");
    g.endTurn(); // last tile: final scoring
    expect(g.state.phase).toBe("GameOverPhase");
    expect(g.allPoints().some((p) => JSON.stringify(p).includes("little-buildings"))).toBe(false);
    g.fixture(LB, "lb-decinsky-sneznik-final-scoring", "Děčínský Sněžník incomplete at the end: 0, its little buildings neither", [
      "Alice has 0 points",
      "Bob has 0 points",
    ]);
  });

  it("L7 windmill completed (9 tiles) with 2 buildings (1/1/1): 9 + 2 = 11", () => {
    const g = new Game({
      start: [["BA/L", -2, 0], ["BA/L", -1, 0], ["BA/L", 0, -1], ["BA/L", 0, -2], ["BA/L", 0, 2]],
      draw: ["BA/L", "BA/L", "BA/L", "BA/L"],
      elements: { obelisk: 0, windmill: 1, "little-buildings": 1 },
      rules: { "little-buildings-scoring": "1/1/1" },
    });
    g.place(0, 0);
    g.deploy("Windmill", [0, 0]);
    g.endTurn();
    g.place(1, 0);
    g.building("LB_SHED"); // Bob's
    g.endTurn();
    g.place(2, 0);
    g.building("LB_HOUSE"); // Alice's, also in the windmill's cross
    g.endTurn();
    g.placeAndEnd(0, 1); // Bob places the 9th tile
    g.fixture(LB, "lb-windmill-completed", "Windmill completed (9 tiles) with 2 buildings (1/1/1): 9 + 2 = 11", [
      "Alice has 11 points",
      "Bob has 0 points",
    ]);
  });

  it("L8 windmill incomplete at the end, 5 tiles + a shed (1/1/1): 5 + 1 = 6", () => {
    const g = new Game({
      start: [["BA/L", -2, 0], ["BA/L", -1, 0], ["BA/L", 0, -1]],
      draw: ["BA/L", "BA/L"],
      elements: { obelisk: 0, windmill: 1, "little-buildings": 1 },
      rules: { "little-buildings-scoring": "1/1/1" },
    });
    g.place(0, 0);
    g.deploy("Windmill", [0, 0]);
    g.endTurn();
    g.place(1, 0);
    g.building("LB_SHED");
    g.endTurn(); // last tile: final scoring
    expect(g.state.phase).toBe("GameOverPhase");
    g.fixture(LB, "lb-windmill-final-scoring", "Windmill incomplete at the end, 5 tiles + a shed (1/1/1): 5 + 1 = 6", [
      "Alice has 6 points",
      "Bob has 0 points",
    ]);
  });

  it("L9 flowers and little buildings on one obelisk: flowers 3 unchanged, + the shed", () => {
    // village-life/flowers-obelisk.jcz with a shed on the first tile: one player, who draws the
    // blue flower token; the obelisk's area holds 6 tiles at the end and one blue flower field
    const g = new Game({
      sets: { "basic:1": 1, "village-life": 1 },
      addons: { "village-life": 0 },
      start: [["BA/RCr", 0, 0]],
      draw: ["BA/L", "BA/L", "BA/L", "BA/L", "village-life/fcrc.f2w"],
      elements: { flowers: true, "little-buildings": 1 },
      rules: { "little-buildings-scoring": "1/1/1" },
      players: 1,
      initialRandom: 0.0,
    });
    g.place(0, 1);
    g.building("LB_SHED");
    g.endTurn();
    g.placeAndEnd(-1, 1);
    g.placeAndEnd(-1, 2);
    g.place(0, 2);
    g.obelisk([0, 2]);
    g.endTurn();
    g.placeAndEnd(1, 2, "village-life/fcrc.f2w", "R270");
    expect(g.state.phase).toBe("GameOverPhase");
    const pts = g.allPoints();
    expect(pts.filter((p) => p.name === "flowers").map((p) => p.points)).toEqual([3]);
    expect(pts.filter((p) => JSON.stringify(p).includes("little-buildings")).map((p) => p.points)).toEqual([1]);
    g.fixture(LB, "lb-and-flowers-obelisk", "Obelisk with flowers and a shed: 6 tiles + blue flowers 3 + shed 1 = 10", [
      "Alice has 10 points",
    ]);
  });
});

// ---------------------------------------------------------------------------------------------
// Part B — the Obelisk rules
// ---------------------------------------------------------------------------------------------

describe("The Obelisk", () => {
  it("O1 only where 4 field corners meet: a junction with a city corner offers no obelisk", () => {
    // (-1,-1) is a city on S + E (BA/Cc.1 turned R180): its SE corner — the junction's — is city;
    // the city goes on into (0,-1) and (-1,0) (BA/Cc.1, city N + W), whose other edges are fields
    const g = new Game({
      start: [["BA/Cc.1", -1, -1, "R180"], ["BA/Cc.1", 0, -1], ["BA/Cc.1", -1, 0]],
      draw: ["BA/L", "BA/L"],
    });
    g.place(0, 0);
    expect(g.actions()).not.toContain("Meeple,Obelisk");
    g.fixture(OB, "obelisk-not-on-city-corner", "No obelisk on a junction where one corner is a city", [
      "Available actions: Meeple,SmallFollower",
    ]);
  });

  it("O1 (control) the same junction of 4 field corners offers it", () => {
    const g = new Game({ start: JUNCTION, draw: ["BA/L", "BA/L"] });
    g.place(0, 0);
    expect(g.meepleOptions("Obelisk").map((o) => o.position)).toEqual([[0, 0]]);
    g.fixture(OB, "obelisk-on-four-field-corners", "The obelisk is offered on a junction of 4 field corners", [
      "Available actions: Meeple,SmallFollower; Meeple,Obelisk",
    ]);
  });

  it("O2 the obelisk is placed instead of a follower: not both", () => {
    const g = new Game({ start: JUNCTION, draw: ["BA/L", "BA/L"] });
    g.place(0, 0);
    g.obelisk();
    expect(g.actions().filter((a) => a.startsWith("Meeple"))).toEqual([]);
    g.fixture(OB, "obelisk-instead-of-follower", "After the obelisk no follower may be placed", [g.availableActions()]);
  });

  it("O3 the Phantom may still be placed after the obelisk", () => {
    const g = new Game({ start: JUNCTION, draw: ["BA/L", "BA/L"], elements: { phantom: 1 } });
    g.place(0, 0);
    g.obelisk();
    if (g.state.phase !== "PhantomPhase") g.commit();
    expect(g.state.phase).toBe("PhantomPhase");
    g.fixture(OB, "obelisk-then-phantom", "The Phantom may still be placed after the obelisk", [
      "Available actions: Meeple,Phantom",
    ]);
  });

  it("O4 completed by an opponent's tile: the owner scores 16 in that turn, the obelisk is back in supply", () => {
    const g = new Game({
      start: [...areaExcept([0, 0], [1, 1]), ["BA/L", 2, 0]],
      draw: ["BA/L", "BA/L", "BA/L"],
    });
    g.place(0, 0);
    g.obelisk();
    g.endTurn();
    expect(g.inSupply(0, "Obelisk")).toBe(0);
    g.placeAndEnd(1, 1); // Bob places the 16th tile
    expect(g.points(0)).toBe(16);
    expect(g.inSupply(0, "Obelisk")).toBe(1);
    expect(g.deployed("0.obelisk.1")).toBe(false);
    // Alice's next turn: a new full junction (NW of (2,1)) — the obelisk is offered again
    g.place(2, 1);
    g.fixture(OB, "obelisk-completed-by-opponent", "Bob places the 16th tile: Alice scores 16, her obelisk is back and offered again", [
      "Alice has 16 points",
      "Bob has 0 points",
      "Available actions: Meeple,SmallFollower; Meeple,Obelisk",
    ]);
  });

  it("O5 builder double turn: the obelisk is offered on both tiles of the turn", () => {
    // a road W–E along y = 0 (BA/RFr: fields north and south of it), fields above it along y = -1
    const g = new Game({
      start: [["BA/L", -1, -1], ["BA/L", 0, -1], ["BA/L", 1, -1], ["BA/L", 2, -1], ["BA/L", 3, -1], ["BA/L", 4, -1], ["BA/RFr", 0, 0]],
      draw: ["BA/RFr", "BA/L", "BA/RFr", "BA/L", "BA/RFr", "BA/RFr"],
      elements: { builder: 1 },
    });
    g.place(1, 0, "BA/RFr");
    g.deploy("SmallFollower", [1, 0], "Road");
    g.endTurn();
    g.placeAndEnd(-2, -1);
    g.place(2, 0, "BA/RFr");
    g.deploy("Builder", [2, 0], "Road");
    g.endTurn();
    g.placeAndEnd(-3, -1);
    g.place(3, 0, "BA/RFr"); // extends the builder's road: a second tile follows
    expect(g.meepleOptions("Obelisk").map((o) => o.position)).toEqual([[3, 0]]);
    g.endTurn();
    expect(g.player).toBe(0); // the builder's extra tile
    g.place(4, 0, "BA/RFr");
    expect(g.meepleOptions("Obelisk").map((o) => o.position)).toEqual([[4, 0]]);
    g.fixture(OB, "obelisk-builder-second-tile", "Builder double turn: the obelisk is offered on the second tile too", [
      g.availableActions(),
    ]);
  });

  it("O6 the Tower captures the follower beside the obelisk, never the obelisk", () => {
    const g = new Game({
      sets: { "basic:1": 1, "tower:1": 1 },
      start: [...JUNCTION],
      draw: ["BA/L", "BA/L", "BA/L", "TO/F"],
      elements: { tower: 1 },
    });
    g.place(1, -1);
    g.deploy("SmallFollower", [1, -1], "Monastery"); // in line with the tower, 1 away
    g.endTurn();
    g.placeAndEnd(-2, 0);
    g.place(0, 0);
    g.obelisk(); // in line with the tower, 1 away
    g.endTurn();
    g.place(1, 0, "TO/F");
    g.send({
      type: "PLACE_TOKEN",
      payload: { token: "TOWER_PIECE", pointer: { position: [1, 0], feature: "Tower", location: "I" } },
      player: g.player,
    });
    const capture = JSON.stringify(g.item("CaptureFollower")?.options ?? []);
    expect(capture).toContain("0.small.1");
    expect(capture).not.toContain("0.obelisk.1");
    g.fixture(OB, "obelisk-tower-captures-follower-only", "Tower beside the obelisk and a follower: a capture is offered (for the follower)", [
      "Available actions: CaptureFollower",
    ]);
  });

  it("O6 the Tower with only the obelisk in range offers no capture at all", () => {
    const g = new Game({
      sets: { "basic:1": 1, "tower:1": 1 },
      start: [...JUNCTION],
      draw: ["BA/L", "TO/F"],
      elements: { tower: 1 },
    });
    g.place(0, 0);
    g.obelisk();
    g.endTurn();
    g.place(1, 0, "TO/F");
    g.send({
      type: "PLACE_TOKEN",
      payload: { token: "TOWER_PIECE", pointer: { position: [1, 0], feature: "Tower", location: "I" } },
      player: g.player,
    });
    expect(g.actions()).not.toContain("CaptureFollower");
    g.fixture(OB, "obelisk-tower-no-capture", "Tower next to the obelisk alone: no capture offered", [g.availableActions()]);
  });

  it("O7 the Dragon does not eat the obelisk when it moves onto its tile", () => {
    const g = new Game({
      sets: { "basic:1": 1, "princess-and-dragon:1": 1 },
      start: [...JUNCTION],
      draw: ["BA/L", "DG/F.v", "BA/L", "DG/C.d"],
      elements: { dragon: 1 },
    });
    g.place(0, 0);
    g.obelisk();
    g.endTurn();
    g.placeAndEnd(1, 0, "DG/F.v"); // the dragon appears at (1,0)
    g.placeAndEnd(-2, 0);
    g.place(-1, 1, "DG/C.d", "R180"); // a dragon tile: the dragon moves
    for (let i = 0; i < 10 && !g.item("MoveDragon"); i++) {
      if ((g.state.action as { canPass?: boolean } | null)?.canPass && g.items().length > 0) g.pass();
      else g.commit();
    }
    expect(g.item("MoveDragon")!.options).toContainEqual([0, 0]);
    g.send({ type: "MOVE_NEUTRAL_FIGURE", payload: { figureId: "dragon.1", to: [0, 0] }, player: g.player });
    expect(g.deployed("0.obelisk.1")).toBe(true);
    // the rest of the dragon's moves (wherever it can go), then the game ends
    for (let i = 0; i < 6 && g.item("MoveDragon"); i++) {
      const to = (g.item("MoveDragon")!.options as Array<[number, number]>)[0];
      g.send({ type: "MOVE_NEUTRAL_FIGURE", payload: { figureId: "dragon.1", to }, player: g.player });
    }
    g.endTurn();
    expect(g.state.phase).toBe("GameOverPhase");
    expect(g.deployed("0.obelisk.1")).toBe(true);
    // final scoring: the obelisk is still there and scores the 7 tiles of its area
    g.fixture(OB, "obelisk-not-eaten-by-dragon", "The dragon moves onto the obelisk's tile; the obelisk stays and scores its 7 tiles at the end", [
      "Alice has 7 points",
      "Bob has 0 points",
    ]);
  });

  it("O8 the obelisk may go on a corner of a volcano tile (no follower on the volcano tile)", () => {
    const g = new Game({
      sets: { "basic:1": 1, "princess-and-dragon:1": 1 },
      start: [...JUNCTION],
      draw: ["DG/F.v", "BA/L"],
      elements: { dragon: 1 },
    });
    g.place(0, 0, "DG/F.v");
    expect(g.meepleOptions("Obelisk").map((o) => o.position)).toEqual([[0, 0]]);
    expect(g.meepleOptions("SmallFollower").filter((o) => o.position[0] === 0 && o.position[1] === 0)).toEqual([]);
    g.fixture(OB, "obelisk-on-volcano-corner", "The obelisk may go on a corner of a volcano tile", [g.availableActions()]);
  });

  /** Alice's obelisk at (0,0), then Alice places a festival tile next to it */
  const festival = (rules: Record<string, unknown>) => {
    const g = new Game({
      sets: { "basic:1": 1, festival: 1 },
      start: [...JUNCTION],
      draw: ["BA/L", "BA/L", "FE/CFR"],
      elements: { festival: true },
      rules,
    });
    g.place(0, 0);
    g.obelisk();
    g.endTurn();
    g.placeAndEnd(-2, 0);
    g.place(1, 0, "FE/CFR");
    return g;
  };

  it("O9 a festival may return the obelisk (rule festival-return = meeple, the default)", () => {
    const g = festival({});
    const ret = g.item("ReturnMeeple", (i) => i.source === "FESTIVAL");
    expect(JSON.stringify(ret?.options ?? [])).toContain("0.obelisk.1");
    g.fixture(OB, "obelisk-festival-returns", "Festival (return any meeple): the obelisk, Alice's only figure, may be returned", [
      g.availableActions(),
    ]);
  });

  it("O9 with festival-return = follower the obelisk is not returned", () => {
    const g = festival({ "festival-return": "follower" });
    expect(g.actions()).not.toContain("ReturnMeeple,FESTIVAL");
    g.fixture(OB, "obelisk-festival-followers-only", "Festival (return a follower): the obelisk may not be returned", [
      g.availableActions(),
    ]);
  });

  it("O10 completing an obelisk does not score a castle next to its area", () => {
    // a 2-tile city at (2,-1)+(2,0) (BA/C: city N only, the rest field) beside the area
    const g = new Game({
      start: [...areaExcept([0, 0], [1, 1]), ["BA/C", 2, -1, "R180"]],
      draw: ["BA/L", "BA/C", "BA/L", "BA/L", "BA/L"],
      elements: { castle: 3 },
    });
    g.place(0, 0);
    g.obelisk();
    g.endTurn();
    g.place(2, 0, "BA/C");
    g.deploy("SmallFollower", [2, 0], "City"); // Bob closes the small city with a knight in it…
    if (!g.item("Castle")) g.commit();
    const castle = g.item("Castle");
    expect(castle).toBeDefined(); // …and makes it a castle
    g.send({ type: "PLACE_TOKEN", payload: { token: "CASTLE", pointer: (castle!.options as Ptr[])[0] }, player: g.player });
    g.endTurn();
    expect(g.points(1)).toBe(0);
    g.placeAndEnd(-3, 0);
    g.placeAndEnd(1, 1); // Bob completes Alice's obelisk area, next to his castle
    expect(g.deployed("1.small.1")).toBe(true); // the knight is still in the castle
    g.fixture(OB, "obelisk-does-not-score-castle", "Completing the obelisk next to a castle: Alice 16, the castle does not score", [
      "Alice has 16 points",
      "Bob has 0 points",
    ]);
  });

  it("O11 the obelisk gets no points from a Big Top scoring next to it", () => {
    const g = new Game({
      sets: { "basic:1": 1, "under-the-big-top:1": 1 },
      start: [...JUNCTION],
      draw: ["BA/L", "BT/ffrf.bt"],
      elements: { "big-top": 1 },
    });
    g.place(0, 0);
    g.obelisk();
    g.endTurn();
    g.place(1, -1, "BT/ffrf.bt"); // circus diagonal to the obelisk's tile
    g.deploy("SmallFollower", [1, -1], "Road"); // Bob's follower on the circus tile scores
    g.endTurn(); // last tile: the Big Top scores at the end
    expect(g.state.phase).toBe("GameOverPhase");
    expect(g.allPoints().filter((p) => p.name === "bigtop").map((p) => p.player)).toEqual([1]);
    // Alice: only the obelisk's 5 tiles — nothing from the Big Top
    g.fixture(OB, "obelisk-no-big-top-points", "Big Top scores next to the obelisk: Alice gets only the obelisk's 5 tiles", [
      "Alice has 5 points",
    ]);
  });

  it("O12 Vodyanoy does not trap the obelisk (it traps the follower beside it)", () => {
    const g = new Game({
      sets: { "basic:1": 1, "russian-promos/2016": 1 },
      start: [...JUNCTION],
      draw: ["BA/L", "BA/L", "BA/L", "RU/V"],
      elements: { "russian-trap": true },
    });
    g.place(1, -1);
    g.deploy("SmallFollower", [1, -1], "Monastery");
    g.endTurn();
    g.placeAndEnd(-2, 0);
    g.place(0, 0);
    g.obelisk();
    g.endTurn();
    g.placeAndEnd(1, 0, "RU/V"); // Vodyanoy next to both; the last tile
    expect(g.state.phase).toBe("GameOverPhase");
    expect(g.where("0.small.1")?.feature).toBe("Vodyanoy"); // the follower beside it is trapped
    expect(g.where("0.obelisk.1")).toMatchObject({ feature: "Field", position: [0, 0] }); // the obelisk is not
    // final: the obelisk scores its 7 tiles, the trapped follower costs 2
    g.fixture(OB, "obelisk-not-trapped-by-vodyanoy", "Vodyanoy traps the follower (-2) but not the obelisk (7 tiles): 7 - 2 = 5", [
      "Alice has 5 points",
      "Bob has 0 points",
    ]);
  });

  it("O13 a barn placed in the obelisk's field does not return the obelisk (it does return farmers)", () => {
    const g = new Game({
      start: [...JUNCTION, ["BA/L", 1, -1]],
      draw: ["BA/L", "BA/L", "BA/L", "BA/L"],
      elements: { barn: 1 },
    });
    g.place(-2, 0);
    g.deploy("SmallFollower", [-2, 0], "Field"); // Alice's farmer in the big field
    g.endTurn();
    g.placeAndEnd(-3, 0);
    g.place(0, 0);
    g.obelisk();
    g.endTurn();
    expect(g.inSupply(0, "SmallFollower")).toBe(6);
    g.place(1, 0);
    g.deploy("Barn", [1, 0]); // Bob's barn on the same field
    g.endTurn(); // the last tile
    expect(g.inSupply(0, "SmallFollower")).toBe(7); // the farmer is scored and back
    expect(g.deployed("0.obelisk.1")).toBe(true); // the obelisk stays
    // final: the obelisk is still there and scores the 7 tiles of its area
    g.fixture(OB, "obelisk-not-returned-by-barn", "A barn on the obelisk's field returns the farmer, not the obelisk (7 tiles at the end)", [
      "Alice has 7 points",
      "Bob has 0 points",
    ]);
  });

  // O14 (meteorite on one of the 4 tiles returns the obelisk) is covered by
  // engine-tests/meteorites/meteorites-obelisk-* and MeteoriteCapability's corner check.

  // Cliffs and Waterfalls: `<cliff>` itself is not parsed, but every cliff splits the tile's fields
  // (cliffs-and-waterfalls/ffff.3: fields NL NR EL ER | SL SR WL WR, a cliff from its NW to its SE
  // corner). Where a cliff ends at a corner, the corner's two half-edges are in different fields, so
  // no single field holds that corner and the obelisk's 4-field-corner check already refuses it.
  const cliffs = (rotation: string) => {
    const g = new Game({
      sets: { "basic:1": 1, "cliffs-and-waterfalls": 1 },
      addons: { "cliffs-and-waterfalls": 0 },
      start: [...JUNCTION],
      draw: ["cliffs-and-waterfalls/ffff.3", "BA/L"],
    });
    g.place(0, 0, "cliffs-and-waterfalls/ffff.3", rotation);
    return g;
  };

  it("O17 no obelisk on a junction where a cliff ends (the cliff splits the field at that corner)", () => {
    const g = cliffs("R0");
    expect(g.actions()).not.toContain("Meeple,Obelisk");
    g.fixture(OB, "obelisk-not-at-cliff-end", "No obelisk on a junction where a cliff ends", [g.availableActions()]);
  });

  it("O17 (control) the same cliff tile turned R90: its NW corner lies inside one field, the obelisk is offered", () => {
    const g = cliffs("R90");
    expect(g.meepleOptions("Obelisk").map((o) => o.position)).toEqual([[0, 0]]);
    g.fixture(OB, "obelisk-next-to-cliff", "Cliff tile turned so no cliff ends at the junction: the obelisk is offered", [
      g.availableActions(),
    ]);
  });
});
