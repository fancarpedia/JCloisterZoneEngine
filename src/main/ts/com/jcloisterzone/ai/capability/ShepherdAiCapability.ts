import type { ClassToken } from "../../../../lang/Class.js";
import { Shepherd } from "../../figure/Shepherd.js";
import type { Capability } from "../../game/Capability.js";
import { SheepCapability } from "../../game/capability/SheepCapability.js";
import type { SheepCapabilityModel } from "../../game/capability/SheepCapabilityModel.js";
import type { FlockAction } from "../../action/FlockAction.js";
import { SheepToken } from "../../game/capability/SheepToken.js";
import type { GameState } from "../../game/state/GameState.js";
import type { AiCapability, AiLevel } from "./AiCapabilities.js";
import type { AiContext } from "./AiContext.js";
import { AiTuning } from "./AiTuning.js";

/**
 * The shepherd of Hills & Sheep (element `shepherd`).
 *
 * A shepherd on a field draws a sheep token; whenever its field grows, its owner either draws
 * another token (the wolf loses the whole flock) or scores the flock, 1 point a sheep. A flock
 * still out at the end of the game scores nothing.
 *
 * The search cannot know the token that will be drawn (it sees a draw, not the draw), so the
 * choice is made by what a flock on the board is worth:
 *
 * level 1 - one rating: a flock on the board is worth a good half of its sheep (the wolf may
 *           come, the field may not grow again), and less and less over the last turns. So the
 *           AI lets a small flock grow and brings a bigger one home, and a shepherd does not
 *           take the place of a follower that earns more. Measured: a flock rated near its full
 *           sheep was left out too long and lost (37 % against scoring every flock at once);
 *           these weights gave 56 %.
 * level 2 - the choice between one more sheep and bringing the flock home is made by the bag,
 *           not by the search (which sees the token it would draw, and so knows more than a
 *           player may): the flock grows while the sheep it can expect to gain outweigh the
 *           sheep the wolf would take, and
 *           it is brought home over the last turns ({@link flockChoice}). The rating is that of
 *           level 1.
 *           Measured against level 2 deciding by the search (60 games each): growing up to the
 *           bag's break-even size 50.8 % and +2.2 points - as strong, without seeing the token;
 *           up to a quarter of it 41.7 %, half 46.7 %, twice 40.8 %.
 * Easy, Medium and Hard play level 1 (round 24). Measured again with the fixed match tool
 * (before round 23 a weight set for one side was played by both, so the 60-game numbers above
 * were the AI against itself): level 2 against level 1, Medium judgement, Hills & Sheep, 400
 * games each: 38.9 %; with the flock home at half the break-even size 46.6 %, a quarter 47.2 %,
 * twice 32.0 % (150). Letting the search choose wins.
 */

const SHEEP_CLS = SheepCapability as unknown as ClassToken<Capability<SheepCapabilityModel>>;

AiTuning.define({
  flockKeep: 0.6, // the share of its sheep a flock on the board is worth (the wolf, the end of the game)
  flockGrowth: 0.2, // what it can still expect to gain, early in the game
  flockTurns: 6, // over this many last turns the flock loses its worth: bring it home
});

AiTuning.define({
  flockMargin: 1.0, // level 2: the share of the bag's break-even flock size up to which it grows
});

/**
 * Medium: grow the flock (true) or score it (false), by what is left in the bag.
 * One more draw gains the average sheep token with the odds of no wolf, and loses the whole
 * flock with the odds of the wolf: it pays while the flock is smaller than
 * (1 - wolf) * average / wolf. null: the level does not decide (level 1, or the experiment switch).
 */
export function flockChoice(state: GameState, action: FlockAction, level: number): boolean | null {
  if (level < 2 || AiTuning.off.has("shepherd-medium")) return null;
  const capability = state.getCapabilities().get(SheepCapability);
  if (capability === null) return null;
  const bag = capability.getBagConent(state);
  if (bag.size() === 0) return false;
  let wolves = 0;
  let sheepInBag = 0;
  for (const token of bag) {
    if (token === SheepToken.WOLF) wolves += 1;
    else sheepInBag += token.sheepCount();
  }
  const flock = state
    .getCapabilityModel<SheepCapabilityModel>(SHEEP_CLS)
    .getPlacedTokens()
    .get(action.getShepherdPointer().asFeaturePointer())
    .getOrNull();
  let sheep = 0;
  if (flock !== null) for (const token of flock) sheep += token.sheepCount();
  // the last turns: a flock still out at the end scores nothing
  const turnsLeft = Math.ceil(state.getTilePack()!.totalSize() / state.getPlayers().length());
  if (turnsLeft <= AiTuning.tune.flockTurns! / 2) return false;
  if (wolves === 0) return true;
  if (wolves === bag.size()) return false;
  const wolf = wolves / bag.size();
  const average = sheepInBag / (bag.size() - wolves);
  const breakEven = ((1 - wolf) * average) / wolf;
  return sheep < AiTuning.tune.flockMargin! * breakEven;
}

function rateFlocks(ctx: AiContext): number {
  // EXPERIMENT ONLY: without it a flock is worth nothing: the shepherd stays home
  if (AiTuning.off.has("shepherd")) return 0.0;
  const model = ctx.state.getCapabilityModel<SheepCapabilityModel>(SHEEP_CLS);
  if (model === null) return 0.0;
  const tokens = model.getPlacedTokens();
  if (tokens.isEmpty()) return 0.0;
  const keep = AiTuning.tune.flockKeep! * ctx.timeFactor(AiTuning.tune.flockTurns!);
  const growth = AiTuning.tune.flockGrowth! * ctx.timeFactor(10);
  let r = 0.0;
  for (const t of ctx.state.getDeployedMeeples()) {
    if (!(t._1 instanceof Shepherd)) continue;
    const flock = tokens.get(t._2).getOrNull();
    if (flock === null) continue;
    let sheep = 0;
    for (const token of flock) sheep += token.sheepCount();
    r += ctx.ptsforPlayer(t._1.getPlayer(), keep * sheep + growth);
  }
  return r;
}

export const ShepherdAiCapability: AiCapability = {
  id: "shepherd",
  elements: ["shepherd"],
  levels: {
    1: { terms: [{ order: 180, name: "shepherd", rate: rateFlocks }] },
    // the same rating; what level 2 adds is the flock's choice (flockChoice, asked by AiPlayer)
    2: { terms: [{ order: 180, name: "shepherd", rate: rateFlocks }] },
  },
  players: { easy: 1, medium: 1, hard: 1 },
};
