// The spots where the drawn tile fits by its edges but a rule forbids it: the engine says why, for
// each rotation (StateGsonBuilder: action.items[].forbidden, GameState.getForbiddenTilePlacements),
// and the client draws a red cross there. Each rule is checked on a saved game where it forbids a
// placement; a spot where the tile may go never gets a cross.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { DOMParser } from "@xmldom/xmldom";
import { describe, it, expect } from "vitest";
import { setDomParserFactory, type XmlDOMParser } from "../XmlUtils.js";
import { Engine } from "./Engine.js";
// @ts-ignore — the plain-JS wire builder shared with the capture scripts
import { buildWireLines, resolveXmlPaths } from "../../../../../../scripts/jcz-wire.mjs";

setDomParserFactory(() => new DOMParser() as unknown as XmlDOMParser);

const REPO = process.cwd();
type Forbidden = { position: [number, number]; reasons: string[]; rotations: Record<string, string> };
type Item = { type: string; options?: Array<{ position: [number, number]; rotations: number[] }>; forbidden?: Forbidden[] };

/** every forbidden spot offered while replaying engine-tests/<fixture>.jcz */
function forbiddenSpots(fixture: string): Array<{ item: Item; spot: Forbidden }> {
  const jcz = JSON.parse(readFileSync(join(REPO, "engine-tests", fixture + ".jcz"), "utf8"));
  if (jcz.setup?.addons) delete jcz.setup.addons;
  const xml = resolveXmlPaths(jcz.setup.sets, join(REPO, "xmls"), jcz.setup.elements);
  const engine = new Engine((f) => readFileSync(f, "utf8"));
  const out: Array<{ item: Item; spot: Forbidden }> = [];
  for (const line of buildWireLines(jcz, xml) as string[]) {
    let r: string | null;
    try {
      r = engine.processInput(line);
    } catch {
      continue; // a move the fixture expects to be rejected
    }
    if (!r || !r.startsWith("{")) continue;
    const items: Item[] = JSON.parse(r).action?.items ?? [];
    for (const item of items) for (const spot of item.forbidden ?? []) out.push({ item, spot });
  }
  return out;
}

const CASES: Array<[string, string]> = [
  ["River", "river/river-II-curve-placement-2"],
  ["RiverFlow", "cliffs-and-waterfalls/lake-only-downstream-of-waterfall"],
  ["Shrine", "cult/challenged-monastery"],
  ["Families", "family-feud/family-feud-plain-tile-linking-families-forbidden"],
  ["KingdomPalace", "kingdoms/kingdoms-builder-second-turn-palace-ends-double-turn"],
  ["Donkey", "village-life/donkey-blocking-ferry-lake-placement"],
];

describe("forbidden tile placements, with the engine's reasons", () => {
  it.each(CASES)("%s", (reason, fixture) => {
    const spots = forbiddenSpots(fixture);
    expect(spots.some(({ spot }) => spot.reasons.includes(reason))).toBe(true);
    for (const { item, spot } of spots) {
      // never a cross where the tile may go
      const open = (item.options ?? []).some((o) => o.position[0] === spot.position[0] && o.position[1] === spot.position[1]);
      expect(open).toBe(false);
      // the reason of every rotation is one of the spot's reasons, and every reason has a rotation
      const perRotation = Object.values(spot.rotations);
      expect(perRotation.length).toBeGreaterThan(0);
      expect([...new Set(perRotation)].sort()).toEqual([...spot.reasons].sort());
    }
  });
});
