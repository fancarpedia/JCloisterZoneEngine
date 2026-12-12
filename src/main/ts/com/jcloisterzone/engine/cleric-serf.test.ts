// Cleric and Serf (fan expansion) — wikicarpedia.com/car/Cleric_and_Serf_(Fan_Expansion).
//
// The fixtures in engine-tests/cleric-and-serf/ check the points (jcz.test.ts); this replays some
// of them to check what the points can't show: who holds the Cleric / Serf and how many cloister
// tokens each player has (the supply is 14).
import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { DOMParser } from "@xmldom/xmldom";
import { describe, it, expect } from "vitest";
import { setDomParserFactory, type XmlDOMParser } from "../XmlUtils.js";
import { Engine } from "./Engine.js";

setDomParserFactory(() => new DOMParser() as unknown as XmlDOMParser);

const REPO = process.cwd();
const DIR = join(REPO, "engine-tests", "cleric-and-serf");

type Jcz = {
  setup: { sets: Record<string, number>; elements: Record<string, unknown>; rules?: Record<string, unknown> } & Record<string, unknown>;
  players: unknown[];
  initialRandom: number;
  replay: Array<{ type: string; payload: unknown }>;
  gameAnnotations: { drawOrder: string[]; endTurn?: number };
};
type Tokens = Record<string, { count: number }>;

/** The XML of a set id ("basic:1" → basic.xml, "cult/6" → cult.xml, "cleric-and-serf" → cleric-and-serf.xml). */
function setXml(id: string): string {
  const base = id.split(":")[0].split("/")[0];
  const underscored = resolve(join(REPO, "xmls", base.replace(/-/g, "_") + ".xml"));
  return existsSync(underscored) ? underscored : resolve(join(REPO, "xmls", base + ".xml"));
}

/** Each player's tokens at the end of the fixture's replay. */
function finalTokens(fixture: string): Tokens[] {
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
  ) as { players: Array<{ tokens: Tokens }> };
  for (const r of jcz.replay) {
    state = JSON.parse(engine.processInput(JSON.stringify({ type: r.type, payload: r.payload }))!) as typeof state;
  }
  return state.players.map((p) => p.tokens);
}

const count = (t: Tokens, name: string): number => t[name]?.count ?? 0;

describe("Cleric and Serf", () => {
  it("gives no cloister token once the 14 are taken (15 completions)", () => {
    const tokens = finalTokens("cloister-token-supply-empty");
    expect(tokens.reduce((sum, t) => sum + count(t, "CLOISTER_TOKEN"), 0)).toBe(14);
  });

  it("keeps the Cleric with its holder on a tie, gives it on more cloisters", () => {
    expect(finalTokens("cleric-tie-keeps").map((t) => count(t, "CLERIC"))).toEqual([1, 0]);
    expect(finalTokens("cleric-overtake").map((t) => count(t, "CLERIC"))).toEqual([0, 1]);
    expect(finalTokens("cleric-final-cloister-not-counted").map((t) => count(t, "CLERIC"))).toEqual([1, 0]);
  });

  it("gives a cloister token to the player who completes a cloister without scoring it", () => {
    expect(finalTokens("cleric-first-cloister").map((t) => count(t, "CLOISTER_TOKEN"))).toEqual([0, 1]);
    expect(finalTokens("cloister-token-self-no").map((t) => count(t, "CLOISTER_TOKEN"))).toEqual([0]);
    expect(finalTokens("cloister-token-unoccupied").map((t) => count(t, "CLOISTER_TOKEN"))).toEqual([0, 1]);
  });

  it("does not count a shrine, counts a Darmstadt church", () => {
    const shrine = finalTokens("cleric-shrine-excluded");
    expect(shrine.map((t) => count(t, "CLERIC") + count(t, "CLOISTER_TOKEN"))).toEqual([0, 0]);
    const church = finalTokens("cleric-darmstadt");
    expect(church.map((t) => count(t, "CLERIC"))).toEqual([1, 0]);
    expect(church.map((t) => count(t, "CLOISTER_TOKEN"))).toEqual([0, 1]);
  });

  it("moves the Serf only on a strictly better barn or farm", () => {
    expect(finalTokens("serf-barn-more").map((t) => count(t, "SERF"))).toEqual([0, 1]);
    expect(finalTokens("serf-barn-tie-keeps").map((t) => count(t, "SERF"))).toEqual([1, 0]);
    expect(finalTokens("serf-barn-later-join").map((t) => count(t, "SERF"))).toEqual([0, 1]);
    expect(finalTokens("serf-nobarn-larger-farm").map((t) => count(t, "SERF"))).toEqual([0, 1]);
    expect(finalTokens("serf-nobarn-tie-keeps").map((t) => count(t, "SERF"))).toEqual([0, 1]);
  });

  it("shows on the Cleric how many cloisters its holder scored, with their tiles", () => {
    const cleric = finalTokens("cleric-first-cloister").find((t) => count(t, "CLERIC") === 1)!.CLERIC as unknown as {
      size: number;
      positions: [number, number][];
    };
    expect(cleric.size).toBeGreaterThan(0);
    expect(cleric.positions).toHaveLength(cleric.size);
  });

  it("shows on the barn-variant Serf how many farmers its barn removed, with that barn", () => {
    // Bob's barn removed 2 farmers (Alice's earlier barn only 1)
    const serf = finalTokens("serf-barn-more")[1].SERF as unknown as {
      size: number;
      barn: { feature: string };
      meeples: { type: string }[];
    };
    expect(serf.size).toBe(2);
    expect(serf.barn.feature).toBe("Field");
    expect(serf.meeples).toHaveLength(2);
  });

  it("counts a farm's size only as it is established (finish prompt 2026-12-12)", () => {
    const size = (fixture: string, player: number): number =>
      (finalTokens(fixture)[player].SERF as unknown as { size: number }).size;
    // an empty field supplying 2 completed cities is no farm: Alice keeps it, size 0
    expect(finalTokens("serf-nobarn-field-not-farm").map((t) => count(t, "SERF"))).toEqual([1, 0]);
    expect(size("serf-nobarn-field-not-farm", 0)).toBe(0);
    // farms growing to 3 cities later change nothing: still the 1 city of Alice's farm
    expect(finalTokens("serf-nobarn-grow-later").map((t) => count(t, "SERF"))).toEqual([1, 0]);
    expect(size("serf-nobarn-grow-later", 0)).toBe(1);
    // the holder's own larger farm: she keeps it, the size to beat moves to 2
    expect(finalTokens("serf-nobarn-own-larger").map((t) => count(t, "SERF"))).toEqual([1, 0]);
    expect(size("serf-nobarn-own-larger", 0)).toBe(2);
  });

  it("shows on the farmers-variant Serf the farm it is held for, like the King's city", () => {
    // Bob's farm established beside the city he closed: 1 completed city then
    const serf = finalTokens("serf-nobarn-larger-farm")[1].SERF as unknown as {
      size: number;
      fp: { position: [number, number] };
      involved: { position: [number, number]; feature: string }[];
      places: [number, number, string][];
    };
    expect(serf.size).toBe(1);
    expect(serf.fp.position).toEqual([0, -1]);
    expect(serf.involved.map((c) => c.feature)).toEqual(["City"]);
    // the farm as it was established: on Bob's tile only
    expect(serf.places.map((p) => [p[0], p[1]])).toEqual([[0, -1]]);
  });
});
