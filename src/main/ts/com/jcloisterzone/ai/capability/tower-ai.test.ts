// The Tower and the Black Tower for the AI (ai/capability/TowerAiCapability.ts).
//
// Boards are built like in engine/black-tower.test.ts: TO/F (a tower foundation in a plain field)
// and BA/L (a monastery in a plain field) fit next to each other in every way, so a follower can be
// put on any tile and a tower anywhere.
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { DOMParser } from "@xmldom/xmldom";
import { describe, it, expect } from "vitest";
import { setDomParserFactory, type XmlDOMParser } from "../../XmlUtils.js";
import { Position } from "../../board/Position.js";
import { Engine } from "../../engine/Engine.js";
import type { GameState } from "../../game/state/GameState.js";
import type { AiLevel } from "../AiLevel.js";
import { playAiGame } from "./ai-game.test-helper.js";
import { AiCapabilities } from "./index.js";
import { TowerMap } from "./TowerAiCapability.js";

setDomParserFactory(() => new DOMParser() as unknown as XmlDOMParser);

const REPO = process.cwd();
const BASIC_XML = readFileSync(resolve(join(REPO, "xmls", "basic.xml")), "utf8");
const TOWER_XML = readFileSync(resolve(join(REPO, "xmls", "tower.xml")), "utf8");

type Start = Array<{ tile: string; x: number; y: number; rotation: number }>;
type Wire = { type: string; payload: Record<string, unknown> };
type State = Record<string, unknown>;

const T = (x: number, y: number): Start[number] => ({ tile: "TO/F", x, y, rotation: 0 });
const L = (x: number, y: number): Start[number] => ({ tile: "BA/L", x, y, rotation: 0 });

class Game {
  readonly engine = new Engine(() => "");
  state: State;

  constructor(opts: { blackTower?: boolean; farmers?: boolean; start?: Start; draws?: string[] } = {}) {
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
    this.state = this.send({
      type: "GAME_SETUP",
      payload: {
        initialRandom: 0.5,
        players: 2,
        gameAnnotations: { drawOrder: [...draws, "BA/L", "BA/L"] },
        sets: { one: 1 },
        elements: { "small-follower": 7, tower: 1, ...(opts.farmers ? { farmers: true } : {}), ...(opts.blackTower ? { "black-tower": 1 } : {}) },
        rules: {},
        start,
      },
    });
  }

  /** The engine's game state (the AI's view). */
  get gameState(): GameState {
    return (this.engine as unknown as { state: GameState }).state;
  }

  send(msg: unknown): State {
    this.state = JSON.parse(this.engine.processInput(JSON.stringify(msg))!) as State;
    return this.state;
  }

  get player(): number {
    return (this.state.action as { player: number } | null)?.player ?? (this.state.turnPlayer as number);
  }

  place(x: number, y: number, tileId = "BA/L"): State {
    return this.send({ type: "PLACE_TILE", payload: { tileId, rotation: "R0", position: [x, y] }, player: this.player });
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

  /** Ends the turn: passes whatever is still offered (action / capture) and commits. */
  endTurn(): State {
    while (this.state.phase !== "CommitActionPhase" && this.state.phase !== "TilePhase") {
      if ((this.state.action as { canPass?: boolean } | null)?.canPass !== true) break;
      this.send({ type: "PASS", payload: {}, player: this.player });
    }
    return this.state.phase === "TilePhase"
      ? this.state
      : this.send({ type: "COMMIT", payload: { random: 0.0 }, player: this.player });
  }

  /** A whole turn: a tile at (x,y), optionally a follower on its monastery. */
  turn(x: number, y: number, meepleId: string | null = null, tileId = "BA/L"): State {
    this.place(x, y, tileId);
    if (meepleId !== null) this.deploy(x, y, meepleId);
    return this.endTurn();
  }

  /** Lets the AI play the whole turn of the player to move. Returns its moves. */
  aiTurn(level: string): Wire[] {
    const me = this.player;
    const moves: Wire[] = [];
    for (let i = 0; i < 20; i++) {
      const reply = this.engine.processInput(JSON.stringify({ type: "AI", payload: { level }, player: me, seq: i }));
      const move = (JSON.parse(reply!) as { payload: Wire }).payload;
      moves.push({ type: move.type, payload: move.payload });
      const payload = move.type === "COMMIT" ? { random: 0.0 } : move.payload;
      this.send({ type: move.type, payload, player: me });
      if (move.type === "COMMIT" || this.state.phase === "GameOverPhase" || this.player !== me) return moves;
    }
    throw new Error("the AI's turn did not end");
  }
}

const P = (x: number, y: number) => new Position(x, y);
const player = (g: Game, i: number) => g.gameState.getPlayers().getPlayer(i);

describe("the AI knows where a tower reaches", () => {
  // Alice's monk next to the foundation, Bob's on the diagonal, Alice's second two tiles away
  const board = (blackTower: boolean): Game => {
    // the tiles drawn: five monasteries, then a second tower foundation
    const g = new Game({ blackTower, draws: ["BA/L", "BA/L", "BA/L", "BA/L", "BA/L", "TO/F"] });
    g.turn(1, 0, "0.small.1");
    g.turn(1, 1, "1.small.1");
    g.turn(2, 0, "0.small.2");
    return g;
  };

  it("a bare foundation reaches its tile and the four neighbours with a regular floor", () => {
    const g = board(false);
    const map = new TowerMap(g.gameState);
    expect(map.threat(player(g, 0), P(1, 0))).toBe(1);
    expect(map.threat(player(g, 0), P(0, 0))).toBe(1);
    expect(map.threat(player(g, 0), P(2, 0))).toBe(0); // two away: not with the first floor
    expect(map.threat(player(g, 1), P(1, 1))).toBe(0); // the diagonal: not without black floors
  });

  it("with black floors in the game the diagonal is in reach too", () => {
    const g = board(true);
    const map = new TowerMap(g.gameState);
    expect(map.threat(player(g, 1), P(1, 1))).toBe(1);
    expect(map.threat(player(g, 0), P(1, 0))).toBe(1);
    expect(map.threat(player(g, 0), P(2, 0))).toBe(0);
    expect(map.threat(player(g, 0), P(2, 2))).toBe(0); // the diagonal, two away
  });

  it("only a player who still has a floor of that colour is a danger", () => {
    const g = board(true);
    const map = new TowerMap(g.gameState);
    map.floors[0]!.black = 0; // Alice (the only other player) is out of black floors
    expect(map.threat(player(g, 1), P(1, 1))).toBe(0);
    map.floors[1]!.regular = 0; // Bob out of regular floors: Alice's monk is safe from him
    expect(map.threat(player(g, 0), P(1, 0))).toBe(0);
    map.floors[1]!.black = 0;
    expect(map.threat(player(g, 0), P(0, 0))).toBe(0); // not even on the tower's own tile
  });

  it("every floor adds one tile of reach for the next one", () => {
    const g = board(false);
    g.place(3, 0);
    g.piece("TOWER_PIECE", 0, 0);
    g.endTurn(); // no capture
    const map = new TowerMap(g.gameState);
    expect(map.towers[0]!.height).toBe(1);
    expect(map.threat(player(g, 0), P(2, 0))).toBe(1);
    expect(map.threat(player(g, 0), P(3, 0))).toBe(0);
  });

  it("a white floor closes the tower for good", () => {
    const g = board(true);
    g.place(3, 0);
    g.piece("TOWER_PIECE", 0, 0);
    g.endTurn();
    g.place(4, 0);
    g.piece("WHITE_TOWER_PIECE", 0, 0);
    g.endTurn();
    const map = new TowerMap(g.gameState);
    expect(map.towers[0]!.capped).toBe(true);
    expect(map.threat(player(g, 0), P(1, 0))).toBe(0);
    expect(map.threat(player(g, 1), P(1, 1))).toBe(0);
  });

  it("a follower on top closes the tower - until another tower can take it", () => {
    const g = board(false);
    g.place(3, 0);
    g.piece("TOWER_PIECE", 0, 0);
    g.endTurn();
    // Alice closes the tower with a follower
    g.place(4, 0);
    g.deploy(0, 0, "0.small.3", "Tower");
    g.endTurn();
    let map = new TowerMap(g.gameState);
    expect(map.towers[0]!.closer).not.toBeNull();
    expect(map.threat(player(g, 0), P(1, 0))).toBe(0);
    expect(map.threat(player(g, 0), P(2, 0))).toBe(0);

    // a second foundation right above it: its first floor can take the follower on top
    g.turn(0, -1, null, "TO/F");
    map = new TowerMap(g.gameState);
    expect(map.isCloserThreatened(map.towers.find((t) => t.pos.x === 0 && t.pos.y === 0)!)).toBe(true);
    // the closed tower is two floors away from capturing: half the danger
    expect(map.threat(player(g, 0), P(2, 0))).toBe(0.5);
    // ...and the follower on top is itself in the open one's reach
    expect(map.threat(player(g, 0), P(0, 0), map.towers[0]!.closer)).toBe(1);
  }, 20_000);
});

describe("the AI plays towers", () => {
  it("is offered for tower games: easy plays level 1 of the towers, medium and hard level 2", () => {
    const tower = (level: AiLevel) => {
      const s = AiCapabilities.support({ "small-follower": 7, farmers: true, tower: 1, "black-tower": 1 }, {}, level);
      expect(s.ok).toBe(true);
      return s.capabilities.find((c) => c.id === "tower")!.level;
    };
    expect(tower("easy")).toBe(1);
    expect(tower("medium")).toBe(2);
    expect(tower("hard")).toBe(2);
    expect(AiCapabilities.manifest().elements).toEqual(expect.arrayContaining(["tower", "black-tower"]));
  });

  for (const level of ["easy", "medium", "hard"]) {
    it(`${level}: captures a lone opponent follower with the tower tile it just drew`, () => {
      // Alice (scripted) puts a monk on (1,0); Bob (the AI) draws a tower foundation
      const g = new Game({ start: [L(0, 0)], draws: ["BA/L", "TO/F"] });
      g.turn(1, 0, "0.small.1");
      const moves = g.aiTurn(level);
      expect(moves.map((m) => m.type)).toEqual(["PLACE_TILE", "PLACE_TOKEN", "CAPTURE_FOLLOWER", "COMMIT"]);
      expect(moves[0]!.payload.tileId).toBe("TO/F");
      expect((moves[2]!.payload.pointer as { meepleId: string }).meepleId).toBe("0.small.1");
      const players = g.state.players as Array<{ captured: unknown[] }>;
      expect(players[1]!.captured.length).toBe(1);
    }, 60_000);
  }

  it("does not put a floor on a tower when there is nothing to take", () => {
    const g = new Game({ start: [T(0, 0), L(1, 0), L(2, 0)], draws: ["BA/L"] });
    const moves = g.aiTurn("easy");
    expect(moves.map((m) => m.type)).not.toContain("PLACE_TOKEN");
  }, 60_000);

  for (const level of ["easy", "medium"]) {
    it(`${level}: keeps its follower out of the reach of an open tower when it can`, () => {
      // tower at (0,0); the monk may go to many tiles, some of them next to the tower
      for (const blackTower of [false, true]) {
        const g = new Game({ blackTower, start: [T(0, 0), L(1, 0), L(2, 0)], draws: ["BA/L"] });
        const moves = g.aiTurn(level);
        const deploy = moves.find((m) => m.type === "DEPLOY_MEEPLE");
        expect(deploy, "the AI places its monk").toBeDefined();
        const [x, y] = (deploy!.payload.pointer as { position: [number, number] }).position;
        const map = new TowerMap(g.gameState);
        expect(map.threat(player(g, 0), P(x, y)), `monk at ${x},${y}, black tower ${blackTower}`).toBe(0);
      }
    }, 60_000);
  }

  it("medium: with a farmer and a small road follower in reach, it captures the farmer", () => {
    // two finished cities north of the tower feed the one big field; Alice has a farmer east of
    // the tower and a follower on a one-tile road west of it. One floor reaches both.
    const C = (x: number, y: number, rotation: number): Start[number] => ({ tile: "BA/C", x, y, rotation });
    const g = new Game({
      farmers: true,
      start: [T(0, 0), C(0, -1, 0), C(0, -2, 180), C(1, -1, 0), C(1, -2, 180)],
      draws: ["BA/L", "BA/L", "BA/LR", "BA/L"],
    });
    g.place(1, 0);
    g.deploy(1, 0, "0.small.1", "Field", "NL.NR.EL.ER.SL.SR.WL.WR");
    g.endTurn();
    g.turn(2, 0); // Bob, nothing
    g.place(-1, 0, "BA/LR");
    g.deploy(-1, 0, "0.small.2", "Road", "S");
    g.endTurn();
    // Bob's tile and floor are given (with a free hand medium may as well join the field with a
    // farmer of its own); which of the two followers to take is the AI's choice
    g.place(2, 1);
    g.piece("TOWER_PIECE", 0, 0);
    expect(g.state.phase).toBe("TowerCapturePhase");
    const moves = g.aiTurn("medium");
    expect(moves[0]!.type, JSON.stringify(moves)).toBe("CAPTURE_FOLLOWER");
    expect((moves[0]!.payload.pointer as { meepleId: string }).meepleId).toBe("0.small.1");
  }, 60_000);

  it("medium: caps a tower with a white floor when it threatens only its own follower", () => {
    const g = new Game({ blackTower: true, start: [T(0, 0), L(1, 0)], draws: ["BA/L", "BA/L", "BA/L", "BA/L", "TO/F"] });
    g.place(2, 0);
    g.piece("TOWER_PIECE", 0, 0); // Alice: the first floor, nothing to take
    g.endTurn();
    g.turn(3, 0); // Bob, nothing
    g.turn(-1, 0, "0.small.1"); // Alice: a monk next to the tower: the second floor would take it
    g.turn(4, 0); // Bob, nothing
    expect(new TowerMap(g.gameState).threat(player(g, 0), P(-1, 0))).toBe(1);
    const moves = g.aiTurn("medium"); // Alice draws a bare tower tile: nothing better to do
    const token = moves.find((m) => m.type === "PLACE_TOKEN");
    expect(token, `the AI places a floor: ${JSON.stringify(moves)}`).toBeDefined();
    expect(token!.payload.token).toBe("WHITE_TOWER_PIECE");
    expect((token!.payload.pointer as { position: [number, number] }).position).toEqual([0, 0]);
  }, 60_000);
});

describe("whole games with towers: every move the AI picks is legal", () => {
  const count = (moves: Array<{ type: string }>, type: string) => moves.filter((m) => m.type === type).length;

  // one full game per level and expansion is enough here (a game takes about half a minute):
  // easy with The Tower, the judgement of medium (without its look-ahead) with the Black Tower
  for (const [level, config] of [["easy", "tower"], ["medium", "blacktower"]] as Array<[AiLevel, string]>) {
    it(`${level}, ${config}: plays to the end, captures and pays ransom`, { timeout: 600_000 }, async () => {
      const game = await playAiGame(config, [level, level], 1, { lookahead: false });
      expect(game.over).toBe(true);
      expect(count(game.moves, "PLACE_TOKEN")).toBeGreaterThan(0);
      expect(count(game.moves, "CAPTURE_FOLLOWER")).toBeGreaterThan(0);
      expect(count(game.moves, "PAY_RANSOM")).toBeGreaterThan(0);
    });
  }
  // the look-ahead is slow: the first turns only
  it("medium with its look-ahead, blacktower: plays its first moves", { timeout: 600_000 }, async () => {
    const game = await playAiGame("blacktower", ["medium", "easy"], 1, { maxMoves: 24 });
    expect(game.moves.length).toBe(24);
  });
});
