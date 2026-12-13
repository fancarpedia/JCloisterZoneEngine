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
type State = { players: Player[]; history: Array<{ events?: Array<Record<string, unknown>> }> };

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
});
