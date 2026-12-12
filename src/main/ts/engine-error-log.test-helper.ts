// Vitest setup (vitest.config.ts setupFiles): an engine "#error ..." log line (e.g. "#error GAME_SETUP
// failed") fails the test that caused it. The engine only logs such a line for the host, next to
// its ERROR reply, so a test could otherwise pass while the engine broke: the line was printed in
// the output but the run still said everything passed.
//
// A test that expects the error mocks console.error itself for that call
// (vi.spyOn(console, "error").mockImplementation(...)), so nothing reaches this check.
import { afterEach, beforeEach } from "vitest";

let logged: string[] = [];
const original = console.error.bind(console);

console.error = (...args: unknown[]): void => {
  const first = String(args[0] ?? "");
  if (first.startsWith("#error")) logged.push(first.split("\n")[0]);
  original(...args);
};

beforeEach(() => {
  logged = [];
});

afterEach(() => {
  if (logged.length === 0) return;
  const lines = logged;
  logged = [];
  throw new Error("The engine logged an unexpected error:\n" + lines.join("\n"));
});
