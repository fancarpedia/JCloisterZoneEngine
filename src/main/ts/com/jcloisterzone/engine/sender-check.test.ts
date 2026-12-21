// Two checks on who may send what:
// - a move names the player it is for (`player`, which the servers check against the sender's
//   seats): the engine takes it only for the player who is asked to act;
// - a pre-draw game has no public draw: a plain PLACE_TILE of a tile that is not in the player's
//   supply is refused (it used to fall through to the tile phase and draw a tile from the pack).
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { DOMParser } from "@xmldom/xmldom";
import { describe, it, expect } from "vitest";
import { setDomParserFactory, type XmlDOMParser } from "../XmlUtils.js";
import { Engine } from "./Engine.js";

setDomParserFactory(() => new DOMParser() as unknown as XmlDOMParser);

const REPO = process.cwd();

function start(elements: Record<string, unknown>): Engine {
  const engine = new Engine((p) => readFileSync(p, "utf8"));
  engine.processInput("%load " + resolve(join(REPO, "xmls/basic.xml")));
  engine.processInput(
    JSON.stringify({
      type: "GAME_SETUP",
      payload: {
        sets: { "basic:1": 1 },
        elements: { "small-follower": 7, farmers: true, ...elements },
        rules: {},
        start: [{ tile: "BA/RCr", x: 0, y: 0, rotation: 0 }],
        players: 2,
        initialRandom: 0.0,
        gameAnnotations: { drawOrder: ["BA/RCr", "BA/RCr", "BA/RCr"] },
      },
    }),
  );
  return engine;
}

type State = { phase: string; action: { player: number }; placedTiles: unknown[] };
const send = (engine: Engine, type: string, payload: Record<string, unknown>, player?: number): State =>
  JSON.parse(engine.processInput(JSON.stringify(player === undefined ? { type, payload } : { type, payload, player }))!) as State;

const TILE = { tileId: "BA/RCr", rotation: "R0", position: [1, 0] };

describe("a move is taken only for the player who is asked to act", () => {
  it("a move for the other player is refused, the same move for the active player passes", () => {
    const engine = start({});
    expect(() => send(engine, "PLACE_TILE", TILE, 1)).toThrow(/Not the active player/);
    const s = send(engine, "PLACE_TILE", TILE, 0);
    expect(s.placedTiles).toHaveLength(2);
    expect(s.phase).toBe("ActionPhase");
    expect(() => send(engine, "PASS", {}, 1)).toThrow(/Not the active player/);
    expect(() => send(engine, "ROTATE_TILE", {}, 1)).toThrow(/Not the active player/);
    expect(send(engine, "PASS", {}, 0).phase).toBe("CommitActionPhase");
  });

  it("a move without `player` (an old save) is taken as before", () => {
    const engine = start({});
    expect(send(engine, "PLACE_TILE", TILE).placedTiles).toHaveLength(2);
  });

  it("the confirmations old recordings name the last player on are not checked", () => {
    const engine = start({});
    send(engine, "PLACE_TILE", TILE, 0);
    send(engine, "PASS", {}, 0);
    const s = send(engine, "COMMIT", { random: 0.5 }, 1);
    expect(s.action.player).toBe(1);
  });
});

describe("a pre-draw game has no public draw", () => {
  it("a plain PLACE_TILE of a tile that is not in the supply is refused", () => {
    const engine = start({ "pre-draw": 3 });
    expect(() => send(engine, "PLACE_TILE", TILE, 0)).toThrow(/not in the player's supply/);
    const s = send(engine, "PLACE_PREDRAWN", TILE, 0);
    expect(s.placedTiles).toHaveLength(2);
    expect(s.phase).toBe("ActionPhase");
  });
});
