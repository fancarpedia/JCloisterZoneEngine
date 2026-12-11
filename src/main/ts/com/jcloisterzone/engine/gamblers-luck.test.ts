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
import { Position } from "../board/Position.js";
import { Location } from "../board/Location.js";
import { FeaturePointer } from "../board/pointer/FeaturePointer.js";
import { City } from "../feature/City.js";
import { FamiliesCapability } from "../game/capability/FamiliesCapability.js";
import { DiceSixRollEvent } from "../event/DiceSixRollEvent.js";
import { CastleCreated } from "../event/CastleCreated.js";
import type { GameState } from "../game/state/GameState.js";

setDomParserFactory(() => new DOMParser() as unknown as XmlDOMParser);

// Gambler's Luck rules (wikicarpedia), checked on the fixtures in engine-tests/gamblers-luck/.

const REPO = process.cwd();
const SET_XML: Record<string, string> = {
  basic: "basic.xml",
  "gamblers-luck": "gamblers-luck.xml",
  "family-feud": "family-feud.xml",
  "bridges-castles-and-bazaars": "bridges_castles_and_bazaars.xml",
};

type Entry = { type: string; payload: unknown; player?: number };
type Jcz = {
  setup: { sets: Record<string, number>; elements: Record<string, unknown>; rules?: Record<string, unknown>;
    start: { tile: string; x: number; y: number; rotation: number }[] };
  players: unknown[];
  initialRandom: number;
  gameAnnotations?: unknown;
  replay: Entry[];
};

const load = (name: string): Jcz =>
  JSON.parse(readFileSync(join(REPO, "engine-tests", "gamblers-luck", name + ".jcz"), "utf8"));

/** Replay the first `upTo` messages of a fixture (all by default); `patchXml` may rewrite a set's XML. */
function replay(jcz: Jcz, upTo: number = jcz.replay.length, patchXml = (_set: string, xml: string) => xml): GameState {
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

/** The city on the Gambler's Luck tile at (0,-1) or (0,-2), before it is completed. */
function cityAt(state: GameState, x: number, y: number, loc: string): City {
  return state.getFeature(new FeaturePointer(new Position(x, y), City, Location.valueOf(loc))) as City;
}
const family = (state: GameState, city: City): string | null =>
  city.getModifier(state, FamiliesCapability.FAMILY, null);

const ALICE = 0;

describe("Gambler's Luck", () => {
  it("A15 families: a grey token does not change a blue city's family", () => {
    // blue BA/CFc+ at (0,-1), Gambler's Luck tile at (0,-2) rolled 2 (grey); 6 = before the cap
    const state = replay(load("gamblers-luck-families-grey-joins"), 6);
    expect(family(state, cityAt(state, 0, -1, "NS"))).toBe("blue");
  });

  it("A16 families: an X leaves no coat of arms, so the city takes any family", () => {
    const state = replay(load("gamblers-luck-families-x-joins-any"), 6);
    const city = cityAt(state, 0, -1, "NS");
    expect(city.hasModifier(state, City.ELIMINATED_PENNANTS)).toBe(true);
  });

  it("A17 families: a city whose only coat of arms is a grey token is grey", () => {
    // Gambler's Luck tile at (0,-1) rolled 1; 3 = after its commit, before the orange tile
    const state = replay(load("gamblers-luck-families-grey-only"), 3);
    expect(family(state, cityAt(state, 0, -1, "SE"))).toBe("grey");
  });

  it("B1 with gamblers-luck-mayor-table off, a Mayor game rolls on the regular table", () => {
    const state = replay(load("gamblers-luck-mayor-table-optional"));
    expect(state.getPlayers().getScore().toArray()[ALICE]).toBe(12);
  });

  it("E3 a shield whose city became a castle this turn is not rolled", () => {
    // No real Gambler's Luck shield city can be a castle base (single-edge ones are castle-base="no",
    // the others have 2+ edges), so cffr.g is made one here: it closes the start tile's city.
    const jcz: Jcz = {
      setup: {
        sets: { "basic:1": 1, "bridges-castles-and-bazaars": 1, "gamblers-luck": 1 },
        elements: { "small-follower": 7, gamblersluck: true, castle: 3 },
        start: [{ tile: "BA/RCr", x: 0, y: 0, rotation: 0 }],
      },
      players: [{}, {}],
      initialRandom: 0.5,
      gameAnnotations: { drawOrder: ["gamblers-luck/cffr.g", "BA/RFr"] },
      replay: [
        { type: "PLACE_TILE", payload: { tileId: "gamblers-luck/cffr.g", rotation: "R180", position: [0, -1] }, player: ALICE },
        { type: "DEPLOY_MEEPLE", payload: { pointer: { position: [0, -1], location: "S", feature: "City" }, meepleId: "0.small.1" }, player: ALICE },
        { type: "PLACE_TOKEN", payload: { token: "CASTLE", pointer: { position: [0, -1], feature: "City", location: "S" } }, player: ALICE },
        { type: "COMMIT", payload: { random: 0.4 }, player: ALICE },
      ],
    };
    const castleBase = (set: string, xml: string) =>
      set !== "gamblers-luck"
        ? xml
        : xml.replace('<city gamblers-luck-shield="I" wagon-move="a" castle-base="no">N</city>', '<city gamblers-luck-shield="I" wagon-move="a">N</city>');
    const state = replay(jcz, jcz.replay.length, castleBase);
    const events = [...state.getEvents()];
    expect(events.some((e) => e instanceof CastleCreated)).toBe(true);
    expect(events.some((e) => e instanceof DiceSixRollEvent)).toBe(false);
  });
});
