// Scoring the Abbot during the game (German Monasteries / Gardens): while the Abbot sits on an
// INCOMPLETE monastery or garden, its owner may take it back instead of deploying a figure
// (RETURN_MEEPLE, source ABBOT_RETURN). It scores the feature as incomplete at once — 1 point for
// its own tile and 1 for each of the 8 surrounding tiles placed — and goes back to the supply.
// (The offer itself — one action, one option per returnable Abbot — is abbot-return-grouping.)
//
// Boards: BA/L (a monastery with fields on every edge, fits anywhere at R0) and BA/CcG (a city on
// N + W, fields S + E, and a garden). The draw order is forced, so nothing depends on the shuffle.
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { DOMParser } from "@xmldom/xmldom";
import { describe, it, expect } from "vitest";
import { setDomParserFactory, type XmlDOMParser } from "../XmlUtils.js";
import { Engine } from "./Engine.js";

setDomParserFactory(() => new DOMParser() as unknown as XmlDOMParser);

const REPO = process.cwd();
const BASIC_XML = readFileSync(resolve(join(REPO, "xmls", "basic.xml")), "utf8");

const ABBOT_SET = `<?xml version="1.0" encoding="utf-8"?>
<defs><sets><tile-set id="abbot-scoring">
  <ref count="12" tile="BA/L" />
  <ref count="2" tile="BA/CcG" />
</tile-set></sets></defs>`;

type State = Record<string, unknown>;
type Item = { type: string; source?: string; options?: Array<Record<string, unknown>> };
type PlayEvent = Record<string, unknown> & { type: string };
type Turn = { turn: number; player: number; events: PlayEvent[] };
type PointsEntry = { player: number; points: number; name: string; ptr: Record<string, unknown> | null; meeples?: unknown[] };
type PlayerState = { points: number; meeples: Record<string, [number, string]> };

class Game {
  private readonly engine: Engine;
  state: State;

  constructor(players: number, drawOrder: string[]) {
    this.engine = new Engine(() => "");
    (this.engine as unknown as { tileDefinitions: string[] }).tileDefinitions = [BASIC_XML, ABBOT_SET];
    this.state = this.send({
      type: "GAME_SETUP",
      payload: {
        initialRandom: 0.5191767944266055,
        players,
        gameAnnotations: { drawOrder },
        sets: { "abbot-scoring": 1 },
        elements: { "small-follower": 7, farmers: true, abbot: 1, garden: true },
        rules: {},
        start: [{ tile: "BA/L", x: 0, y: 0, rotation: 0 }],
      },
    });
  }

  send(msg: unknown): State {
    this.state = JSON.parse(this.engine.processInput(JSON.stringify(msg))!) as State;
    return this.state;
  }

  place(player: number, tileId: string, x: number, y: number, rotation = "R0"): State {
    return this.send({ type: "PLACE_TILE", payload: { tileId, rotation, position: [x, y] }, player });
  }

  deployAbbot(player: number, x: number, y: number, feature: "Monastery" | "Garden"): State {
    return this.send({
      type: "DEPLOY_MEEPLE",
      payload: { pointer: { position: [x, y], location: "I", feature }, meepleId: `${player}.abbot.1` },
      player,
    });
  }

  returnAbbot(player: number, x: number, y: number, feature: "Monastery" | "Garden"): State {
    return this.send({
      type: "RETURN_MEEPLE",
      payload: {
        source: "ABBOT_RETURN",
        pointer: {
          featurePointer: { position: [x, y], location: "I", feature },
          meepleId: `${player}.abbot.1`,
        },
      },
      player,
    });
  }

  pass(player: number): State {
    return this.send({ type: "PASS", payload: {}, player });
  }

  commit(player: number): State {
    return this.send({ type: "COMMIT", payload: { random: 0.0 }, player });
  }

  player(i: number): PlayerState {
    return (this.state.players as PlayerState[])[i];
  }

  /** the Abbots in player i's supply */
  abbotsInSupply(i: number): number {
    return this.player(i).meeples.Abbot?.[0] ?? 0;
  }

  /** every ABBOT_RETURN action offered now */
  abbotReturns(): Item[] {
    const action = this.state.action as { items: Item[] } | null;
    if (action === null) return [];
    return action.items.filter((i) => i.type === "ReturnMeeple" && i.source === "ABBOT_RETURN");
  }

  /** the events of the latest turn in the history */
  lastTurnEvents(): PlayEvent[] {
    const history = this.state.history as Turn[];
    return history.length ? history[history.length - 1].events : [];
  }

  /** every points entry of the latest turn */
  lastTurnPoints(): PointsEntry[] {
    return this.lastTurnEvents()
      .filter((e) => e.type === "points")
      .flatMap((e) => e.points as PointsEntry[]);
  }
}

describe("Abbot scoring during the game", () => {
  it("scores an incomplete monastery: its tile + each surrounding tile placed", () => {
    const game = new Game(1, ["BA/L", "BA/L", "BA/L"]);

    // turn 1: the Abbot onto the monastery at (1,0) — next to the start tile (0,0)
    game.place(0, "BA/L", 1, 0);
    game.deployAbbot(0, 1, 0, "Monastery");
    game.commit(0);
    expect(game.abbotsInSupply(0)).toBe(0);
    expect(game.player(0).points).toBe(0);

    // turn 2: (2,0) placed — the monastery at (1,0) now has (0,0) and (2,0) around it
    game.place(0, "BA/L", 2, 0);
    const returns = game.abbotReturns();
    expect(returns).toHaveLength(1);
    expect(returns[0].options).toHaveLength(1);

    game.returnAbbot(0, 1, 0, "Monastery");

    // 1 (own tile) + 2 (surrounding) = 3, scored as incomplete
    expect(game.player(0).points).toBe(3);
    const points = game.lastTurnPoints();
    expect(points).toHaveLength(1);
    expect(points[0]).toMatchObject({ player: 0, points: 3, name: "monastery.incomplete" });
    // as a regular monastery score: the counted tiles and the Abbot that earned them, for the history
    const ptr = points[0].ptr as { featurePointer: unknown; positions: Array<[number, number]> };
    expect(ptr.featurePointer).toMatchObject({ position: [1, 0], location: "I", feature: "Monastery" });
    expect([...ptr.positions].sort()).toEqual([[0, 0], [1, 0], [2, 0]]);
    expect(points[0].meeples).toEqual([
      { type: "Abbot", player: 0, position: [1, 0], feature: "Monastery", location: "I" },
    ]);

    // the Abbot is back in the supply, and the history tells it was the Abbot action
    expect(game.abbotsInSupply(0)).toBe(1);
    const returned = game.lastTurnEvents().filter((e) => e.type === "meeple-returned");
    expect(returned).toHaveLength(1);
    expect(returned[0]).toMatchObject({ meeple: "Abbot", player: 0, source: "ABBOT_RETURN" });

    // the return is the turn's action: no second Abbot return is offered
    expect(game.abbotReturns()).toHaveLength(0);
  });

  it("is not offered on the turn the Abbot is deployed, nor before it is deployed", () => {
    const game = new Game(1, ["BA/L", "BA/L"]);
    game.place(0, "BA/L", 1, 0);
    // no Abbot on the board yet
    expect(game.abbotReturns()).toHaveLength(0);
    game.deployAbbot(0, 1, 0, "Monastery");
    game.commit(0);
    // the next turn it is
    game.place(0, "BA/L", 2, 0);
    expect(game.abbotReturns()).toHaveLength(1);
  });

  it("the Abbot can be deployed again once it is back in the supply", () => {
    const game = new Game(1, ["BA/L", "BA/L", "BA/L"]);
    game.place(0, "BA/L", 1, 0);
    game.deployAbbot(0, 1, 0, "Monastery");
    game.commit(0);

    game.place(0, "BA/L", 2, 0);
    game.returnAbbot(0, 1, 0, "Monastery");
    game.commit(0);
    expect(game.abbotsInSupply(0)).toBe(1);

    // turn 3: onto the new monastery at (3,0)
    game.place(0, "BA/L", 3, 0);
    game.deployAbbot(0, 3, 0, "Monastery");
    expect(game.abbotsInSupply(0)).toBe(0);
  });

  it("scores an incomplete garden", () => {
    // BA/CcG at (-1,0) R0: city N + W, field E — the field joins the start tile's field
    const game = new Game(1, ["BA/CcG", "BA/L"]);

    game.place(0, "BA/CcG", -1, 0);
    game.deployAbbot(0, -1, 0, "Garden");
    game.commit(0);

    // turn 2: (1,0) is not around (-1,0) — the garden still has only (0,0) next to it
    game.place(0, "BA/L", 1, 0);
    expect(game.abbotReturns()).toHaveLength(1);
    game.returnAbbot(0, -1, 0, "Garden");

    // 1 (own tile) + 1 (the start tile) = 2
    expect(game.player(0).points).toBe(2);
    const points = game.lastTurnPoints();
    expect(points).toHaveLength(1);
    expect(points[0]).toMatchObject({ player: 0, points: 2, name: "garden.incomplete" });
    // as a regular garden score: the counted tiles and the Abbot that earned them, for the history
    const ptr = points[0].ptr as { featurePointer: unknown; positions: Array<[number, number]> };
    expect(ptr.featurePointer).toMatchObject({ position: [-1, 0], feature: "Garden" });
    expect([...ptr.positions].sort()).toEqual([[-1, 0], [0, 0]]);
    expect(points[0].meeples).toEqual([
      { type: "Abbot", player: 0, position: [-1, 0], feature: "Garden", location: "I" },
    ]);
    expect(game.abbotsInSupply(0)).toBe(1);
  });

  it("is offered only to the Abbot's owner", () => {
    const game = new Game(2, ["BA/L", "BA/L", "BA/L"]);

    // player 0: the Abbot onto (1,0)
    game.place(0, "BA/L", 1, 0);
    game.deployAbbot(0, 1, 0, "Monastery");
    game.commit(0);

    // player 1's turn: player 0's Abbot is not theirs to return
    game.place(1, "BA/L", 2, 0);
    expect(game.abbotReturns()).toHaveLength(0);
    expect(() => game.returnAbbot(1, 1, 0, "Monastery")).toThrow();
  });

  it("refuses a return of an Abbot that is not on the board", () => {
    const game = new Game(1, ["BA/L", "BA/L"]);
    game.place(0, "BA/L", 1, 0);
    expect(() => game.returnAbbot(0, 1, 0, "Monastery")).toThrow();
  });
});
