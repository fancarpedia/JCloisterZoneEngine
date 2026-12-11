import { readFileSync } from "node:fs";
import { join } from "node:path";
import { DOMParser } from "@xmldom/xmldom";
import { setDomParserFactory, type XmlDOMParser } from "../XmlUtils.js";
import { GameStateBuilder } from "../game/state/GameStateBuilder.js";
import { GameStatePhaseReducer } from "../game/GameStatePhaseReducer.js";
import { GameSetupMessage } from "../io/message/GameSetupMessage.js";
import { MessageParser } from "../io/MessageParser.js";
import { createSetupFromMessage } from "./EngineSetup.js";
import type { GameState } from "../game/state/GameState.js";

/** Test helper: replay an engine-tests/<folder>/<name>.jcz fixture straight through the reducer,
 *  so a unit test can inspect the GameState at any step. Used by gamblers-luck.test.ts and families.test.ts. */

setDomParserFactory(() => new DOMParser() as unknown as XmlDOMParser);

const REPO = process.cwd();
const SET_XML: Record<string, string> = {
  basic: "basic.xml",
  "gamblers-luck": "gamblers-luck.xml",
  "family-feud": "family-feud.xml",
  "bridges-castles-and-bazaars": "bridges_castles_and_bazaars.xml",
  "inns-and-cathedrals": "inns_and_cathedrals.xml",
  watchtowers: "watchtowers.xml",
};

export type Entry = { type: string; payload: unknown; player?: number };
export type Jcz = {
  setup: { sets: Record<string, number>; elements: Record<string, unknown>; rules?: Record<string, unknown>;
    start: { tile: string; x: number; y: number; rotation: number }[] };
  players: unknown[];
  initialRandom: number;
  gameAnnotations?: unknown;
  replay: Entry[];
};

export const loadFixture = (folder: string, name: string): Jcz =>
  JSON.parse(readFileSync(join(REPO, "engine-tests", folder, name + ".jcz"), "utf8"));

/** Replay the first `upTo` messages of a fixture (all by default); `patchXml` may rewrite a set's XML. */
export function replayFixture(jcz: Jcz, upTo: number = jcz.replay.length, patchXml = (_set: string, xml: string) => xml): GameState {
  const xmlContents = Object.keys(jcz.setup.sets).map((k) =>
    patchXml(k.split(":")[0], readFileSync(join(REPO, "xmls", SET_XML[k.split(":")[0]]), "utf8")),
  );
  const msg = new GameSetupMessage();
  msg.sets = jcz.setup.sets as never;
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
  let state = builder.createInitialState();
  const firstPhase = reducer.getFirstPhase();
  state = state.setPhase(firstPhase);
  state = reducer.applyStepResult(firstPhase.enter(state));

  const parser = new MessageParser();
  for (const entry of jcz.replay.slice(0, upTo)) {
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
