import type { AiCapability } from "./AiCapabilities.js";
import type { AiContext } from "./AiContext.js";
import { AiTuning } from "./AiTuning.js";
import { countOpenLoss, countSupplyValue } from "./CoreAiCapability.js";
import { countFarmerCost } from "./FarmersAiCapability.js";

/**
 * The Courier (element `courier`): a neutral figure that walks to a follower placed in its row or
 * column and scores every occupied road, city and monastery on the tiles around it for that
 * follower's owner.
 *
 * level 1 - no rating of its own: the points it brings are on the track when the search looks.
 * level 2 - (round 28) followers are worth more than elsewhere: every one placed in line with the
 *           courier scores again (66 points a game). So the supply counts `courierSupply` more,
 *           a farmer, who does not come back, costs `courierFarmer` more, and too many open
 *           features cost `courierOpen` more. Medium judgement against level 1, 400 games each:
 *           supply and farmers 68.9 % and 64.5 % on two seed sets, the open features on top
 *           70.0 % (directly against the version without them 53.1 %). More of it was no better:
 *           supply +2 / farmers +3.5 67.6 %, supply +4 / farmers +2.5 64.8 %.
 * Tried and dropped (round 28): not leaving the courier in line with a good free place for the
 *           opponent's next follower: 45.6 % at half the points it could bring, 40.4 % at all.
 * Easy plays level 1, Medium and Hard play level 2.
 */

AiTuning.define({
  courierSupply: 2.0, // level 2: added to the weight `supply` of the core
  courierFarmer: 1.5, // level 2: added to the weight `fieldPenalty` of the farmers
  courierOpen: 1.0, // level 2: added to the weight `risk` of the core
});

function rateCourier(ctx: AiContext): number {
  let r = 0.0;
  for (const player of ctx.state.getPlayers().getPlayers()) {
    const supply = countSupplyValue(ctx, player, AiTuning.tune.courierSupply!);
    const farmers = countFarmerCost(ctx, player, AiTuning.tune.courierFarmer!);
    const open = countOpenLoss(ctx, player, AiTuning.tune.courierOpen!);
    r += ctx.ptsforPlayer(player, supply - farmers + open);
  }
  return r;
}

export const CourierAiCapability: AiCapability = {
  id: "courier",
  elements: ["courier"],
  levels: { 1: {}, 2: { terms: [{ order: 130, name: "courier", rate: rateCourier }] } },
  players: { easy: 1, medium: 2, hard: 2 },
};
