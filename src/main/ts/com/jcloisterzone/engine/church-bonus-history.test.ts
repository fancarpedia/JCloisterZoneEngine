// The church bonus (Darmstadt) carries, for the history, what a feature score carries: the
// followers that earned it (the winner's, as `meeples`), the other followers around the church
// (`involvedMeeples`), the church itself (`involved`) and the majority race (`majority`: each
// player's number of followers around the church, the most winning). TS-only; checked on the
// darmstadt fixtures.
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
  darmstadt: "darmstadt.xml",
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
  JSON.parse(readFileSync(join(REPO, "engine-tests", "darmstadt", name + ".jcz"), "utf8"));

/** Replay the first `upTo` messages of a fixture (all by default), then the `extra` ones. */
function replay(jcz: Jcz, upTo: number = jcz.replay.length, extra: Entry[] = []): GameState {
  const xmlContents = Object.keys(jcz.setup.sets).map((k) =>
    readFileSync(join(REPO, "xmls", SET_XML[k.split(":")[0]]), "utf8"),
  );
  const msg = new GameSetupMessage();
  msg.sets = jcz.setup.sets as never;
  msg.tiles = (jcz.setup.tiles ?? null) as never;
  // the darmstadt set brings its church element, as jcz.test.ts expands it (SET_ELEMENTS)
  msg.elements = { church: true, ...jcz.setup.elements } as never;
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

type Meeple = { player: number; position: [number, number]; location: string };
type ChurchEntry = {
  player: number;
  name: string;
  meeples?: Meeple[];
  involvedMeeples?: Meeple[];
  involved?: Array<{ position: [number, number]; feature: string; location: string }>;
  majority?: Array<{ player: number; power: number; hills: number; winner: boolean }>;
};

/** the church bonus entries of the game's history */
const churchPoints = (state: GameState): ChurchEntry[] => {
  const gson = new StateGsonBuilder() as unknown as { playEvents(s: GameState): unknown[] };
  const history = JSON.parse(JSON.stringify(gson.playEvents(state))) as Array<{ events?: Array<{ type: string; points?: ChurchEntry[] }> }>;
  return history
    .flatMap((t) => t.events ?? [])
    .filter((e) => e.type === "points")
    .flatMap((e) => e.points ?? [])
    .filter((p) => p.name === "church");
};

const spots = (ms: Meeple[] | undefined): string[] =>
  (ms ?? []).map((m) => `${m.player}@${m.position.join(",")}/${m.location}`).sort();

describe("the church bonus shows its meeples and majority", () => {
  it("the player with more followers around the church wins it", () => {
    // Alice 1 follower, Bob 2: Bob gets the bonus
    const [bob, ...rest] = churchPoints(replay(load("church-bonus")));
    expect(rest).toEqual([]);
    expect(bob.player).toBe(1);
    expect(spots(bob.meeples)).toEqual(["1@-1,2/WE", "1@0,2/S"]);
    expect(spots(bob.involvedMeeples)).toEqual(["0@1,0/SW"]);
    expect(bob.involved).toEqual([{ position: [0, 1], feature: "Monastery", location: "I" }]);
    expect(bob.majority).toEqual([
      { player: 0, power: 1, hills: 0, winner: false },
      { player: 1, power: 2, hills: 0, winner: true },
    ]);
  });

  it("a tie gives both players the bonus, with the same majority", () => {
    const entries = churchPoints(replay(load("church-bonus-tie")));
    expect(entries.map((e) => e.player).sort()).toEqual([0, 1]);
    const majority = [
      { player: 0, power: 2, hills: 0, winner: true },
      { player: 1, power: 2, hills: 0, winner: true },
    ];
    for (const e of entries) {
      expect(e.majority).toEqual(majority);
      // own followers scored, the other player's counted as involved
      for (const m of e.meeples ?? []) expect(m.player).toBe(e.player);
      for (const m of e.involvedMeeples ?? []) expect(m.player).not.toBe(e.player);
      expect((e.meeples ?? []).length).toBe(2);
      expect((e.involvedMeeples ?? []).length).toBe(2);
    }
  });

  it("the church's owner with the most followers wins it", () => {
    const [alice, ...rest] = churchPoints(replay(load("church-bonus-owner")));
    expect(rest).toEqual([]);
    expect(alice.player).toBe(0);
    expect(spots(alice.meeples)).toEqual(["0@0,1/I", "0@1,0/SW"]);
    expect(spots(alice.involvedMeeples)).toEqual(["1@0,2/S"]);
    expect(alice.majority).toEqual([
      { player: 0, power: 2, hills: 0, winner: true },
      { player: 1, power: 1, hills: 0, winner: false },
    ]);
  });
});
