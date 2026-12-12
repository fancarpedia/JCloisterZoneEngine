// Cliffs and Waterfalls river flow through the whole engine: the `waterfall` element adds
// RiverFlowCapability, which reads flow / end from the tile XML and limits the placements offered.
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DOMParser } from "@xmldom/xmldom";
import { describe, it, expect, vi } from "vitest";
import { setDomParserFactory, type XmlDOMParser } from "../../XmlUtils.js";
import { Engine } from "../../engine/Engine.js";

setDomParserFactory(() => new DOMParser() as unknown as XmlDOMParser);

// a spring, a fork with three branches and a waterfall flowing towards E in its own orientation
const xml = (counts: Record<string, number>) => `<?xml version="1.0" encoding="utf-8"?>
<defs>
  <tiles>
    <tile id="FT/spring">
      <field>NL NR EL ER SL SR WL WR</field>
      <river end="spring">E</river>
    </tile>
    <tile id="FT/fork">
      <field>WR NL</field>
      <field>NR EL</field>
      <field>ER SL SR WL</field>
      <river end="fork">W</river>
      <river end="fork">N</river>
      <river end="fork">E</river>
    </tile>
    <tile id="FT/dfork">
      <field>WR NL</field>
      <field>NR EL ER SL</field>
      <field>SR WL</field>
      <river flow="S">N</river>
      <river flow="S">W</river>
      <river flow="S">S</river>
    </tile>
    <tile id="FT/badfork">
      <field>WR NL</field>
      <field>NR EL ER SL</field>
      <field>SR WL</field>
      <river flow="W">N</river>
      <river flow="S">W</river>
      <river flow="S">S</river>
    </tile>
    <tile id="FT/waterfall">
      <field>WR NL NR EL</field>
      <field>WL SL SR ER</field>
      <river flow="E">W E</river>
    </tile>
  </tiles>
  <sets>
    <tile-set id="flowtest">
${Object.entries(counts).map(([t, n]) => `      <ref count="${n}" tile="${t}" />`).join("\n")}
    </tile-set>
  </sets>
</defs>`;

type State = {
  action: { items: Array<{ type: string; tileId?: string; options?: Array<{ position: [number, number]; rotations: unknown[] }> }> };
};
type Start = { tile: string; x: number; y: number; rotation: number };

/** The rotations offered for the drawn waterfall at (x, y), after the start tiles are laid. */
function rotationsAt(counts: Record<string, number>, start: Start[], elements: Record<string, unknown>, x: number, y: number): string[] {
  const dir = mkdtempSync(join(tmpdir(), "river-flow-"));
  const file = join(dir, "flowtest.xml");
  writeFileSync(file, xml(counts));
  const engine = new Engine((p) => readFileSync(p, "utf8"));
  engine.processInput("%load " + file);
  const reply = JSON.parse(
    engine.processInput(
      JSON.stringify({
        type: "GAME_SETUP",
        payload: {
          sets: { flowtest: 1 },
          elements: { "small-follower": 7, ...elements },
          rules: {},
          start,
          players: 2,
          initialRandom: 0.3,
          gameAnnotations: null,
        },
      }),
    )!,
  ) as State & { type?: string; payload?: { message?: string } };
  // a setup the engine refuses (e.g. a tile with an invalid flow) is answered with an ERROR
  // (Engine reports a failed GAME_SETUP instead of throwing) — raise it as the test's error
  if (reply.type === "ERROR") throw new Error(reply.payload?.message ?? "GAME_SETUP failed");
  const s = reply as State;
  const tp = s.action.items.find((i) => i.type === "TilePlacement")!;
  expect(tp.tileId).toBe("FT/waterfall");
  const opt = tp.options!.find((o) => o.position[0] === x && o.position[1] === y);
  return (opt?.rotations ?? []).map(String).sort();
}

describe("river flow in the engine", () => {
  const springOnly = { "FT/spring": 1, "FT/waterfall": 1 };
  const springStart: Start[] = [{ tile: "FT/spring", x: 0, y: 0, rotation: 0 }];

  it("offers the waterfall east of the spring only flowing away from it", () => {
    // R0 flows E (away from the spring); R180 would flow W, back into the spring
    expect(rotationsAt(springOnly, springStart, { waterfall: true }, 1, 0)).toEqual(["0"]);
  });

  it("without the waterfall element both directions are offered (the free river rules)", () => {
    expect(rotationsAt(springOnly, springStart, {}, 1, 0)).toEqual(["0", "180"]);
  });

  it("end=\"fork\": a junction whose other branches flow in needs this one flowing out", () => {
    // fork at (0,0) with branches W, N, E; springs flow into N (spring at (0,-1) turned to S) and
    // E (spring at (1,0) turned to W). The waterfall on the W branch must flow out (W), not in.
    const start: Start[] = [
      { tile: "FT/fork", x: 0, y: 0, rotation: 0 },
      { tile: "FT/spring", x: 0, y: -1, rotation: 90 },
      { tile: "FT/spring", x: 1, y: 0, rotation: 180 },
    ];
    const counts = { "FT/fork": 1, "FT/spring": 2, "FT/waterfall": 1 };
    expect(rotationsAt(counts, start, { waterfall: true }, -1, 0)).toEqual(["180"]);
    expect(rotationsAt(counts, start, {}, -1, 0)).toEqual(["0", "180"]);
  });

  it("a directed fork (flow on every branch): a waterfall below it must flow on south", () => {
    // FT/dfork: N and W flow in, S out. The waterfall (flow E in its own orientation) south of it:
    // R90 turns it N-S flowing S (on, away from the fork); R270 would flow N, into the fork's outflow
    const start: Start[] = [{ tile: "FT/dfork", x: 0, y: 0, rotation: 0 }];
    const counts = { "FT/dfork": 1, "FT/waterfall": 1 };
    expect(rotationsAt(counts, start, { waterfall: true }, 0, 1)).toEqual(["90"]);
  });

  it("rejects a directed fork whose in-branch does not point at an out-branch", () => {
    // FT/badfork: N says the water leaves at W, but W is an in-branch
    const start: Start[] = [{ tile: "FT/badfork", x: 0, y: 0, rotation: 0 }];
    const counts = { "FT/badfork": 1, "FT/waterfall": 1 };
    // the engine also logs the failed setup for the host ("#error GAME_SETUP failed"): expected
    // here, so it is caught (and checked) instead of printed
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      expect(() => rotationsAt(counts, start, { waterfall: true }, 0, 1)).toThrow(/must name a branch the water leaves through/);
      expect(log).toHaveBeenCalledWith(expect.stringContaining("#error GAME_SETUP failed"));
    } finally {
      log.mockRestore();
    }
  });
});
