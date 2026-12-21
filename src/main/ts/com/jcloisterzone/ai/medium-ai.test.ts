// The AI players (EasyAiPlayer, MediumAiPlayer, HardAiPlayer) and the `level` of an AI request.
// What is checked here is that it PLAYS: every move it picks is legal and a whole game against
// the Easy AI reaches its end. How much stronger it is than the Easy AI is measured, not
// asserted: `npm run bench -- --only duel` (scripts/bench.mjs) and `npm run ai-match`
// (scripts/ai-match.mjs, any two levels).
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { DOMParser } from "@xmldom/xmldom";
import { afterAll, beforeAll, describe, it, expect, vi } from "vitest";
import { setDomParserFactory, type XmlDOMParser } from "../XmlUtils.js";
import { Engine } from "../engine/Engine.js";
import { createSetupFromMessage } from "../engine/EngineSetup.js";
import { GameStatePhaseReducer } from "../game/GameStatePhaseReducer.js";
import { GameOverPhase } from "../game/phase/GameOverPhase.js";
import { GameStateBuilder } from "../game/state/GameStateBuilder.js";
import type { GameState } from "../game/state/GameState.js";
import { MessageParser } from "../io/MessageParser.js";
import type { Message } from "../io/message/Message.js";
import { Player } from "../Player.js";
import { createAiPlayer, parseAiLevel } from "./AiLevel.js";
import { AiTuning } from "./capability/AiTuning.js";
import { CapabilityRanking } from "./capability/CapabilityRanking.js";
import { EasyAiPlayer } from "./player/EasyAiPlayer.js";
import { HardAiPlayer } from "./player/HardAiPlayer.js";
import { LookaheadAiPlayer } from "./player/LookaheadAiPlayer.js";
import { MediumAiPlayer } from "./player/MediumAiPlayer.js";

setDomParserFactory(() => new DOMParser() as unknown as XmlDOMParser);

const REPO = process.cwd();
const XMLS = ["basic.xml", "inns_and_cathedrals.xml", "traders_and_builders.xml"];

function newGame(initialRandom: number, players: number): { reducer: GameStatePhaseReducer; state: GameState } {
  const setupMsg = new MessageParser().parseSetup({
    sets: { "basic:1": 1, "inns-and-cathedrals:1": 1, "traders-and-builders:1": 1 },
    elements: {
      "small-follower": 7,
      "big-follower": 1,
      farmers: true,
      cathedral: true,
      inn: true,
      builder: 1,
      pig: 1,
      traders: true,
      "pig-herd": true,
    },
    rules: {},
    timer: null,
    start: [{ tile: "BA/RCr", x: 0, y: 0, rotation: 0 }],
    players,
    initialRandom,
    gameAnnotations: null,
  });
  const setup = createSetupFromMessage(setupMsg);
  const reducer = new GameStatePhaseReducer(setup, initialRandom);
  const definitions = XMLS.map((x) => readFileSync(join(REPO, "xmls", x), "utf8"));
  let state = new GameStateBuilder(definitions, setup, setupMsg.getPlayers(), initialRandom).createInitialState();
  const firstPhase = reducer.getFirstPhase();
  state = state.setPhase(firstPhase);
  state = reducer.applyStepResult(firstPhase.enter(state));
  return { reducer, state };
}

function startEngine(): Engine {
  const jcz = JSON.parse(readFileSync(join(REPO, "engine-tests/basic/city-and-road-scoring.jcz"), "utf8")) as {
    setup: Record<string, unknown>;
    players: unknown[];
    initialRandom: number;
    gameAnnotations: unknown;
  };
  const engine = new Engine((p) => readFileSync(p, "utf8"));
  engine.processInput("%load " + resolve(join(REPO, "xmls/basic.xml")));
  engine.processInput(
    JSON.stringify({
      type: "GAME_SETUP",
      payload: {
        ...jcz.setup,
        players: jcz.players.length,
        initialRandom: jcz.initialRandom,
        gameAnnotations: jcz.gameAnnotations,
      },
    }),
  );
  return engine;
}

describe("AI levels", () => {
  it("takes no level, or an unknown one, as easy", () => {
    expect(parseAiLevel(undefined)).toBe("easy");
    expect(parseAiLevel(null)).toBe("easy");
    expect(parseAiLevel("easy")).toBe("easy");
    expect(parseAiLevel("expert")).toBe("easy");
    expect(parseAiLevel("medium")).toBe("medium");
    expect(parseAiLevel("hard")).toBe("hard");
    // the names of before Easy / Medium / Hard: the look-ahead players
    expect(parseAiLevel("combo")).toBe("medium");
    expect(parseAiLevel("advanced")).toBe("hard");
  });

  it("creates the player of the level", () => {
    const { reducer } = newGame(0.3, 2);
    expect(createAiPlayer("easy", reducer, new Player(0))).toBeInstanceOf(EasyAiPlayer);
    expect(createAiPlayer("medium", reducer, new Player(0))).toBeInstanceOf(MediumAiPlayer);
    expect(createAiPlayer("hard", reducer, new Player(0))).toBeInstanceOf(HardAiPlayer);
    // Medium and Hard are the two look-ahead players
    expect(createAiPlayer("medium", reducer, new Player(0))).toBeInstanceOf(LookaheadAiPlayer);
    expect(createAiPlayer("hard", reducer, new Player(0))).toBeInstanceOf(LookaheadAiPlayer);
    expect(createAiPlayer("easy", reducer, new Player(0))).not.toBeInstanceOf(LookaheadAiPlayer);
  });

  it.each([
    ["at the top level", { type: "AI", payload: { gameId: "g1" }, player: 0, seq: 0, level: "medium" }],
    ["in the payload", { type: "AI", payload: { player: 0, seq: 0, level: "medium" } }],
    ["hard", { type: "AI", payload: { gameId: "g1" }, player: 0, seq: 0, level: "hard" }],
    ["of an older client (combo)", { type: "AI", payload: { gameId: "g1" }, player: 0, seq: 0, level: "combo" }],
    ["of an unknown name", { type: "AI", payload: { gameId: "g1" }, player: 0, seq: 0, level: "expert" }],
  ])("the engine answers an AI request with a level %s", (_name, request) => {
    const engine = startEngine();
    const aiResp = engine.processInput(JSON.stringify(request));
    expect(aiResp).not.toBeNull();
    const parsed = JSON.parse(aiResp!) as {
      type: string;
      payload: { type: string; payload: Record<string, unknown>; player: number };
    };
    expect(parsed.type).toBe("AI_MESSAGE");
    expect(parsed.payload.player).toBe(0);
    expect(parsed.payload.type).toBe("PLACE_TILE");
    // the move is a legal one: the engine takes it
    const afterMove = engine.processInput(
      JSON.stringify({ type: parsed.payload.type, payload: parsed.payload.payload }),
    );
    expect(afterMove).not.toBeNull();
    expect((JSON.parse(afterMove!) as { type?: string }).type).not.toBe("ERROR");
  });
});

describe("the judgement of the Medium AI (without its look-ahead)", () => {
  beforeAll(() => {
    AiTuning.tune.lookahead = 0;
  });
  afterAll(() => {
    AiTuning.tune.lookahead = 1;
  });

  it("rates every position of a game with a finite number", () => {
    let { reducer, state } = newGame(0.61, 3);
    const ais = [0, 1, 2].map((i) => new MediumAiPlayer(reducer, new Player(i)));
    const rankings = [0, 1, 2].map((i) => new CapabilityRanking(new Player(i), "medium"));
    for (let moves = 0; moves < 60 && !(state.getPhase() instanceof GameOverPhase); moves++) {
      const active = state.getActivePlayer()!.getIndex();
      state = reducer.apply(state, ais[active]!.apply(state) as unknown as Message);
      if (state.getPhase() instanceof GameOverPhase || state.getLastPlaced() === null) continue;
      for (const ranking of rankings) expect(Number.isFinite(ranking.apply(state))).toBe(true);
    }
  });

  it("plays a whole game against the Easy AI with legal moves only", { timeout: 300_000 }, () => {
    let { reducer, state } = newGame(0.37, 2);
    const ais = [new MediumAiPlayer(reducer, new Player(0)), new EasyAiPlayer(reducer, new Player(1))];
    let moves = 0;
    while (!(state.getPhase() instanceof GameOverPhase)) {
      const msg = ais[state.getActivePlayer()!.getIndex()]!.apply(state);
      expect(msg).toBeDefined();
      // an illegal move makes the reducer throw
      state = reducer.apply(state, msg as unknown as Message);
      expect(++moves).toBeLessThan(5000);
    }
    const score = state.getPlayers().getScore();
    expect(score.get(0) + score.get(1)).toBeGreaterThan(0);
  });
});

describe("the look-ahead players", () => {
  it("plays legal moves with three players and the expansions", { timeout: 300_000 }, () => {
    let { reducer, state } = newGame(0.53, 3);
    const ais = [
      new HardAiPlayer(reducer, new Player(0)),
      new MediumAiPlayer(reducer, new Player(1)),
      new EasyAiPlayer(reducer, new Player(2)),
    ];
    for (let moves = 0; moves < 36 && !(state.getPhase() instanceof GameOverPhase); moves++) {
      const active = state.getActivePlayer()!.getIndex();
      const msg = ais[active]!.apply(state);
      expect(msg).toBeDefined();
      // an illegal move makes the reducer throw
      state = reducer.apply(state, msg as unknown as Message);
    }
  });
});

describe("the engine keeps the turn the Medium AI planned", () => {
  type Reply = { type: string; payload: { type: string; payload: Record<string, unknown>; player: number } };
  const ask = (engine: Engine) =>
    JSON.parse(engine.processInput(JSON.stringify({ type: "AI", payload: {}, player: 0, level: "medium" }))!) as Reply;
  const play = (engine: Engine, r: Reply) =>
    engine.processInput(JSON.stringify({ type: r.payload.type, payload: { ...r.payload.payload, random: 0.25 } }));

  it("searches once a turn: the steps after the tile come from the plan", () => {
    const engine = startEngine();
    const search = vi.spyOn(LookaheadAiPlayer.prototype as unknown as { search: () => unknown }, "search");
    try {
      let r = ask(engine);
      expect(r.payload.type).toBe("PLACE_TILE");
      let steps = 0;
      while (r.payload.type !== "COMMIT" && steps < 10) {
        play(engine, r);
        r = ask(engine);
        steps += 1;
      }
      expect(r.payload.type).toBe("COMMIT");
      expect(search).toHaveBeenCalledTimes(1);
    } finally {
      search.mockRestore();
    }
  });

  it("searches again when something else happened since its last move", () => {
    const engine = startEngine();
    const search = vi.spyOn(LookaheadAiPlayer.prototype as unknown as { search: () => unknown }, "search");
    try {
      const r = ask(engine);
      play(engine, r);
      engine.processInput(JSON.stringify({ type: "UNDO", payload: {} }));
      const again = ask(engine);
      expect(again.payload.type).toBe("PLACE_TILE");
      expect(search).toHaveBeenCalledTimes(2);
    } finally {
      search.mockRestore();
    }
  });
});
