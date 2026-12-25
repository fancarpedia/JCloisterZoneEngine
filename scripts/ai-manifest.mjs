// Writes bundle/ai-capabilities.json: what the AI of this engine plays - the AI players and the
// elements and rules they can play, from the manifest of its AiCapabilities
// (src/main/ts/com/jcloisterzone/ai/capability/). It is released beside bundle/jcz-engine.js; the
// FanCloisterZone client reads it to know which setups can have AI players.
// The client only asks for easy, medium or hard. Which level of each capability that means is the
// engine's own business and stays out of the file (`jcz-engine --ai-capabilities` prints it all).
//
// Runs as the last step of `npm run build:bundle`.
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

// the bundle is CommonJS: run a copy outside this package ("type": "module")
const dir = mkdtempSync(join(tmpdir(), "jcz-ai-manifest-"));
try {
  copyFileSync("bundle/jcz-engine.js", join(dir, "jcz-engine.js"));
  const manifest = execFileSync(process.execPath, [join(dir, "jcz-engine.js"), "--ai-capabilities"], { encoding: "utf8" });
  const { engine, levels, elements, rules } = JSON.parse(manifest);
  writeFileSync("bundle/ai-capabilities.json", JSON.stringify({ engine, levels, elements, rules }, null, 2) + "\n");
  console.log(`written bundle/ai-capabilities.json  (${elements.length} elements, ${rules.length} rules)`);
} finally {
  rmSync(dir, { recursive: true, force: true });
}
