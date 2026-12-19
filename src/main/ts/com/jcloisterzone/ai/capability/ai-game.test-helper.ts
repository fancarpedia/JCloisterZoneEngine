// AI self-play for tests: a game of one of the setups of scripts/ai-configs.mjs, played the way
// scripts/ai-match.mjs and scripts/ai-record.mjs play it (the same seeds give the same games).
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { DOMParser } from "@xmldom/xmldom";
import { setDomParserFactory, type XmlDOMParser } from "../../XmlUtils.js";
import { createSetupFromMessage } from "../../engine/EngineSetup.js";
import { GameStatePhaseReducer } from "../../game/GameStatePhaseReducer.js";
import { GameOverPhase } from "../../game/phase/GameOverPhase.js";
import { GameStateBuilder } from "../../game/state/GameStateBuilder.js";
import type { GameState } from "../../game/state/GameState.js";
import { MessageParser } from "../../io/MessageParser.js";
import type { Message } from "../../io/message/Message.js";
import { Player } from "../../Player.js";
import { createAiPlayer, type AiLevel } from "../AiLevel.js";
import { AiTuning } from "./AiTuning.js";

setDomParserFactory(() => new DOMParser() as unknown as XmlDOMParser);

const REPO = process.cwd();

interface Config {
  xmls: string[];
  sets: Record<string, number>;
  elements: Record<string, unknown>;
}

export interface AiGameResult {
  state: GameState;
  score: number[];
  /** The moves in wire form ({ type, payload }). */
  moves: Array<{ type: string; payload: Record<string, unknown> }>;
  /** true: the game reached its end (false: stopped at `maxMoves`). */
  over: boolean;
}

/**
 * Plays a game with one AI level per seat. `onState` is called with every new position.
 * `maxMoves` stops a game early (for the slow players). `lookahead: false` lets Medium and Hard
 * play by their judgement alone (the best chain of the plain ranking): fast, for tests of what
 * the capabilities know.
 */
export async function playAiGame(
  config: string,
  levels: AiLevel[],
  seed: number,
  opts: { maxMoves?: number; lookahead?: boolean; onState?: (state: GameState) => void } = {},
): Promise<AiGameResult> {
  const { CONFIGS, seeded } = (await import(pathToFileURL(join(REPO, "scripts", "ai-configs.mjs")).href)) as {
    CONFIGS: Record<string, Config>;
    seeded: (seed: number) => () => number;
  };
  const cfg = CONFIGS[config]!;
  const parser = new MessageParser();
  const initialRandom = seeded(seed)();
  const setupMsg = parser.parseSetup({
    sets: cfg.sets,
    elements: cfg.elements,
    rules: (cfg as { rules?: Record<string, unknown> }).rules ?? {},
    timer: null,
    start: (cfg as { start?: unknown[] }).start ?? [{ tile: "BA/RCr", x: 0, y: 0, rotation: 0 }],
    players: levels.length,
    initialRandom,
    gameAnnotations: null,
  });
  const setup = createSetupFromMessage(setupMsg);
  const reducer = new GameStatePhaseReducer(setup, initialRandom);
  const definitions = cfg.xmls.map((x) => readFileSync(join(REPO, "xmls", x), "utf8"));
  let state = new GameStateBuilder(definitions, setup, setupMsg.getPlayers(), initialRandom).createInitialState();
  const firstPhase = reducer.getFirstPhase();
  state = state.setPhase(firstPhase);
  state = reducer.applyStepResult(firstPhase.enter(state));

  const ais = levels.map((level, i) => createAiPlayer(level, reducer, new Player(i)));
  const moves: AiGameResult["moves"] = [];
  const maxMoves = opts.maxMoves ?? 5000;
  const lookaheadBefore = AiTuning.tune.lookahead!;
  if (opts.lookahead === false) AiTuning.tune.lookahead = 0;
  try {
    while (!(state.getPhase() instanceof GameOverPhase) && moves.length < maxMoves) {
      const msg = ais[state.getActivePlayer()!.getIndex()]!.apply(state);
      moves.push(parser.toWire(msg as unknown as Message));
      reducer.getRandomGenerator().setRandom(seeded(seed * 7919 + state.getPlacedTiles().size())());
      // an illegal move throws here
      state = reducer.apply(state, msg as unknown as Message);
      if (!(state.getPhase() instanceof GameOverPhase)) opts.onState?.(state);
    }
  } finally {
    AiTuning.tune.lookahead = lookaheadBefore;
  }
  const over = state.getPhase() instanceof GameOverPhase;
  if (!over && opts.maxMoves === undefined) throw new Error("game did not end");
  return { state, score: state.getPlayers().getScore().toArray(), moves, over };
}
