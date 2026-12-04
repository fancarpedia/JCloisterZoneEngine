import { readFileSync } from "node:fs";
import { join } from "node:path";
import { DOMParser } from "@xmldom/xmldom";
import { describe, it, expect } from "vitest";
import { setDomParserFactory, type XmlDOMParser } from "../XmlUtils.js";
import { GameStateBuilder } from "../game/state/GameStateBuilder.js";
import { GameStatePhaseReducer } from "../game/GameStatePhaseReducer.js";
import { GameSetupMessage } from "../io/message/GameSetupMessage.js";
import { MessageParser } from "../io/MessageParser.js";
import { createSetupFromMessage } from "./EngineSetup.js";
import { MeeplePointer } from "../board/pointer/MeeplePointer.js";
import { Position } from "../board/Position.js";
import { FairyNextToAction } from "../action/FairyNextToAction.js";
import { FairyOnTileAction } from "../action/FairyOnTileAction.js";
import { MoveDragonAction } from "../action/MoveDragonAction.js";
import { ScoreEvent } from "../event/ScoreEvent.js";
import { Castle } from "../feature/Castle.js";
import type { GameState } from "../game/state/GameState.js";

setDomParserFactory(() => new DOMParser() as unknown as XmlDOMParser);

// Black Fairy rules (wikicarpedia), checked on the fixtures in engine-tests/black-fairy/.
// Rules the engine does not follow yet are `it.fails` (expected value = the rule's value); a
// fixture for one goes into engine-tests/black-fairy/disagrees/, which the fixture runner skips.

const REPO = process.cwd();
const SET_XML: Record<string, string> = {
  basic: "basic.xml",
  "princess-and-dragon": "princess_and_dragon.xml",
  "under-the-big-top-c1": "under_the_big_top_c1.xml",
  tower: "tower.xml",
};

type Entry = { type: string; payload: unknown; player?: number };
type Jcz = {
  setup: { sets: Record<string, number>; tiles?: unknown; elements: Record<string, unknown>; rules?: Record<string, unknown>;
    start: { tile: string; x: number; y: number; rotation: number }[] };
  players: unknown[];
  initialRandom: number;
  gameAnnotations?: unknown;
  replay: Entry[];
};

const load = (name: string): Jcz =>
  JSON.parse(readFileSync(join(REPO, "engine-tests", "black-fairy", name + ".jcz"), "utf8"));

/** Replay the first `upTo` messages of a fixture (all by default), then the `extra` ones. */
function replay(jcz: Jcz, upTo: number = jcz.replay.length, extra: Entry[] = []): GameState {
  const xmlContents = Object.keys(jcz.setup.sets).map((k) =>
    readFileSync(join(REPO, "xmls", SET_XML[k.split(":")[0]]), "utf8"),
  );
  const msg = new GameSetupMessage();
  msg.sets = jcz.setup.sets as never;
  msg.tiles = (jcz.setup.tiles ?? null) as never;
  msg.elements = jcz.setup.elements as never;
  msg.rules = (jcz.setup.rules ?? {}) as never;
  msg.players = jcz.players.length;
  msg.initialRandom = jcz.initialRandom;
  msg.start = jcz.setup.start.map((s) => {
    const item = new GameSetupMessage.PlacedTileItem();
    item.tile = s.tile;
    item.x = s.x;
    item.y = s.y;
    item.rotation = s.rotation;
    return item;
  });
  const setup = createSetupFromMessage(msg);
  const reducer = new GameStatePhaseReducer(setup, jcz.initialRandom);
  const builder = new GameStateBuilder(xmlContents, setup, jcz.players.length, jcz.initialRandom);
  builder.setGameAnnotations((jcz.gameAnnotations ?? null) as never);
  builder.setTileOverrides((jcz.setup.tiles ?? null) as never);
  let state = builder.createInitialState();
  const firstPhase = reducer.getFirstPhase();
  state = state.setPhase(firstPhase);
  state = reducer.applyStepResult(firstPhase.enter(state));

  const parser = new MessageParser();
  for (const entry of [...jcz.replay.slice(0, upTo), ...extra]) {
    const m = parser.parse(entry as never);
    const rnd = (m as { getRandom?: () => number | null }).getRandom;
    if (typeof rnd === "function") {
      const r = rnd.call(m);
      if (r !== null && r !== undefined) reducer.getRandomGenerator().setRandom(r);
    }
    state = reducer.apply(state, m);
  }
  return state;
}

/** index of the n-th (0-based) replay message matching `pred` */
function indexOf(jcz: Jcz, pred: (e: Entry) => boolean, nth = 0): number {
  let n = 0;
  for (let i = 0; i < jcz.replay.length; i++) if (pred(jcz.replay[i]) && n++ === nth) return i;
  throw new Error("message not found");
}
const isTile = (tileId: string) => (e: Entry) => e.type === "PLACE_TILE" && (e.payload as { tileId: string }).tileId === tileId;

function actionsOf(state: GameState): unknown[] {
  const a = state.getPlayerActions();
  return a === null ? [] : [...a.getActions()];
}
function blackFairyNextTo(state: GameState): FairyNextToAction | undefined {
  return actionsOf(state).find(
    (a) => a instanceof FairyNextToAction && a.getFigureId() === "black-fairy.1",
  ) as FairyNextToAction | undefined;
}
/** all received points named `name`, as [playerIndex, points] */
function pointsNamed(state: GameState, name: string): [number, number][] {
  const out: [number, number][] = [];
  for (const ev of state.getEvents()) {
    if (!(ev instanceof ScoreEvent)) continue;
    for (const rp of ev.getPoints()) {
      if (rp.getExpression().getName() === name) out.push([rp.getPlayer().getIndex(), rp.getPoints()]);
    }
  }
  return out;
}
const meepleIds = (a: FairyNextToAction): string[] => [...a.getOptions()].map((p) => p.getMeepleId()!).sort();

const BETTY = 0;
const JOHN = 1;

describe("Black Fairy", () => {
  it("F1 -1 only at the start of the meeple owner's own turn", () => {
    // test.description: black fairy next to John's meeple for 2 rounds: John -1 at each of his
    // 2 turn starts (0 - 1 - 1 = -2); Betty's turns never cost anything.
    const state = replay(load("black-fairy-minus-one-only-on-owner-turn"));
    expect(pointsNamed(state, "black-fairy.turn")).toEqual([[JOHN, -1], [JOHN, -1]]);
  });

  it("F2 any player's meeple can get the black fairy", () => {
    // Betty has no meeple, John one road meeple: Betty is offered the black fairy onto John's meeple.
    const state = replay(load("black-fairy-on-any-players-meeple"));
    expect(state.getTurnPlayer()!.getIndex()).toBe(BETTY);
    const a = blackFairyNextTo(state);
    expect(a).toBeDefined();
    expect(meepleIds(a!)).toEqual(["1.small.1"]);
  });

  it("F3 only followers, never special figures (builder, pig)", () => {
    // Betty: road follower, builder, farmer, pig. The options are the 2 followers only; once the
    // dragon has eaten both followers no black fairy action is offered at all.
    const jcz = load("black-fairy-not-on-builder-or-pig");
    const before = replay(jcz, indexOf(jcz, isTile("DG/RFr.d")) + 1);
    const a = blackFairyNextTo(before);
    expect(a).toBeDefined();
    expect(meepleIds(a!)).toEqual(["0.small.1", "0.small.2"]);
    for (const id of meepleIds(a!)) expect(id).not.toMatch(/builder|pig/);
    const after = replay(jcz);
    expect(blackFairyNextTo(after)).toBeUndefined();
  });

  it("F4 -3 even without the majority", () => {
    // John 2 knights, Betty 1 knight with the black fairy: John 6 tiles x 2 = 12, Betty 0 - 3 = -3.
    const state = replay(load("black-fairy-minus-three-without-majority"));
    expect(pointsNamed(state, "city")).toEqual([[JOHN, 12]]);
    expect(pointsNamed(state, "black-fairy.completed")).toEqual([[BETTY, -3]]);
  });

  it("F7 fairy and black fairy on the same meeple cancel (turn start and scoring)", () => {
    // turn start +1 - 1 = 0; scoring the 3-tile city 6 + 3 - 3 = 6
    const start = replay(load("black-fairy-and-fairy-cancel-at-turn-start"));
    expect(pointsNamed(start, "fairy.turn")).toEqual([[BETTY, 1]]);
    expect(pointsNamed(start, "black-fairy.turn")).toEqual([[BETTY, -1]]);
    const scored = replay(load("black-fairy-and-fairy-cancel-at-scoring"));
    expect(pointsNamed(scored, "city")).toEqual([[BETTY, 6]]);
    expect(pointsNamed(scored, "fairy.completed")).toEqual([[BETTY, 3]]);
    expect(pointsNamed(scored, "black-fairy.completed")).toEqual([[BETTY, -3]]);
  });

  it("F8 fairy and black fairy can't both be moved in one turn", () => {
    // both are offered before the move; after moving the black fairy the fairy is no longer
    // offered and moving it anyway is rejected.
    const jcz = load("black-fairy-and-fairy-both-offered");
    const state = replay(jcz);
    const fairyIds = actionsOf(state)
      .filter((a): a is FairyNextToAction => a instanceof FairyNextToAction)
      .map((a) => a.getFigureId())
      .sort();
    expect(fairyIds).toEqual(["black-fairy.1", "fairy.1"]);
    const to = { featurePointer: { position: [1, 0], location: "N", feature: "City" }, meepleId: "0.small.1" };
    const moveBlack: Entry = { type: "MOVE_NEUTRAL_FIGURE", payload: { figureId: "black-fairy.1", to }, player: BETTY };
    const moveFairy: Entry = { type: "MOVE_NEUTRAL_FIGURE", payload: { figureId: "fairy.1", to }, player: BETTY };
    const after = replay(jcz, jcz.replay.length, [moveBlack]);
    expect(actionsOf(after).some((a) => a instanceof FairyNextToAction)).toBe(false);
    expect(() => replay(jcz, jcz.replay.length, [moveBlack, moveFairy])).toThrow();
  });

  it("F9 moving the black fairy replaces the meeple, the phantom may still be placed", () => {
    const state = replay(load("black-fairy-move-then-phantom"));
    expect(state.getNeutralFigures().getBlackFairyDeployment()).not.toBeNull();
    expect(state.getPhase()!.constructor.name).toBe("PhantomPhase");
  });

  it("F10 builder double turn: -1 only once", () => {
    // -1 at each of Betty's 2 turn starts; the builder's second tile adds no -1: -2
    const state = replay(load("black-fairy-builder-double-turn-once"));
    expect(pointsNamed(state, "black-fairy.turn")).toEqual([[BETTY, -1], [BETTY, -1]]);
  });

  it("F11/F12 acrobats: -1 per own acrobat; no -3 when the pyramid is scored", () => {
    // 2 own acrobats: -1 x 2 = -2. Pyramid: Betty 2 x 5 = 10, John 5, no black-fairy.completed.
    const turn = replay(load("black-fairy-acrobats-minus-one-per-acrobat"));
    expect(pointsNamed(turn, "black-fairy.turn")).toEqual([[BETTY, -2]]);
    const pyramid = replay(load("black-fairy-acrobats-pyramid-no-minus-three"));
    expect(pointsNamed(pyramid, "acrobats").sort()).toEqual([[BETTY, 10], [JOHN, 5]]);
    expect(pointsNamed(pyramid, "black-fairy.completed")).toEqual([]);
  });

  it("F13/F14 castle: no -3 at game end, castle points - 3 when scored during the game", () => {
    const end = replay(load("black-fairy-castle-game-end-no-minus-three"));
    expect(pointsNamed(end, "black-fairy.completed")).toEqual([]);
    const scored = replay(load("black-fairy-castle-scored-minus-three"));
    expect(pointsNamed(scored, "castle")).toEqual([[BETTY, 4]]);
    expect(pointsNamed(scored, "black-fairy.completed")).toEqual([[BETTY, -3]]);
  });

  // DISAGREES: CastlePhase moves the fairy's pointer onto the castle but not the black fairy's.
  it("F15 the black fairy goes into the castle with its meeple", () => {
    // the black fairy points at the knight's castle feature pointer and Betty loses 1 at her next
    // turn start (-1 - 1 = -2) — CastlePhase moves both fairies with the follower
    const state = replay(load("black-fairy-goes-into-castle"));
    let knightFp = null;
    for (const t of state.getDeployedMeeples()) if (t._1.getId() === "0.small.1") knightFp = t._2;
    expect(knightFp).not.toBeNull();
    expect(state.getFeature(knightFp!)).toBeInstanceOf(Castle);
    const ptr = state.getNeutralFigures().getBlackFairyDeployment() as MeeplePointer;
    expect(ptr.asFeaturePointer().equals(knightFp!)).toBe(true);
    expect(pointsNamed(state, "black-fairy.turn")).toEqual([[BETTY, -1], [BETTY, -1]]);
  });

  // DISAGREES: BlackFairyCapability offers every follower, including one on the dragon's tile.
  // Ruling (2026-12-04): a castle knight the dragon stopped on (castle followers aren't eaten) may
  // still get the black fairy next to it — the dragon-tile restriction does not take that option away.
  it("F16 the black fairy may go next to a castle knight on the dragon's tile", () => {
    const state = replay(load("black-fairy-next-to-castle-knight-on-dragon-tile"));
    const dragon = state.getNeutralFigures().getDragonDeployment()!;
    const a = blackFairyNextTo(state);
    expect(a).toBeDefined();
    const onDragon = [...a!.getOptions()].filter((p) => p.getPosition().equals(dragon));
    expect(onDragon).toHaveLength(1);
    // Betty's castle knight
    expect(onDragon[0].getMeepleId()).toBe("0.small.1");
  });

  it("F17 the black fairy doesn't stop the dragon", () => {
    // the black fairy is on [1,0]; that tile is still in the MoveDragon options
    const state = replay(load("black-fairy-does-not-stop-dragon"));
    const bf = state.getNeutralFigures().getBlackFairyDeployment()!;
    expect(bf.getPosition().equals(new Position(1, 0))).toBe(true);
    const move = actionsOf(state).find((a) => a instanceof MoveDragonAction) as MoveDragonAction;
    expect(move).toBeDefined();
    expect(move.getOptions().contains(new Position(1, 0))).toBe(true);
  });

  // DISAGREES: UndeployMeeple keeps a lonely pointer (meepleId null) instead of removing it.
  it.fails("F18 the dragon eats the black fairy", () => {
    const jcz = load("black-fairy-does-not-stop-dragon");
    const eat: Entry = { type: "MOVE_NEUTRAL_FIGURE", payload: { figureId: "dragon.1", to: [1, 0] }, player: BETTY };
    const state = replay(jcz, jcz.replay.length, [eat]);
    expect(state.getNeutralFigures().getBlackFairyDeployment()).toBeNull();
  });

  it("F19 princess / tower capture: pointer kept with meepleId null, no -1 afterwards", () => {
    for (const name of ["black-fairy-princess-removes-meeple", "black-fairy-tower-captures-meeple"]) {
      const state = replay(load(name));
      const ptr = state.getNeutralFigures().getBlackFairyDeployment();
      expect(ptr, name).toBeInstanceOf(MeeplePointer);
      expect((ptr as MeeplePointer).getMeepleId(), name).toBeNull();
      expect(ptr!.getPosition().equals(new Position(1, 0)), name).toBe(true);
      // only the -1 before the removal; Betty's next turn start costs nothing
      expect(pointsNamed(state, "black-fairy.turn"), name).toEqual([[BETTY, -1]]);
    }
  });

  it("F20 black-fairy-placement = on-tile: offered, -1 per own meeple, -3 only once", () => {
    // 2 Betty meeples on [1,0]: MoveFairyOnTile offered; -1 x 2 = -2 at her turn start;
    // the city through [1,0] scores 4 - 3 (once): -2 + 4 - 3 = -1
    const offered = replay(load("black-fairy-on-tile-offered"));
    const a = actionsOf(offered).find((x) => x instanceof FairyOnTileAction) as FairyOnTileAction | undefined;
    expect(a).toBeDefined();
    expect(a!.getOptions().contains(new Position(1, 0))).toBe(true);
    const turn = replay(load("black-fairy-on-tile-minus-one-per-meeple"));
    expect(pointsNamed(turn, "black-fairy.turn")).toEqual([[BETTY, -2]]);
    const scored = replay(load("black-fairy-on-tile-minus-three-once"));
    expect(pointsNamed(scored, "black-fairy.completed")).toEqual([[BETTY, -3]]);
  });
});
