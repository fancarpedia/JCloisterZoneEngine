// La Porxada (fan expansion) — wikicarpedia.com/car/La_Porxada_(1st_edition).
//
// The fixtures in engine-tests/la-porxada/ check the points and the offered actions (jcz.test.ts);
// this replays some of them to check what those can't show: the tokens handed out, and that a
// follower removed after a refused swap never returns to its owner's supply.
import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { DOMParser } from "@xmldom/xmldom";
import { describe, it, expect } from "vitest";
import { setDomParserFactory, type XmlDOMParser } from "../XmlUtils.js";
import { Engine } from "./Engine.js";

setDomParserFactory(() => new DOMParser() as unknown as XmlDOMParser);

const REPO = process.cwd();
const DIR = join(REPO, "engine-tests", "la-porxada");

type Jcz = {
  setup: { sets: Record<string, number>; elements: Record<string, unknown> } & Record<string, unknown>;
  players: unknown[];
  initialRandom: number;
  replay: Array<{ type: string; payload: unknown }>;
  gameAnnotations: { drawOrder: string[]; endTurn?: number };
};
type Player = { tokens: Record<string, { count: number }>; meeples: Record<string, [number, string]> };
type State = {
  players: Player[];
  history: Array<{ finalScoring?: boolean; events?: Array<Record<string, unknown>> }>;
  neutralFigures?: { courier?: { placement: { position: number[] } } };
};

function setXml(id: string): string {
  const base = id.split(":")[0].split("/")[0];
  const underscored = resolve(join(REPO, "xmls", base.replace(/-/g, "_") + ".xml"));
  return existsSync(underscored) ? underscored : resolve(join(REPO, "xmls", base + ".xml"));
}

/** The client state at the end of the fixture's replay. */
function replay(fixture: string): State {
  const jcz = JSON.parse(readFileSync(join(DIR, fixture + ".jcz"), "utf8")) as Jcz;
  const engine = new Engine((p) => readFileSync(p, "utf8"));
  for (const id of Object.keys(jcz.setup.sets)) engine.processInput("%load " + setXml(id));
  let state = JSON.parse(
    engine.processInput(
      JSON.stringify({
        type: "GAME_SETUP",
        payload: {
          ...jcz.setup,
          players: jcz.players.length,
          initialRandom: jcz.initialRandom,
          gameAnnotations: {
            tilePack: {
              className: "com.jcloisterzone.debug.ForcedDrawTilePack",
              params: { drawOrder: jcz.gameAnnotations.drawOrder, drawLimit: jcz.gameAnnotations.endTurn ?? null },
            },
          },
        },
      }),
    )!,
  ) as State;
  for (const r of jcz.replay) {
    state = JSON.parse(engine.processInput(JSON.stringify({ type: r.type, payload: r.payload }))!) as State;
  }
  return state;
}

const tokens = (s: State): number[] => s.players.map((p) => p.tokens.LA_PORXADA?.count ?? 0);
const events = (s: State, type: string): Array<Record<string, unknown>> =>
  s.history.flatMap((h) => h.events ?? []).filter((e) => e.type === type);

describe("La Porxada", () => {
  it("gives a token to every player with a follower in the completed La Porxada city (BONUS)", () => {
    const s = replay("la-porxada-bonus-tokens");
    expect(tokens(s)).toEqual([1, 1]);
    const received = events(s, "token-received").filter((e) => e.token === "LA_PORXADA");
    expect(received.map((e) => e.player)).toEqual([0, 1]);
    // the city and every follower in it as they stood, for the history
    expect((received[0].meeples as unknown[]).length).toBe(3);
    expect(events(s, "la-porxada-option")).toEqual([{ type: "la-porxada-option", player: 0, option: "BONUS", position: [0, -1] }]);
  });

  it("gives no token when SWAP was chosen, even when the city completes", () => {
    expect(tokens(replay("la-porxada-swap-no-tokens"))).toEqual([0, 0]);
  });

  it("swaps the followers with two moves marked as the La Porxada swap", () => {
    const moves = events(replay("la-porxada-swap-accepted"), "meeple-deployed").filter(
      (e) => (e.cause as { name?: string } | undefined)?.name === "la-porxada-swap",
    );
    expect(moves.map((e) => e.player)).toEqual([0, 1]);
  });

  it("removes the refusing player's follower from the game: it never returns to the supply", () => {
    const s = replay("la-porxada-swap-refused-board");
    // Bob had 7 small followers and deployed 1 — removed for good, so 6 remain (none on the board)
    expect(s.players[1].meeples.SmallFollower[0]).toBe(6);
    expect(events(s, "la-porxada-refused")).toHaveLength(1);
    expect(events(s, "meeple-returned").filter((e) => e.source === "LA_PORXADA")).toHaveLength(1);
  });

  // the score names of the final scoring, in order, as [player, points, name]
  const finalScores = (s: State): Array<[number, number, string]> =>
    (s.history.find((h) => h.finalScoring)?.events ?? [])
      .filter((e) => e.type === "points")
      .flatMap((e) => (e.points as Array<{ player: number; points: number; name: string }>).map((p) => [p.player, p.points, p.name] as [number, number, string]));

  it("Watchtowers: a token holder's follower on the tower tile scores the watchtower first, then the city", () => {
    const scores = finalScores(replay("la-porxada-watchtower-meeples"));
    expect(scores.slice(0, 2)).toEqual([[0, 8, "watchtower.porxada"], [0, 2, "city.porxada"]]);
  });

  it("Watchtowers: without the majority the token holder still scores the watchtower", () => {
    const scores = finalScores(replay("la-porxada-watchtower-minority"));
    expect(scores[0]).toEqual([0, 8, "watchtower.porxada"]);
    expect(scores).toContainEqual([1, 5, "city.incomplete"]);
  });

  it("Watchtowers: no tower points for a player without a token, nor without La Porxada", () => {
    for (const f of ["la-porxada-watchtower-non-holder", "la-porxada-watchtower-no-porxada"]) {
      expect(finalScores(replay(f)).map((t) => t[2]).filter((n) => n.startsWith("watchtower"))).toEqual([]);
    }
  });

  it("Watchtowers: a castle knight goes home before the final scoring, so the watchtower does not count it", () => {
    const s = replay("la-porxada-watchtower-castle");
    // the castle rules: the knight returns before the final scoring, in a step of its own
    const step = s.history.slice(-2)[0] as { beforeFinalScoring?: boolean; events?: Record<string, unknown>[] };
    expect(step.beforeFinalScoring).toBe(true);
    const returned = (step.events ?? []).filter((e) => e.type === "meeple-returned");
    expect(returned.map((e) => (e.cause as { name?: string } | undefined)?.name)).toEqual(["castles-before-final-scoring"]);
    const tower = (s.history.find((h) => h.finalScoring)?.events ?? []).find(
      (e) => (e.points as Array<{ name: string }> | undefined)?.[0]?.name === "watchtower.porxada",
    );
    const counted = (tower!.points as Array<{ points: number; involvedMeeples: Array<{ position: number[] }> }>)[0];
    expect(counted.points).toBe(6);
    expect(counted.involvedMeeples.map((m) => m.position)).not.toContainEqual([3, -2]);
    // nothing scores the castle at the end any more
    expect(finalScores(s).map((t) => t[2])).not.toContain("castle");
  });

  it("Courier: a La Porxada swap never moves the Courier", () => {
    const s = replay("la-porxada-swap-courier");
    expect(s.neutralFigures?.courier?.placement.position).toEqual([1, 1]);
    expect(events(s, "points").flatMap((e) => (e.points as Array<{ name: string }>).map((p) => p.name))).not.toContain("courier");
  });
});
