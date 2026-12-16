// Royal Privileges (CZ fan mini-expansion) — see EngineToTS/TASK_royal_privileges.md.
//
// Pure rules (areas, pile crossing, dealing) are tested on the capability's static helpers; the
// turn flow (a crossing player lays a token, a tile on it reveals and scores it) on a real engine.
// The board is built with `start` preplacement and a tile set of BA/L only (monastery + field on
// every edge), so any tile fits anywhere at rotation 0 — like mini-meeple.test.ts.
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { DOMParser } from "@xmldom/xmldom";
import { describe, it, expect } from "vitest";
import { Position } from "../board/Position.js";
import { RoyalPrivilegesRedealtEvent } from "../event/RoyalPrivilegesRedealtEvent.js";
import { RoyalPrivilegesCapability as RP, type RoyalPrivilegesModel } from "../game/capability/RoyalPrivilegesCapability.js";
import type { GameState } from "../game/state/GameState.js";
import { setDomParserFactory, type XmlDOMParser } from "../XmlUtils.js";
import { Engine } from "./Engine.js";

setDomParserFactory(() => new DOMParser() as unknown as XmlDOMParser);

const REPO = process.cwd();
const BASIC_XML = readFileSync(resolve(join(REPO, "xmls", "basic.xml")), "utf8");
const SET = `<?xml version="1.0" encoding="utf-8"?>
<defs><sets><tile-set id="rp"><ref count="30" tile="BA/L" /></tile-set></sets></defs>`;

/** The board cells (offsets within -3..3) a token's area covers. */
function cells(typeId: string, rotation: number): string[] {
  const out: string[] = [];
  for (let dy = -3; dy <= 3; dy++) {
    for (let dx = -3; dx <= 3; dx++) {
      if (RP.inArea(typeId, rotation, dx, dy)) out.push(`${dx},${dy}`);
    }
  }
  return out.sort();
}

describe("Royal Privileges — areas", () => {
  it("corner: its column northward and its row eastward, turning clockwise", () => {
    expect(cells("corner", 0)).toEqual(["0,-1", "0,-2", "0,-3", "1,0", "2,0", "3,0"].sort());
    // rotated a quarter turn clockwise: north → east, east → south
    expect(cells("corner", 1)).toEqual(["1,0", "2,0", "3,0", "0,1", "0,2", "0,3"].sort());
    expect(cells("corner", 2)).toEqual(["0,1", "0,2", "0,3", "-1,0", "-2,0", "-3,0"].sort());
    expect(cells("corner", 3)).toEqual(["-1,0", "-2,0", "-3,0", "0,-1", "0,-2", "0,-3"].sort());
  });

  it("cross: the whole row and column, the same in every rotation", () => {
    for (let r = 0; r < 4; r++) expect(cells("cross", r)).toHaveLength(12);
    expect(RP.inArea("cross", 1, 3, 0)).toBe(true);
    expect(RP.inArea("cross", 1, 1, 1)).toBe(false);
  });

  it("band-one-way: three columns southward, its own row included", () => {
    expect(RP.inArea("band-one-way", 0, -1, 0)).toBe(true); // own row, left neighbour
    expect(RP.inArea("band-one-way", 0, 1, 3)).toBe(true);
    expect(RP.inArea("band-one-way", 0, 0, -1)).toBe(false); // north of it
    expect(RP.inArea("band-one-way", 0, 2, 1)).toBe(false); // outside the three columns
    // turned twice: northward
    expect(RP.inArea("band-one-way", 2, 0, -2)).toBe(true);
    expect(RP.inArea("band-one-way", 2, 0, 2)).toBe(false);
    // a quarter turn: three ROWS westward
    expect(RP.inArea("band-one-way", 1, -3, 1)).toBe(true);
    expect(RP.inArea("band-one-way", 1, 1, 0)).toBe(false);
  });

  it("quadrant: everything north and/or east, its own row and column included", () => {
    expect(RP.inArea("quadrant", 0, 2, -2)).toBe(true);
    expect(RP.inArea("quadrant", 0, 0, -3)).toBe(true);
    expect(RP.inArea("quadrant", 0, 3, 0)).toBe(true);
    expect(RP.inArea("quadrant", 0, -1, -1)).toBe(false);
    expect(RP.inArea("quadrant", 0, 1, 1)).toBe(false);
    expect(cells("quadrant", 0)).toHaveLength(15); // 4x4 corner minus the token itself
  });

  it("band-both-ways: three columns, north and south", () => {
    expect(RP.inArea("band-both-ways", 0, 1, -3)).toBe(true);
    expect(RP.inArea("band-both-ways", 0, -1, 3)).toBe(true);
    expect(RP.inArea("band-both-ways", 0, 2, 0)).toBe(false);
    expect(RP.inArea("band-both-ways", 1, 3, 1)).toBe(true); // rows when turned
  });

  it("whole-board: every tile but the token's own spot", () => {
    expect(cells("whole-board", 0)).toHaveLength(48);
    expect(RP.inArea("whole-board", 3, 0, 0)).toBe(false);
  });
});

describe("Royal Privileges — scoring board", () => {
  it("deals 15 tokens into 5 piles of 3, and fewer round-robin", () => {
    expect(RP.deal(15)).toEqual([3, 3, 3, 3, 3]);
    expect(RP.deal(7)).toEqual([2, 2, 1, 1, 1]);
  });

  it("takes the last non-empty pile stopped on or crossed", () => {
    const full = [3, 3, 3, 3, 3];
    expect(RP.crossedPile(0, 9, full)).toBeNull(); // starting ON a pile does not count
    expect(RP.crossedPile(5, 10, full)).toBe(1); // stopping on 10
    expect(RP.crossedPile(5, 25, full)).toBe(2); // 10 and 20 crossed → the last: 20
    expect(RP.crossedPile(45, 52, full)).toBe(0); // 50 wraps to place 0
    expect(RP.crossedPile(5, 25, [3, 3, 0, 3, 3])).toBe(1); // 20 is empty → 10
    expect(RP.crossedPile(12, 12, full)).toBeNull();
    expect(RP.crossedPile(12, 4, full)).toBeNull(); // losing points never crosses
  });

});

type State = Record<string, unknown>;
type Tokens = { ROYAL_PRIVILEGE: Array<[number, number]>; ROYAL_PRIVILEGE_PILES: Record<string, number>; ROYAL_PRIVILEGE_REVEALED: Array<{ position: [number, number]; type: string; rotation: number }>; ROYAL_PRIVILEGE_PENDING?: { position: [number, number]; rotation: number; id: string } };
type Item = { type: string; options?: Array<[number, number]>; pile?: number };

/** The 8 cells around a centre: placing a monastery there completes it at once (9 points). */
function ring(cx: number, cy: number): Array<{ tile: string; x: number; y: number; rotation: number }> {
  const out = [];
  for (let dx = -1; dx <= 1; dx++) {
    for (let dy = -1; dy <= 1; dy++) {
      if (dx !== 0 || dy !== 0) out.push({ tile: "BA/L", x: cx + dx, y: cy + dy, rotation: 0 });
    }
  }
  return out;
}

class Game {
  private readonly engine = new Engine(() => "");
  state: State;

  constructor(rules: Record<string, unknown> = {}) {
    (this.engine as unknown as { tileDefinitions: string[] }).tileDefinitions = [BASIC_XML, SET];
    this.state = this.send({
      type: "GAME_SETUP",
      payload: {
        initialRandom: 0.25,
        players: 1,
        gameAnnotations: {},
        sets: { rp: 1 },
        elements: { "small-follower": 7, farmers: true, "royal-privileges": true },
        rules,
        start: [...ring(0, 0), ...ring(4, 0)],
      },
    });
  }

  send(msg: unknown): State {
    this.state = JSON.parse(this.engine.processInput(JSON.stringify(msg))!) as State;
    return this.state;
  }

  place(x: number, y: number): State {
    return this.send({ type: "PLACE_TILE", payload: { tileId: "BA/L", rotation: "R0", position: [x, y] }, player: 0 });
  }

  monk(x: number, y: number): State {
    const meepleId = "0.small.1";
    return this.send({
      type: "DEPLOY_MEEPLE",
      payload: { pointer: { position: [x, y], location: "I", feature: "Monastery" }, meepleId },
      player: 0,
    });
  }

  pass(): State {
    return this.send({ type: "PASS", payload: {}, player: 0 });
  }

  commit(): State {
    return this.send({ type: "COMMIT", payload: { random: 0.0 }, player: 0 });
  }

  /** The engine's game state (for driving the capability's static helpers directly). */
  gameState(): GameState {
    return (this.engine as unknown as { state: GameState }).state;
  }

  tokens(): Tokens {
    return this.state.tokens as Tokens;
  }

  points(): number {
    return (this.state.players as Array<{ points: number }>)[0].points;
  }

  items(): Item[] {
    const action = this.state.action as { items: Item[] } | null;
    return action === null ? [] : action.items;
  }
}

describe("Royal Privileges — turn flow", () => {
  it("starts with five piles of three and no token on the board", () => {
    const g = new Game();
    expect(g.tokens().ROYAL_PRIVILEGE_PILES).toEqual({ "0": 3, "10": 3, "20": 3, "30": 3, "40": 3 });
    expect(g.tokens().ROYAL_PRIVILEGE).toEqual([]);
  });

  it("crossing a pile lays its token; a tile on the spot reveals and scores it", () => {
    const g = new Game();
    // turn 1: complete the first ring's monastery → 9 points (place 0 is not crossed)
    g.place(0, 0);
    g.monk(0, 0);
    g.commit();
    expect(g.points()).toBe(9);
    expect(g.state.phase).toBe("TilePhase");

    // turn 2: the second ring → 18 points, the marker crossed 10 → the player lays the token
    g.place(4, 0);
    g.monk(4, 0);
    g.commit();
    expect(g.points()).toBe(18);
    expect(g.state.phase).toBe("RoyalPrivilegePlacementPhase");
    const item = g.items().find((i) => i.type === "RoyalPrivilege")!;
    expect(item.pile).toBe(10);
    // (2,0) lies between the rings: tiles on its west and east edges
    expect(item.options).toContainEqual([2, 0]);
    // a spot touching only one tile is not offered
    expect(item.options).not.toContainEqual([0, 3]);

    g.send({ type: "PLACE_TOKEN", payload: { token: "ROYAL_PRIVILEGE", pointer: [2, 0] }, player: 0 });
    g.send({ type: "PLACE_TOKEN_CONFIRM", payload: { random: 0.0 }, player: 0 });
    expect(g.tokens().ROYAL_PRIVILEGE).toEqual([[2, 0]]);
    expect(g.tokens().ROYAL_PRIVILEGE_PILES["10"]).toBe(2);
    expect(g.points()).toBe(18); // no meeple next to the spot (both monks went home)
    expect(g.state.phase).toBe("TilePhase"); // the turn moved on

    // turn 3: a monk on an incomplete monastery south of the first ring
    g.place(0, 2);
    g.monk(0, 2);
    g.commit();
    expect(g.state.phase).toBe("TilePhase");

    // turn 4: a tile on the token's spot is not placed yet — the token is revealed first
    g.place(2, 0);
    expect(g.state.phase).toBe("TilePhase");
    expect(g.tokens().ROYAL_PRIVILEGE_PENDING?.position).toEqual([2, 0]);
    expect(g.tokens().ROYAL_PRIVILEGE).toEqual([[2, 0]]);
    // the confirmation reveals the token, then places the tile
    g.send({ type: "TILE_CONFIRM", payload: { random: 0.6 }, player: 0 });
    const revealed = g.tokens().ROYAL_PRIVILEGE_REVEALED;
    expect(revealed).toHaveLength(1);
    expect(revealed[0].position).toEqual([2, 0]);
    expect(g.tokens().ROYAL_PRIVILEGE).toEqual([]);
    expect(g.tokens().ROYAL_PRIVILEGE_PENDING).toBeUndefined();
    // the only meeple on the board stands at (0,2): offset (-2, +2) from the token
    const counted = RP.inArea(revealed[0].type, revealed[0].rotation, -2, 2) ? 1 : 0;
    expect(g.points()).toBe(18 + counted);
    expect(g.state.phase).toBe("ActionPhase");
  });

  it("the same random reveals the same token (deterministic replay)", () => {
    const run = (): unknown => {
      const g = new Game();
      g.place(0, 0);
      g.monk(0, 0);
      g.commit();
      g.place(4, 0);
      g.monk(4, 0);
      g.commit();
      g.send({ type: "PLACE_TOKEN", payload: { token: "ROYAL_PRIVILEGE", pointer: [2, 0] }, player: 0 });
      g.send({ type: "PLACE_TOKEN_CONFIRM", payload: { random: 0.0 }, player: 0 });
      g.place(2, 0);
      g.send({ type: "TILE_CONFIRM", payload: { random: 0.123 }, player: 0 });
      return g.tokens().ROYAL_PRIVILEGE_REVEALED;
    };
    expect(run()).toEqual(run());
  });
});

describe("Royal Privileges — re-deal", () => {
  const TRIGGER = new Position(2, 0);

  /** The game's state with the Royal Privileges model changed by `patch`. */
  function withModel(g: Game, patch: Partial<RoyalPrivilegesModel>): GameState {
    return g.gameState().mapCapabilityModel<RoyalPrivilegesModel>(RP as never, (m) => ({ ...m, ...patch }));
  }

  const redealt = (state: GameState): RoyalPrivilegesRedealtEvent[] =>
    state.getEvents().toArray().filter((ev): ev is RoyalPrivilegesRedealtEvent => ev instanceof RoyalPrivilegesRedealtEvent);

  // every pile empty, three tokens turned over since the first deal
  const EMPTY: Partial<RoyalPrivilegesModel> = { piles: [0, 0, 0, 0, 0], removed: [1, 0, 2, 0, 0, 0], board: [] };

  it("scoreboard-empty (default): the last token laid deals the turned-over ones again", () => {
    const g = new Game();
    const player = g.gameState().getPlayers().getPlayer(0);
    const state = RP.redealIfDue(withModel(g, EMPTY), TRIGGER, player, false);
    const m = RP.getModel(state)!;
    expect(m.piles).toEqual([1, 1, 1, 0, 0]);
    expect(m.gens).toHaveLength(2);
    expect(m.gens[1]).toEqual([1, 0, 2, 0, 0, 0]);
    expect(m.removed).toEqual([0, 0, 0, 0, 0, 0]);
    const events = redealt(state);
    expect(events).toHaveLength(1);
    expect(events[0].getReason()).toBe("scoreboard-empty");
    expect(events[0].getTrigger().equals(TRIGGER)).toBe(true);
    expect(events[0].getPlayer()).toBe(0);
    expect(events[0].getPiles()).toEqual([1, 1, 1, 0, 0]);
    expect(events[0].getCount()).toBe(3);
  });

  it("revealed-while-empty (default): a token turned over while the scoreboard is empty", () => {
    const g = new Game();
    const player = g.gameState().getPlayers().getPlayer(0);
    const state = RP.redealIfDue(withModel(g, { ...EMPTY, removed: [0, 1, 0, 0, 0, 0] }), TRIGGER, player, true);
    const events = redealt(state);
    expect(events).toHaveLength(1);
    expect(events[0].getReason()).toBe("revealed-while-empty");
    expect(events[0].getPiles()).toEqual([1, 0, 0, 0, 0]);
    expect(events[0].getCount()).toBe(1);
  });

  it("all-revealed: no deal while a face-down token is still on the board", () => {
    const g = new Game({ "royal-privileges-redeal": "all-revealed" });
    const player = g.gameState().getPlayers().getPlayer(0);
    const before = withModel(g, { ...EMPTY, board: [{ pos: new Position(5, 5), gen: 0 }] });
    const state = RP.redealIfDue(before, TRIGGER, player, false);
    expect(state).toBe(before);
    expect(redealt(state)).toHaveLength(0);
  });

  it("all-revealed: turning over the last board token deals them all", () => {
    const g = new Game({ "royal-privileges-redeal": "all-revealed" });
    const player = g.gameState().getPlayers().getPlayer(0);
    const state = RP.redealIfDue(withModel(g, { ...EMPTY, removed: [4, 3, 3, 2, 2, 1] }), TRIGGER, player, true);
    const events = redealt(state);
    expect(events).toHaveLength(1);
    expect(events[0].getReason()).toBe("all-revealed");
    expect(events[0].getPiles()).toEqual([3, 3, 3, 3, 3]);
    expect(events[0].getCount()).toBe(15);
  });

  it("no deal and no event: a pile still holds a token, or nothing was turned over yet", () => {
    const g = new Game();
    const player = g.gameState().getPlayers().getPlayer(0);
    const notEmpty = withModel(g, { ...EMPTY, piles: [0, 1, 0, 0, 0] });
    expect(RP.redealIfDue(notEmpty, TRIGGER, player, false)).toBe(notEmpty);
    // the last pile emptied before any token was turned over: nothing to deal (the next reveal deals it)
    const nothing = withModel(g, { ...EMPTY, removed: [0, 0, 0, 0, 0, 0] });
    expect(RP.redealIfDue(nothing, TRIGGER, player, false)).toBe(nothing);
  });
});
