// Writes bundle/ai-capabilities.json: what the AI of this engine plays - the manifest of its
// AiCapabilities (src/main/ts/com/jcloisterzone/ai/capability/), exactly as the bundle reports it
// with `--ai-capabilities`. It is released beside bundle/jcz-engine.js; the FanCloisterZone client
// reads it to know which setups can have AI players and at which levels.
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
  const parsed = JSON.parse(manifest);
  writeFileSync("bundle/ai-capabilities.json", manifest);
  console.log(`written bundle/ai-capabilities.json  (${parsed.capabilities.length} capabilities, ${parsed.elements.length} elements)`);
} finally {
  rmSync(dir, { recursive: true, force: true });
}
