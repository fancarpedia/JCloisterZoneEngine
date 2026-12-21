// A tile placed from the supply (here a gold mine won at the bazaar) goes through the phases after
// a placement like a drawn tile: the gold mine gets its gold, and the player chooses where the
// second piece goes (TileFromSupplyPhase.afterPlacement). It went straight to the action phase.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { DOMParser } from "@xmldom/xmldom";
import { describe, it, expect } from "vitest";
import { setDomParserFactory, type XmlDOMParser } from "../../XmlUtils.js";
import { Engine } from "../../engine/Engine.js";
// @ts-ignore — the plain-JS wire builder shared with the capture scripts
import { buildWireLines, resolveXmlPaths } from "../../../../../../../scripts/jcz-wire.mjs";

setDomParserFactory(() => new DOMParser() as unknown as XmlDOMParser);

const REPO = process.cwd();

describe("a tile placed from the supply", () => {
  it("a gold mine won at the bazaar gets its gold", () => {
    const jcz = JSON.parse(readFileSync(join(REPO, "engine-tests", "goldmines", "goldmine-won-at-bazaar-gets-gold.jcz"), "utf8"));
    const xml = resolveXmlPaths(jcz.setup.sets, join(REPO, "xmls"), jcz.setup.elements);
    const engine = new Engine((f) => readFileSync(f, "utf8"));
    let last: { phase?: string; action?: { items?: { type: string }[] }; tokens?: { GOLD?: unknown } } | null = null;
    for (const line of buildWireLines(jcz, xml) as string[]) {
      const r = engine.processInput(line);
      if (r && r.startsWith("{")) last = JSON.parse(r);
    }
    expect(last?.phase).toBe("GoldPiecePhase");
    expect(last?.action?.items?.map((i) => i.type)).toEqual(["GoldPiece"]);
    expect(last?.tokens?.GOLD).toEqual([{ position: [2, 3], count: 1 }]);
  });
});
