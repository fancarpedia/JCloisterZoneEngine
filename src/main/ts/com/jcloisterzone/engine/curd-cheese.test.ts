// Olomouc Curd Cheese (fan expansion) — wikicarpedia.com/car/Olomouc_Curd_Cheese_(Fan_Expansion).
//
// Every tile is BA/CFc.1 (a city running W–E), so a row of tiles at y = 0 is one long open city
// and any tile fits at rotation 0. `start` preplaces tiles without legality checks, which is how
// two separate cities with a gap between them are made for the join case.
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { DOMParser } from "@xmldom/xmldom";
import { describe, it, expect } from "vitest";
import { setDomParserFactory, type XmlDOMParser } from "../XmlUtils.js";
import { Engine } from "./Engine.js";

setDomParserFactory(() => new DOMParser() as unknown as XmlDOMParser);

const REPO = process.cwd();
const BASIC_XML = readFileSync(resolve(join(REPO, "xmls", "basic.xml")), "utf8");
const TILE = "BA/CFc.1";

type State = Record<string, unknown>;
type Ptr = { position: [number, number]; feature: string; location: string; meepleId?: string };
type Item = { type: string; meeple?: string; source?: string; token?: string; options: Ptr[] };
type PlayerState = { points: number; meeples: Record<string, [number, string]>; tokens: Record<string, { count: number }> };

class Game {
  private readonly engine: Engine;
  state: State;

  constructor(opts: { start: Array<[number, number]>; packSize?: number; players?: number }) {
    this.engine = new Engine(() => "");
    const set = `<?xml version="1.0" encoding="utf-8"?>
<defs><sets><tile-set id="cheese"><ref count="${opts.packSize ?? 24}" tile="${TILE}" /></tile-set></sets></defs>`;
    (this.engine as unknown as { tileDefinitions: string[] }).tileDefinitions = [BASIC_XML, set];
    this.state = this.send({
      type: "GAME_SETUP",
      payload: {
        initialRandom: 0.5191767944266055,
        players: opts.players ?? 2,
        gameAnnotations: {},
        sets: { cheese: 1 },
        elements: { "small-follower": 7, phantom: 1, farmers: true, "curd-cheese": true },
        rules: { "tiny-city-scoring": "4" },
        start: opts.start.map(([x, y]) => ({ tile: TILE, x, y, rotation: 0 })),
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
    const action = this.state.action as { items: Item[] } | null;
    return action === null ? [] : action.items;
  }

  item(type: string, extra: (i: Item) => boolean = () => true): Item | undefined {
    return this.items().find((i) => i.type === type && extra(i));
  }

  place(x: number, y: number): State {
    return this.send({ type: "PLACE_TILE", payload: { tileId: TILE, rotation: "R0", position: [x, y] }, player: this.player });
  }

  /** Deploy a small follower on the city of the tile at (x, y). */
  deployOnCity(x: number, y: number, meeple = "SmallFollower"): State {
    const item = this.item("Meeple", (i) => i.meeple === meeple)!;
    const ptr = item.options.find((o) => o.feature === "City" && o.position[0] === x && o.position[1] === y)!;
    const id = (this.state.players as PlayerState[])[this.player].meeples[meeple][1];
    return this.send({ type: "DEPLOY_MEEPLE", payload: { pointer: ptr, meepleId: id }, player: this.player });
  }

  placeCheese(ptr: Ptr): State {
    return this.send({ type: "PLACE_TOKEN", payload: { token: "CURD_CHEESE", pointer: ptr }, player: this.player });
  }

  returnMeeple(ptr: Ptr): State {
    return this.send({ type: "RETURN_MEEPLE", payload: { source: "CURD_CHEESE", pointer: ptr }, player: this.player });
  }

  pass(): State {
    return this.send({ type: "PASS", payload: {}, player: this.player });
  }

  /** Finish the turn: commit until the next tile is to be placed (or the game is over). */
  endTurn(): State {
    for (let i = 0; i < 5 && this.state.phase !== "TilePhase" && this.state.phase !== "GameOverPhase"; i++) {
      if ((this.state.action as { canPass?: boolean } | null)?.canPass && this.items().length > 0) {
        this.pass();
        continue;
      }
      this.send({ type: "COMMIT", payload: { random: 0.0 }, player: this.player });
    }
    return this.state;
  }
}

const cheeses = (s: State, player: number): number =>
  (s.players as PlayerState[])[player].tokens.CURD_CHEESE?.count ?? 0;
const followers = (s: State, player: number): number =>
  (s.players as PlayerState[])[player].meeples.SmallFollower?.[0] ?? 0;
const onBoard = (s: State): Ptr[] => ((s.tokens as Record<string, Ptr[]>).CURD_CHEESE ?? []);

describe("Olomouc Curd Cheese", () => {
  it("every player starts with one cheese", () => {
    const g = new Game({ start: [[0, 0]] });
    expect(cheeses(g.state, 0)).toBe(1);
    expect(cheeses(g.state, 1)).toBe(1);
    expect(onBoard(g.state)).toEqual([]);
  });

  it("drives an opponent's follower out of the enlarged city — it takes the cheese", () => {
    const g = new Game({ start: [[0, 0]] });
    g.place(1, 0);
    g.deployOnCity(1, 0); // player 0's knight in the city
    g.endTurn();

    g.place(2, 0); // player 1 enlarges that city
    // like Princess: an occupied city is offered through its followers — picking one IS the
    // placement (no city choice first); the city is not offered as an empty one
    expect(g.item("CurdCheese")).toBeUndefined();
    const ret = g.item("ReturnMeeple", (i) => i.source === "CURD_CHEESE")!;
    expect(ret.options).toHaveLength(1);
    expect((g.state.action as { canPass: boolean }).canPass).toBe(true); // optional, like a meeple
    g.returnMeeple(ret.options[0]);

    expect(g.state.phase).toBe("PhantomPhase"); // the action is used up
    expect(followers(g.state, 0)).toBe(7); // the knight is back home…
    expect(cheeses(g.state, 0)).toBe(2); // …with the cheese
    expect(cheeses(g.state, 1)).toBe(0);
    expect(onBoard(g.state)).toEqual([]); // the cheese never lies on the board
  });

  it("may drive out the player's own follower — who then keeps the cheese", () => {
    const g = new Game({ start: [[0, 0]] });
    g.place(1, 0);
    g.deployOnCity(1, 0);
    g.endTurn();
    g.place(2, 0);
    g.pass();
    g.endTurn();
    g.place(3, 0); // player 0 again — the city holds just their own knight
    const ret = g.item("ReturnMeeple", (i) => i.source === "CURD_CHEESE")!;
    expect(ret.options.map((o) => o.meepleId)).toEqual(["0.small.1"]);
    g.returnMeeple(ret.options[0]);
    expect(followers(g.state, 0)).toBe(7);
    expect(cheeses(g.state, 0)).toBe(1); // spent and got back
    expect(onBoard(g.state)).toEqual([]);
  });

  it("waits in an empty city and drives out the first follower to enter it", () => {
    const g = new Game({ start: [[0, 0]] });
    g.place(1, 0);
    g.placeCheese(g.item("CurdCheese")!.options[0]); // empty city: the cheese stays there
    expect(onBoard(g.state)).toHaveLength(1);
    expect(cheeses(g.state, 0)).toBe(0);
    g.endTurn();

    g.place(2, 0); // player 1 enlarges it — and, holding a cheese already there, cannot add one
    expect(g.item("CurdCheese")).toBeUndefined();
    g.deployOnCity(2, 0); // the knight enters the city with the waiting cheese…
    expect(followers(g.state, 1)).toBe(7); // …and is driven out at once,
    expect(cheeses(g.state, 1)).toBe(2); // taking the cheese
    expect(onBoard(g.state)).toEqual([]);
  });

  it("cannot go into a brand-new city — only into an enlarged one", () => {
    const g = new Game({ start: [[0, 0]] });
    g.place(0, 1); // below the start tile: its city (W–E) touches no other city — a new one
    expect(g.state.phase).toBe("ActionPhase");
    expect(g.item("CurdCheese")).toBeUndefined();
    expect(g.item("ReturnMeeple")).toBeUndefined();
    g.deployOnCity(0, 1); // occupied, but still not enlarged: nothing offered next turn on it
    g.endTurn();
    g.place(1, 1); // player 1 enlarges that city now
    expect(g.item("ReturnMeeple", (i) => i.source === "CURD_CHEESE")).toBeDefined();
  });

  it("lets a phantom follow the cheese", () => {
    const g = new Game({ start: [[0, 0]] });
    g.place(1, 0);
    g.placeCheese(g.item("CurdCheese")!.options[0]);
    expect(g.state.phase).toBe("PhantomPhase");
    expect(g.item("Meeple", (i) => i.meeple === "Phantom")).toBeDefined();
  });

  it("joining a waiting cheese to followers: the active player picks one follower of any owner", () => {
    // two cities: (0,0)  gap at (1,0)  (2,0)
    const g = new Game({ start: [[0, 0], [2, 0]] });
    g.place(-1, 0); // player 0 — the left city
    g.deployOnCity(-1, 0);
    g.endTurn();
    g.place(3, 0); // player 1 — the right city, empty: the cheese waits there
    g.placeCheese(g.item("CurdCheese")!.options[0]);
    g.endTurn();

    g.place(1, 0); // player 0 joins the two cities
    const ret = g.item("ReturnMeeple")!;
    expect(ret.source).toBe("CURD_CHEESE");
    expect(g.items()).toHaveLength(1); // mandatory, before anything else
    expect(ret.options[0].meepleId!.startsWith("0.")).toBe(true); // their own knight is the only one
    g.returnMeeple(ret.options[0]);

    expect(followers(g.state, 0)).toBe(7);
    expect(cheeses(g.state, 0)).toBe(2);
    expect(onBoard(g.state)).toEqual([]);
    // the turn goes on as usual
    expect(g.state.phase).toBe("ActionPhase");
    expect(g.item("Meeple", (i) => i.meeple === "SmallFollower")).toBeDefined();
  });

  it("scores 5 points per cheese in supply at the end", () => {
    // the start tile comes out of the pack too: a pack of 2 leaves exactly one turn
    const g = new Game({ start: [[0, 0]], packSize: 2, players: 1 });
    g.place(1, 0);
    g.pass();
    g.endTurn();
    expect(g.state.phase).toBe("GameOverPhase");
    const history = g.state.history as Array<{ events: Array<{ type: string; points?: Array<{ name: string; points: number; player: number }> }> }>;
    const scored = history.flatMap((h) => h.events).flatMap((e) => (e.type === "points" ? e.points ?? [] : []));
    const cheese = scored.find((p) => p.name === "curd-cheese");
    expect(cheese?.points).toBe(5);
  });
});
