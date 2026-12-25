// AI strength benchmark: plays two AI levels against each other and reports the win rate.
//
// Every seed is played twice with the seats swapped, so neither side gets the first-move edge.
// Before each real move the shared reducer RNG is reset from (seed, tiles on the board): the
// AI's look-ahead advances that RNG, and without the reset the tile order would depend on how
// much each AI searched. With it, both games of a seed draw (nearly) the same tiles.
//
// Usage (builds first):
//   npm run ai-match -- --a hard --b medium --games 50
//   npm run ai-match -- --a medium --b easy --games 50 --config inns --workers 4
//
// Options:
//   --a / --b      AI levels (see ai/AiLevel.ts: easy, medium, hard).
//                  `--a-tune lookahead=0` lets medium / hard play by their judgement alone (fast)
//   --a-off / --b-off  ratings switched off for that side only, comma separated (AiTuning.off,
//                  e.g. `--b-off tower`: b makes tower moves without the tower rating)
//   --a-tune / --b-tune  weights changed for that side only (AiTuning.tune), e.g.
//                  `--a-tune towerThreatOwn=0.6,towerFloor=0.2`; `level:<capability>=N` plays
//                  that capability at its level N (to measure a new level against the old)
//   --games N      seeds to play (each seed = 2 games, seats swapped). Default 20
//   --seed S       first seed. Default 1
//   --config C     basic | nofarm | inns | tb (traders & builders) | tower | blacktower |
//                  all (basic + inns + tb). Default basic
//   --players P    number of players (seats alternate a, b, a, ...). Default 2
//   --breakdown    also print where each side's points came from (points a game by scoring)
//   --workers W    parallel worker threads. Default: CPU count
import { readFileSync, writeSync } from "node:fs";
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

/** What a traced move was about: the figure, the token, the choice. */
function detail(msg) {
  const part = (x) => (x === null || x === undefined ? "" : ":" + String(x).replace(/\s+/g, ""));
  let d = "";
  if (typeof msg.getMeepleId === "function") d += part(String(msg.getMeepleId()).split(".").slice(1).join("."));
  if (typeof msg.getToken === "function") d += part(msg.getToken()?.name?.() ?? msg.getToken());
  if (typeof msg.getFigureId === "function") d += part(msg.getFigureId());
  if (typeof msg.getValue === "function") d += part(msg.getValue());
  if (typeof msg.getSource === "function") d += part(msg.getSource());
  return d;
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
  const { AiTuning } = await import(mod("ai/capability/AiTuning.js"));
  const { Player } = await import(mod("Player.js"));
  const cfg = CONFIGS[job.config];
  const definitions = cfg.xmls.map((x) => readFileSync(join(XMLS_DIR, x), "utf8"));

  const results = [];
  // the weights as the engine sets them, taken before the first game: AiTuning.tune is left as
  // the last move set it, and a copy taken later would hand one side's weights to the other
  // (fixed in round 23: before, a weight set for one side only was played by both sides from
  // the second game of a worker on)
  const tuneBase = { ...AiTuning.tune };
  for (const { seed, swap } of job.games) {
    const initialRandom = seeded(seed)();
    const setupMsg = new MessageParser().parseSetup({
      sets: cfg.sets,
      elements: cfg.elements,
      rules: cfg.rules ?? {},
      timer: null,
      start: cfg.start ?? [{ tile: "BA/RCr", x: 0, y: 0, rotation: 0 }],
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
    // the switches of a side are set while that side thinks (the search is synchronous)
    const offs = levels.map((l, i) => ((i + (swap ? 1 : 0)) % 2 === 0 ? job.offA : job.offB));
    const tunes = levels.map((l, i) => ((i + (swap ? 1 : 0)) % 2 === 0 ? job.tuneA : job.tuneB));
    const tune0 = { ...tuneBase };
    // a weight only one side sets (`level:core=3`) is 0 = not set for the other
    for (const tune of tunes) for (const k of Object.keys(tune)) if (!(k in tune0)) tune0[k] = 0;
    const ais = levels.map((l, i) => createAiPlayer(l, reducer, new Player(i)));
    const time = levels.map(() => 0);
    let moves = 0;
    while (!(state.getPhase() instanceof GameOverPhase)) {
      const idx = state.getActivePlayer().getIndex();
      const t0 = performance.now();
      AiTuning.off.clear();
      for (const o of offs[idx]) AiTuning.off.add(o);
      Object.assign(AiTuning.tune, tune0, tunes[idx]);
      const msg = ais[idx].apply(state);
      time[idx] += performance.now() - t0;
      if (process.env.AI_TRACE) {
        writeSync(2, `seed ${seed}${swap ? " swapped" : ""} move ${moves} player ${idx} ${state.getPhase().constructor.name} ${msg.constructor.name}${detail(msg)} tiles ${state.getPlacedTiles().size()}\n`);
      }
      reducer.getRandomGenerator().setRandom(seeded(seed * 7919 + state.getPlacedTiles().size())());
      state = reducer.apply(state, msg);
      if (++moves > 5000) throw new Error("game did not end, seed " + seed);
      // for profiling: stop a game early (the result is then of no use)
      if (process.env.AI_MAX_MOVES && moves >= Number(process.env.AI_MAX_MOVES)) break;
    }
    const score = state.getPlayers().getScore().toArray();
    // where the points came from: per seat, by the name of the scoring (city, road, field, ...)
    const sources = levels.map(() => ({}));
    if (job.breakdown) {
      for (const ev of state.getEvents()) {
        if (typeof ev.getPoints !== "function" || typeof ev.isFinal !== "function") continue;
        for (const rp of ev.getPoints()) {
          const seat = sources[rp.getPlayer().getIndex()];
          const name = rp.getExpression().getName() + (ev.isFinal() ? " (end)" : "");
          seat[name] = (seat[name] ?? 0) + rp.getPoints();
        }
      }
    }
    results.push({ seed, swap, levels, score, time, sources });
    const best = [-Infinity, -Infinity];
    score.forEach((pts, i) => (best[(i + (swap ? 1 : 0)) % 2] = Math.max(best[(i + (swap ? 1 : 0)) % 2], pts)));
    parentPort?.postMessage({ progress: 1, ahead: best[0] - best[1] });
  }
  return results;
}

function tuneText(tune) {
  const keys = Object.keys(tune);
  return keys.length ? " (" + keys.map((k) => k + "=" + tune[k]).join(",") + ")" : "";
}

if (!isMainThread) {
  parentPort.postMessage({ results: await playGames(workerData) });
} else {
  const a = arg("--a", "medium");
  const b = arg("--b", "medium");
  const games = Number(arg("--games", 20));
  const seed0 = Number(arg("--seed", 1));
  const config = arg("--config", "basic");
  const offA = (arg("--a-off", "") || "").split(",").filter(Boolean);
  const offB = (arg("--b-off", "") || "").split(",").filter(Boolean);
  const tuneOf = (text) => {
    const tune = {};
    for (const kv of (text || "").split(",").filter(Boolean)) {
      const [k, v] = kv.split("=");
      if (!Number.isFinite(Number(v))) throw new Error("bad weight: " + kv);
      tune[k] = Number(v);
    }
    return tune;
  };
  const tuneA = tuneOf(arg("--a-tune", ""));
  const tuneB = tuneOf(arg("--b-tune", ""));
  const players = Number(arg("--players", 2));
  const workers = Number(arg("--workers", availableParallelism()));
  const dist = arg("--dist", join(REPO, "dist"));
  const breakdown = process.argv.includes("--breakdown");
  if (!CONFIGS[config]) throw new Error("unknown config " + config);

  const all = [];
  for (let s = 0; s < games; s++) {
    all.push({ seed: seed0 + s, swap: false });
    all.push({ seed: seed0 + s, swap: true });
  }
  const chunks = Array.from({ length: workers }, () => []);
  all.forEach((g, i) => chunks[i % workers].push(g));
  const t0 = performance.now();
  let done = 0, rate = 0, ahead = 0;
  const progress = () => {
    const s = (performance.now() - t0) / 1000;
    const eta = done > 0 ? (s / done) * (all.length - done) : NaN;
    process.stderr.write(
      `\r${done}/${all.length} games, ${s.toFixed(0)}s` + (done > 0 ? `, ~${eta.toFixed(0)}s left, so far ${((100 * rate) / done).toFixed(1)}% ${(ahead / done).toFixed(1)}` : "") + "   ",
    );
  };
  const parts = await Promise.all(
    chunks
      .filter((c) => c.length > 0)
      .map(
        (games) =>
          new Promise((res, rej) => {
            // a big young generation: the same games, 18-20 % faster (round 24)
            const w = new Worker(fileURLToPath(import.meta.url), {
              resourceLimits: { maxYoungGenerationSizeMb: Number(process.env.AI_YOUNG_MB ?? 256) },
              workerData: { a, b, games, config, players, dist, offA, offB, tuneA, tuneB, breakdown },
            });
            w.on("message", (m) => {
              if (m.progress) {
                done += m.progress;
                rate += m.ahead > 0 ? 1 : m.ahead === 0 ? 0.5 : 0;
                ahead += m.ahead;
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
    `${a}${offA.length ? " -" + offA : ""}${tuneText(tuneA)} vs ${b}${offB.length ? " -" + offB : ""}${tuneText(tuneB)} | ${config}, ${players}p, ${n} games: ` +
      `${a} wins ${winsA}, ${b} wins ${winsB}, draws ${draws} | ` +
      `score rate ${(100 * p).toFixed(1)}% ± ${(196 * se).toFixed(1)} (95%) | ` +
      `avg margin ${(diff / n).toFixed(1)} | ` +
      `think ${(msA / n / 1000).toFixed(1)}s vs ${(msB / n / 1000).toFixed(1)}s per game | ` +
      `wall ${((performance.now() - t0) / 1000).toFixed(0)}s`,
  );
  if (breakdown) {
    const sums = [{}, {}];
    for (const r of results) {
      r.sources.forEach((src, i) => {
        const side = (i + (r.swap ? 1 : 0)) % 2 === 0 ? 0 : 1;
        for (const [name, pts] of Object.entries(src)) sums[side][name] = (sums[side][name] ?? 0) + pts;
      });
    }
    const names = [...new Set([...Object.keys(sums[0]), ...Object.keys(sums[1])])].sort(
      (x, y) => (sums[0][y] ?? 0) + (sums[1][y] ?? 0) - (sums[0][x] ?? 0) - (sums[1][x] ?? 0),
    );
    console.log(`points a game by scoring: ${a} / ${b}`);
    for (const name of names) {
      console.log(`  ${name.padEnd(28)} ${((sums[0][name] ?? 0) / n).toFixed(1).padStart(6)} ${((sums[1][name] ?? 0) / n).toFixed(1).padStart(6)}`);
    }
  }
}
