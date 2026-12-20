import { CompletableFeature } from "../../feature/CompletableFeature.js";
import { Builder } from "../../figure/Builder.js";
import type { AiCapability, AiCapabilityLevel } from "./AiCapabilities.js";
import type { AiContext } from "./AiContext.js";
import { AiTuning } from "./AiTuning.js";

/**
 * The builder (element `builder`).
 *
 * level 1 - no rating of its own: the builder is placed only by accident.
 * level 2 - standing on an open own feature is worth something: it promises double turns while
 *           the feature grows.
 * Tried and dropped (round 12): level 2 for Easy too (50.2 % of 400 against level 1), and a
 *           level 3 "early and safe" (the builder worth more early, on a feature held alone with
 *           good odds): Medium 49.5 % of 400 against level 2.
 * Easy plays level 1, Medium and Hard play level 2.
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

const level1: AiCapabilityLevel = {};

const level2: AiCapabilityLevel = {
  terms: [{ order: 80, name: "builder", rate: rateBuilders }],
};

export const BuilderAiCapability: AiCapability = {
  id: "builder",
  elements: ["builder"],
  levels: { 1: level1, 2: level2 },
  players: { easy: 1, medium: 2, hard: 2 },
};
