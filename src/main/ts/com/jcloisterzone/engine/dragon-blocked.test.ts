// The Fairy blocks the Dragon: a dragon move that ends before its 6 steps because the only
// tile(s) it could still enter hold the Fairy records a DragonBlockedEvent (history:
// "dragon-blocked"). Checked on the princess-and-dragon fixtures.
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
import { DragonBlockedEvent } from "../event/DragonBlockedEvent.js";
import type { GameState } from "../game/state/GameState.js";
import { StateGsonBuilder } from "./StateGsonBuilder.js";

setDomParserFactory(() => new DOMParser() as unknown as XmlDOMParser);

const REPO = process.cwd();
const SET_XML: Record<string, string> = {
  basic: "basic.xml",
  "princess-and-dragon": "princess_and_dragon.xml",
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
  JSON.parse(readFileSync(join(REPO, "engine-tests", "princess-and-dragon", name + ".jcz"), "utf8"));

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

const blocked = (state: GameState): DragonBlockedEvent[] =>
  [...state.getEvents()].filter((e): e is DragonBlockedEvent => e instanceof DragonBlockedEvent);

const xy = (p: { x: number; y: number }): [number, number] => [p.x, p.y];

describe("the Fairy blocks the Dragon", () => {
  it("a Fairy next to a meeple stops the dragon after 2 steps", () => {
    const events = blocked(replay(load("fairy-associated-to-meeple-as-dragon-protection")));
    expect(events.length).toBe(1);
    expect(xy(events[0].getDragonPosition())).toEqual([0, 0]);
    expect(xy(events[0].getFairyPosition())).toEqual([-1, 0]);
    expect(events[0].getSteps()).toBe(2);
  });

  it("a Fairy on a tile stops the dragon after 3 steps", () => {
    const events = blocked(replay(load("fairy-associated-to-tile-as-dragon-protection")));
    expect(events.length).toBe(1);
    expect(xy(events[0].getDragonPosition())).toEqual([-1, 0]);
    expect(xy(events[0].getFairyPosition())).toEqual([-2, 0]);
    expect(events[0].getSteps()).toBe(3);
  });

  it("a dragon stuck with no Fairy around records nothing", () => {
    expect(blocked(replay(load("dragon-no-available-tile-to-move")))).toEqual([]);
  });

  it("the history shows it after the dragon's move", () => {
    const state = replay(load("fairy-associated-to-meeple-as-dragon-protection"));
    // the history serializer (private: the state's `history`)
    const gson = new StateGsonBuilder() as unknown as { playEvents(s: GameState): unknown[] };
    const history = JSON.parse(JSON.stringify(gson.playEvents(state))) as Array<{ events?: Array<Record<string, unknown>> }>;
    const events = history.flatMap((t) => t.events ?? []);
    const i = events.findIndex((e) => e.type === "dragon-blocked");
    expect(i).toBeGreaterThan(0);
    expect(events[i]).toEqual({ type: "dragon-blocked", figure: "fairy.1", dragon: [0, 0], fairy: [-1, 0], steps: 2 });
    expect(events.slice(0, i).some((e) => e.type === "dragon-moved")).toBe(true);
  });
});
