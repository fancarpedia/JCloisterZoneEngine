import { MeteoriteCapability } from "../../game/capability/MeteoriteCapability.js";
import { TilePlacementConfirmMessage } from "../../io/message/TilePlacementConfirmMessage.js";
import type { AiCapability } from "./AiCapabilities.js";

/**
 * Meteorites (element `meteorite`, rule `meteorite-impact`): a crater tile rolls a die and knocks
 * every figure off the tiles in the blast.
 *
 * level 1 - no rating of its own: the blast is a die roll, the search ends its plan there and goes on
 *           from what really happened.
 * level 2 - the blast is judged by the average of the six rolls, each with the best that the turn can
 *           still do after it. Medium judgement against level 1: 57.1 % of 382 games.
 * Easy plays level 1, Medium and Hard play level 2.
 */
export const MeteoriteAiCapability: AiCapability = {
  id: "meteorite",
  elements: ["meteorite"],
  rules: ["meteorite-impact"],
  levels: {
    1: {},
    2: {
      averageRolls: (state, msg) =>
        msg instanceof TilePlacementConfirmMessage &&
        state.getLastPlaced()?.getTile().hasModifier(MeteoriteCapability.CRATER)
          ? 6
          : 0,
    },
  },
  players: { easy: 1, medium: 2, hard: 2 },
};
