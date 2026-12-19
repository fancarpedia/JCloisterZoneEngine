import { CompletableFeature } from "../../feature/CompletableFeature.js";
import { Builder } from "../../figure/Builder.js";
import type { AiCapability, AiCapabilityLevel } from "./AiCapabilities.js";
import type { AiContext } from "./AiContext.js";
import { AiTuning } from "./AiTuning.js";

/**
 * The builder (element `builder`).
 *
 * easy   - no rating of its own: the builder is placed only by accident.
 * medium - standing on an open own feature is worth something: it promises double turns while
 *          the feature grows.
 * combo  - not defined: falls down to medium.
 */

function rateBuilders(ctx: AiContext): number {
  if (AiTuning.off.has("builder")) return 0.0;
  const time = ctx.timeFactor(8);
  if (time <= 0) return 0.0;
  let r = 0.0;
  for (const t of ctx.state.getDeployedMeeples()) {
    if (!(t._1 instanceof Builder)) continue;
    const feature = ctx.state.getFeaturePartOf(t._2.getPosition(), t._2.getLocation()!);
    if (!(feature instanceof CompletableFeature)) continue;
    const openEdges = (feature as CompletableFeature<never>).getOpenEdges().size();
    if (openEdges === 0) continue;
    const prob = ctx.probabilities.get(feature);
    // a feature nobody can extend any more keeps the builder for nothing
    const alive = prob !== undefined && prob < 0.0001 ? 0.2 : 1.0;
    // kept small on purpose: a bigger value made the AI leave its features open just to keep
    // the builder standing (measured: 30 points a game worse)
    const value = 0.5 + 0.25 * Math.min(openEdges, 3);
    r += ctx.ptsforPlayer(t._1.getPlayer(), time * alive * value);
  }
  return r;
}

const easy: AiCapabilityLevel = {};

const medium: AiCapabilityLevel = {
  terms: [{ order: 80, name: "builder", rate: rateBuilders }],
};

export const BuilderAiCapability: AiCapability = {
  id: "builder",
  elements: ["builder"],
  levels: { easy, medium },
};
