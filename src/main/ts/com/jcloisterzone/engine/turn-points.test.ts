// turnPoints (TS-only): the points a turn part still scores once it is confirmed — the features
// its tile completed, with the followers placed on them so far. The client shows them as "+N" by
// the score, beside the potential final score (which already counts them).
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
import type { GameState } from "../game/state/GameState.js";
import { StateGsonBuilder } from "./StateGsonBuilder.js";

setDomParserFactory(() => new DOMParser() as unknown as XmlDOMParser);

const REPO = process.cwd();
const SET_XML: Record<string, string> = {
  basic: "basic.xml",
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
  JSON.parse(readFileSync(join(REPO, "engine-tests", "basic", name + ".jcz"), "utf8"));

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

type Player = { points: number; turnPoints?: number };
const players = (state: GameState): Player[] => {
  const gson = new StateGsonBuilder() as unknown as { players(s: GameState): unknown[] };
  return JSON.parse(JSON.stringify(gson.players(state))) as Player[];
};

describe("turnPoints: what the turn still scores once confirmed", () => {
  it("is what the scoring then gives, each time a move is confirmed", () => {
    const jcz = load("city-and-road-scoring");
    let checked = 0;
    for (let i = 1; i < jcz.replay.length; i++) {
      const before = players(replay(jcz, i));
      const pending = before.map((p) => p.turnPoints ?? 0);
      if (pending.every((n) => n === 0)) continue;
      const after = players(replay(jcz, i + 1));
      // still before the scoring (a follower placed, not confirmed yet): it may change
      if (after.some((p) => p.turnPoints !== undefined)) continue;
      expect(after.map((p) => p.points)).toEqual(before.map((p, k) => p.points + pending[k]!));
      checked++;
    }
    expect(checked).toBeGreaterThan(0);
  });

  it("none before the tile is placed, nor once scored", () => {
    const jcz = load("city-and-road-scoring");
    const initial = players(replay(jcz, 0));
    expect(initial.every((p) => p.turnPoints === undefined)).toBe(true);
    const end = players(replay(jcz));
    expect(end.every((p) => p.turnPoints === undefined)).toBe(true);
  });
});
