// The look-ahead of the Medium and the Hard AI shared with helpers (ParallelSearch): whoever
// works the tries out, and in whatever order, the AI picks the same moves and leaves the random
// where it would stand without helpers. The helper threads themselves (cli/ai-pool.ts) are not
// started here: the helper is a second Engine in this thread, kept up to date the same way.
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { DOMParser } from "@xmldom/xmldom";
import { afterEach, describe, it, expect } from "vitest";
import { setDomParserFactory, type XmlDOMParser } from "../XmlUtils.js";
import { Engine, type EngineHelpers } from "../engine/Engine.js";
import { ParallelSearchHost, type SearchPlan, type SearchRequest, type TaskResult } from "./player/ParallelSearch.js";

setDomParserFactory(() => new DOMParser() as unknown as XmlDOMParser);

const REPO = process.cwd();
const XMLS = ["basic.xml", "inns_and_cathedrals.xml", "traders_and_builders.xml"];
/** Messages that carry the server's random. */
const WITH_RANDOM = new Set(["COMMIT", "TILE_CONFIRM", "DEPLOY_MEEPLE", "PLACE_TOKEN_CONFIRM"]);

function startEngine(): Engine {
  const engine = new Engine((p) => readFileSync(p, "utf8"));
  return engine;
}

interface Game {
  xmls: string[];
  sets: Record<string, number>;
  elements: Record<string, unknown>;
}

const GAME: Game = {
  xmls: XMLS,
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
};

/** Village Life: the donkey's AI keeps the tiles it picked from one position to the next. */
const DONKEY_GAME: Game = {
  xmls: ["basic.xml", "village-life.xml"],
  sets: { "basic:1": 1, "village-life": 1 },
  elements: { "small-follower": 7, farmers: true, flowers: true, marketplace: true, donkey: 1, windmill: 1 },
};

function setUp(engine: Engine, game: Game = GAME): string {
  for (const x of game.xmls) engine.processInput("%load " + resolve(join(REPO, "xmls", x)));
  return engine.processInput(
    JSON.stringify({
      type: "GAME_SETUP",
      payload: {
        sets: game.sets,
        elements: game.elements,
        rules: {},
        timer: null,
        start: [{ tile: "BA/RCr", x: 0, y: 0, rotation: 0 }],
        players: 2,
        initialRandom: 0.3127,
        gameAnnotations: null,
      },
    }),
  )!;
}

/** Plays `moves` AI moves (Medium against Hard) as the client does; returns the AI's replies. */
function play(engine: Engine, moves: number, game: Game = GAME): string[] {
  let state = JSON.parse(setUp(engine, game)) as { phase: string; action?: { player: number } };
  const replies: string[] = [];
  for (let i = 0; i < moves && state.phase !== "GameOverPhase" && state.action; i++) {
    const player = state.action.player;
    const reply = engine.processInput(
      JSON.stringify({ type: "AI", payload: {}, player, level: player === 0 ? "medium" : "hard" }),
    )!;
    replies.push(reply);
    const move = (JSON.parse(reply) as { payload: { type: string; payload: Record<string, unknown>; player: number } })
      .payload;
    expect(move.type, reply).toBeTypeOf("string");
    const payload = { ...move.payload };
    if (WITH_RANDOM.has(move.type)) payload.random = ((i * 7919 + 13) % 1000) / 1000;
    state = JSON.parse(engine.processInput(JSON.stringify({ type: move.type, payload, player: move.player }))!);
  }
  return replies;
}

/** A helper in this thread: a second Engine fed the same lines, which works out every second try
 *  (and the main engine the others, last first). */
class InlineHelpers implements EngineHelpers {
  readonly replica = startEngine();
  searches = 0;
  shared = 0;
  private request: SearchRequest | null = null;

  constructor() {
    this.replica.setReplica();
  }
  feed(line: string): void {
    this.replica.processInput(line);
  }
  begin(request: SearchRequest): void {
    this.request = request;
  }
  run(plan: SearchPlan, tasks: number[], later: number[]): TaskResult[] {
    // never a try twice, now or later
    expect(new Set([...tasks, ...later]).size).toBe(tasks.length + later.length);
    const other = this.replica.planAiSearch(this.request!);
    expect(other).not.toBeNull();
    expect(other!.signature).toEqual(plan.signature);
    expect(other!.count).toBe(plan.count);
    this.searches++;
    const results: TaskResult[] = [];
    for (let i = tasks.length - 1; i >= 0; i--) {
      const task = tasks[i]!;
      if (i % 2 === 1) {
        results[i] = other!.run(task);
        this.shared++;
      } else {
        results[i] = plan.run(task);
      }
    }
    return results;
  }
  end(): void {
    this.request = null;
  }
}

describe("look-ahead shared with helpers", () => {
  afterEach(() => {
    ParallelSearchHost.current = null;
  });

  it("picks the same moves as without helpers", () => {
    const alone = play(startEngine(), 36);
    const helped = startEngine();
    const helpers = new InlineHelpers();
    helped.setHelpers(helpers);
    const withHelpers = play(helped, 36);
    expect(withHelpers).toEqual(alone);
    expect(alone.length).toBe(36);
    // the helper did take part
    expect(helpers.searches).toBeGreaterThan(5);
    expect(helpers.shared).toBeGreaterThan(20);
    // and nothing is left set after the search
    expect(ParallelSearchHost.current).toBeNull();
  });

  it("keeps the search of a game with the donkey to itself", () => {
    const alone = play(startEngine(), 8, DONKEY_GAME);
    const helped = startEngine();
    const helpers = new InlineHelpers();
    helped.setHelpers(helpers);
    expect(play(helped, 8, DONKEY_GAME)).toEqual(alone);
    expect(helpers.searches).toBe(0);
  });

  it("a copy of the engine in a helper does not search itself", () => {
    const replica = startEngine();
    replica.setReplica();
    setUp(replica);
    expect(replica.processInput(JSON.stringify({ type: "AI", payload: {}, player: 0, level: "hard" }))).toBeNull();
  });
});
