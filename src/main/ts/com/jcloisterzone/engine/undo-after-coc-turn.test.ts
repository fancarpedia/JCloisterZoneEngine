// A turn may end without a random: the Count of Carcassonne's quarter follower and PASS after the
// COMMIT. The next player has just placed their tile — they may undo it (and place it elsewhere):
// a new turn starts the "who moved since the last random" check over (Engine.recordMove).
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

describe("undo after a turn ended by the Count of Carcassonne's PASS", () => {
  it("the next player may undo their tile", () => {
    const jcz = JSON.parse(readFileSync(join(REPO, "engine-tests", "count", "count-turn-ended-by-pass-next-player-may-undo.jcz"), "utf8"));
    const xml = resolveXmlPaths(jcz.setup.sets, join(REPO, "xmls"), jcz.setup.elements);
    const engine = new Engine((f) => readFileSync(f, "utf8"));
    let last: { undo?: { allowed: boolean; depth: number }; phase?: string } | null = null;
    for (const line of buildWireLines(jcz, xml) as string[]) {
      const r = engine.processInput(line);
      if (r && r.startsWith("{")) last = JSON.parse(r);
    }
    expect(last?.phase).toBe("ActionPhase");
    expect(last?.undo).toEqual({ allowed: true, depth: 1 });
  });
});
