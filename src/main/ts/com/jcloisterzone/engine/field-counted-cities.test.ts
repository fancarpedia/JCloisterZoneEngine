// A field scores its farmers 3 points per completed city it touches (+1 per castle). The points
// alone ("3 × 2 cities") don't show WHICH cities, so every field score names them: `cities` on the
// score entry, one pointer per counted completed city and per castle — the history lights them with
// the field, as it lights the cities a Kingdoms score counted (ptr.cities). Replays recorded games
// (fresh, not their goldens — those predate `cities`).
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { DOMParser } from "@xmldom/xmldom";
import { describe, it, expect } from "vitest";
import { setDomParserFactory, type XmlDOMParser } from "../XmlUtils.js";
import { Engine } from "./Engine.js";

setDomParserFactory(() => new DOMParser() as unknown as XmlDOMParser);

const REPO = process.cwd();
const XML = (name: string) => resolve(join(REPO, "xmls", name));

type Ptr = { position: [number, number]; location: string; feature: string };
type Item = { count: number; name: string; points: number };
type PointsEntry = { player: number; points: number; name: string; items: Item[]; ptr: unknown; cities?: Ptr[] };

type Jcz = {
  setup: Record<string, unknown> & { sets: Record<string, number>; elements: Record<string, unknown> };
  players: Array<{ slot: number }>;
  initialRandom: number;
  gameAnnotations?: { drawOrder?: string[]; endTurn?: number } | null;
  replay: Array<{ type: string; payload: unknown }>;
};

/** Replay a .jcz through a fresh engine; every "points" entry of its last state */
const pointEntries = (file: string, xmls: string[]): PointsEntry[] => {
  const jcz = JSON.parse(readFileSync(resolve(join(REPO, "engine-tests", file)), "utf8")) as Jcz;
  const engine = new Engine((p) => readFileSync(p, "utf8"));
  for (const p of xmls) engine.processInput("%load " + XML(p));
  const ann = jcz.gameAnnotations;
  const gameAnnotations = ann && (ann.drawOrder || ann.endTurn !== undefined)
    ? { tilePack: { className: "com.jcloisterzone.debug.ForcedDrawTilePack", params: { drawOrder: ann.drawOrder, drawLimit: ann.endTurn ?? null } } }
    : (ann ?? {});
  let last: string | null = engine.processInput(JSON.stringify({
    type: "GAME_SETUP",
    payload: {
      ...jcz.setup,
      players: jcz.players.length,
      playerSlots: jcz.players.map((p) => p.slot),
      initialRandom: jcz.initialRandom,
      gameAnnotations,
    },
  }));
  for (const r of jcz.replay) {
    const out = engine.processInput(JSON.stringify({ type: r.type, payload: r.payload }));
    if (out !== null) last = out;
  }
  const entries: PointsEntry[] = [];
  const walk = (v: unknown): void => {
    if (Array.isArray(v)) { v.forEach(walk); return; }
    if (v !== null && typeof v === "object") {
      const o = v as Record<string, unknown>;
      if (o.type === "points" && Array.isArray(o.points)) entries.push(...(o.points as PointsEntry[]));
      Object.values(o).forEach(walk);
    }
  };
  walk(JSON.parse(last!));
  return entries;
};

const count = (e: PointsEntry, name: string) => e.items.filter((i) => i.name === name).reduce((n, i) => n + i.count, 0);
const fieldScores = (entries: PointsEntry[]) => entries.filter((e) => e.name.startsWith("field"));

/** every field score names exactly the cities + castles its items counted, each a City / Castle */
const expectCitiesMatchItems = (entries: PointsEntry[]) => {
  for (const e of fieldScores(entries)) {
    const counted = count(e, "cities") + count(e, "castles");
    expect((e.cities ?? []).length, JSON.stringify(e)).toBe(counted);
    for (const c of e.cities ?? []) expect(["City", "Castle"]).toContain(c.feature);
    // each counted feature once
    const keys = (e.cities ?? []).map((c) => `${c.position}/${c.location}`);
    expect(new Set(keys).size).toBe(keys.length);
  }
};

describe("a field score names the cities it counted", () => {
  it("basic field scoring", () => {
    const entries = pointEntries("basic/field-scoring.jcz", ["basic.xml"]);
    const withCities = fieldScores(entries).filter((e) => count(e, "cities") > 0);
    expect(withCities.length).toBeGreaterThan(0);
    expectCitiesMatchItems(entries);
    for (const e of withCities) {
      expect(e.cities!.every((c) => c.feature === "City")).toBe(true);
    }
  });

  it("a castle the field touches is named too (Bridges, Castles & Bazaars)", () => {
    const entries = pointEntries("bridge-bazaar-and-castles/field-castle-scoring.jcz", ["basic.xml"]);
    const withCastles = fieldScores(entries).filter((e) => count(e, "castles") > 0);
    expect(withCastles.length).toBeGreaterThan(0);
    expectCitiesMatchItems(entries);
    for (const e of withCastles) {
      expect(e.cities!.some((c) => c.feature === "Castle"), JSON.stringify(e)).toBe(true);
    }
  });

  it("barn scoring and a field joined to a barn name them as well", () => {
    for (const file of ["abbey-and-mayor/barn-scoring.jcz", "abbey-and-mayor/barn-connected-scoring.jcz"]) {
      const entries = pointEntries(file, ["basic.xml", "abbey_and_mayor.xml"]);
      expect(fieldScores(entries).length, file).toBeGreaterThan(0);
      expectCitiesMatchItems(entries);
    }
  });

  it("other scores carry no `cities`", () => {
    const entries = pointEntries("basic/field-scoring.jcz", ["basic.xml"]);
    for (const e of entries.filter((e) => !e.name.startsWith("field"))) expect(e.cities).toBeUndefined();
  });
});
