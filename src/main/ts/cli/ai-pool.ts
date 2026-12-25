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
const DONE = 0; // tries finished
const COUNT = 1; // length of the list of tries given out (a new list for every round)
const SIZE = 2; // number of tries in the main thread's plan: 0 until it has one
const ENDED = 3; // 1: the search is over
const SIGNAL = 4; // goes up with every new list and at the end: what waiting helpers watch
const CONTROL_WORDS = 5;

const FREE = 0;
const TAKEN = 1;
const OK = 2;
const FAILED = 3;

interface Shared {
  control: Int32Array;
  /** the tries given out, the most urgent first. A helper may read it while it is rewritten: a try
   *  is taken once whatever it reads (see status), at worst one that is no longer needed */
  order: Int32Array;
  /** per try: who took it (helper number, -1 the main thread) and how far it is */
  owner: Int32Array;
  status: Int32Array;
  /** per try: value, random after */
  results: Float64Array;
  /** per helper: length of its signature, then the numbers */
  signatures: Float64Array;
}

function createShared(helpers: number): { buffers: SharedArrayBuffer[]; shared: Shared } {
  const buffers = [
    new SharedArrayBuffer(4 * CONTROL_WORDS),
    new SharedArrayBuffer(4 * MAX_TASKS),
    new SharedArrayBuffer(4 * MAX_TASKS),
    new SharedArrayBuffer(8 * 2 * MAX_TASKS),
    new SharedArrayBuffer(8 * (MAX_SIGNATURE + 1) * Math.max(1, helpers)),
    new SharedArrayBuffer(4 * MAX_TASKS),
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
    order: new Int32Array(buffers[5]!),
  };
}

/** Works out the first try given out that nobody has taken yet; `who` is written beside the
 *  result. false: there is none. */
function workOne(shared: Shared, who: number, run: (task: number) => TaskResult): boolean {
  const count = Atomics.load(shared.control, COUNT);
  for (let i = 0; i < count; i++) {
    const task = Atomics.load(shared.order, i);
    if (Atomics.compareExchange(shared.status, task, FREE, TAKEN) !== FREE) continue;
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
    return true;
  }
  return false;
}

/** Tells the waiting helpers that there is a new list, or that the search is over. */
function signal(shared: Shared): void {
  Atomics.add(shared.control, SIGNAL, 1);
  Atomics.notify(shared.control, SIGNAL);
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

  run(plan: SearchPlan, tasks: number[], later: number[]): TaskResult[] {
    const shared = this.shared;
    const local = (): TaskResult[] => tasks.map((task) => plan.run(task));
    if (shared === null || plan.count > MAX_TASKS || plan.signature.length > MAX_SIGNATURE) return local();

    // the helpers may start: they wait for tries
    [...tasks, ...later].forEach((task, i) => Atomics.store(shared.order, i, task));
    Atomics.store(shared.control, SIZE, plan.count);
    Atomics.store(shared.control, COUNT, tasks.length + later.length);
    signal(shared);
    const own = this.verify ? local() : null;
    for (;;) {
      const done = Atomics.load(shared.control, DONE);
      if (tasks.every((task) => Atomics.load(shared.status, task) >= OK)) break;
      // a try nobody has taken yet (perhaps one for later), or wait for those the helpers took
      if (own === null && workOne(shared, -1, plan.run)) continue;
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
      for (const [i, task] of tasks.entries()) {
        const owner = shared.owner[task]!;
        if (Atomics.load(shared.status, task) !== OK || !helperAgrees(owner)) continue;
        const value = shared.results[2 * task]!;
        const random = shared.results[2 * task + 1]!;
        if (value !== own[i]!.value || random !== own[i]!.random) {
          this.log(`AI helper ${owner} differs in try ${task} of ${plan.count}: ${value} / ${random} for ${own[i]!.value} / ${own[i]!.random}`);
        }
      }
      return own;
    }
    const results: TaskResult[] = [];
    for (const task of tasks) {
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
    // helpers still waiting for tries are let go
    Atomics.store(shared.control, ENDED, 1);
    signal(shared);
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
    // the main thread gives the tries out once it has its own plan, round by round
    for (;;) {
      const seen = Atomics.load(shared.control, SIGNAL);
      if (Atomics.load(shared.control, ENDED) === 1) return;
      if (Atomics.load(shared.control, COUNT) > 0) {
        if (Atomics.load(shared.control, SIZE) !== plan.count) return;
        if (workOne(shared, message.helper, plan.run)) continue;
      }
      Atomics.wait(shared.control, SIGNAL, seen, 1000);
    }
  });
}

/** True in a helper thread started by {@link AiPool}. */
export function isAiHelperThread(): boolean {
  return parentPort !== null && (workerData as { jczAiHelper?: boolean } | null)?.jczAiHelper === true;
}
