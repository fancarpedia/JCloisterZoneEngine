// A move must be one the game offered. Each case takes a recorded game, plays it up to one move,
// then sends that move changed into something the rules do not allow (a tower piece where no tower
// stands, a capture outside the tower's reach, an opponent's meeple removed at a crop circle, a
// negative bid, …) and expects the engine to refuse it - and the recorded move to still pass.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { DOMParser } from "@xmldom/xmldom";
import { describe, it, expect } from "vitest";
import { setDomParserFactory, type XmlDOMParser } from "../../XmlUtils.js";
import { GameStateBuilder } from "../state/GameStateBuilder.js";
import { GameStatePhaseReducer } from "../GameStatePhaseReducer.js";
import { GameSetupMessage } from "../../io/message/GameSetupMessage.js";
import { MessageParser } from "../../io/MessageParser.js";
import { createSetupFromMessage } from "../../engine/EngineSetup.js";
import { CaptureFollowerAction } from "../../action/CaptureFollowerAction.js";
import { Follower } from "../../figure/Follower.js";
import type { GameState } from "../state/GameState.js";

setDomParserFactory(() => new DOMParser() as unknown as XmlDOMParser);

const REPO = process.cwd();
const SET_XML: Record<string, string> = {
  basic: "basic.xml",
  tower: "tower.xml",
  "corn-circles": "corn_circles.xml",
  "bridges-castles-and-bazaars": "bridges_castles_and_bazaars.xml",
  "mage-and-witch": "mage_and_witch.xml",
  flier: "flier.xml",
  goldmines: "goldmines.xml",
  "abbey-and-mayor": "abbey_and_mayor.xml",
  "traders-and-builders": "traders_and_builders.xml",
  "princess-and-dragon": "princess_and_dragon.xml",
};

type Entry = { type: string; payload: Record<string, any>; player?: number };
type Jcz = {
  setup: { sets: Record<string, number>; tiles?: unknown; elements: Record<string, unknown>; rules?: Record<string, unknown>;
    start: { tile: string; x: number; y: number; rotation: number }[] };
  players: Array<{ slot: number }>;
  initialRandom: number;
  gameAnnotations?: unknown;
  replay: Entry[];
};

/** A recorded game played up to (not including) its move `upTo`; `send` applies one more move. */
function game(path: string): { jcz: Jcz; at(upTo: number): { state: GameState; send(entry: Entry): GameState } } {
  const jcz = JSON.parse(readFileSync(join(REPO, "engine-tests", path + ".jcz"), "utf8")) as Jcz;
  return {
    jcz,
    at(upTo: number) {
      // as engine/jcz.test.ts sets a fixture up: the abbey tile comes from its own XML, and the
      // elements a set enforces are added to the saved ones
      const ids = Object.keys(jcz.setup.sets).map((k) => k.split(/[:/]/)[0]);
      const files = ids.map((id) => SET_XML[id]);
      if (jcz.setup.elements.abbey && !files.includes(SET_XML["abbey-and-mayor"])) files.push(SET_XML["abbey-and-mayor"]);
      const xmlContents = files.map((f) => readFileSync(join(REPO, "xmls", f), "utf8"));
      const elements: Record<string, unknown> = { ...jcz.setup.elements };
      if (ids.includes("flier") && !("flier" in elements)) elements.flier = true;
      if (ids.includes("corn-circles") && !("corn-circle" in elements)) elements["corn-circle"] = true;
      for (const xml of xmlContents) {
        for (const m of xml.matchAll(/<enforces\s+element="([^"]+)"/g)) {
          if (!(m[1] in elements)) elements[m[1]] = true;
        }
      }
      const msg = new GameSetupMessage();
      msg.sets = jcz.setup.sets as never;
      msg.tiles = (jcz.setup.tiles ?? null) as never;
      msg.elements = elements as never;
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
      builder.setPlayerSlots(jcz.players.map((pl) => pl.slot));
      let state = builder.createInitialState();
      const firstPhase = reducer.getFirstPhase();
      state = state.setPhase(firstPhase);
      state = reducer.applyStepResult(firstPhase.enter(state));

      const parser = new MessageParser();
      const apply = (s: GameState, entry: Entry): GameState => {
        const m = parser.parse(entry as never);
        const rnd = (m as { getRandom?: () => number | null }).getRandom;
        if (typeof rnd === "function") {
          const r = rnd.call(m);
          if (r !== null && r !== undefined) reducer.getRandomGenerator().setRandom(r);
        }
        return reducer.apply(s, m);
      };
      for (const entry of jcz.replay.slice(0, upTo)) state = apply(state, entry);
      return { state, send: (entry: Entry) => apply(state, entry) };
    },
  };
}

/** The index of the first recorded move that passes `test`. */
function firstMove(jcz: Jcz, test: (e: Entry) => boolean): number {
  const i = jcz.replay.findIndex(test);
  if (i < 0) throw new Error("the fixture has no such move");
  return i;
}

/** The recorded move passes; the changed one is refused. `path` is one fixture, or a folder: then
 *  the first of its fixtures that has such a move and something to change it into. */
function refused(path: string, test: (e: Entry) => boolean, change: (e: Entry, state: GameState) => Entry | null): void {
  const paths = path.includes("/")
    ? [path]
    : readdirSync(join(REPO, "engine-tests", path))
        .filter((f) => f.endsWith(".jcz"))
        .sort()
        .map((f) => path + "/" + f.slice(0, -4));
  for (const one of paths) {
    const g = game(one);
    if (Object.keys(g.jcz.setup.sets).some((k) => !(k.split(/[:/]/)[0] in SET_XML))) continue;
    if (!g.jcz.replay.some(test) || g.jcz.replay.some((e) => e.type === "UNDO")) continue;
    for (let i = firstMove(g.jcz, test); i < g.jcz.replay.length; i++) {
      const original = g.jcz.replay[i];
      if (!test(original)) continue;
      const before = g.at(i);
      const changed = change(JSON.parse(JSON.stringify(original)) as Entry, before.state);
      if (changed === null) continue;
      expect(() => before.send(changed), one + ": the changed move").toThrow();
      expect(() => g.at(i).send(original), one + ": the recorded move").not.toThrow();
      return;
    }
  }
  throw new Error("no fixture has such a move with something to change it into: " + path);
}

const FAR = [40, 40];

describe("a move that was not offered is refused", () => {
  it("a tower piece where no tower stands", () => {
    refused(
      "tower/black-tower-black-floor-placements",
      (e) => e.type === "PLACE_TOKEN" && e.payload.token === "TOWER_PIECE",
      (e) => ({ ...e, payload: { ...e.payload, pointer: { position: [0, 1], feature: "Tower", location: "I" } } }),
    );
  });

  it("a tower capture of a follower the tower does not reach, or of one that was not offered", () => {
    refused(
      "tower",
      (e) => e.type === "CAPTURE_FOLLOWER",
      (e, state) => {
        const offered = state.getPlayerActions()!.getActions().find((a) => a instanceof CaptureFollowerAction).get() as CaptureFollowerAction;
        for (const t of state.getDeployedMeeples()) {
          if (!(t._1 instanceof Follower)) continue;
          if (offered.getOptions().find((o) => o.match(t._1)).isDefined()) continue;
          const fp = t._2;
          return {
            ...e,
            payload: {
              pointer: {
                featurePointer: {
                  position: [fp.getPosition().x, fp.getPosition().y],
                  location: fp.getLocation()!.toString(),
                  feature: (fp.getFeature() as unknown as { simpleName: string }).simpleName,
                },
                meepleId: t._1.getId(),
              },
            },
          };
        }
        return null;
      },
    );
  });

  it("a second gold piece away from the gold mine", () => {
    refused("goldmines/gold-scoring-2", (e) => e.type === "PLACE_TOKEN" && e.payload.token === "GOLD", (e) => ({
      ...e,
      payload: { ...e.payload, pointer: FAR },
    }));
  });

  it("a bridge away from the placed tile", () => {
    refused(
      "bridge-bazaar-and-castles/bridge-over-bazaar-tile-bug-fix-test",
      (e) => e.type === "PLACE_TOKEN" && e.payload.token === "BRIDGE",
      (e) => ({ ...e, payload: { ...e.payload, pointer: { ...e.payload.pointer, position: FAR } } }),
    );
  });

  it("the mage on a feature that was not offered", () => {
    refused(
      "mage-and-witch/mage-witch-join-remove-witch",
      (e) => e.type === "MOVE_NEUTRAL_FIGURE",
      (e) => ({ ...e, payload: { ...e.payload, to: { ...e.payload.to, position: FAR } } }),
    );
  });

  it("the mage taken off the board while it can be moved", () => {
    refused(
      "mage-and-witch/mage-witch-join-remove-witch",
      (e) => e.type === "MOVE_NEUTRAL_FIGURE" && e.payload.to !== null,
      (e) => ({ ...e, payload: { ...e.payload, to: null } }),
    );
  });

  it("a crop circle removal of an opponent's follower", () => {
    refused(
      "crop-circles/crop-circles-remove-meeple-1nd-player-2nd-in-row",
      (e) => e.type === "RETURN_MEEPLE" && e.payload.source === "CORN_CIRCLE",
      (e, state) => {
        const me = state.getActivePlayer()!;
        for (const t of state.getDeployedMeeples()) {
          if (!(t._1 instanceof Follower) || t._1.getPlayer().equals(me)) continue;
          const fp = t._2;
          return {
            ...e,
            payload: {
              source: "CORN_CIRCLE",
              pointer: {
                featurePointer: {
                  position: [fp.getPosition().x, fp.getPosition().y],
                  location: fp.getLocation()!.toString(),
                  feature: (fp.getFeature() as unknown as { simpleName: string }).simpleName,
                },
                meepleId: t._1.getId(),
              },
            },
          };
        }
        return null;
      },
    );
  });

  it("a crop circle removal skipped with a commit", () => {
    refused(
      "crop-circles/crop-circles-remove-meeple-1nd-player-2nd-in-row",
      (e) => e.type === "RETURN_MEEPLE" && e.payload.source === "CORN_CIRCLE",
      () => ({ type: "COMMIT", payload: {} }),
    );
  });

  it("a flight from a flying machine that is not on the placed tile", () => {
    refused(
      "flying-machines/flying-machines-placement-confirmation",
      (e) => e.type === "DEPLOY_MEEPLE" && e.payload.pointer?.feature === "FlyingMachine",
      (e) => ({ ...e, payload: { ...e.payload, pointer: { ...e.payload.pointer, position: FAR } } }),
    );
  });

  it("a negative or a fractional bazaar bid", () => {
    const bid = (e: Entry): boolean => e.type === "BAZAAR_BID";
    const path = "bridge-bazaar-and-castles/bazaar-last-tiles-auctioned-then-played";
    refused(path, bid, (e) => ({ ...e, payload: { ...e.payload, price: -5 } }));
    refused(path, bid, (e) => ({ ...e, payload: { ...e.payload, price: 1.5 } }));
  });

  it("a bazaar tile outside the supply", () => {
    refused("bridge-bazaar-and-castles/bazaar-last-tiles-auctioned-then-played", (e) => e.type === "BAZAAR_BID", (e) => ({
      ...e,
      payload: { ...e.payload, supplyIndex: 99 },
    }));
  });

  it("ending a bazaar auction before it was offered", () => {
    refused("bridge-bazaar-and-castles/bazaar-last-tiles-auctioned-then-played", (e) => e.type === "BAZAAR_BID", () => ({
      type: "BAZAAR_BUY_OR_SELL",
      payload: { value: "BUY" },
    }));
  });

  it("a pre-drawn tile in a game without pre-draw", () => {
    refused("abbey-and-mayor/abbey-merge", (e) => e.type === "PLACE_TILE", (e) => ({ ...e, type: "PLACE_PREDRAWN" }));
  });
});
