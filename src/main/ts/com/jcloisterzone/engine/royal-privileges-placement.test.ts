// Royal Privileges — a tile laid on a face-down token is not placed until the token is revealed.
//
// The order of a turn is: the tile is laid over the token → the token is revealed and scored →
// the tile is placed, with everything its placement sets off (a volcano summons the dragon, a
// crater rolls its impact die). Until the player chooses the token's rotation (TILE_CONFIRM) the
// placement is held back (`tokens.ROYAL_PRIVILEGE_PENDING`); it can still be turned or undone.
//
// Also the undo across a turn change: Royal Privileges can end a turn with the token of the next
// turn's player (active before and after it). They may undo the token until they confirm it
// (PLACE_TOKEN_CONFIRM, random); the confirmation must not leave them an undo point back into the
// previous turn.
//
// Boards are built from BA/L (a monastery in a plain field), so it fits next to everything with a
// field edge; two rings of 8 around (0,0) and (4,0) complete a monastery at once (9 points each),
// which crosses the pile at 10 — like royal-privileges.test.ts.
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { DOMParser } from "@xmldom/xmldom";
import { describe, it, expect } from "vitest";
import { setDomParserFactory, type XmlDOMParser } from "../XmlUtils.js";
import { Engine } from "./Engine.js";

setDomParserFactory(() => new DOMParser() as unknown as XmlDOMParser);

const REPO = process.cwd();
const xml = (name: string): string => readFileSync(resolve(join(REPO, "xmls", name)), "utf8");

type Start = Array<{ tile: string; x: number; y: number; rotation: number }>;
type Pos = [number, number];
type State = Record<string, unknown> & {
  phase: string;
  turnPlayer: number;
  undo: { allowed: boolean; depth: number };
  placedTiles: Array<{ position: Pos; rotation: number; id: string }>;
  flags: Record<string, boolean>;
  neutralFigures: { dragon?: { position: Pos } };
};
type Item = { type?: string; royalPrivilege?: boolean; options?: unknown[] };
type HistoryEvent = { type: string; position?: Pos; points?: Array<{ name: string }> };
type Tokens = {
  ROYAL_PRIVILEGE: Pos[];
  ROYAL_PRIVILEGE_PENDING?: { position: Pos; rotation: number; id: string };
};

const L = (x: number, y: number): Start[number] => ({ tile: "BA/L", x, y, rotation: 0 });

/** The 8 cells around a centre. */
function ring(cx: number, cy: number): Start {
  const out: Start = [];
  for (let dx = -1; dx <= 1; dx++) {
    for (let dy = -1; dy <= 1; dy++) {
      if (dx !== 0 || dy !== 0) out.push(L(cx + dx, cy + dy));
    }
  }
  return out;
}

class Game {
  private readonly engine = new Engine(() => "");
  state: State;

  constructor(
    opts: {
      players?: number;
      start: Start;
      /** tiles drawn, in order (the pack holds the start tiles + these + 2 spare BA/L) */
      draws: string[];
      xmls?: string[];
      elements?: Record<string, unknown>;
    },
  ) {
    const counts = new globalThis.Map<string, number>();
    for (const id of [...opts.start.map((s) => s.tile), ...opts.draws, "BA/L", "BA/L"]) {
      counts.set(id, (counts.get(id) ?? 0) + 1);
    }
    const refs = [...counts].map(([id, n]) => `<ref count="${n}" tile="${id}" />`).join("");
    (this.engine as unknown as { tileDefinitions: string[] }).tileDefinitions = [
      xml("basic.xml"),
      ...(opts.xmls ?? []).map(xml),
      `<?xml version="1.0" encoding="utf-8"?><defs><sets><tile-set id="one">${refs}</tile-set></sets></defs>`,
    ];
    this.state = this.send({
      type: "GAME_SETUP",
      payload: {
        initialRandom: 0.25,
        players: opts.players ?? 1,
        gameAnnotations: { drawOrder: [...opts.draws, "BA/L", "BA/L"] },
        sets: { one: 1 },
        elements: { "small-follower": 7, farmers: true, "royal-privileges": true, ...(opts.elements ?? {}) },
        rules: {},
        start: opts.start,
      },
    });
  }

  send(msg: unknown): State {
    this.state = JSON.parse(this.engine.processInput(JSON.stringify(msg))!) as State;
    return this.state;
  }

  /** A raw engine reply (an ERROR is not a state). */
  raw(msg: unknown): Record<string, unknown> {
    return JSON.parse(this.engine.processInput(JSON.stringify(msg))!) as Record<string, unknown>;
  }

  get player(): number {
    return (this.state.action as { player: number } | null)?.player ?? this.state.turnPlayer;
  }

  place(x: number, y: number, tileId = "BA/L", rotation = "R0"): State {
    return this.send({ type: "PLACE_TILE", payload: { tileId, rotation, position: [x, y] }, player: this.player });
  }

  monk(x: number, y: number, meepleId = `${this.player}.small.1`): State {
    return this.send({
      type: "DEPLOY_MEEPLE",
      payload: { pointer: { position: [x, y], location: "I", feature: "Monastery" }, meepleId },
      player: this.player,
    });
  }

  pass(): State {
    return this.send({ type: "PASS", payload: {}, player: this.player });
  }

  commit(): State {
    return this.send({ type: "COMMIT", payload: { random: 0.0 }, player: this.player });
  }

  token(x: number, y: number): State {
    return this.send({
      type: "PLACE_TOKEN",
      payload: { token: "ROYAL_PRIVILEGE", pointer: [x, y] },
      player: this.player,
    });
  }

  /** Confirm the token just laid (random, final). */
  confirmToken(random = 0.0): State {
    return this.send({ type: "PLACE_TOKEN_CONFIRM", payload: { random }, player: this.player });
  }

  /** Choose the covered token's rotation — the confirmation of a tile laid on a token. */
  turnToken(rotation: number, random = 0.6): State {
    return this.send({ type: "TILE_CONFIRM", payload: { rotation, random }, player: this.player });
  }

  tokens(): Tokens {
    return this.state.tokens as Tokens;
  }

  items(): Item[] {
    const action = this.state.action as { items: Item[] } | null;
    return action === null ? [] : action.items;
  }

  tileAt(x: number, y: number): { rotation: number; id: string } | undefined {
    return this.state.placedTiles.find((t) => t.position[0] === x && t.position[1] === y);
  }

  /** The events of the current turn, in the order they happened. */
  turnEvents(): HistoryEvent[] {
    const history = this.state.history as Array<{ events: HistoryEvent[] }>;
    return history[history.length - 1].events;
  }
}

/** Index of the first event matching `test`, or -1. */
const indexOf = (events: HistoryEvent[], test: (e: HistoryEvent) => boolean): number => events.findIndex(test);
const isReveal = (e: HistoryEvent): boolean =>
  e.type === "points" &&
  (e.points ?? []).some((p) => p.name.startsWith("royal-privilege.") && p.name !== "royal-privilege.placed");
const isTilePlacedAt = (x: number, y: number) => (e: HistoryEvent): boolean =>
  e.type === "tile-placed" && e.position![0] === x && e.position![1] === y;

/**
 * One player completes the monasteries in two rings (9 + 9 points), crosses the pile at 10 and
 * lays its token on `spot`. The next tile drawn is `next`.
 */
function tokenLaid(spot: Pos, next: string, opts: { start?: Start; xmls?: string[]; elements?: Record<string, unknown> } = {}): Game {
  const g = new Game({
    start: [...ring(0, 0), ...ring(4, 0), ...(opts.start ?? [])],
    draws: ["BA/L", "BA/L", next],
    xmls: opts.xmls,
    elements: opts.elements,
  });
  g.place(0, 0);
  g.monk(0, 0);
  g.commit();
  g.place(4, 0);
  g.monk(4, 0);
  g.commit();
  expect(g.state.phase).toBe("RoyalPrivilegePlacementPhase");
  g.token(spot[0], spot[1]);
  g.confirmToken();
  expect(g.tokens().ROYAL_PRIVILEGE).toEqual([spot]);
  expect(g.state.phase).toBe("TilePhase");
  return g;
}

describe("Royal Privileges — a tile laid on a token waits for the reveal", () => {
  it("is held back: not on the board, the token still there, the player asked for its rotation", () => {
    const g = tokenLaid([2, 0], "BA/L");
    g.place(2, 0);
    expect(g.state.phase).toBe("TilePhase");
    expect(g.tileAt(2, 0)).toBeUndefined();
    expect(g.tokens().ROYAL_PRIVILEGE).toEqual([[2, 0]]);
    expect(g.tokens().ROYAL_PRIVILEGE_PENDING).toEqual({ position: [2, 0], rotation: 0, id: "BA/L" });
    expect(g.items()).toHaveLength(1);
    expect(g.items()[0].royalPrivilege).toBe(true);
    // nothing is committed yet: the placement can be taken back
    expect(g.state.undo.allowed).toBe(true);
  });

  it("can be turned while it waits", () => {
    const g = tokenLaid([2, 0], "BA/L");
    g.place(2, 0);
    g.send({ type: "ROTATE_TILE", payload: { rotation: "R90" } });
    expect(g.tokens().ROYAL_PRIVILEGE_PENDING).toEqual({ position: [2, 0], rotation: 90, id: "BA/L" });
    expect(g.tileAt(2, 0)).toBeUndefined();
    expect(g.items()[0].royalPrivilege).toBe(true);
  });

  it("can be undone while it waits: the placement is offered again, the token stays", () => {
    const g = tokenLaid([2, 0], "BA/L");
    g.place(2, 0);
    g.send({ type: "UNDO", payload: {} });
    expect(g.state.phase).toBe("TilePhase");
    expect(g.tokens().ROYAL_PRIVILEGE_PENDING).toBeUndefined();
    expect(g.tokens().ROYAL_PRIVILEGE).toEqual([[2, 0]]);
    expect(g.items()[0].royalPrivilege).toBeUndefined();
    expect(g.items()[0].options).toBeDefined(); // the tile placement again
  });

  it("the rotation reveals the token first, then places the tile", () => {
    const g = tokenLaid([2, 0], "BA/L");
    g.place(2, 0);
    g.turnToken(1);
    expect(g.tokens().ROYAL_PRIVILEGE_PENDING).toBeUndefined();
    expect(g.tokens().ROYAL_PRIVILEGE).toEqual([]);
    expect(g.tileAt(2, 0)).toEqual({ position: [2, 0], rotation: 0, id: "BA/L" });
    expect(g.state.phase).toBe("ActionPhase");
    // committed: the reveal can be neither undone nor the tile turned any more
    expect(g.state.undo.allowed).toBe(false);
    expect(g.state.flags.tileRotationDisallowed).toBe(true);
    const events = g.turnEvents();
    const reveal = indexOf(events, isReveal);
    const placed = indexOf(events, isTilePlacedAt(2, 0));
    expect(reveal).toBeGreaterThanOrEqual(0);
    expect(placed).toBeGreaterThan(reveal);
  });
});

describe("Royal Privileges — what the placement sets off comes after the reveal", () => {
  it("a volcano on the token summons the dragon only after the reveal", () => {
    const g = tokenLaid([2, 0], "DG/F.v", { xmls: ["princess_and_dragon.xml"], elements: { dragon: 1 } });
    g.place(2, 0, "DG/F.v");
    expect(g.tokens().ROYAL_PRIVILEGE_PENDING?.id).toBe("DG/F.v");
    expect(g.state.neutralFigures.dragon).toBeUndefined();

    g.turnToken(0);
    expect(g.state.neutralFigures.dragon?.position).toEqual([2, 0]);
    const events = g.turnEvents();
    const reveal = indexOf(events, isReveal);
    const placed = indexOf(events, isTilePlacedAt(2, 0));
    const dragon = indexOf(events, (e) => e.type === "neutral-moved");
    expect(reveal).toBeGreaterThanOrEqual(0);
    expect(placed).toBeGreaterThan(reveal);
    expect(dragon).toBeGreaterThan(placed);
  });

  // meteorites/CFFC: cities north and west, fields east and south. (-2,-1) touches the ring tile
  // (-1,-1) on its east and the extra tile (-2,0) on its south, so the token may go there and the
  // crater fits it at R0.
  const crater = { start: [L(-2, 0)], xmls: ["meteorites.xml"], elements: { meteorite: true } };

  it("a crater on the token needs no second confirmation: the impact die rolls at once", () => {
    const g = tokenLaid([-2, -1], "meteorites/CFFC", crater);
    g.place(-2, -1, "meteorites/CFFC");
    expect(g.items()[0].royalPrivilege).toBe(true);

    g.turnToken(0);
    expect(g.state.phase).not.toBe("TilePlacementConfirmPhase");
    const events = g.turnEvents();
    const reveal = indexOf(events, isReveal);
    const placed = indexOf(events, isTilePlacedAt(-2, -1));
    const impact = indexOf(events, (e) => e.type === "flierdice-roll" || e.type === "dicesix-roll");
    expect(reveal).toBeGreaterThanOrEqual(0);
    expect(placed).toBeGreaterThan(reveal);
    expect(impact).toBeGreaterThan(placed);
  });

  it("a crater anywhere else is still confirmed before the die rolls", () => {
    const g = new Game({ start: [L(0, 0)], draws: ["meteorites/CFFC"], xmls: crater.xmls, elements: crater.elements });
    g.place(-1, 0, "meteorites/CFFC");
    expect(g.tileAt(-1, 0)?.id).toBe("meteorites/CFFC");
    expect(g.state.phase).toBe("TilePlacementConfirmPhase");
    expect(g.items()[0].royalPrivilege).toBeUndefined();
    expect(g.turnEvents().some((e) => e.type === "flierdice-roll" || e.type === "dicesix-roll")).toBe(false);

    g.send({ type: "TILE_CONFIRM", payload: { random: 0.5 }, player: 0 });
    expect(g.state.phase).not.toBe("TilePlacementConfirmPhase");
    expect(g.turnEvents().some((e) => e.type === "flierdice-roll" || e.type === "dicesix-roll")).toBe(true);
  });
});

describe("Royal Privileges — a meteorite removes the face-down tokens in its range", () => {
  // the token at (-2,1) lies two spots south of the crater tile at (-2,-1): only the major impact
  // (die 3) reaches it
  const crater = { start: [L(-2, 0)], xmls: ["meteorites.xml"], elements: { meteorite: true } };
  const impact = (random: number): Game => {
    const g = tokenLaid([-2, 1], "meteorites/CFFC", crater);
    g.place(-2, -1, "meteorites/CFFC");
    g.send({ type: "TILE_CONFIRM", payload: { random }, player: 0 });
    return g;
  };
  const removed = (g: Game): unknown[] => g.turnEvents().filter((e) => e.type === "token-removed");

  it("in range: off the board, unscored, not shown as revealed", () => {
    const g = impact(0.99);
    expect(g.tokens().ROYAL_PRIVILEGE).toEqual([]);
    expect((g.state.tokens as { ROYAL_PRIVILEGE_REVEALED: unknown[] }).ROYAL_PRIVILEGE_REVEALED).toEqual([]);
    expect(removed(g)).toEqual([
      {
        type: "token-removed",
        token: "ROYAL_PRIVILEGE",
        count: 1,
        forced: true,
        from: [-2, 1],
        cause: { type: "rule", name: "meteorite" },
      },
    ]);
    expect(g.turnEvents().some(isReveal)).toBe(false);
  });

  it("a tile laid there later is laid on an empty spot: nothing to reveal", () => {
    const g = impact(0.99);
    g.pass();
    g.commit();
    g.place(-2, 1);
    expect(g.tokens().ROYAL_PRIVILEGE_PENDING).toBeUndefined();
    expect(g.tileAt(-2, 1)?.id).toBe("BA/L");
  });

  it("out of range: the token stays", () => {
    const g = impact(0);
    expect(g.tokens().ROYAL_PRIVILEGE).toEqual([[-2, 1]]);
    expect(removed(g)).toEqual([]);
  });
});

describe("Undo across a turn change (Royal Privileges)", () => {
  // Player 1's monks stand on the monasteries (0,0) and (2,0); their rings are complete but for
  // (1,0), which both share. Player 0 lays it: player 1 scores 18 in player 0's turn, crosses the
  // pile at 10 and lays the token — its confirmation ends player 0's turn and starts player 1's.
  const start: Start = [...ring(0, 0), ...ring(2, 0)].filter(
    (t, i, all) =>
      !(t.x === 1 && t.y === 0) &&
      !(t.x === 0 && t.y === 0) &&
      !(t.x === 2 && t.y === 0) &&
      all.findIndex((u) => u.x === t.x && u.y === t.y) === i,
  );

  function tokenLaid(): Game {
    const g = new Game({ players: 2, start, draws: ["BA/L", "BA/L", "BA/L", "BA/L", "BA/L", "BA/L"] });
    g.place(-2, 0); // player 0: a filler
    g.pass();
    g.commit();
    g.place(0, 0); // player 1: a monastery with a monk
    g.monk(0, 0, "1.small.1");
    g.commit();
    g.place(4, 0); // player 0: a filler
    g.pass();
    g.commit();
    g.place(2, 0); // player 1: the second monastery with a monk
    g.monk(2, 0, "1.small.2");
    g.commit();
    g.place(1, 0); // player 0 completes both of player 1's monasteries
    g.pass();
    g.commit();
    const points = (g.state.players as Array<{ points: number }>).map((p) => p.points);
    expect(points).toEqual([0, 18]);
    expect(g.state.phase).toBe("RoyalPrivilegePlacementPhase");
    expect(g.player).toBe(1);
    const spot = (g.items()[0].options as Pos[])[0];
    g.token(spot[0], spot[1]);
    return g;
  }

  function tokenStartsTheTurn(): Game {
    const g = tokenLaid();
    g.confirmToken();
    return g;
  }

  it("the token can be undone until it is confirmed", () => {
    const g = tokenLaid();
    expect(g.state.phase).toBe("RoyalPrivilegePlacementPhase");
    expect(g.player).toBe(1);
    expect(g.items()[0].type).toBe("PlaceTokenConfirm");
    expect(g.state.undo.allowed).toBe(true);
    g.send({ type: "UNDO", payload: {} });
    expect(g.state.phase).toBe("RoyalPrivilegePlacementPhase");
    expect(g.tokens().ROYAL_PRIVILEGE).toEqual([]);
    expect(g.items()[0].type).toBe("RoyalPrivilege");
  });

  it("a confirmation without a laid token is refused (it would bring a new random)", () => {
    const g = tokenLaid();
    g.send({ type: "UNDO", payload: {} });
    expect(g.items()[0].type).toBe("RoyalPrivilege");
    expect(() => g.confirmToken(0.5)).toThrow("No royal privilege token to confirm");
  });

  it("the confirmed token that starts the next player's turn leaves them no undo", () => {
    const g = tokenStartsTheTurn();
    expect(g.state.phase).toBe("TilePhase");
    expect(g.state.turnPlayer).toBe(1);
    expect(g.player).toBe(1);
    expect(g.state.undo.allowed).toBe(false);
  });

  it("their own tile can still be undone, back to the start of their turn and no further", () => {
    const g = tokenStartsTheTurn();
    const laid = g.tokens().ROYAL_PRIVILEGE;
    g.place(-3, 0); // left of player 0's filler at (-2,0), away from the token
    expect(g.state.undo.allowed).toBe(true);
    g.send({ type: "UNDO", payload: {} });
    expect(g.state.phase).toBe("TilePhase");
    expect(g.state.turnPlayer).toBe(1);
    expect(g.tileAt(-3, 0)).toBeUndefined();
    expect(g.tokens().ROYAL_PRIVILEGE).toEqual(laid);
    expect(g.state.undo.allowed).toBe(false);
  });
});
