#!/usr/bin/env node
// Node host for the TypeScript jCloisterZone engine — a drop-in for `Engine.jar`.
//
// This file is COMPILED by `npm run build` into `dist/cli/jcz-engine.js`; run that.
// It lives outside `com/jcloisterzone/` so the engine core stays Node-free/portable.
//
// Speaks the same line protocol FanCloisterZone expects:
//   * stdin: `%`-directives (%load/%bulk/%compat/%state), GAME_SETUP json, then
//     one message json per line.
//   * stdout: one full-state JSON object per `\n` (suppressed in `%bulk on`).
//   * stderr: diagnostics are prefixed with `#` (the client ignores those lines).
//
// Modes (mirrors the jar):
//   jcz-engine --version          → print version and exit
//   jcz-engine --ai-capabilities  → print what the AI plays (the AiCapabilities manifest, JSON)
//                                   and exit; its elements and rules are released beside the
//                                   bundle as ai-capabilities.json
//   jcz-engine                    → stdin/stdout pipe (default; what `spawn` uses)
//   jcz-engine -p <port>          → TCP socket server (matches SocketEngine)
//
// The look-ahead of the Medium and the Hard AI is shared with helper threads (ai-pool.ts), in
// pipe mode: one fewer than the machine has cores, at most 6.
//   --ai-threads N   that many helper threads (0: none); also the environment's JCZ_AI_THREADS
//   JCZ_AI_VERIFY=1  (testing) the main thread works every try out too and logs a helper's
//                    try that differs
//
// Debugging the protocol:
//   --log <file>   append every command-in (`>>`) and response-out (`<<`) to a file
//   -v|--verbose   also echo them to stderr (`#`-prefixed, so the client ignores them)

import { createInterface } from "node:readline";
import { readFileSync, createWriteStream } from "node:fs";
import { createServer, type Socket } from "node:net";
import { cpus } from "node:os";
import { resolve } from "node:path";
import { DOMParser } from "@xmldom/xmldom";
import { setDomParserFactory, type XmlDOMParser } from "../com/jcloisterzone/XmlUtils.js";
import { Engine } from "../com/jcloisterzone/engine/Engine.js";
import { AiCapabilities } from "../com/jcloisterzone/ai/capability/index.js";
import { ENGINE_VERSION } from "../version.js";
import { AiPool, isAiHelperThread, runAiHelper } from "./ai-pool.js";

const VERSION = "jcloisterzone-engine-ts " + ENGINE_VERSION;

if (process.argv.includes("--version")) {
  process.stdout.write(VERSION + "\n");
  process.exit(0);
}

if (process.argv.includes("--ai-capabilities")) {
  process.stdout.write(JSON.stringify({ engine: ENGINE_VERSION, ...AiCapabilities.manifest() }, null, 2) + "\n");
  process.exit(0);
}

// xmldom satisfies the minimal W3C-DOM interface the core codes against
setDomParserFactory(() => new DOMParser() as unknown as XmlDOMParser);

const newEngine = (): Engine => new Engine((p: string) => readFileSync(p, "utf8"));

if (isAiHelperThread()) {
  // a helper thread of the AI's look-ahead: the same script, started by AiPool
  runAiHelper(newEngine);
} else {
  main();
}

function main(): void {
// --- protocol logging ---------------------------------------------------------
const argVal = (flag: string): string | null => {
  const i = process.argv.indexOf(flag);
  return i >= 0 ? process.argv[i + 1] ?? null : null;
};
const logFile = argVal("--log");
const verbose = process.argv.includes("-v") || process.argv.includes("--verbose");
const logStream = logFile ? createWriteStream(logFile, { flags: "a" }) : null;

/** dir: ">>" = client→engine command, "<<" = engine→client response. */
function logLine(dir: string, line: string): void {
  if (logStream) logStream.write(`${dir} ${line}\n`);
  if (verbose) {
    const shown =
      dir === "<<" && line.length > 300 ? `${line.slice(0, 300)}…(${line.length} bytes)` : line;
    process.stderr.write(`#${dir} ${shown}\n`);
  }
}

// --- helper threads for the AI's look-ahead -------------------------------------
// this script itself is what a helper thread runs (as the bundle: one file)
const self = resolve(process.argv[1] ?? "");
const askedThreads = argVal("--ai-threads") ?? process.env.JCZ_AI_THREADS ?? null;
const aiThreads =
  askedThreads !== null && /^\d+$/.test(askedThreads)
    ? parseInt(askedThreads, 10)
    : Math.max(0, Math.min(cpus().length - 1, 6));

/** Drive one Engine from a line-reader, writing responses via `write`. With `helpers` the
 *  engine gets helper threads for the AI's look-ahead. */
function driveLines(
  write: (s: string) => void,
  onError: (s: string) => void,
  helpers = false,
): (line: string) => void {
  const engine = newEngine();
  if (helpers && aiThreads > 0) {
    engine.setHelpers(new AiPool(self, aiThreads, (text) => onError("#" + text), process.env.JCZ_AI_VERIFY === "1"));
  }
  return (line: string) => {
    logLine(">>", line);
    try {
      const out = engine.processInput(line);
      if (out !== null) {
        logLine("<<", out);
        write(out + "\n");
      }
    } catch (e) {
      // `#`-prefixed → client treats as ignorable diagnostic
      onError("#error " + (e instanceof Error && e.stack ? e.stack : String(e)));
      // ...and the client still gets its one reply line: it waits for one to every message it
      // sends (not in bulk mode), and without it the game stood still for ever
      const reply = engine.failureReply(e);
      if (reply !== null) {
        logLine("<<", reply);
        write(reply + "\n");
      }
    }
  };
}

const portArgIdx = process.argv.findIndex((a) => a === "-p" || a === "--port");
if (portArgIdx >= 0 && process.argv[portArgIdx + 1]) {
  // --- socket mode (matches SocketEngine) ---
  const port = parseInt(process.argv[portArgIdx + 1] as string, 10);
  const server = createServer((socket: Socket) => {
    socket.setEncoding("utf8");
    // A client disconnect/reset emits 'error' (e.g. ECONNRESET). Without a handler Node
    // re-throws it as an uncaught exception and the whole server process dies — so one
    // dropped connection would take the engine down. Swallow it as a diagnostic.
    socket.on("error", (err: Error) => process.stderr.write(`#socket error: ${err.message}\n`));
    const handle = driveLines(
      (s) => socket.write(s, "utf8"),
      (s) => process.stderr.write(s + "\n"),
    );
    let buf = "";
    socket.on("data", (chunk: Buffer | string) => {
      buf += chunk;
      let nl: number;
      while ((nl = buf.indexOf("\n")) >= 0) {
        const line = buf.slice(0, nl);
        buf = buf.slice(nl + 1);
        handle(line.replace(/\r$/, ""));
      }
    });
  });
  server.on("error", (err: Error) => process.stderr.write(`#server error: ${err.message}\n`));
  // a stray throw anywhere in message handling must not kill the long-lived server
  process.on("uncaughtException", (err) =>
    process.stderr.write(`#uncaught: ${err && err.stack ? err.stack : String(err)}\n`),
  );
  server.listen(port, () =>
    process.stdout.write(`#listening on port ${port}${logFile ? ` (logging to ${logFile})` : ""}\n`),
  );
} else {
  // --- stdin/stdout pipe mode (default; what `spawn(java, ['-jar', ...])` uses) ---
  const rl = createInterface({ input: process.stdin, terminal: false });
  const handle = driveLines(
    (s) => process.stdout.write(s, "utf8"),
    (s) => process.stderr.write(s + "\n"),
    true,
  );
  rl.on("line", (line: string) => handle(line.replace(/\r$/, "")));
  rl.on("close", () => process.exit(0));
}
}
