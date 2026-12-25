import { RoyalPrivilegesCapability } from "../../game/capability/RoyalPrivilegesCapability.js";
import { TilePlacementConfirmMessage } from "../../io/message/TilePlacementConfirmMessage.js";
import type { AiCapability } from "./AiCapabilities.js";

/**
 * Royal Privileges (element `royal-privileges`, rule `royal-privileges-redeal`): privilege tokens
 * taken from the scoring board and laid face down next to the tiles.
 *
 * level 1 - no rating of its own: where a token goes is a move of the search, rated by the points it
 *           pays at once.
 * level 2 - a tile laid on a face-down token is judged by the average of six draws of the token, each
 *           with the best that the turn can still do after it. Medium judgement against level 1:
 *           53.2 % of 372 games (+3.6 points a game).
 * Easy, Medium and Hard play level 1: in full play level 2 won no more (round 37, 51.0 % of 100 games).
 */
export const RoyalPrivilegesAiCapability: AiCapability = {
  id: "royal-privileges",
  elements: ["royal-privileges"],
  rules: ["royal-privileges-redeal"],
  levels: {
    1: {},
    2: {
      averageRolls: (state, msg) =>
        msg instanceof TilePlacementConfirmMessage && RoyalPrivilegesCapability.getPending(state) !== null ? 6 : 0,
    },
  },
  players: { easy: 1, medium: 1, hard: 1 },
};
