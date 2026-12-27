// Meteorites — the impact destroys the little buildings in its range. (The face-down Royal
// Privilege tokens in its range: royal-privileges-placement.test.ts; the gold pieces:
// engine-tests/meteorites/meteorites-goldmines.jcz.)
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { DOMParser } from "@xmldom/xmldom";
import { describe, it, expect } from "vitest";
import { setDomParserFactory, type XmlDOMParser } from "../XmlUtils.js";
import { Engine } from "./Engine.js";

setDomParserFactory(() => new DOMParser() as unknown as XmlDOMParser);

const xml = (name: string): string => readFileSync(resolve(join(process.cwd(), "xmls", name)), "utf8");

type Pos = [number, number];
type State = {
  phase: string;
  tokens: Record<string, Pos[]>;
  players: Array<{ tokens: Record<string, { count: number }> }>;
  history: Array<{ events: Array<Record<string, unknown> & { type: string }> }>;
};

/**
 * One player, start tile BA/L at (0,0): a shed on (1,0), a house on (2,0), then a crater tile at
 * (-1,0) whose impact die is rolled with `random`. Die 3 reaches (1,0) but not (2,0).
 */
function impact(random: number): State {
  const engine = new Engine(() => "");
  (engine as unknown as { tileDefinitions: string[] }).tileDefinitions = [
    xml("basic.xml"),
    xml("meteorites.xml"),
    `<?xml version="1.0" encoding="utf-8"?><defs><sets><tile-set id="one">
      <ref count="5" tile="BA/L" /><ref count="1" tile="meteorites/CFFC" /></tile-set></sets></defs>`,
  ];
  const send = (type: string, payload: unknown): State =>
    JSON.parse(engine.processInput(JSON.stringify({ type, payload, player: 0 }))!) as State;
  const place = (tileId: string, position: Pos): State => send("PLACE_TILE", { tileId, rotation: "R0", position });

  send("GAME_SETUP", {
    initialRandom: 0.25,
    players: 1,
    gameAnnotations: { drawOrder: ["BA/L", "BA/L", "meteorites/CFFC", "BA/L", "BA/L"] },
    sets: { one: 1 },
    elements: { "small-follower": 7, farmers: true, "little-buildings": true, meteorite: true },
    rules: { "meteorite-impact": "standard", "little-buildings-scoring": "3/2/1" },
    start: [{ tile: "BA/L", x: 0, y: 0, rotation: 0 }],
  });
  place("BA/L", [1, 0]);
  send("PLACE_TOKEN", { token: "LB_SHED", pointer: [1, 0] });
  send("COMMIT", { random: 0 });
  place("BA/L", [2, 0]);
  const before = send("PLACE_TOKEN", { token: "LB_HOUSE", pointer: [2, 0] });
  expect([before.tokens.LB_SHED, before.tokens.LB_HOUSE]).toEqual([[[1, 0]], [[2, 0]]]);
  send("COMMIT", { random: 0 });
  place("meteorites/CFFC", [-1, 0]);
  return send("TILE_CONFIRM", { random });
}

const removed = (s: State): unknown[] => s.history[s.history.length - 1].events.filter((e) => e.type === "token-removed");

describe("Meteorites — little buildings", () => {
  it("in range are destroyed: off the board and not back in the supply; the others stay", () => {
    const s = impact(0.99);
    expect(s.tokens.LB_SHED ?? []).toEqual([]);
    expect(s.tokens.LB_HOUSE).toEqual([[2, 0]]);
    expect(s.players[0].tokens.LB_SHED).toEqual({ count: 5 });
    expect(removed(s)).toEqual([
      {
        type: "token-removed",
        token: "LB_SHED",
        count: 1,
        forced: true,
        from: [1, 0],
        cause: { type: "rule", name: "meteorite" },
      },
    ]);
  });

  it("out of range stay", () => {
    const s = impact(0);
    expect(s.tokens.LB_SHED).toEqual([[1, 0]]);
    expect(removed(s)).toEqual([]);
  });
});
