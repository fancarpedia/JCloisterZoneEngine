// Black Tower (fan expansion, element `black-tower` together with `tower`),
// rules: wikicarpedia.com/car/Black_Tower_(Fan_Expansion).
//
// Besides regular tower floors each player gets black and white floors. A black floor on top makes
// the tower capture DIAGONALLY only (range = all floors, any colour); a regular floor on top makes it
// a regular tower again. A white floor caps a tower under construction: no capture, it can't grow
// and no meeple may go on top. A meeple on top closes a tower (black ones too).
//
// Boards are built from TO/F (a tower in a plain field) and BA/L (a monastery in a plain field), so
// every tile fits next to every other. Followers sit on BA/L monasteries placed during the game; the
// tiles that only give a turn ("fillers") go where no follower is. Unless said otherwise there is one
// player — the capture options list every follower in range, the player's own included (an own
// follower captured is returned without an exchange), so one player is enough to prove the range.
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { DOMParser } from "@xmldom/xmldom";
import { describe, it, expect } from "vitest";
import { setDomParserFactory, type XmlDOMParser } from "../XmlUtils.js";
import { Engine } from "./Engine.js";

setDomParserFactory(() => new DOMParser() as unknown as XmlDOMParser);

const REPO = process.cwd();
const BASIC_XML = readFileSync(resolve(join(REPO, "xmls", "basic.xml")), "utf8");
const TOWER_XML = readFileSync(resolve(join(REPO, "xmls", "tower.xml")), "utf8");

type Start = Array<{ tile: string; x: number; y: number; rotation: number }>;
type State = Record<string, unknown>;
type Item = { type: string; token?: string; meeple?: string; options?: unknown[] };
type Pos = [number, number];

const T = (x: number, y: number): Start[number] => ({ tile: "TO/F", x, y, rotation: 0 });
const L = (x: number, y: number): Start[number] => ({ tile: "BA/L", x, y, rotation: 0 });

class Game {
  private readonly engine = new Engine(() => "");
  readonly setup: State;
  state: State;

  constructor(
    opts: {
      players?: number;
      blackTower?: boolean;
      start?: Start;
      /** tiles drawn, in order (the pack holds the start tiles + these + 2 spare BA/L) */
      draws?: string[];
      castles?: boolean;
    } = {},
  ) {
    const start = opts.start ?? [T(0, 0)];
    const draws = opts.draws ?? [];
    const counts = new globalThis.Map<string, number>();
    for (const id of [...start.map((s) => s.tile), ...draws, "BA/L", "BA/L"]) counts.set(id, (counts.get(id) ?? 0) + 1);
    const refs = [...counts].map(([id, n]) => `<ref count="${n}" tile="${id}" />`).join("");
    (this.engine as unknown as { tileDefinitions: string[] }).tileDefinitions = [
      BASIC_XML,
      TOWER_XML,
      `<?xml version="1.0" encoding="utf-8"?><defs><sets><tile-set id="one">${refs}</tile-set></sets></defs>`,
    ];
    this.setup = this.state = this.send({
      type: "GAME_SETUP",
      payload: {
        initialRandom: 0.5,
        players: opts.players ?? 1,
        gameAnnotations: { drawOrder: [...draws, "BA/L", "BA/L"] },
        sets: { one: 1 },
        elements: {
          "small-follower": 7,
          tower: 1,
          ...(opts.blackTower === false ? {} : { "black-tower": 1 }),
          ...(opts.castles ? { castle: 3 } : {}),
        },
        rules: {},
        start,
      },
    });
  }

  send(msg: unknown): State {
    this.state = JSON.parse(this.engine.processInput(JSON.stringify(msg))!) as State;
    return this.state;
  }

  get player(): number {
    return (this.state.action as { player: number } | null)?.player ?? (this.state.turnPlayer as number);
  }

  place(x: number, y: number, tileId = "BA/L", rotation = "R0"): State {
    return this.send({ type: "PLACE_TILE", payload: { tileId, rotation, position: [x, y] }, player: this.player });
  }

  deploy(x: number, y: number, meepleId: string, feature = "Monastery", location = "I"): State {
    return this.send({
      type: "DEPLOY_MEEPLE",
      payload: { pointer: { position: [x, y], location, feature }, meepleId },
      player: this.player,
    });
  }

  piece(token: string, x: number, y: number): State {
    return this.send({
      type: "PLACE_TOKEN",
      payload: { token, pointer: { position: [x, y], feature: "Tower", location: "I" } },
      player: this.player,
    });
  }

  capture(x: number, y: number, meepleId: string, feature = "Monastery", location = "I"): State {
    return this.send({
      type: "CAPTURE_FOLLOWER",
      payload: { pointer: { featurePointer: { position: [x, y], location, feature }, meepleId } },
      player: this.player,
    });
  }

  pass(): State {
    return this.send({ type: "PASS", payload: {}, player: this.player });
  }

  commit(): State {
    return this.send({ type: "COMMIT", payload: { random: 0.0 }, player: this.player });
  }

  /** Ends the turn: passes whatever is still offered (action / capture) and commits. */
  endTurn(): State {
    while (this.state.phase !== "CommitActionPhase" && this.state.phase !== "TilePhase") {
      if ((this.state.action as { canPass?: boolean } | null)?.canPass !== true) break;
      this.pass();
    }
    return this.state.phase === "TilePhase" ? this.state : this.commit();
  }

  /** A turn that puts a BA/L at (x,y) with the next small follower on its monastery. */
  follower(x: number, y: number, meepleId: string): State {
    this.place(x, y);
    this.deploy(x, y, meepleId);
    return this.endTurn();
  }

  /** A turn that puts a filler BA/L at (x,y) and a floor on the tower at `tower`. */
  floor(fx: number, fy: number, token: string, tower: Pos = [0, 0]): State {
    this.place(fx, fy);
    return this.piece(token, tower[0], tower[1]);
  }
}

function items(state: State): Item[] {
  const action = state.action as { items: Item[] } | null;
  return action === null ? [] : action.items;
}

/** The positions a floor of `token` may go on (none when the action isn't offered). */
function pieceOptions(state: State, token: string): string[] {
  const item = items(state).find((i) => i.type === "TowerPiece" && i.token === token);
  return item === undefined ? [] : (item.options as Pos[]).map((p) => p.join(",")).sort();
}

/** The positions of the followers offered for capture (none when no capture is offered). */
function captureOptions(state: State): string[] {
  const item = items(state).find((i) => i.type === "CaptureFollower");
  if (item === undefined) return [];
  return (item.options as Array<{ featurePointer: { position: Pos } }>)
    .map((o) => o.featurePointer.position.join(","))
    .sort();
}

function tokens(state: State, player: number): Record<string, { count: number }> {
  return (state.players as Array<{ tokens: Record<string, { count: number }> }>)[player].tokens;
}

function points(state: State): number[] {
  return (state.players as Array<{ points: number }>).map((p) => p.points);
}

describe("Black Tower", () => {
  // B1 — wiki table for 2–6 players; 7 and 8+ are the engine's own rows (the wiki has none)
  const FLOORS: Array<[number, number, number, number]> = [
    // players, regular, black, white
    [2, 8, 4, 2],
    [3, 7, 3, 2],
    [4, 6, 3, 1],
    [5, 5, 2, 1],
    [6, 4, 2, 1],
    [7, 3, 2, 1],
    [8, 2, 1, 1],
    [9, 2, 1, 1],
  ];
  for (const [players, regular, black, white] of FLOORS) {
    it(`floors per player at game start, ${players} players: ${regular} regular, ${black} black, ${white} white`, () => {
      const game = new Game({ players });
      for (let p = 0; p < players; p++) {
        const t = tokens(game.setup, p);
        expect([t.TOWER_PIECE?.count, t.BLACK_TOWER_PIECE?.count, t.WHITE_TOWER_PIECE?.count]).toEqual([
          regular,
          black,
          white,
        ]);
      }
    });
  }

  it("without the black-tower element only regular floors: 2 players get 10 each", () => {
    const game = new Game({ players: 2, blackTower: false });
    for (const p of [0, 1]) {
      expect(tokens(game.setup, p)).toEqual({ TOWER_PIECE: { count: 10 } });
    }
  });

  it("a black floor on top captures diagonally: follower 1 tile diagonal from a 1-floor black tower", () => {
    const game = new Game({ start: [T(0, 0), L(1, 0)], draws: ["BA/L", "BA/L"] });
    game.follower(1, 1, "0.small.1");
    const state = game.floor(-1, 0, "BLACK_TOWER_PIECE");
    expect(state.phase).toBe("TowerCapturePhase");
    expect(captureOptions(state)).toEqual(["1,1"]);
  });

  it("a Black Tower cannot capture straight: follower 1 tile E of a 1-floor black tower is safe", () => {
    const game = new Game({ start: [T(0, 0)], draws: ["BA/L", "BA/L"] });
    game.follower(1, 0, "0.small.1");
    const state = game.floor(-1, 0, "BLACK_TOWER_PIECE");
    expect(captureOptions(state)).toEqual([]);
    expect(state.phase).not.toBe("TowerCapturePhase");
  });

  it("range = all floors of any colour: regular + regular + black (height 3) reaches 3 diagonal, not 4", () => {
    const game = new Game({
      start: [T(0, 0), L(3, 2), L(4, 3)],
      draws: ["BA/L", "BA/L", "BA/L", "BA/L", "BA/L"],
    });
    game.follower(3, 3, "0.small.1");
    game.follower(4, 4, "0.small.2");
    // the regular floors (straight lines) don't reach the diagonal followers
    expect(captureOptions(game.floor(-1, 0, "TOWER_PIECE"))).toEqual([]);
    game.endTurn();
    expect(captureOptions(game.floor(-2, 0, "TOWER_PIECE"))).toEqual([]);
    game.endTurn();
    const state = game.floor(-3, 0, "BLACK_TOWER_PIECE");
    expect(captureOptions(state)).toEqual(["3,3"]);
  });

  it("a regular floor on top of a black one restores a regular tower: height 2 reaches 2 straight, not 1 diagonal", () => {
    const game = new Game({ start: [T(0, 0), L(1, 0)], draws: ["BA/L", "BA/L", "BA/L", "BA/L"] });
    game.follower(2, 0, "0.small.1");
    game.follower(1, 1, "0.small.2");
    // black first (height 1): only the diagonal follower; pass
    expect(captureOptions(game.floor(-1, 0, "BLACK_TOWER_PIECE"))).toEqual(["1,1"]);
    game.endTurn();
    const state = game.floor(-2, 0, "TOWER_PIECE");
    expect(captureOptions(state)).toEqual(["2,0"]);
  });

  it("a white floor only goes on a tower under construction (≥1 floor), not on a bare foundation", () => {
    const game = new Game({ draws: ["BA/L", "BA/L"] });
    let state = game.place(-1, 0);
    expect(pieceOptions(state, "TOWER_PIECE")).toEqual(["0,0"]);
    expect(pieceOptions(state, "BLACK_TOWER_PIECE")).toEqual(["0,0"]);
    expect(pieceOptions(state, "WHITE_TOWER_PIECE")).toEqual([]);
    game.piece("TOWER_PIECE", 0, 0);
    game.endTurn();
    state = game.place(-2, 0);
    expect(pieceOptions(state, "WHITE_TOWER_PIECE")).toEqual(["0,0"]);
  });

  // a tower with one regular floor, a follower 1 tile E of it (in range of a regular tower), then a
  // white floor on top
  const capped = (): Game => {
    const game = new Game({ draws: ["BA/L", "BA/L", "BA/L", "BA/L"] });
    game.floor(-1, 0, "TOWER_PIECE");
    game.endTurn();
    game.follower(1, 0, "0.small.1");
    return game;
  };

  it("a white floor caps the tower and has no capture power: no capture of a follower in range", () => {
    const game = capped();
    const state = game.floor(-2, 0, "WHITE_TOWER_PIECE");
    expect(captureOptions(state)).toEqual([]);
    expect(state.phase).not.toBe("TowerCapturePhase");
    expect(game.endTurn().phase).toBe("TilePhase");
  });

  it("a capped (white) tower can't be built higher: no regular, black or white floor offered", () => {
    const game = capped();
    game.floor(-2, 0, "WHITE_TOWER_PIECE");
    game.endTurn();
    const state = game.place(-3, 0);
    expect(items(state).filter((i) => i.type === "TowerPiece")).toEqual([]);
  });

  it("no meeple on top of a white tower", () => {
    const game = capped();
    game.floor(-2, 0, "WHITE_TOWER_PIECE");
    game.endTurn();
    const state = game.place(-3, 0);
    const meeple = items(state).filter((i) => i.type === "Meeple");
    expect(meeple.length).toBeGreaterThan(0); // the new tile's monastery / field
    for (const m of meeple) {
      expect((m.options as Array<{ feature: string }>).some((o) => o.feature === "Tower")).toBe(false);
    }
  });

  // Four towers in a column: A (0,0) regular floor, B (0,2) black floor, C (0,4) capped white,
  // D (0,6) black floor with a follower on top. Fillers go in column x=-1.
  const fourTowers = (): Game => {
    const game = new Game({
      start: [T(0, 0), L(0, 1), T(0, 2), L(0, 3), T(0, 4), L(0, 5), T(0, 6)],
      draws: Array(7).fill("BA/L"),
    });
    game.floor(-1, 0, "TOWER_PIECE", [0, 0]);
    game.endTurn();
    game.floor(-1, 1, "BLACK_TOWER_PIECE", [0, 2]);
    game.endTurn();
    game.floor(-1, 2, "TOWER_PIECE", [0, 4]);
    game.endTurn();
    game.floor(-1, 3, "WHITE_TOWER_PIECE", [0, 4]);
    game.endTurn();
    game.floor(-1, 4, "BLACK_TOWER_PIECE", [0, 6]);
    game.endTurn();
    game.place(-1, 5);
    game.deploy(0, 6, "0.small.1", "Tower");
    game.endTurn();
    return game;
  };

  it("a black floor may go on a regular or black tower, not on a white one nor under a meeple", () => {
    const game = fourTowers();
    const state = game.place(-1, 6);
    expect(pieceOptions(state, "BLACK_TOWER_PIECE")).toEqual(["0,0", "0,2"]);
  });

  it("a meeple on top of a Black Tower closes it: no floor of any colour offered for it", () => {
    const game = fourTowers();
    const state = game.place(-1, 6);
    for (const token of ["TOWER_PIECE", "BLACK_TOWER_PIECE", "WHITE_TOWER_PIECE"]) {
      expect(pieceOptions(state, token)).not.toContain("0,6");
    }
    // and no second meeple on it
    for (const m of items(state).filter((i) => i.type === "Meeple")) {
      const opts = m.options as Array<{ position: Pos; feature: string }>;
      expect(opts.some((o) => o.feature === "Tower" && o.position.join(",") === "0,6")).toBe(false);
    }
  });

  it("no diagonal capture of a follower in a castle", () => {
    // tower (1,0); BA/C (2,0) R0 has its city N. Turn 1 closes it with a BA/C at (2,-1) and turns
    // it into a castle with the follower inside — (2,-1) is 1 diagonal from the tower. Turn 2 a
    // follower on a monastery at (0,-1), also 1 diagonal: only that one can be captured.
    const game = new Game({
      start: [T(1, 0), { tile: "BA/C", x: 2, y: 0, rotation: 0 }, L(0, 0)],
      draws: ["BA/C", "BA/L", "BA/L"],
      castles: true,
    });
    game.place(2, -1, "BA/C", "R180");
    game.deploy(2, -1, "0.small.1", "City", "S");
    let state = game.send({
      type: "PLACE_TOKEN",
      payload: { token: "CASTLE", pointer: { position: [2, -1], location: "S", feature: "City" } },
      player: 0,
    });
    game.endTurn();
    state = game.state;
    expect((state.features as Array<{ type: string }>).some((f) => f.type === "Castle")).toBe(true);
    game.follower(0, -1, "0.small.2");
    state = game.floor(1, 1, "BLACK_TOWER_PIECE", [1, 0]);
    expect(captureOptions(state)).toEqual(["0,-1"]);
  });

  // Two players. Tower (0,0); start BA/L at (1,0) and (-1,0) so the followers' monasteries fit.
  const twoPlayers = (): Game =>
    new Game({ players: 2, start: [T(0, 0), L(1, 0), L(-1, 0)], draws: Array(5).fill("BA/L") });

  it("prisoner exchange after black-tower captures: one capture each way → both followers go home", () => {
    const game = twoPlayers();
    game.follower(1, 1, "0.small.1"); // Alice, 1 diagonal
    game.follower(-1, -1, "1.small.1"); // Bob, 1 diagonal
    // Alice: black floor, captures Bob's follower
    expect(captureOptions(game.floor(2, 0, "BLACK_TOWER_PIECE"))).toEqual(["-1,-1", "1,1"]);
    game.capture(-1, -1, "1.small.1");
    let state = game.endTurn();
    expect((state.players as Array<{ captured: unknown[] }>)[0].captured).toHaveLength(1);
    // Bob: another black floor (height 2), captures Alice's follower → automatic exchange
    expect(captureOptions(game.floor(-2, 0, "BLACK_TOWER_PIECE"))).toEqual(["1,1"]);
    game.capture(1, 1, "0.small.1");
    state = game.endTurn();
    const players = state.players as Array<{ captured: unknown[] }>;
    expect(players[0].captured).toEqual([]);
    expect(players[1].captured).toEqual([]);
    expect(state.deployedMeeples).toEqual([]);
    expect(points(state)).toEqual([0, 0]);
  });

  it("ransom after a black-tower capture: the payer loses 3, the jailer gets 3", () => {
    // start BA/C (3,1) has its city N: Bob closes it on turn 4 for 4 points, so he can pay
    const game = new Game({
      players: 2,
      start: [T(0, 0), L(1, 0), L(-1, 0), { tile: "BA/C", x: 3, y: 1, rotation: 0 }],
      draws: ["BA/L", "BA/L", "BA/L", "BA/C", "BA/L", "BA/L"],
    });
    game.place(2, 0); // Alice: nothing
    game.endTurn();
    game.follower(-1, -1, "1.small.1"); // Bob, 1 diagonal
    game.floor(0, 1, "BLACK_TOWER_PIECE"); // Alice captures it
    game.capture(-1, -1, "1.small.1");
    game.endTurn();
    game.place(3, 0, "BA/C", "R180"); // Bob completes a 2-tile city: 4
    game.deploy(3, 0, "1.small.2", "City", "S");
    expect(points(game.endTurn())).toEqual([0, 4]);
    game.place(-2, 0); // Alice: nothing
    game.endTurn();
    game.place(0, -1); // Bob buys his follower back: 4 − 3 = 1, Alice 0 + 3
    const state = game.send({ type: "PAY_RANSOM", payload: { meepleId: "1.small.1" }, player: 1 });
    expect(points(state)).toEqual([3, 1]);
    expect((state.players as Array<{ captured: unknown[] }>)[0].captured).toEqual([]);
  });
});
