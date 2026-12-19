/**
 * The weights of the AI ratings and the switches that turn single ratings off, in one place for
 * the measuring scripts (scripts/bench.mjs `--medium-off` / `--medium-set`, scripts/ai-match.mjs).
 * A capability names its weights with {@link AiTuning.define} and reads them from `tune`.
 * EXPERIMENT ONLY: play uses the defaults.
 */
export const AiTuning = {
  /** Ratings switched back to the level below (the names are those of the capability levels). */
  off: new Set<string>(),
  /** The weights by name. */
  tune: {} as Record<string, number>,
  /** Adds weights with their default values (a name already defined keeps its value). */
  define(defaults: Record<string, number>): void {
    for (const [name, value] of Object.entries(defaults)) {
      if (!(name in AiTuning.tune)) AiTuning.tune[name] = value;
    }
  },
};
