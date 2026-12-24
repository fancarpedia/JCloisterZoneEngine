// Helper threads for the look-ahead of the Medium and the Hard AI (Node worker threads).
//
// The main thread's Engine hands every line that changes the game to `feed`. When an AI search
// starts (`begin`), each helper thread is sent the lines it has not seen yet and the request; it
// brings its own Engine (a copy of the game, Engine.setReplica) up to date and sets the same
// search up. The tries of the search are then taken one by one, by the main thread and by the
// helpers alike, from a counter in shared memory, and their results are written there. The main
// thread blocks until all are done (Atomics.wait) - the AI request stays one synchronous call.
//
// What comes back is used only from a helper whose plan has the same signature as the main
// thread's (the same chains with the same scores); anything else - a helper that failed, was
// too late or disagrees - is worked out on the main thread. So the helpers can only make the
// search faster, never different.
import { Worker, parentPort, workerData } from "node:worker_threads";
import type { Engine, EngineHelpers } from "../com/jcloisterzone/engine/Engine.js";
import type { SearchPlan, SearchRequest, TaskResult } from "../com/jcloisterzone/ai/player/ParallelSearch.js";

/** The young generation of a helper thread, in MB (`JCZ_AI_YOUNG_MB`). The search makes short-lived
 *  objects by the million: with V8's default a quarter of the time went to garbage collection.
 *  256 MB: the same moves 18-20 % faster (round 24, Medium in the base game, 3 runs). */
const AI_YOUNG_MB = /^\d+$/.test(process.env.JCZ_AI_YOUNG_MB ?? "") ? parseInt(process.env.JCZ_AI_YOUNG_MB!, 10) : 256;

/** Most tries of one search, and most numbers of a plan's signature. */
const MAX_TASKS = 512;
const MAX_SIGNATURE = 64;
/** A helper that shows no progress for this long is given up (its tries are worked out here). */
const STALL_MS = 120_000;

// the shared control words
const NEXT = 0; // next try to take
const DONE = 1; // tries finished
const COUNT = 2; // number of tries: -1 until the main thread has its plan, 0 = nothing to do

const PENDING = 0;
const OK = 1;
const FAILED = 2;

interface Shared {
  control: Int32Array;
  /** per try: who took it (helper number, -1 the main thread) and how it ended */
  owner: Int32Array;
  status: Int32Array;
  /** per try: value, random after */
  results: Float64Array;
  /** per helper: length of its signature, then the numbers */
  signatures: Float64Array;
}

function createShared(helpers: number): { buffers: SharedArrayBuffer[]; shared: Shared } {
  const buffers = [
    new SharedArrayBuffer(4 * 4),
    new SharedArrayBuffer(4 * MAX_TASKS),
    new SharedArrayBuffer(4 * MAX_TASKS),
    new SharedArrayBuffer(8 * 2 * MAX_TASKS),
    new SharedArrayBuffer(8 * (MAX_SIGNATURE + 1) * Math.max(1, helpers)),
  ];
  return { buffers, shared: viewShared(buffers) };
}

function viewShared(buffers: SharedArrayBuffer[]): Shared {
  return {
    control: new Int32Array(buffers[0]!),
    owner: new Int32Array(buffers[1]!),
    status: new Int32Array(buffers[2]!),
    results: new Float64Array(buffers[3]!),
    signatures: new Float64Array(buffers[4]!),
  };
}

/** Takes tries until none is left; `who` is written beside each result. */
function work(shared: Shared, count: number, who: number, run: (task: number) => TaskResult): void {
  for (;;) {
    const task = Atomics.add(shared.control, NEXT, 1);
    if (task >= count) return;
    shared.owner[task] = who;
    try {
      const result = run(task);
      shared.results[2 * task] = result.value;
      shared.results[2 * task + 1] = result.random;
      Atomics.store(shared.status, task, OK);
    } catch {
      Atomics.store(shared.status, task, FAILED);
    }
    Atomics.add(shared.control, DONE, 1);
    Atomics.notify(shared.control, DONE);
  }
}

interface SearchMessage {
  lines: string[];
  request: SearchRequest;
  buffers: SharedArrayBuffer[];
  helper: number;
}

/** The pool on the main thread. */
export class AiPool implements EngineHelpers {
  private readonly lines: string[] = [];
  private workers: Array<{ worker: Worker; sent: number }> | null = null;
  private shared: Shared | null = null;
  private broken = false;

  /** `entry`: the script a helper thread runs (the CLI itself: it sees `workerData.jczAiHelper`
   *  and calls {@link runAiHelper}). `threads`: number of helper threads. */
  constructor(
    private readonly entry: string,
    private readonly threads: number,
    private readonly log: (text: string) => void = () => {},
    /** For testing the helpers: every try is worked out here as without helpers, and by the
     *  helpers as well; a try a helper got another result for is logged. */
    private readonly verify = false,
  ) {}

  feed(line: string): void {
    if (!this.broken && this.threads > 0) this.lines.push(line);
  }

  begin(request: SearchRequest): void {
    this.shared = null;
    if (this.broken || this.threads <= 0) return;
    try {
      if (this.workers === null) {
        this.workers = [];
        for (let i = 0; i < this.threads; i++) {
          const worker = new Worker(this.entry, {
            workerData: { jczAiHelper: true },
            resourceLimits: { maxYoungGenerationSizeMb: AI_YOUNG_MB },
          });
          worker.on("error", (e) => this.giveUp("helper thread failed: " + (e instanceof Error ? e.message : String(e))));
          // the helpers never keep the process alive
          worker.unref();
          this.workers.push({ worker, sent: 0 });
        }
      }
      const { buffers, shared } = createShared(this.workers.length);
      shared.control[COUNT] = -1;
      this.workers.forEach((w, helper) => {
        const message: SearchMessage = { lines: this.lines.slice(w.sent), request, buffers, helper };
        w.sent = this.lines.length;
        w.worker.postMessage(message);
      });
      // every helper has them now
      this.lines.length = 0;
      for (const w of this.workers) w.sent = 0;
      this.shared = shared;
    } catch (e) {
      this.giveUp("helper threads could not be started: " + (e instanceof Error ? e.message : String(e)));
    }
  }

  run(plan: SearchPlan): TaskResult[] {
    const shared = this.shared;
    const local = (): TaskResult[] => {
      const results: TaskResult[] = [];
      for (let task = 0; task < plan.count; task++) results.push(plan.run(task));
      return results;
    };
    if (shared === null || plan.count > MAX_TASKS || plan.signature.length > MAX_SIGNATURE) return local();

    // the helpers may start: they wait for the count
    Atomics.store(shared.control, COUNT, plan.count);
    Atomics.notify(shared.control, COUNT);
    const own = this.verify ? local() : null;
    if (own === null) work(shared, plan.count, -1, plan.run);
    // wait for the tries the helpers took
    for (;;) {
      const done = Atomics.load(shared.control, DONE);
      if (done >= plan.count) break;
      if (Atomics.wait(shared.control, DONE, done, STALL_MS) === "timed-out") {
        this.giveUp("a helper thread did not answer");
        break;
      }
    }
    const agrees = new Map<number, boolean>();
    const helperAgrees = (helper: number): boolean => {
      let ok = agrees.get(helper);
      if (ok === undefined) {
        const at = helper * (MAX_SIGNATURE + 1);
        ok = shared.signatures[at] === plan.signature.length;
        for (let i = 0; ok && i < plan.signature.length; i++) ok = shared.signatures[at + 1 + i] === plan.signature[i];
        if (!ok) {
          const theirs = Array.from(shared.signatures.subarray(at + 1, at + 1 + Math.min(shared.signatures[at]!, MAX_SIGNATURE)));
          this.giveUp("a helper thread set another search up: " + JSON.stringify(theirs) + " for " + JSON.stringify(plan.signature));
        }
        agrees.set(helper, ok);
      }
      return ok;
    };
    if (own !== null) {
      for (let task = 0; task < plan.count; task++) {
        const owner = shared.owner[task]!;
        if (Atomics.load(shared.status, task) !== OK || !helperAgrees(owner)) continue;
        const value = shared.results[2 * task]!;
        const random = shared.results[2 * task + 1]!;
        if (value !== own[task]!.value || random !== own[task]!.random) {
          this.log(`AI helper ${owner} differs in try ${task} of ${plan.count}: ${value} / ${random} for ${own[task]!.value} / ${own[task]!.random}`);
        }
      }
      return own;
    }
    const results: TaskResult[] = [];
    for (let task = 0; task < plan.count; task++) {
      const status = Atomics.load(shared.status, task);
      const owner = shared.owner[task]!;
      if (status === OK && (owner < 0 || helperAgrees(owner))) {
        results.push({ value: shared.results[2 * task]!, random: shared.results[2 * task + 1]! });
      } else {
        // not there, failed, or from a helper that disagrees: worked out here
        results.push(plan.run(task));
      }
    }
    return results;
  }

  end(): void {
    const shared = this.shared;
    this.shared = null;
    if (shared === null) return;
    // helpers still waiting for the count: nothing to do
    if (Atomics.compareExchange(shared.control, COUNT, -1, 0) === -1) Atomics.notify(shared.control, COUNT);
  }

  /** From now on the search runs on the main thread alone. */
  private giveUp(reason: string): void {
    if (this.broken) return;
    this.broken = true;
    this.lines.length = 0;
    this.log("AI helper threads switched off: " + reason);
    if (this.workers !== null) for (const w of this.workers) void w.worker.terminate();
  }
}

/** The body of a helper thread. `createEngine` makes an Engine as the main thread's is made. */
export function runAiHelper(createEngine: () => Engine): void {
  const engine = createEngine();
  engine.setReplica();
  parentPort!.on("message", (message: SearchMessage) => {
    for (const line of message.lines) {
      try {
        engine.processInput(line);
      } catch {
        // the main engine refused this line too
      }
    }
    const shared = viewShared(message.buffers);
    let plan: SearchPlan | null = null;
    try {
      plan = engine.planAiSearch(message.request);
    } catch {
      plan = null;
    }
    if (plan === null || plan.signature.length > MAX_SIGNATURE) return;
    const at = message.helper * (MAX_SIGNATURE + 1);
    for (let i = 0; i < plan.signature.length; i++) shared.signatures[at + 1 + i] = plan.signature[i]!;
    shared.signatures[at] = plan.signature.length;
    // the main thread says how many tries there are once it has its own plan
    while (Atomics.load(shared.control, COUNT) === -1) Atomics.wait(shared.control, COUNT, -1, 1000);
    const count = Atomics.load(shared.control, COUNT);
    if (count !== plan.count) return;
    work(shared, count, message.helper, plan.run);
  });
}

/** True in a helper thread started by {@link AiPool}. */
export function isAiHelperThread(): boolean {
  return parentPort !== null && (workerData as { jczAiHelper?: boolean } | null)?.jczAiHelper === true;
}
