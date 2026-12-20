// Abbey & Mayor for the AI: AbbeyAiCapability, BarnAiCapability, MayorAiCapability,
// WagonAiCapability - one capability per element, so every subset of the expansion is playable.
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { DOMParser } from "@xmldom/xmldom";
import { describe, it, expect } from "vitest";
import { setDomParserFactory, type XmlDOMParser } from "../../XmlUtils.js";
import { Engine } from "../../engine/Engine.js";
import type { AiLevel } from "../AiLevel.js";
import { playAiGame } from "./ai-game.test-helper.js";
import { AiCapabilities } from "./index.js";

const BASE = { "small-follower": 7, farmers: true };

describe("the AI is offered for Abbey & Mayor", () => {
  it("with the whole expansion, at every level and with both wagon moves", () => {
    for (const level of ["easy", "medium", "hard"] as AiLevel[]) {
      for (const move of ["C1", "C2"]) {
        const s = AiCapabilities.support({ ...BASE, abbey: 1, barn: 1, mayor: 1, wagon: 1 }, { "wagon-move": move }, level);
        expect(s.ok, `${level}, wagon move ${move}`).toBe(true);
        // one level each: every player plays level 1 of these three
        for (const id of ["barn", "mayor", "wagon"]) {
          expect(s.capabilities.find((c) => c.id === id)!.level).toBe(1);
        }
        // the abbey: Medium and Hard know that it fits every hole (level 2)
        expect(s.capabilities.find((c) => c.id === "abbey")!.level).toBe(level === "easy" ? 1 : 2);
      }
    }
  });

  it("with any part of it: each piece is a capability of its own", () => {
    for (const elements of [{ abbey: 2 }, { barn: 1 }, { mayor: 1 }, { wagon: 1 }, { mayor: 1, wagon: 1 }]) {
      const s = AiCapabilities.support({ ...BASE, ...elements });
      expect(s.ok, JSON.stringify(elements)).toBe(true);
      const ids = s.capabilities.map((c) => c.id);
      for (const id of ["abbey", "barn", "mayor", "wagon"]) {
        expect(ids.includes(id), `${id} in ${JSON.stringify(elements)}`).toBe(id in elements);
      }
    }
  });

  it("with both barn placements", () => {
    for (const placement of ["not-occupied", "occupied"]) {
      expect(AiCapabilities.support({ ...BASE, barn: 1 }, { "barn-placement": placement }).ok).toBe(true);
    }
  });
});

describe("whole games with Abbey & Mayor: every move the AI picks is legal", () => {
  const moved = (moves: Array<{ type: string; payload: Record<string, unknown> }>, piece: string) =>
    moves.filter((m) => m.type === "DEPLOY_MEEPLE" && String(m.payload.meepleId).split(".")[1] === piece).length;
  const abbeys = (moves: Array<{ type: string; payload: Record<string, unknown> }>) =>
    moves.filter((m) => m.type === "PLACE_TILE" && m.payload.tileId === "AM/A").length;

  // am: the wagon moves by the C2 rule, amc1: by the C1 rule
  for (const config of ["am", "amc1"]) {
    it(`easy, ${config}: plays to the end and uses the abbey, barn, mayor and wagon`, { timeout: 600_000 }, async () => {
      const game = await playAiGame(config, ["easy", "easy"], 1);
      expect(game.over).toBe(true);
      expect(abbeys(game.moves)).toBeGreaterThan(0);
      for (const piece of ["barn", "mayor", "wagon"]) expect(moved(game.moves, piece), piece).toBeGreaterThan(0);
    });
  }
  it("the judgement of medium, am: plays its first hundred moves", { timeout: 600_000 }, async () => {
    const game = await playAiGame("am", ["medium", "medium"], 1, { maxMoves: 100, lookahead: false });
    expect(game.moves.length).toBe(100);
  });
  it("medium with its look-ahead, amc1: plays its first moves", { timeout: 600_000 }, async () => {
    const game = await playAiGame("amc1", ["medium", "easy"], 1, { maxMoves: 24 });
    expect(game.moves.length).toBe(24);
  });
});

describe("the abbey round after the last tile", () => {
  setDomParserFactory(() => new DOMParser() as unknown as XmlDOMParser);
  const xml = (name: string) => readFileSync(resolve(join(process.cwd(), "xmls", name)), "utf8");

  /** Four monasteries round a hole at (0,0); one tile to draw. Both players hold an abbey. */
  function game(): { engine: Engine; send: (msg: unknown) => Record<string, unknown> } {
    const engine = new Engine(() => "");
    (engine as unknown as { tileDefinitions: string[] }).tileDefinitions = [
      xml("basic.xml"),
      xml("abbey_and_mayor.xml"),
      `<?xml version="1.0" encoding="utf-8"?><defs><sets><tile-set id="one"><ref count="5" tile="BA/L" /></tile-set></sets></defs>`,
    ];
    const send = (msg: unknown) => JSON.parse(engine.processInput(JSON.stringify(msg))!) as Record<string, unknown>;
    const L = (x: number, y: number) => ({ tile: "BA/L", x, y, rotation: 0 });
    send({
      type: "GAME_SETUP",
      payload: {
        initialRandom: 0.5,
        players: 2,
        gameAnnotations: { drawOrder: ["BA/L"] },
        sets: { one: 1, abbey: 1 },
        elements: { "small-follower": 7, abbey: 1 },
        rules: {},
        start: [L(0, -1), L(1, 0), L(0, 1), L(-1, 0)],
      },
    });
    return { engine, send };
  }

  // The engine as it is (and as the recorded games expect it): the round does not end while a
  // player who still has an abbey passes - it goes round the table and asks again. For people
  // that means somebody has to place an abbey to end the game; the AI never passes there.
  it("asks again after everybody has passed", () => {
    const { send } = game();
    let s = send({ type: "PASS", payload: {}, player: 0 });
    s = send({ type: "COMMIT", payload: { random: 0.0 }, player: 0 });
    expect(s.phase).toBe("TilePhase");
    s = send({ type: "PLACE_TILE", payload: { tileId: "BA/L", rotation: "R0", position: [2, 0] }, player: 0 });
    s = send({ type: "PASS", payload: {}, player: 0 });
    s = send({ type: "COMMIT", payload: { random: 0.0 }, player: 0 });
    expect(s.phase).toBe("AbbeyEndGamePhase");
    expect((s.action as { player: number }).player).toBe(1);
    s = send({ type: "PASS", payload: {}, player: 1 });
    expect((s.action as { player: number }).player).toBe(0);
    s = send({ type: "PASS", payload: {}, player: 0 });
    expect(s.phase).toBe("AbbeyEndGamePhase");
    expect((s.action as { player: number }).player).toBe(1);
  });

  it("the AI does not think for ever there: it places its abbey and the game ends", () => {
    const { engine, send } = game();
    send({ type: "PASS", payload: {}, player: 0 });
    send({ type: "COMMIT", payload: { random: 0.0 }, player: 0 });
    send({ type: "PLACE_TILE", payload: { tileId: "BA/L", rotation: "R0", position: [2, 0] }, player: 0 });
    send({ type: "PASS", payload: {}, player: 0 });
    let s = send({ type: "COMMIT", payload: { random: 0.0 }, player: 0 });
    // both seats are played by the AI from here: whatever they pick, the game ends
    for (let i = 0; i < 20 && s.phase !== "GameOverPhase"; i++) {
      const me = (s.action as { player: number }).player;
      const reply = JSON.parse(engine.processInput(JSON.stringify({ type: "AI", payload: { level: "easy" }, player: me, seq: i }))!);
      const move = (reply as { payload: { type: string; payload: Record<string, unknown> } }).payload;
      s = send({ type: move.type, payload: move.type === "COMMIT" ? { random: 0.0 } : move.payload, player: me });
    }
    expect(s.phase).toBe("GameOverPhase");
  }, 60_000);
});
