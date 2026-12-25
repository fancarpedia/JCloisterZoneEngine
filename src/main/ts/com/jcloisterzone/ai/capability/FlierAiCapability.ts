import { FlyingMachine } from "../../feature/FlyingMachine.js";
import { DeployMeepleMessage } from "../../io/message/DeployMeepleMessage.js";
import type { AiCapability } from "./AiCapabilities.js";

/**
 * The Flying Machines (element `flier`): a follower flies one to three tiles in the direction of
 * the machine, by the die.
 *
 * level 1 - no rating of its own: the flight is a die roll, the search ends its plan there and goes
 *           on from where the follower really landed.
 * level 2 - the flight is judged by the average of its three rolls, each with the best that the turn
 *           can still do where the follower lands. Before, the search rolled once: a lucky flight
 *           looked better than it was, and the follower still to place did not count.
 *           Medium judgement against level 1: 58.2 % of 391 games.
 * Easy plays level 1, Medium and Hard play level 2.
 */
export const FlierAiCapability: AiCapability = {
  id: "flier",
  elements: ["flier"],
  levels: {
    1: {},
    2: {
      averageRolls: (_state, msg) =>
        msg instanceof DeployMeepleMessage && msg.getPointer()?.getFeature() === FlyingMachine ? 3 : 0,
    },
  },
  players: { easy: 1, medium: 2, hard: 2 },
};
