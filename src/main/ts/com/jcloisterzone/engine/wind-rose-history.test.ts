// A wind-rose bonus names the wind rose it was measured from (the start tile's, or the last blue
// wind rose tile placed) as `involvedTiles` on its history entry (TS-only), so the history can show
// it. Checked on the wind-rose fixture.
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
  "wind-roses": "wind_roses.xml",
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
  JSON.parse(readFileSync(join(REPO, "engine-tests", "wind-rose", name + ".jcz"), "utf8"));

/** Replay the first `upTo` messages of a fixture (all by default), then the `extra` ones. */
function replay(jcz: Jcz, upTo: number = jcz.replay.length, extra: Entry[] = []): GameState {
  const xmlContents = Object.keys(jcz.setup.sets).map((k) =>
    readFileSync(join(REPO, "xmls", SET_XML[k.split(":")[0]]), "utf8"),
  );
  const msg = new GameSetupMessage();
  msg.sets = jcz.setup.sets as never;
  msg.tiles = (jcz.setup.tiles ?? null) as never;
  // the wind-roses set brings its wind-rose element, as jcz.test.ts expands it (SET_ELEMENTS)
  msg.elements = { "wind-rose": true, ...jcz.setup.elements } as never;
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

type PointsEntry = { player: number; name: string; ptr: unknown; involvedTiles?: Array<[number, number]> };

const windRosePoints = (state: GameState): PointsEntry[] => {
  const gson = new StateGsonBuilder() as unknown as { playEvents(s: GameState): unknown[] };
  const history = JSON.parse(JSON.stringify(gson.playEvents(state))) as Array<{ events?: Array<{ type: string; points?: PointsEntry[] }> }>;
  return history
    .flatMap((t) => t.events ?? [])
    .filter((e) => e.type === "points")
    .flatMap((e) => e.points ?? [])
    .filter((p) => p.name === "wind-rose");
};

describe("the wind-rose bonus names its wind rose", () => {
  it("measured from the wind rose it was placed against", () => {
    // start WR/CFR (the full rose) at 0,0; WR/RrC placed at -1,1 in its quadrant;
    // then WR/CC.2 placed at -3,0, measured from the WR/Rr rose at -2,0
    expect(windRosePoints(replay(load("wind-rose-bonus")))).toEqual([
      {
        player: 0,
        points: 3,
        name: "wind-rose",
        items: [{ name: "wind-rose", points: 3, count: null }],
        ptr: [-1, 1],
        involvedTiles: [[0, 0]],
      },
      {
        player: 0,
        points: 3,
        name: "wind-rose",
        items: [{ name: "wind-rose", points: 3, count: null }],
        ptr: [-3, 0],
        involvedTiles: [[-2, 0]],
      },
    ]);
  });
});
