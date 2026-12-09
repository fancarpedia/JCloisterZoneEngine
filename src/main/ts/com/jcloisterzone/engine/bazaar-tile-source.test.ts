// A tile won at the Bazaar and placed from the player's supply is marked in the history
// (tile-placed `source: "bazaar"`, TS-only), so the client can show where it came from. A drawn
// tile carries no source. Checked on the bridge-bazaar-and-castles fixtures.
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
import { TilePlacedEvent } from "../event/TilePlacedEvent.js";
import type { GameState } from "../game/state/GameState.js";
import { StateGsonBuilder } from "./StateGsonBuilder.js";

setDomParserFactory(() => new DOMParser() as unknown as XmlDOMParser);

const REPO = process.cwd();
const SET_XML: Record<string, string> = {
  basic: "basic.xml",
  "bridges-castles-and-bazaars": "bridges_castles_and_bazaars.xml",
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
  JSON.parse(readFileSync(join(REPO, "engine-tests", "bridge-bazaar-and-castles", name + ".jcz"), "utf8"));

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

/** [tile id, source] of every tile placed, in order */
const placed = (state: GameState): Array<[string, string | null]> =>
  [...state.getEvents()]
    .filter((e): e is TilePlacedEvent => e instanceof TilePlacedEvent)
    .map((e) => [e.getTile().getId(), e.getSource()]);

describe("a Bazaar tile placed from the supply is marked", () => {
  it("both won tiles are placed from the supply, the drawn bazaar tile is not", () => {
    // turn 1: Betty draws BB/CFc.b (a bazaar tile); John wins BA/RFr, Betty BA/Cc.1
    expect(placed(replay(load("bazaar-place-from-supply")))).toEqual([
      ["BA/RCr", null], // the start tile
      ["BB/CFc.b", null],
      ["BA/RFr", "bazaar"],
      ["BA/Cc.1", "bazaar"],
    ]);
  });

  it("also when the deck ran out at the auction", () => {
    expect(placed(replay(load("bazaar-last-tiles-auctioned-then-played")))).toEqual([
      ["BA/RCr", null], // the start tile
      ["BB/CFc.b", null],
      ["BA/RFr", "bazaar"],
      ["BA/Cc+", "bazaar"],
    ]);
  });

  it("the history says it on the tile-placed event only for supply tiles", () => {
    const state = replay(load("bazaar-place-from-supply"));
    const gson = new StateGsonBuilder() as unknown as { playEvents(s: GameState): unknown[] };
    const history = JSON.parse(JSON.stringify(gson.playEvents(state))) as Array<{ events?: Array<Record<string, unknown>> }>;
    const tiles = history.flatMap((t) => t.events ?? []).filter((e) => e.type === "tile-placed");
    expect(tiles.map((e) => [e.tile, e.source])).toEqual([
      ["BB/CFc.b", undefined],
      ["BA/RFr", "bazaar"],
      ["BA/Cc.1", "bazaar"],
    ]);
  });
});
