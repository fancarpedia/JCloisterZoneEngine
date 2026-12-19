// AI regression recorder: plays whole AI self-play games on fixed seeds and writes down every
// move the AI picked and how it ranked every position on the way, bit for bit.
//
// A rework of the AI that must not change its play (moving code, the AiCapabilities) is proven
// by recording before and after and comparing the files:
//
//   npm run build && node scripts/ai-record.mjs --out /tmp/before
//   ...rework...
//   npm run build && node scripts/ai-record.mjs --out /tmp/after
//   diff -r /tmp/before /tmp/after        (no output = the same play)
//
// Options:
//   --out DIR       where the recordings go (one JSON file per level, config, players, seed)
//   --levels L,..   AI levels. Default easy,medium (hard is slow: ask for it)
//   --lookahead 0   medium / hard play by their judgement alone (no look-ahead): what the
//                   recordings of engine-tests/ai/ are made with
//   --configs C,..  configs of scripts/ai-match.mjs. Default basic,nofarm,inns,tb,all
//   --seeds N       seeds per level and config (from --seed). Default 2
//   --seed S        first seed. Default 1
//   --players P     Default 2
//   --workers W     Default: CPU count
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { Worker, isMainThread, parentPort, workerData } from "node:worker_threads";
import { DOMParser } from "@xmldom/xmldom";
import { CONFIGS, seeded } from "./ai-configs.mjs";

const REPO = join(dirname(fileURLToPath(import.meta.url)), "..");
const XMLS_DIR = join(REPO, "xmls");

function arg(name, def) {
  const i = process.argv.indexOf(name);
  return i < 0 ? def : process.argv[i + 1];
}

/** One game: every seat plays `level`. Returns the moves, the rankings and the final score. */
export async function recordGame(distDir, { level, config, players, seed, lookahead = 1 }) {
  const distBase = join(resolve(distDir), "com", "jcloisterzone");
  const mod = (rel) => pathToFileURL(join(distBase, rel)).href;
  const { setDomParserFactory } = await import(mod("XmlUtils.js"));
  setDomParserFactory(() => new DOMParser());
  const { MessageParser } = await import(mod("io/MessageParser.js"));
  const { createSetupFromMessage } = await import(mod("engine/EngineSetup.js"));
  const { GameStatePhaseReducer } = await import(mod("game/GameStatePhaseReducer.js"));
  const { GameStateBuilder } = await import(mod("game/state/GameStateBuilder.js"));
  const { GameOverPhase } = await import(mod("game/phase/GameOverPhase.js"));
  const { createAiPlayer } = await import(mod("ai/AiLevel.js"));
  const { AiTuning } = await import(mod("ai/capability/AiTuning.js"));
  AiTuning.tune.lookahead = lookahead;
  const { Player } = await import(mod("Player.js"));
  const cfg = CONFIGS[config];
  const definitions = cfg.xmls.map((x) => readFileSync(join(XMLS_DIR, x), "utf8"));
  const parser = new MessageParser();

  const initialRandom = seeded(seed)();
  const setupMsg = parser.parseSetup({
    sets: cfg.sets,
    elements: cfg.elements,
    rules: cfg.rules ?? {},
    timer: null,
    start: cfg.start ?? [{ tile: "BA/RCr", x: 0, y: 0, rotation: 0 }],
    players,
    initialRandom,
    gameAnnotations: null,
  });
  const setup = createSetupFromMessage(setupMsg);
  const reducer = new GameStatePhaseReducer(setup, initialRandom);
  let state = new GameStateBuilder(definitions, setup, setupMsg.getPlayers(), initialRandom).createInitialState();
  const firstPhase = reducer.getFirstPhase();
  state = state.setPhase(firstPhase);
  state = reducer.applyStepResult(firstPhase.enter(state));

  const ais = [];
  for (let i = 0; i < players; i++) ais.push(createAiPlayer(level, reducer, new Player(i)));
  // the position judge of each seat (the field differs by player class)
  const judges = ais.map((ai) => ai.stateRanking ?? ai.ranking ?? null);

  const moves = [];
  const rankings = [];
  let n = 0;
  while (!(state.getPhase() instanceof GameOverPhase)) {
    const idx = state.getActivePlayer().getIndex();
    const msg = ais[idx].apply(state);
    moves.push(parser.toWire(msg));
    reducer.getRandomGenerator().setRandom(seeded(seed * 7919 + state.getPlacedTiles().size())());
    state = reducer.apply(state, msg);
    if (!(state.getPhase() instanceof GameOverPhase)) {
      // every seat's judgement of the new position, at full precision
      rankings.push(judges.map((j) => (j === null ? null : j.apply(state))));
    }
    if (++n > 5000) throw new Error("game did not end, seed " + seed);
  }
  return { level, config, players, seed, score: state.getPlayers().getScore().toArray(), moves, rankings };
}

if (!isMainThread) {
  for (const job of workerData.jobs) {
    const rec = await recordGame(workerData.dist, job);
    parentPort.postMessage({ job, rec });
  }
  parentPort.postMessage({ done: true });
} else if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const out = arg("--out", null);
  if (!out) throw new Error("--out DIR is required");
  const levels = arg("--levels", "easy,medium").split(",");
  const configs = arg("--configs", "basic,nofarm,inns,tb,all").split(",");
  const seeds = Number(arg("--seeds", 2));
  const seed0 = Number(arg("--seed", 1));
  const players = Number(arg("--players", 2));
  const lookahead = Number(arg("--lookahead", 1));
  const workers = Number(arg("--workers", availableParallelism()));
  const dist = arg("--dist", join(REPO, "dist"));
  mkdirSync(out, { recursive: true });

  const jobs = [];
  // slowest first, so the workers end about together
  for (const level of levels.slice().reverse()) {
    for (const config of configs.slice().reverse()) {
      if (!CONFIGS[config]) throw new Error("unknown config " + config);
      for (let s = 0; s < seeds; s++) jobs.push({ level, config, players, seed: seed0 + s, lookahead });
    }
  }
  const chunks = Array.from({ length: workers }, () => []);
  jobs.forEach((j, i) => chunks[i % workers].push(j));
  let done = 0;
  const t0 = performance.now();
  await Promise.all(
    chunks
      .filter((c) => c.length > 0)
      .map(
        (c) =>
          new Promise((res, rej) => {
            const w = new Worker(fileURLToPath(import.meta.url), { workerData: { jobs: c, dist } });
            w.on("message", (m) => {
              if (m.done) return res();
              const { level, config, players: p, seed } = m.job;
              writeFileSync(join(out, `${level}-${config}-${p}p-${seed}.json`), JSON.stringify(m.rec));
              done += 1;
              process.stderr.write(`\r${done}/${jobs.length} games, ${((performance.now() - t0) / 1000).toFixed(0)}s   `);
            });
            w.on("error", rej);
          }),
      ),
  );
  process.stderr.write("\n");
}
