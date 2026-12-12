// The engine's ERROR replies share one shape: { type: "ERROR", payload: { code, message, params? } }.
// `code` is a stable id the client shows translated (errors.<code>, filled with `params`); the
// English `message` is the fallback for a locale without that text. The ROTATE_TILE errors are
// pinned in rotate-tile.test.ts, the refused UNDO case in royal-privileges-placement.test.ts.
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { DOMParser } from "@xmldom/xmldom";
import { describe, it, expect, vi } from "vitest";
import { setDomParserFactory, type XmlDOMParser } from "../XmlUtils.js";
import { Engine } from "./Engine.js";

setDomParserFactory(() => new DOMParser() as unknown as XmlDOMParser);

const REPO = process.cwd();
const BASIC_XML = readFileSync(resolve(join(REPO, "xmls", "basic.xml")), "utf8");
const SET = `<?xml version="1.0" encoding="utf-8"?>
<defs><sets><tile-set id="one"><ref count="3" tile="BA/L" /></tile-set></sets></defs>`;

describe("engine ERROR replies", () => {
  it("a failed GAME_SETUP: code game-setup, the reason in params", () => {
    // the engine also logs the failure for the host ("#error GAME_SETUP failed"): expected here,
    // so it is caught (and checked below) instead of printed
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const engine = new Engine(() => "");
    (engine as unknown as { tileDefinitions: string[] }).tileDefinitions = [BASIC_XML, SET];
    const res = JSON.parse(
      engine.processInput(
        JSON.stringify({
          type: "GAME_SETUP",
          payload: {
            initialRandom: 0.5,
            players: 1,
            // a forced draw order naming a tile the pack has not got
            gameAnnotations: { drawOrder: ["BA/no-such-tile"] },
            sets: { one: 1 },
            elements: { "small-follower": 7 },
            rules: {},
            start: [{ tile: "BA/L", x: 0, y: 0, rotation: 0 }],
          },
        }),
      )!,
    ) as { type: string; payload: { code: string; message: string; params: { error: string } } };
    expect(log).toHaveBeenCalledWith(expect.stringContaining("#error GAME_SETUP failed"));
    log.mockRestore();
    expect(res.type).toBe("ERROR");
    expect(res.payload.code).toBe("game-setup");
    expect(typeof res.payload.params.error).toBe("string");
    expect(res.payload.message).toBe("Game setup failed: " + res.payload.params.error);
  });
});
