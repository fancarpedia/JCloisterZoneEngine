// Engine throughput benchmark: plays full 2-player games (farmers) and times the moves.
//
// Moves go straight through `reducer.apply` (no JSON wire, no state serialization), so this
// measures the engine core. Game setup (tile XML parsing, tile pack) is not timed.
//
// Scenarios:
//   random  — seeded random policy over all legal moves, basic game
//   random  — the same with Inns & Cathedrals
//   ai      — EasyAiPlayer plays both sides, basic game (abbot is not included: not all
//             actions implement `select()` yet, so the AI cannot handle it)
//
//   duel    — the judgement of the Medium AI (MediumAiPlayer WITHOUT its look-ahead, so the duel
//             stays fast and measures the ratings) against EasyAiPlayer ("Easy AI"): every seed is
//             played twice with the seats swapped, so neither side gains from moving first or
//             from the draw. Prints wins and points - the measure of the Medium AI's strength.
//             Not part of the default run (slow): ask for it with `--only duel`.
//
// Every game is seeded, so the move count and final scores are fixed for a given engine
// behaviour. An optimization must not change them — compare them across runs.
//
// Usage (builds first):
//   npm run bench
//   npm run bench -- --games 100 --ai-games 1
//   npm run bench -- --only random
//   npm run bench -- --only duel --duel-games 20
// To compare two builds, compile each with `npx tsc -p tsconfig.build.json --outDir <dir>` and
// run `node scripts/bench.mjs --dist <dir>` for each, interleaving the runs.
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { DOMParser } from "@xmldom/xmldom";

const REPO = join(dirname(fileURLToPath(import.meta.url)), "..");
const XMLS_DIR = join(REPO, "xmls");

function arg(name, def) {
  const i = process.argv.indexOf(name);
  return i < 0 ? def : process.argv[i + 1];
}
const randomGames = Number(arg("--games", 60));
const aiGames = Number(arg("--ai-games", 2));
const duelGames = Number(arg("--duel-games", 10));
const only = arg("--only", null);
const distBase = join(resolve(arg("--dist", join(REPO, "dist"))), "com", "jcloisterzone");

const mod = (rel) => pathToFileURL(join(distBase, rel)).href;
const { setDomParserFactory } = await import(mod("XmlUtils.js")).catch((e) => {
  console.error("Could not load dist/. Run `npm run build` first.\n" + e.message);
  process.exit(2);
});
setDomParserFactory(() => new DOMParser());
const { MessageParser } = await import(mod("io/MessageParser.js"));
const { createSetupFromMessage } = await import(mod("engine/EngineSetup.js"));
const { GameStatePhaseReducer } = await import(mod("game/GameStatePhaseReducer.js"));
const { GameStateBuilder } = await import(mod("game/state/GameStateBuilder.js"));
const { GameOverPhase } = await import(mod("game/phase/GameOverPhase.js"));
const { AiPlayer } = await import(mod("ai/AiPlayer.js"));
const { EasyAiPlayer } = await import(mod("ai/player/EasyAiPlayer.js"));
const { MediumAiPlayer } = await import(mod("ai/player/MediumAiPlayer.js"));
const { Player } = await import(mod("Player.js"));

const BASIC = {
  xmls: ["basic.xml"],
  sets: { "basic:1": 1 },
  elements: { "small-follower": 7, farmers: true },
};
const INNS = {
  xmls: ["basic.xml", "inns_and_cathedrals.xml"],
  sets: { "basic:1": 1, "inns-and-cathedrals:1": 1 },
  elements: { "small-follower": 7, farmers: true, "big-follower": 1, cathedral: true, inn: true },
};

const TRADERS = {
  xmls: ["basic.xml", "inns_and_cathedrals.xml", "traders_and_builders.xml"],
  sets: { "basic:1": 1, "inns-and-cathedrals:1": 1, "traders-and-builders:1": 1 },
  elements: {
    "small-follower": 7,
    farmers: true,
    "big-follower": 1,
    cathedral: true,
    inn: true,
    builder: 1,
    pig: 1,
    traders: true,
    "pig-herd": true,
  },
};

// Traders & Builders alone (TRADERS above is the combination with Inns & Cathedrals)
const TRADERS_ONLY = {
  xmls: ["basic.xml", "traders_and_builders.xml"],
  sets: { "basic:1": 1, "traders-and-builders:1": 1 },
  elements: { "small-follower": 7, farmers: true, builder: 1, pig: 1, traders: true, "pig-herd": true },
};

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

/** Only for `getPossibleActions`; the random policy picks among them itself. */
class MoveLister extends AiPlayer {
  apply() {
    throw new Error("not used");
  }
}
const lister = new MoveLister();
const parser = new MessageParser();

/** Same steps as Engine's GAME_SETUP handling. */
function newGame(cfg, initialRandom) {
  const setupMsg = parser.parseSetup({
    sets: cfg.sets,
    elements: cfg.elements,
    rules: {},
    timer: null,
    start: [{ tile: "BA/RCr", x: 0, y: 0, rotation: 0 }],
    players: 2,
    initialRandom,
    gameAnnotations: null,
  });
  const setup = createSetupFromMessage(setupMsg);
  const reducer = new GameStatePhaseReducer(setup, initialRandom);
  const definitions = cfg.xmls.map((x) => readFileSync(join(XMLS_DIR, x), "utf8"));
  const builder = new GameStateBuilder(definitions, setup, setupMsg.getPlayers(), initialRandom);
  let state = builder.createInitialState();
  const firstPhase = reducer.getFirstPhase();
  state = state.setPhase(firstPhase);
  state = reducer.applyStepResult(firstPhase.enter(state));
  return { reducer, state };
}

function run(name, cfg, games, policy) {
  let ms = 0;
  let moves = 0;
  let scoreHash = 0;
  const totals = [0, 0];
  for (let g = 0; g < games; g++) {
    const rnd = seeded(1000 + g);
    let { reducer, state } = newGame(cfg, rnd());
    const choose = policy(reducer, rnd);
    const t0 = performance.now();
    while (!(state.getPhase() instanceof GameOverPhase)) {
      state = reducer.apply(state, choose(state));
      moves++;
    }
    ms += performance.now() - t0;
    state
      .getPlayers()
      .getScore()
      .toArray()
      .forEach((s, i) => {
        totals[i] += s;
        scoreHash = (Math.imul(scoreHash, 31) + s) | 0;
      });
  }
  console.log(
    `${name.padEnd(28)} ${(ms / games).toFixed(2).padStart(9)} ms/game ` +
      `${((ms * 1000) / moves).toFixed(1).padStart(8)} us/move ` +
      `${((games * 1000) / ms).toFixed(2).padStart(7)} games/s | ` +
      `${games} games, ${moves} moves, points ${totals.join(":")}, ` +
      `scores hash ${(scoreHash >>> 0).toString(16).padStart(8, "0")}`,
  );
}

// `getPossibleActions` may contain null for actions without `select()`; skip them.
const randomPolicy = (_reducer, rnd) => (state) => {
  const moves = lister.getPossibleActions(state).toArray().filter((m) => m !== null);
  return moves[Math.floor(rnd() * moves.length)];
};
const aiPolicy = (reducer) => {
  const players = [new EasyAiPlayer(reducer, new Player(0)), new EasyAiPlayer(reducer, new Player(1))];
  return (state) => players[state.getActivePlayer().getIndex()].apply(state);
};

if (only === null || only === "random") {
  run("random, basic", BASIC, randomGames, randomPolicy);
  run("random, basic + inns", INNS, randomGames, randomPolicy);
}
if (only === null || only === "ai") {
  run("EasyAiPlayer, basic", BASIC, aiGames, aiPolicy);
}

/** Medium AI against Easy AI on one seed, played twice with the seats swapped. `onGame` is
 *  told every finished game. */
function duelSeed(cfg, seed, onGame) {
  const out = { mediumWins: 0, easyWins: 0, draws: 0, mediumPoints: 0, easyPoints: 0, games: 0 };
  for (const mediumSeat of [0, 1]) {
    const rnd = seeded(5000 + seed);
    let { reducer, state } = newGame(cfg, rnd());
    const players = [0, 1].map((i) =>
      i === mediumSeat ? new MediumAiPlayer(reducer, new Player(i)) : new EasyAiPlayer(reducer, new Player(i)),
    );
    while (!(state.getPhase() instanceof GameOverPhase)) {
      state = reducer.apply(state, players[state.getActivePlayer().getIndex()].apply(state));
    }
    const score = state.getPlayers().getScore().toArray();
    const medium = score[mediumSeat];
    const easy = score[1 - mediumSeat];
    out.mediumPoints += medium;
    out.easyPoints += easy;
    out.games++;
    if (medium > easy) out.mediumWins++;
    else if (easy > medium) out.easyWins++;
    else out.draws++;
    onGame({ mediumSeat, medium, easy });
  }
  return out;
}

const DUEL_SETUPS = { basic: BASIC, inns: INNS, traders: TRADERS_ONLY, "inns+traders": TRADERS };

if (only === "duel") {
  const { AiTuning } = await import(mod("ai/capability/AiTuning.js"));
  AiTuning.tune.lookahead = 0; // the judgement alone
  const off = arg("--medium-off", null); // EXPERIMENT ONLY, see AiTuning.off
  if (off) {
    for (const o of off.split(",")) AiTuning.off.add(o);
  }
  const set = arg("--medium-set", null); // EXPERIMENT: name=value,... of AiTuning.tune
  if (set) {
    for (const kv of set.split(",")) {
      const [k, v] = kv.split("=");
      if (!(k in AiTuning.tune)) throw new Error("no AiTuning.tune." + k);
      AiTuning.tune[k] = Number(v);
    }
  }
  const worker = arg("--duel-worker", null); // "<setup>:<seed>": one seed; a GAME line per game
  if (worker !== null) {
    const [setup, seed] = worker.split(":");
    const res = duelSeed(DUEL_SETUPS[setup], Number(seed), (g) => console.log("GAME " + JSON.stringify(g)));
    console.log(JSON.stringify(res));
    process.exit(0);
  }
  // every (setup, seed) in a process of its own, `--jobs` at a time (default: all cores but one)
  const { spawn } = await import("node:child_process");
  const { cpus } = await import("node:os");
  const { writeFileSync, mkdirSync } = await import("node:fs");
  const jobs = Number(arg("--jobs", Math.max(1, cpus().length - 1)));
  const setups = (arg("--duel-setup", null) ?? Object.keys(DUEL_SETUPS).join(",")).split(",");
  // the live table: rewritten after every game (and every few seconds), to look at while it runs
  const progressFile = resolve(arg("--progress-file", join(REPO, "build", "duel-progress.txt")));
  mkdirSync(dirname(progressFile), { recursive: true });
  const totals = Object.fromEntries(
    setups.map((s) => [s, { mediumWins: 0, easyWins: 0, draws: 0, mediumPoints: 0, easyPoints: 0, games: 0 }]),
  );
  const queue = [];
  for (let g = 0; g < duelGames; g++) for (const s of setups) queue.push([s, g]);
  const planned = queue.length * 2;
  const perSetup = duelGames * 2;
  const running = new Set();
  const t0 = performance.now();
  const clock = (sec) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, "0")}`;
  const sum = () =>
    Object.values(totals).reduce(
      (x, t) => ({
        games: x.games + t.games,
        mediumWins: x.mediumWins + t.mediumWins,
        easyWins: x.easyWins + t.easyWins,
        draws: x.draws + t.draws,
        mediumPoints: x.mediumPoints + t.mediumPoints,
        easyPoints: x.easyPoints + t.easyPoints,
      }),
      { games: 0, mediumWins: 0, easyWins: 0, draws: 0, mediumPoints: 0, easyPoints: 0 },
    );
  const row = (name, t, of) => {
    const pct = t.games ? `${((100 * t.mediumWins) / t.games).toFixed(0)}%` : "-";
    const pts = t.games
      ? `${(t.mediumPoints / t.games).toFixed(1)} : ${(t.easyPoints / t.games).toFixed(1)}`
      : "-";
    const diff = t.games ? ((t.mediumPoints - t.easyPoints) / t.games).toFixed(1) : "-";
    return (
      `${name.padEnd(14)} ${`${t.games}/${of}`.padStart(7)}  ${`${t.mediumWins} : ${t.easyWins}`.padStart(9)}` +
      `  ${String(t.draws).padStart(5)}  ${pct.padStart(5)}  ${pts.padStart(15)}  ${diff.padStart(7)}`
    );
  };
  const table = (done) => {
    const all = sum();
    const sec = (performance.now() - t0) / 1000;
    const eta = all.games > 0 && !done ? clock((sec / all.games) * (planned - all.games)) : "-";
    const lines = [
      `Medium AI vs Easy AI${off ? ` (Medium without: ${off})` : ""}${set ? ` (Medium with: ${set})` : ""} - ${done ? "FINISHED" : "RUNNING"}`,
      `games ${all.games}/${planned} (${((100 * all.games) / planned).toFixed(0)}%), elapsed ${clock(sec)}, ` +
        `about ${eta} left, ${jobs} jobs`,
      "",
      `${"setup".padEnd(14)} ${"games".padStart(7)}  ${"Med : Easy".padStart(9)}  draws  M won  ${"points per game".padStart(15)}  ${"diff".padStart(7)}`,
      ...setups.map((s) => row(s, totals[s], perSetup)),
      row("ALL", all, planned),
    ];
    if (!done) lines.push("", "playing now: " + [...running].join(", "));
    return lines.join("\n") + "\n";
  };
  const writeProgress = (done) => {
    try {
      writeFileSync(progressFile, table(done));
    } catch {
      // the table is a convenience: a file that cannot be written must not stop the duel
    }
  };
  const runOne = ([setup, seed]) =>
    new Promise((done, fail) => {
      const args = [fileURLToPath(import.meta.url), "--only", "duel", "--duel-worker", `${setup}:${seed}`];
      args.push("--dist", resolve(arg("--dist", join(REPO, "dist"))));
      if (off) args.push("--medium-off", off);
      if (set) args.push("--medium-set", set);
      const child = spawn(process.execPath, args, { stdio: ["ignore", "pipe", "inherit"] });
      const tag = `${setup} #${seed}`;
      running.add(tag);
      let text = "";
      child.stdout.on("data", (d) => {
        text += d;
        let nl;
        while ((nl = text.indexOf("\n")) >= 0) {
          const line = text.slice(0, nl).trim();
          text = text.slice(nl + 1);
          if (!line.startsWith("GAME ")) continue;
          const g = JSON.parse(line.slice(5));
          const t = totals[setup];
          t.games++;
          t.mediumPoints += g.medium;
          t.easyPoints += g.easy;
          if (g.medium > g.easy) t.mediumWins++;
          else if (g.easy > g.medium) t.easyWins++;
          else t.draws++;
          const all = sum();
          const sec = (performance.now() - t0) / 1000;
          console.error(
            `[${String(all.games).padStart(3)}/${planned}] ${clock(sec)}  ${tag.padEnd(18)} Medium ${g.medium} : ${g.easy} Easy` +
              `  ${g.medium > g.easy ? "won " : g.medium < g.easy ? "lost" : "draw"}` +
              ` | so far ${all.mediumWins} : ${all.easyWins} (${((100 * all.mediumWins) / all.games).toFixed(0)}% won),` +
              ` about ${clock((sec / all.games) * (planned - all.games))} left`,
          );
          writeProgress(false);
        }
      });
      child.on("close", (code) => {
        running.delete(tag);
        if (code !== 0) return fail(new Error(`duel ${setup}:${seed} failed (${code})`));
        done();
      });
    });
  console.error(`Medium AI vs Easy AI: ${planned} games, ${jobs} at a time. Live table: ${progressFile}`);
  writeProgress(false);
  const ticker = setInterval(() => writeProgress(false), 5000);
  const pool = Array.from({ length: jobs }, async () => {
    while (queue.length > 0) await runOne(queue.shift());
  });
  await Promise.all(pool);
  clearInterval(ticker);
  writeProgress(true);
  console.log(table(true));
}
