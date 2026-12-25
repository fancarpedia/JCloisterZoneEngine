// A die rolled in the middle of a turn (the flight of a follower, the blast of a meteorite, the
// token under a tile): level 2 judges the move by the average roll (round 37). Medium and Hard
// play it for the flier and the meteorite; Easy goes by the one roll of its search.
import { describe, expect, it } from "vitest";
import { FlyingMachine } from "../../feature/FlyingMachine.js";
import { DeployMeepleMessage } from "../../io/message/DeployMeepleMessage.js";
import { TilePlacementConfirmMessage } from "../../io/message/TilePlacementConfirmMessage.js";
import type { GameState } from "../../game/state/GameState.js";
import { Player } from "../../Player.js";
import { EasyAiPlayer } from "../player/EasyAiPlayer.js";
import { playAiGame } from "./ai-game.test-helper.js";
import { AiCapabilities } from "./index.js";

describe("a move that rolls a die", () => {
  it.each([
    ["flier", 3, "flier", true],
    ["meteorite", 6, "meteorite", true],
    ["privileges", 6, "royal-privileges", false],
  ])("%s: judged by the average of %i rolls, and no other move is", { timeout: 60_000 }, async (config, rolls, id, played) => {
    const states: GameState[] = [];
    const seen = { lookahead: false, onState: (s: GameState) => void states.push(s) };
    await playAiGame(config, ["medium", "easy"], 3, seen);
    const level2 = AiCapabilities.all().find((c) => c.id === id)!.levels[2]!;
    const medium = AiCapabilities.assemble(states[0]!, "medium");
    const easy = AiCapabilities.assemble(states[0]!, "easy");
    const player = new EasyAiPlayer(null as never, new Player(0));
    let rolled = 0;
    for (const state of states) {
      for (const msg of player.getPossibleActions(state)) {
        const isRoll =
          msg instanceof TilePlacementConfirmMessage ||
          (msg instanceof DeployMeepleMessage && msg.getPointer()!.getFeature() === FlyingMachine);
        expect(level2.averageRolls!(state, msg)).toBe(isRoll ? rolls : 0);
        expect(medium.averageRolls(state, msg)).toBe(isRoll && played ? rolls : 0);
        expect(easy.averageRolls(state, msg)).toBe(0);
        if (isRoll) rolled += 1;
      }
    }
    expect(rolled).toBeGreaterThan(0);
  });
});
