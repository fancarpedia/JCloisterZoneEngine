import type { ClassToken } from "../../../../lang/Class.js";
import { GamblersLuckCapability } from "../../game/capability/GamblersLuckCapability.js";
import { Rule } from "../../game/Rule.js";
import type { GameState } from "../../game/state/GameState.js";
import type { AiCapability } from "./AiCapabilities.js";

/**
 * Gamblers' Luck (element `gamblersluck`, rule `gamblers-luck-mayor-table`).
 *
 * level 1 - no rating of its own: the engine's scoring of the city covers it.
 * level 2 - the die of a shield is rolled when the turn is confirmed, so the search rolled another
 *           one for every move it tried, and a lucky roll could decide between them. Now every
 *           move is judged by the same roll, the one closest to the average of the six.
 *           Medium judgement against level 1: 52.6 % and 57.1 % of 400 (+2.5 and +3.7 points a game).
 * Easy plays level 1, Medium and Hard play level 2.
 */

/** The random that rolls the die closest to the average: one pennant (the table without the
 *  Mayor: 1, 2, 3, 0, 0 and one X), none with the Mayor's table (1, 2, 0, 0 and two X). */
function averageDie(state: GameState): number | null {
  const capability = state
    .getCapabilities()
    .get(GamblersLuckCapability as unknown as ClassToken<GamblersLuckCapability>);
  if (capability === null || state.getLastPlaced() === null || !capability.hasPlacedTileGamblersLuckShields(state)) {
    return null;
  }
  const mayor = state.getElements().get("mayor").getOrNull() ?? null;
  const mayorTable = state.getRules().get(Rule.GAMBLERS_LUCK_MAYOR_TABLE).getOrElse(true) !== false;
  const die = mayor !== null && mayorTable ? 5 : 1;
  return (die - 0.5) / 6;
}

export const GamblersLuckAiCapability: AiCapability = {
  id: "gamblersluck",
  elements: ["gamblersluck"],
  rules: ["gamblers-luck-mayor-table"],
  levels: { 1: {}, 2: { turnEndRandom: averageDie } },
  players: { easy: 1, medium: 2, hard: 2 },
};
