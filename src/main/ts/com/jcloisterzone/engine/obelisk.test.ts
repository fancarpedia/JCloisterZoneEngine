// The Obelisk (fan expansion) — wikicarpedia.com/car/The_Obelisk_(Fan_Expansion) — and little
// buildings scored by the special figures that score an area of tiles (Obelisk, Windmill,
// Děčínský Sněžník).
//
// Boards are built from `start` (preplaced without legality checks) plus a forced draw order, so
// nothing depends on the shuffle. BA/L is a monastery with one field over the whole tile: it fits
// anywhere at R0, and every corner of it is a field corner. Nobody stands on the monasteries, so
// they never score. The obelisk always goes on the junction north-west of (0,0); its 4×4 area is
// x, y ∈ −2…1 (Obelisk.RANGE_POSITIONS).
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { DOMParser } from "@xmldom/xmldom";
import { describe, it, expect } from "vitest";
import { setDomParserFactory, type XmlDOMParser } from "../XmlUtils.js";
import { Engine } from "./Engine.js";

setDomParserFactory(() => new DOMParser() as unknown as XmlDOMParser);

const REPO = process.cwd();
const xml = (name: string): string => readFileSync(resolve(join(REPO, "xmls", name)), "utf8");

type State = Record<string, unknown>;
type Ptr = { position: [number, number]; feature: string; location: string };
type MeeplePtr = { featurePointer: Ptr; meepleId: string };
type Item = Record<string, unknown> & { type: string; meeple?: string; source?: string; options?: unknown[] };
type PointsEntry = { player: number; points: number; name: string; expression?: { items?: unknown[] } } & Record<string, unknown>;
type PlayerState = { points: number; meeples: Record<string, [number, string]>; tokens: Record<string, { count: number }> };
type Turn = { turn: number; player: number; events: Array<Record<string, unknown> & { type: string }> };
type Tile = string | [string, number, number, string?];

/** every position of the obelisk area (junction north-west of (0,0)) */
const AREA: Array<[number, number]> = [];
for (let x = -2; x <= 1; x++) for (let y = -2; y <= 1; y++) AREA.push([x, y]);
const areaExcept = (...skip: Array<[number, number]>): Array<[number, number]> =>
  AREA.filter(([x, y]) => !skip.some(([sx, sy]) => sx === x && sy === y));

interface GameOpts {
  /** extra tile XMLs besides basic.xml */
  xmls?: string[];
  /** extra tile definitions (inside <tiles>) */
  tiles?: string;
  /** the tiles drawn, in order */
  draw: string[];
  start: Tile[];
  elements?: Record<string, unknown>;
  rules?: Record<string, unknown>;
  players?: number;
}

class Game {
  private readonly engine: Engine;
  state: State;

  constructor(opts: GameOpts) {
    this.engine = new Engine(() => "");
    const counts = new Map<string, number>();
    // the start tiles are taken out of the pack, so the set holds them as well
    for (const t of [...opts.draw, ...opts.start.map((st) => (typeof st === "string" ? st : st[0]))]) {
      counts.set(t, (counts.get(t) ?? 0) + 1);
    }
    const refs = [...counts].map(([t, c]) => `<ref count="${c}" tile="${t}" />`).join("");
    const defs = `<?xml version="1.0" encoding="utf-8"?>
<defs><tiles>${opts.tiles ?? ""}</tiles><sets><tile-set id="obelisk-test">${refs}</tile-set></sets></defs>`;
    (this.engine as unknown as { tileDefinitions: string[] }).tileDefinitions = [
      xml("basic.xml"),
      ...(opts.xmls ?? []).map(xml),
      defs,
    ];
    this.state = this.send({
      type: "GAME_SETUP",
      payload: {
        initialRandom: 0.5191767944266055,
        players: opts.players ?? 2,
        gameAnnotations: { drawOrder: opts.draw },
        sets: { "obelisk-test": 1 },
        elements: { "small-follower": 7, farmers: true, obelisk: 1, ...(opts.elements ?? {}) },
        rules: opts.rules ?? {},
        start: opts.start.map((t) =>
          typeof t === "string"
            ? { tile: t, x: 0, y: 0, rotation: 0 }
            : { tile: t[0], x: t[1], y: t[2], rotation: ["R0", "R90", "R180", "R270"].indexOf(t[3] ?? "R0") * 90 },
        ),
      },
    });
  }

  send(msg: unknown): State {
    this.state = JSON.parse(this.engine.processInput(JSON.stringify(msg))!) as State;
    return this.state;
  }

  get player(): number {
    return (this.state.action as { player: number }).player;
  }

  items(): Item[] {
    const action = this.state.action as { items?: Item[] } | null;
    return action?.items ?? [];
  }

  /** the action descriptors offered now, like the .jcz `Available actions:` line */
  actions(): string[] {
    return this.items().map((i) => (i.meeple ? `${i.type},${i.meeple}` : i.source ? `${i.type},${i.source}` : i.type));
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

  /** deploy the figure on its first option (at (x, y) when given) */
  deploy(meeple: string, at?: [number, number], feature?: string): State {
    const opts = this.meepleOptions(meeple).filter(
      (o) => (!at || (o.position[0] === at[0] && o.position[1] === at[1])) && (!feature || o.feature === feature),
    );
    if (opts.length === 0) throw new Error(`no ${meeple} option at ${String(at)}: ${JSON.stringify(this.items())}`);
    const id = this.players()[this.player].meeples[meeple][1];
    return this.send({ type: "DEPLOY_MEEPLE", payload: { pointer: opts[0], meepleId: id }, player: this.player });
  }

  obelisk(): State {
    return this.deploy("Obelisk", [0, 0]);
  }

  /** a little building on the tile just placed */
  building(token: "LB_SHED" | "LB_HOUSE" | "LB_TOWER"): State {
    const item = this.item("LittleBuilding")!;
    return this.send({ type: "PLACE_TOKEN", payload: { token, pointer: item.position }, player: this.player });
  }

  pass(): State {
    return this.send({ type: "PASS", payload: {}, player: this.player });
  }

  /** finish the turn: pass whatever is offered, commit, until the next tile (or game over) */
  endTurn(): State {
    for (let i = 0; i < 10 && this.state.phase !== "TilePhase" && this.state.phase !== "GameOverPhase"; i++) {
      const action = this.state.action as { canPass?: boolean } | null;
      if (action?.canPass && this.items().length > 0) this.pass();
      else this.send({ type: "COMMIT", payload: { random: 0.0 }, player: this.player });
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

  /** every points entry in the whole history */
  allPoints(): PointsEntry[] {
    return (this.state.history as Turn[])
      .flatMap((t) => t.events)
      .filter((e) => e.type === "points")
      .flatMap((e) => e.points as PointsEntry[]);
  }
}

/** a 4-tile junction around the NW corner of (0,0), the 4th tile placed by player 0 */
const JUNCTION: Tile[] = [["BA/L", -1, -1], ["BA/L", 0, -1], ["BA/L", -1, 0]];

// ---------------------------------------------------------------------------------------------
// Part A — little buildings for the special figures that score an area
// ---------------------------------------------------------------------------------------------

describe("Little buildings on a special figure's area (Part A)", () => {
  /** 13 area tiles preplaced; (1,0), (0,0) and (1,1) are played */
  const fullArea = (rules: Record<string, unknown> = {}, extraDraw: string[] = []) =>
    new Game({
      start: areaExcept([0, 0], [1, 1], [1, 0]).map(([x, y]) => ["BA/L", x, y] as Tile),
      draw: ["BA/L", "BA/L", "BA/L", "BA/L", ...extraDraw, "BA/L"],
      elements: { "little-buildings": true },
      rules,
    });

  it("L1 obelisk completed with a shed in the area (1/1/1): 16 tiles + 1 building = 17", () => {
    const g = fullArea();
    g.place(1, 0);
    g.building("LB_SHED"); // Alice's own shed in the area
    g.endTurn();
    g.placeAndEnd(-3, 0); // Bob, outside the area
    g.place(0, 0);
    g.obelisk();
    g.endTurn();
    g.placeAndEnd(1, 1); // Bob places the 16th tile
    expect(g.points(0)).toBe(17);
    const lb = g.allPoints().filter((p) => p.player === 0 && JSON.stringify(p).includes("little-buildings"));
    expect(lb).toHaveLength(1); // one bonus line, for the obelisk's owner
    expect(lb[0].points).toBe(1);
    expect(lb[0].name).toBe("obelisk");
  });

  it("L2 obelisk incomplete at the end, 9 tiles + a house (3/2/1): 9 + 2 = 11", () => {
    const g = new Game({
      start: [...JUNCTION, ["BA/L", -2, -2], ["BA/L", -2, -1], ["BA/L", -2, 0], ["BA/L", -1, -2]],
      draw: ["BA/L", "BA/L", "BA/L"],
      elements: { "little-buildings": true },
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
    expect(g.points(0)).toBe(11);
    expect(g.allPoints().find((p) => p.player === 0 && JSON.stringify(p).includes("little-buildings"))?.name).toBe(
      "obelisk.incomplete",
    );
  });

  it("L3 only the buildings inside the area count: 16 + 1 (the one outside does not)", () => {
    const g = fullArea({}, ["BA/L"]);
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
    expect(g.points(0)).toBe(17);
  });

  it("L4 an opponent's building in the area counts too (buildings belong to no one): 16 + 1", () => {
    const g = new Game({
      start: areaExcept([0, 0], [1, 1], [1, 0]).map(([x, y]) => ["BA/L", x, y] as Tile),
      draw: ["BA/L", "BA/L", "BA/L", "BA/L"],
      elements: { "little-buildings": true },
    });
    g.place(0, 0);
    g.obelisk();
    g.endTurn();
    g.place(1, 0);
    g.building("LB_TOWER"); // Bob's tower in Alice's obelisk area
    g.endTurn();
    g.placeAndEnd(-3, 0);
    g.placeAndEnd(1, 1); // Bob completes the area
    expect(g.points(0)).toBe(17);
    expect(g.points(1)).toBe(0);
  });

  it("L5 Děčínský Sněžník completed (5 tiles) with a tower (3/2/1): 5 + 3 = 8", () => {
    const g = new Game({
      start: [["BA/L", -1, 0], ["BA/L", 0, -1]],
      draw: ["BA/L", "BA/L", "BA/L", "BA/L"],
      elements: { obelisk: 0, "decinsky-sneznik": 1, "little-buildings": true },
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
    expect(g.points(0)).toBe(8);
    expect(g.points(1)).toBe(0);
  });

  it("L6 Děčínský Sněžník incomplete at the end: 0, no little-building points either", () => {
    const g = new Game({
      start: [["BA/L", -1, 0], ["BA/L", 0, -1]],
      draw: ["BA/L", "BA/L"],
      elements: { obelisk: 0, "decinsky-sneznik": 1, "little-buildings": true },
      rules: { "little-buildings-scoring": "3/2/1" },
    });
    g.place(0, 0);
    g.deploy("DecinskySneznik", [0, 0]);
    g.endTurn();
    g.place(1, 0);
    g.building("LB_TOWER");
    g.endTurn(); // last tile: final scoring
    expect(g.state.phase).toBe("GameOverPhase");
    expect(g.points(0)).toBe(0);
    expect(g.allPoints().some((p) => JSON.stringify(p).includes("little-buildings"))).toBe(false);
  });

  it("L7 windmill completed (9 tiles) with 2 buildings (1/1/1): 9 + 2 = 11", () => {
    const g = new Game({
      start: [["BA/L", -2, 0], ["BA/L", -1, 0], ["BA/L", 0, -1], ["BA/L", 0, -2], ["BA/L", 0, 2]],
      draw: ["BA/L", "BA/L", "BA/L", "BA/L"],
      elements: { obelisk: 0, windmill: 1, "little-buildings": true },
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
    expect(g.points(0)).toBe(11);
  });

  it("L8 windmill incomplete at the end, 5 tiles + a shed (1/1/1): 5 + 1 = 6", () => {
    const g = new Game({
      start: [["BA/L", -2, 0], ["BA/L", -1, 0], ["BA/L", 0, -1]],
      draw: ["BA/L", "BA/L"],
      elements: { obelisk: 0, windmill: 1, "little-buildings": true },
    });
    g.place(0, 0);
    g.deploy("Windmill", [0, 0]);
    g.endTurn();
    g.place(1, 0);
    g.building("LB_SHED");
    g.endTurn(); // last tile: final scoring
    expect(g.state.phase).toBe("GameOverPhase");
    expect(g.points(0)).toBe(6);
  });

  it("L9 flowers and little buildings on one obelisk: the flowers bonus is unchanged, + the building", () => {
    // one player, so they hold the only flower token drawn; a field tile of every colour lies in the
    // area, so whichever colour they drew scores exactly one flower field (3 points)
    const FLOWER_TILES = ["blue", "violet", "white", "yellow"]
      .map((c) => `<tile id="OB/F.${c}"><field flowers="${c}">NL NR EL ER SL SR WL WR</field></tile>`)
      .join("");
    const g = new Game({
      tiles: FLOWER_TILES,
      start: [...JUNCTION, ["OB/F.blue", -2, -2], ["OB/F.violet", -2, -1], ["OB/F.white", -2, 0], ["OB/F.yellow", -2, 1]],
      draw: ["BA/L", "BA/L"],
      elements: { flowers: true, "little-buildings": true },
      players: 1,
    });
    g.place(0, 0);
    g.obelisk();
    g.endTurn();
    g.place(1, 0);
    g.building("LB_SHED");
    g.endTurn(); // final: 9 tiles + flowers 3 + shed 1
    expect(g.state.phase).toBe("GameOverPhase");
    const pts = g.allPoints();
    expect(pts.filter((p) => p.name === "flowers").map((p) => p.points)).toEqual([3]);
    expect(pts.filter((p) => JSON.stringify(p).includes("little-buildings")).map((p) => p.points)).toEqual([1]);
    expect(g.points(0)).toBe(9 + 3 + 1);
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
    expect(g.actions()).toContain("Meeple,SmallFollower");
  });

  it("O1 (control) the same junction of 4 field corners offers it", () => {
    const g = new Game({ start: JUNCTION, draw: ["BA/L", "BA/L"] });
    g.place(0, 0);
    expect(g.meepleOptions("Obelisk").map((o) => o.position)).toEqual([[0, 0]]);
  });

  it("O2 the obelisk is placed instead of a follower: not both", () => {
    const g = new Game({ start: JUNCTION, draw: ["BA/L", "BA/L"] });
    g.place(0, 0);
    g.obelisk();
    expect(g.actions().filter((a) => a.startsWith("Meeple"))).toEqual([]);
  });

  it("O3 the Phantom may still be placed after the obelisk", () => {
    const g = new Game({ start: JUNCTION, draw: ["BA/L", "BA/L"], elements: { phantom: 1 } });
    g.place(0, 0);
    g.obelisk();
    if (g.state.phase !== "PhantomPhase") g.send({ type: "COMMIT", payload: { random: 0.0 }, player: g.player });
    expect(g.state.phase).toBe("PhantomPhase");
    expect(g.actions()).toContain("Meeple,Phantom");
  });

  it("O4 completed by an opponent's tile: the owner scores 16 in that turn, the obelisk is back in supply", () => {
    const g = new Game({
      start: [...areaExcept([0, 0], [1, 1]).map(([x, y]) => ["BA/L", x, y] as Tile), ["BA/L", 2, 0]],
      draw: ["BA/L", "BA/L", "BA/L", "BA/L"],
    });
    g.place(0, 0);
    g.obelisk();
    g.endTurn();
    expect(g.inSupply(0, "Obelisk")).toBe(0);
    g.placeAndEnd(1, 1); // Bob places the 16th tile
    expect(g.points(0)).toBe(16);
    expect(g.points(1)).toBe(0);
    expect(g.inSupply(0, "Obelisk")).toBe(1);
    expect(g.deployed("0.obelisk.1")).toBe(false);
    // Alice's next turn: a new full junction (NW of (2,1)) — the obelisk is offered again
    g.place(2, 1);
    expect(g.actions()).toContain("Meeple,Obelisk");
  });
  it("O5 builder double turn: the obelisk is offered on both tiles of the turn", () => {
    // a road W–E along y = 0 (BA/RFr: fields north and south of it), fields above it along y = -1
    const g = new Game({
      start: [["BA/L", -1, -1], ["BA/L", 0, -1], ["BA/L", 1, -1], ["BA/L", 2, -1], ["BA/L", 3, -1], ["BA/L", 4, -1], ["BA/RFr", 0, 0]],
      draw: ["BA/RFr", "BA/L", "BA/RFr", "BA/L", "BA/RFr", "BA/RFr", "BA/L"],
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
  });

  it("O6 the Tower does not capture the obelisk (it captures the follower beside it)", () => {
    const g = new Game({
      xmls: ["tower.xml"],
      start: [...JUNCTION],
      draw: ["BA/L", "BA/L", "BA/L", "TO/F", "BA/L"],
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
  });

  it("O7 the Dragon does not eat the obelisk when it moves onto its tile", () => {
    const g = new Game({
      xmls: ["princess_and_dragon.xml"],
      start: [...JUNCTION],
      draw: ["BA/L", "DG/F.v", "BA/L", "DG/C.d", "BA/L", "BA/L"],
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
      else g.send({ type: "COMMIT", payload: { random: 0.0 }, player: g.player });
    }
    const move = g.item("MoveDragon")!;
    expect(move.options).toContainEqual([0, 0]);
    g.send({ type: "MOVE_NEUTRAL_FIGURE", payload: { figureId: "dragon.1", to: [0, 0] }, player: g.player });
    expect(g.deployed("0.obelisk.1")).toBe(true);
    // the rest of the dragon's moves (wherever it can go)
    for (let i = 0; i < 6 && g.item("MoveDragon"); i++) {
      const to = (g.item("MoveDragon")!.options as Array<[number, number]>)[0];
      g.send({ type: "MOVE_NEUTRAL_FIGURE", payload: { figureId: "dragon.1", to }, player: g.player });
    }
    expect(g.deployed("0.obelisk.1")).toBe(true);
    expect(g.inSupply(0, "Obelisk")).toBe(0);
  });

  it("O8 the obelisk may go on a corner of a volcano tile (no follower on the volcano tile)", () => {
    const g = new Game({
      xmls: ["princess_and_dragon.xml"],
      start: [...JUNCTION],
      draw: ["DG/F.v", "BA/L"],
      elements: { dragon: 1 },
    });
    g.place(0, 0, "DG/F.v");
    expect(g.meepleOptions("Obelisk").map((o) => o.position)).toEqual([[0, 0]]);
    expect(g.meepleOptions("SmallFollower").filter((o) => o.position[0] === 0 && o.position[1] === 0)).toEqual([]);
  });

  /** Alice's obelisk at (0,0), then Alice places a festival tile next to it */
  const festival = (rules: Record<string, unknown>) => {
    const g = new Game({
      xmls: ["festival.xml"],
      start: [...JUNCTION],
      draw: ["BA/L", "BA/L", "FE/CFR", "BA/L"],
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
  });

  it("O9 with festival-return = follower the obelisk is not returned", () => {
    const g = festival({ "festival-return": "follower" });
    const ret = g.item("ReturnMeeple", (i) => i.source === "FESTIVAL");
    expect(JSON.stringify(ret?.options ?? [])).not.toContain("0.obelisk.1");
  });

  it("O10 completing an obelisk does not score a castle next to its area", () => {
    // a 2-tile city at (2,-1)+(2,0) (BA/C: city N only, the rest field) beside the area
    const g = new Game({
      start: [...areaExcept([0, 0], [1, 1]).map(([x, y]) => ["BA/L", x, y] as Tile), ["BA/C", 2, -1, "R180"]],
      draw: ["BA/L", "BA/C", "BA/L", "BA/L", "BA/L"],
      elements: { castle: 3 },
    });
    g.place(0, 0);
    g.obelisk();
    g.endTurn();
    g.place(2, 0, "BA/C");
    g.deploy("SmallFollower", [2, 0], "City"); // Bob closes the small city with a knight in it…
    if (!g.item("Castle")) g.send({ type: "COMMIT", payload: { random: 0.0 }, player: g.player });
    const castle = g.item("Castle");
    expect(castle).toBeDefined(); // …and makes it a castle
    g.send({ type: "PLACE_TOKEN", payload: { token: "CASTLE", pointer: (castle!.options as Ptr[])[0] }, player: g.player });
    g.endTurn();
    expect(g.points(1)).toBe(0);
    g.placeAndEnd(-3, 0);
    g.placeAndEnd(1, 1); // Bob completes Alice's obelisk area, next to his castle
    expect(g.points(0)).toBe(16);
    expect(g.points(1)).toBe(0); // the castle did not score
    expect(g.deployed("1.small.1")).toBe(true); // the knight is still in the castle
  });

  it("O11 the obelisk gets no points from a Big Top scoring next to it", () => {
    const g = new Game({
      xmls: ["under_the_big_top.xml"],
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
    const bigtop = g.allPoints().filter((p) => p.name === "bigtop");
    expect(bigtop.map((p) => p.player)).toEqual([1]);
  });

  it("O12 Vodyanoy does not trap the obelisk (it traps the follower beside it)", () => {
    const g = new Game({
      xmls: ["russian_promos.xml"],
      start: [...JUNCTION],
      draw: ["BA/L", "BA/L", "BA/L", "RU/V", "BA/L", "BA/L"],
      elements: { "russian-trap": true },
    });
    g.place(1, -1);
    g.deploy("SmallFollower", [1, -1], "Monastery");
    g.endTurn();
    g.placeAndEnd(-2, 0);
    g.place(0, 0);
    g.obelisk();
    g.endTurn();
    g.placeAndEnd(1, 0, "RU/V"); // Vodyanoy next to both
    const where = (id: string) =>
      (g.state.deployedMeeples as Array<{ id: string; feature: string; position: [number, number] }>).find((m) => m.id === id);
    expect(where("0.small.1")?.feature).toBe("Vodyanoy"); // the follower beside it is trapped
    expect(where("0.obelisk.1")).toMatchObject({ feature: "Field", position: [0, 0] }); // the obelisk is not
  });

  it("O13 a barn placed in the obelisk's field does not return the obelisk (it does return farmers)", () => {
    const g = new Game({
      start: [...JUNCTION, ["BA/L", 1, -1]],
      draw: ["BA/L", "BA/L", "BA/L", "BA/L", "BA/L"],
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
    g.endTurn();
    expect(g.inSupply(0, "SmallFollower")).toBe(7); // the farmer is scored and back
    expect(g.deployed("0.obelisk.1")).toBe(true); // the obelisk stays
  });

  // O14 (meteorite on one of the 4 tiles returns the obelisk) is covered by
  // engine-tests/meteorites/meteorites-obelisk-* and MeteoriteCapability's corner check.

  // Cliffs and Waterfalls: `<cliff>` itself is not parsed, but every cliff splits the tile's fields
  // (cliffs-and-waterfalls/ffff.3: fields NL NR EL ER | SL SR WL WR, a cliff from its NW to its SE
  // corner). Where a cliff ends at a corner, the corner's two half-edges are in different fields, so
  // no single field holds that corner and the obelisk's 4-field-corner check already refuses it.
  // The prompt marked this DISAGREES; the engine in fact agrees on every cliff tile in the XML.
  it("O17 no obelisk on a junction where a cliff ends (the cliff splits the field at that corner)", () => {
    const g = new Game({
      xmls: ["cliffs-and-waterfalls.xml"],
      start: [...JUNCTION],
      draw: ["cliffs-and-waterfalls/ffff.3", "BA/L"],
    });
    g.place(0, 0, "cliffs-and-waterfalls/ffff.3");
    expect(g.actions()).not.toContain("Meeple,Obelisk");
    expect(g.actions()).toContain("Meeple,SmallFollower");
  });

  it("O17 (control) the same cliff tile turned R90: its NW corner lies inside one field, the obelisk is offered", () => {
    const g = new Game({
      xmls: ["cliffs-and-waterfalls.xml"],
      start: [...JUNCTION],
      draw: ["cliffs-and-waterfalls/ffff.3", "BA/L"],
    });
    g.place(0, 0, "cliffs-and-waterfalls/ffff.3", "R90");
    expect(g.meepleOptions("Obelisk").map((o) => o.position)).toEqual([[0, 0]]);
  });
});
