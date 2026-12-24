#!/usr/bin/env node
// Abbey timing by split games (round 23). One player (the "tester") is kept from placing the
// abbey during the game. At each of its chances (every `--every`-th turn it holds the abbey and a
// hole is there) the game is split: one line places the abbey now, in the hole that gains the
// most this turn, and is played to the end; the main line keeps it and goes on to the next chance
// (and in the end places it in the end-game abbey round). Every line is one JSON row:
// (the reducer random is set from the tiles left in the pack, so the lines draw the same tiles in
// the same order: the abbey only shifts them by one turn)
//   seed, seat, chance (t), tilesLeft, tilesTotal, holes, gainNow (margin change this turn),
//   closed (points the turn's scoring gave the tester / the others), aiWants (the AI would place
//   it now), margin (tester minus best opponent at the end), and for the main line kind "keep".
// usage: node scripts/abbey-split.mjs --config am --level medium --tune lookahead=0
//          --games 10 --seed 1 --players 2 --every 1 [--dist dist]
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { DOMParser } from "@xmldom/xmldom";
import { CONFIGS, seeded } from "./ai-configs.mjs";

const REPO = join(dirname(fileURLToPath(import.meta.url)), "..");
const XMLS_DIR = join(REPO, "xmls");
const args = Object.fromEntries(
  process.argv.slice(2).reduce((acc, a, i, all) => {
    if (a.startsWith("--")) acc.push([a.slice(2), all[i + 1] && !all[i + 1].startsWith("--") ? all[i + 1] : "1"]);
    return acc;
  }, []),
);
const configName = args.config ?? "am";
const level = args.level ?? "medium";
const games = Number(args.games ?? 5);
const seed0 = Number(args.seed ?? 1);
const players = Number(args.players ?? 2);
const every = Number(args.every ?? 1);
const tune = {};
for (const kv of (args.tune ?? "").split(",").filter(Boolean)) {
  const [k, v] = kv.split("=");
  tune[k] = Number(v);
}

const distBase = join(resolve(args.dist ?? join(REPO, "dist")), "com", "jcloisterzone");
const mod = (rel) => pathToFileURL(join(distBase, rel)).href;
const { setDomParserFactory } = await import(mod("XmlUtils.js"));
setDomParserFactory(() => new DOMParser());
const { MessageParser } = await import(mod("io/MessageParser.js"));
const { createSetupFromMessage } = await import(mod("engine/EngineSetup.js"));
const { GameStatePhaseReducer } = await import(mod("game/GameStatePhaseReducer.js"));
const { GameStateBuilder } = await import(mod("game/state/GameStateBuilder.js"));
const { GameOverPhase } = await import(mod("game/phase/GameOverPhase.js"));
const { TileFromSupplyPhase } = await import(mod("game/phase/TileFromSupplyPhase.js"));
const { createAiPlayer } = await import(mod("ai/AiLevel.js"));
const { AiPlayer } = await import(mod("ai/AiPlayer.js"));
const { AiTuning } = await import(mod("ai/capability/AiTuning.js"));
const { Player } = await import(mod("Player.js"));
const { PlaceTileMessage } = await import(mod("io/message/PlaceTileMessage.js"));
const { TilePlacementAction } = await import(mod("action/TilePlacementAction.js"));
const { Location } = await import(mod("board/Location.js"));
const { City } = await import(mod("feature/City.js"));
const { Road } = await import(mod("feature/Road.js"));
const ABBEY = "AM/A";

/** The open cities and roads that run into the hole at `pos`, by who leads them: the tester
 *  (alone or tied), an opponent, nobody; and how many of them are still open after the turn. */
function around(state, pos, seat, after) {
  const out = { cityOwn: 0, cityOpp: 0, cityNone: 0, roadOwn: 0, roadOpp: 0, roadNone: 0, blockedOwn: 0, blockedOpp: 0 };
  const seen = new Set();
  for (const loc of [Location.N, Location.E, Location.S, Location.W]) {
    const npos = pos.add(loc);
    if (state.getPlacedTile(npos) == null) continue;
    const f = state.getFeaturePartOf(npos, loc.rev());
    if (f === null || seen.has(f) || !(f instanceof City || f instanceof Road) || !f.isOpen(state)) continue;
    seen.add(f);
    const owners = f.getOwners(state).toArray().map((p) => p.getIndex());
    const who = owners.length === 0 ? "None" : owners.includes(seat) ? "Own" : "Opp";
    out[(f instanceof City ? "city" : "road") + who]++;
    if (who !== "None") {
      const later = after.getFeaturePartOf(npos, loc.rev());
      if (later !== null && later.isOpen(after)) out["blocked" + who]++;
    }
  }
  return out;
}

// the tester's abbey is not offered while `forbid` holds its seat (only the during-game chance;
// the end-game abbey round is left as it is)
const forbid = new Set();
const original = AiPlayer.prototype.getPossibleActions;
AiPlayer.prototype.getPossibleActions = function (state) {
  const all = original.call(this, state);
  const active = state.getActivePlayer();
  if (active === null || !forbid.has(active.getIndex()) || !(state.getPhase() instanceof TileFromSupplyPhase)) return all;
  return all.filter((m) => !(m instanceof PlaceTileMessage && m.getTileId() === ABBEY));
};
Object.assign(AiTuning.tune, tune);

const cfg = CONFIGS[configName];
const definitions = cfg.xmls.map((x) => readFileSync(join(XMLS_DIR, x), "utf8"));
const margin = (state, seat) => {
  const s = state.getPlayers().getScore().toArray();
  let best = -Infinity;
  for (let i = 0; i < s.length; i++) if (i !== seat) best = Math.max(best, s[i]);
  return s[seat] - best;
};
const scores = (state) => state.getPlayers().getScore().toArray();

function abbeyChance(state, seat) {
  if (!(state.getPhase() instanceof TileFromSupplyPhase)) return null;
  const active = state.getActivePlayer();
  if (active === null || active.getIndex() !== seat) return null;
  for (const a of state.getPlayerActions().getActions()) {
    if (a instanceof TilePlacementAction && a.getTile().getId() === ABBEY) return a;
  }
  return null;
}

/** One move by whoever is to play; the reducer random is set as in ai-match. */
function step(state, ais, reducer, seed) {
  const idx = state.getActivePlayer().getIndex();
  const msg = ais[idx].apply(state);
  reducer.getRandomGenerator().setRandom(seeded(seed * 7919 + state.getTilePack().size())());
  return [reducer.apply(state, msg), msg];
}

function playToEnd(state, ais, reducer, seed) {
  let moves = 0;
  while (!(state.getPhase() instanceof GameOverPhase)) {
    [state] = step(state, ais, reducer, seed);
    if (++moves > 5000) throw new Error("game did not end, seed " + seed);
  }
  return state;
}

/** The tester's turn played on after `msg` (the abbey placement), until another player is to
 *  move or the game is over. */
function finishTurn(state, ais, reducer, seed, seat) {
  let moves = 0;
  while (!(state.getPhase() instanceof GameOverPhase)) {
    const active = state.getActivePlayer();
    if (active === null || active.getIndex() !== seat) break;
    [state] = step(state, ais, reducer, seed);
    if (++moves > 200) break;
  }
  return state;
}

for (let g = 0; g < games; g++) {
  const seed = seed0 + g;
  for (let seat = 0; seat < players; seat++) {
    const initialRandom = seeded(seed)();
    const setupMsg = new MessageParser().parseSetup({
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
    const tilesTotal = state.getTilePack().totalSize();
    let chance = 0;
    let moves = 0;
    while (!(state.getPhase() instanceof GameOverPhase)) {
      const action = abbeyChance(state, seat);
      if (action !== null) {
        chance++;
        if ((chance - 1) % every === 0) {
          // what the AI would do here, with the abbey allowed
          forbid.clear();
          const wants = ais[seat].apply(state);
          const fresh = createAiPlayer(level, reducer, new Player(seat));
          ais[seat] = fresh; // the planned chain of the probe is dropped
          const aiWants = wants instanceof PlaceTileMessage && wants.getTileId() === ABBEY;
          // the hole that gains the most this turn
          const before = margin(state, seat);
          const scoreBefore = scores(state);
          const seen = new Set();
          let best = null;
          for (const opt of action.getOptions()) {
            const key = opt.getPosition().toString();
            if (seen.has(key)) continue;
            seen.add(key);
            const msg = new PlaceTileMessage(ABBEY, opt.getRotation(), opt.getPosition());
            reducer.getRandomGenerator().setRandom(seeded(seed * 7919 + state.getTilePack().size())());
            const branch = [];
            for (let i = 0; i < players; i++) branch.push(createAiPlayer(level, reducer, new Player(i)));
            let s = reducer.apply(state, msg);
            s = finishTurn(s, branch, reducer, seed, seat);
            const gain = margin(s, seat) - before;
            if (best === null || gain > best.gain) best = { gain, s, key, branch, pos: opt.getPosition() };
          }
          const after = scores(best.s);
          const own = after[seat] - scoreBefore[seat];
          let others = 0;
          for (let i = 0; i < players; i++) if (i !== seat) others += after[i] - scoreBefore[i];
          const end = playToEnd(best.s, best.branch, reducer, seed);
          console.log(
            JSON.stringify({
              config: configName, players, seed, seat, kind: "place", chance,
              tilesLeft: state.getTilePack().size(), tilesTotal, holes: seen.size,
              gainNow: best.gain, ownNow: own, othersNow: others, aiWants, ...around(state, best.pos, seat, best.s),
              margin: margin(end, seat), final: scores(end),
            }),
          );
        }
      }
      forbid.clear();
      forbid.add(seat);
      [state] = step(state, ais, reducer, seed);
      if (++moves > 5000) throw new Error("game did not end, seed " + seed);
    }
    forbid.clear();
    console.log(
      JSON.stringify({ config: configName, players, seed, seat, kind: "keep", chances: chance, tilesTotal,
        margin: margin(state, seat), final: scores(state) }),
    );
  }
}
