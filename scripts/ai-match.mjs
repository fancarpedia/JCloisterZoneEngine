// AI strength benchmark: plays two AI levels against each other and reports the win rate.
//
// Every seed is played twice with the seats swapped, so neither side gets the first-move edge.
// Before each real move the shared reducer RNG is reset from (seed, tiles on the board): the
// AI's look-ahead advances that RNG, and without the reset the tile order would depend on how
// much each AI searched. With it, both games of a seed draw (nearly) the same tiles.
//
// Usage (builds first):
//   npm run ai-match -- --a combo --b medium --games 50
//   npm run ai-match -- --a combo --b medium --games 50 --config inns --workers 4
//
// Options:
//   --a / --b      AI levels (see ai/AiLevel.ts: easy, medium, combo)
//   --games N      seeds to play (each seed = 2 games, seats swapped). Default 20
//   --seed S       first seed. Default 1
//   --config C     basic | nofarm | inns | tb (traders & builders) | all (supported mix). Default basic
//   --players P    number of players (seats alternate a, b, a, ...). Default 2
//   --workers W    parallel worker threads. Default: CPU count
import { readFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { Worker, isMainThread, parentPort, workerData } from "node:worker_threads";
import { DOMParser } from "@xmldom/xmldom";

const REPO = join(dirname(fileURLToPath(import.meta.url)), "..");
const XMLS_DIR = join(REPO, "xmls");

const CONFIGS = {
  basic: {
    xmls: ["basic.xml"],
    sets: { "basic:1": 1 },
    elements: { "small-follower": 7, farmers: true },
  },
  nofarm: {
    xmls: ["basic.xml"],
    sets: { "basic:1": 1 },
    elements: { "small-follower": 7 },
  },
  inns: {
    xmls: ["basic.xml", "inns_and_cathedrals.xml"],
    sets: { "basic:1": 1, "inns-and-cathedrals:1": 1 },
    elements: { "small-follower": 7, farmers: true, "big-follower": 1, cathedral: true, inn: true },
  },
  tb: {
    xmls: ["basic.xml", "traders_and_builders.xml"],
    sets: { "basic:1": 1, "traders-and-builders:1": 1 },
    elements: { "small-follower": 7, farmers: true, builder: 1, pig: 1, traders: true, "pig-herd": true },
  },
  all: {
    xmls: ["basic.xml", "inns_and_cathedrals.xml", "traders_and_builders.xml"],
    sets: { "basic:1": 1, "inns-and-cathedrals:1": 1, "traders-and-builders:1": 1 },
    elements: {
      "small-follower": 7, farmers: true, "big-follower": 1, cathedral: true, inn: true,
      builder: 1, pig: 1, traders: true, "pig-herd": true,
    },
  },
};

function arg(name, def) {
  const i = process.argv.indexOf(name);
  return i < 0 ? def : process.argv[i + 1];
}

/** Small seeded PRNG (mulberry32), returns floats in [0, 1). */
function seeded(seed) {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

async function playGames(job) {
  const distBase = join(resolve(job.dist), "com", "jcloisterzone");
  const mod = (rel) => pathToFileURL(join(distBase, rel)).href;
  const { setDomParserFactory } = await import(mod("XmlUtils.js"));
  setDomParserFactory(() => new DOMParser());
  const { MessageParser } = await import(mod("io/MessageParser.js"));
  const { createSetupFromMessage } = await import(mod("engine/EngineSetup.js"));
  const { GameStatePhaseReducer } = await import(mod("game/GameStatePhaseReducer.js"));
  const { GameStateBuilder } = await import(mod("game/state/GameStateBuilder.js"));
  const { GameOverPhase } = await import(mod("game/phase/GameOverPhase.js"));
  const { createAiPlayer } = await import(mod("ai/AiLevel.js"));
  const { Player } = await import(mod("Player.js"));
  const cfg = CONFIGS[job.config];
  const definitions = cfg.xmls.map((x) => readFileSync(join(XMLS_DIR, x), "utf8"));

  const results = [];
  for (const { seed, swap } of job.games) {
    const initialRandom = seeded(seed)();
    const setupMsg = new MessageParser().parseSetup({
      sets: cfg.sets,
      elements: cfg.elements,
      rules: {},
      timer: null,
      start: [{ tile: "BA/RCr", x: 0, y: 0, rotation: 0 }],
      players: job.players,
      initialRandom,
      gameAnnotations: null,
    });
    const setup = createSetupFromMessage(setupMsg);
    const reducer = new GameStatePhaseReducer(setup, initialRandom);
    let state = new GameStateBuilder(definitions, setup, setupMsg.getPlayers(), initialRandom).createInitialState();
    const firstPhase = reducer.getFirstPhase();
    state = state.setPhase(firstPhase);
    state = reducer.applyStepResult(firstPhase.enter(state));

    // seat i plays level a when (i + swap) is even
    const levels = [];
    for (let i = 0; i < job.players; i++) levels.push((i + (swap ? 1 : 0)) % 2 === 0 ? job.a : job.b);
    const ais = levels.map((l, i) => createAiPlayer(l, reducer, new Player(i)));
    const time = levels.map(() => 0);
    let moves = 0;
    while (!(state.getPhase() instanceof GameOverPhase)) {
      const idx = state.getActivePlayer().getIndex();
      const t0 = performance.now();
      const msg = ais[idx].apply(state);
      time[idx] += performance.now() - t0;
      reducer.getRandomGenerator().setRandom(seeded(seed * 7919 + state.getPlacedTiles().size())());
      state = reducer.apply(state, msg);
      if (++moves > 5000) throw new Error("game did not end, seed " + seed);
    }
    const score = state.getPlayers().getScore().toArray();
    results.push({ seed, swap, levels, score, time });
    parentPort?.postMessage({ progress: 1 });
  }
  return results;
}

if (!isMainThread) {
  parentPort.postMessage({ results: await playGames(workerData) });
} else {
  const a = arg("--a", "combo");
  const b = arg("--b", "medium");
  const games = Number(arg("--games", 20));
  const seed0 = Number(arg("--seed", 1));
  const config = arg("--config", "basic");
  const players = Number(arg("--players", 2));
  const workers = Number(arg("--workers", availableParallelism()));
  const dist = arg("--dist", join(REPO, "dist"));
  if (!CONFIGS[config]) throw new Error("unknown config " + config);

  const all = [];
  for (let s = 0; s < games; s++) {
    all.push({ seed: seed0 + s, swap: false });
    all.push({ seed: seed0 + s, swap: true });
  }
  const chunks = Array.from({ length: workers }, () => []);
  all.forEach((g, i) => chunks[i % workers].push(g));
  const t0 = performance.now();
  let done = 0;
  const progress = () => {
    const s = (performance.now() - t0) / 1000;
    const eta = done > 0 ? (s / done) * (all.length - done) : NaN;
    process.stderr.write(
      `\r${done}/${all.length} games, ${s.toFixed(0)}s` + (done > 0 ? `, ~${eta.toFixed(0)}s left` : "") + "   ",
    );
  };
  const parts = await Promise.all(
    chunks
      .filter((c) => c.length > 0)
      .map(
        (games) =>
          new Promise((res, rej) => {
            const w = new Worker(fileURLToPath(import.meta.url), {
              workerData: { a, b, games, config, players, dist },
            });
            w.on("message", (m) => {
              if (m.progress) {
                done += m.progress;
                progress();
              } else res(m.results);
            });
            w.on("error", rej);
          }),
      ),
  );
  const results = parts.flat();
  process.stderr.write("\n");

  // per game: a's best seat score vs b's best seat score; a win = a strictly ahead
  let winsA = 0, winsB = 0, draws = 0, diff = 0, msA = 0, msB = 0, movesA = 0;
  for (const r of results) {
    let bestA = -Infinity, bestB = -Infinity;
    r.levels.forEach((l, i) => {
      const isA = (i + (r.swap ? 1 : 0)) % 2 === 0;
      if (isA) { bestA = Math.max(bestA, r.score[i]); msA += r.time[i]; }
      else { bestB = Math.max(bestB, r.score[i]); msB += r.time[i]; }
    });
    if (bestA > bestB) winsA++;
    else if (bestB > bestA) winsB++;
    else draws++;
    diff += bestA - bestB;
  }
  const n = results.length;
  const p = (winsA + 0.5 * draws) / n;
  const se = Math.sqrt((p * (1 - p)) / n);
  console.log(
    `${a} vs ${b} | ${config}, ${players}p, ${n} games: ` +
      `${a} wins ${winsA}, ${b} wins ${winsB}, draws ${draws} | ` +
      `score rate ${(100 * p).toFixed(1)}% ± ${(196 * se).toFixed(1)} (95%) | ` +
      `avg margin ${(diff / n).toFixed(1)} | ` +
      `think ${(msA / n / 1000).toFixed(1)}s vs ${(msB / n / 1000).toFixed(1)}s per game | ` +
      `wall ${((performance.now() - t0) / 1000).toFixed(0)}s`,
  );
}
