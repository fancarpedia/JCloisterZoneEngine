/**
 * Sharing the look-ahead of the Medium and the Hard AI with other threads.
 *
 * The look-ahead tries each of its best chains with several next tiles. These tries do not
 * depend on each other: each starts by setting the random that draws its tile. A host that has
 * helper threads (the Node CLI: cli/ai-pool.ts) gives them out; every helper keeps its own copy
 * of the game and works the tries out with the same code, so the numbers - and the move played -
 * are those of the search on one thread.
 *
 * The engine core stays free of Node: this file only names what a host offers.
 */

/** What a helper needs to set the same search up on its copy of the game. */
export interface SearchRequest {
  /** The AI level of the searching player. */
  level: string;
  /** Its player index. */
  player: number;
  /** Where the reducer's random stands when the search starts. */
  random: number;
  /** AiTuning as it is set for this search. */
  tune: Record<string, number>;
  off: string[];
}

/** One try: its value and where the reducer's random stands after it. */
export interface TaskResult {
  value: number;
  random: number;
}

/** A search as a list of independent tries. */
export interface SearchPlan {
  /** Tells two plans of the same search apart from plans that differ (the scores of the chains). */
  signature: number[];
  /** Number of tries. */
  count: number;
  /** Works one try out. */
  run(task: number): TaskResult;
}

export interface ParallelSearch {
  /** A search starts from the engine's current state: the helpers set it up too. */
  begin(request: SearchRequest): void;
  /** Works out the tries `tasks` of the plan, the caller's thread among the helpers. Returns the
   *  results in the order of `tasks`, each either from a helper whose plan had the same signature
   *  or from `plan.run`. May be called again for the same plan with other tries (a search that
   *  gives up some of its chains on the way); `later`: the tries it may ask for next, in this
   *  order - for threads that would have nothing to do meanwhile. */
  run(plan: SearchPlan, tasks: number[], later: number[]): TaskResult[];
  /** The search ends (also when it needed no tries): helpers still waiting are let go. */
  end(): void;
}

/** The helpers of the search running now, or null (one thread). Set by the host around an AI
 *  request (Engine.computeAiMove); the measuring scripts play without. */
export const ParallelSearchHost: { current: ParallelSearch | null } = { current: null };
