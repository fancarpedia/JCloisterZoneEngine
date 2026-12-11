// Undo after another player moved in the same stretch (the moves since the last random).
//
// The server (1.82+ undoRefusal) accepts an UNDO only when every move since the last random was
// made by the player asking. The engine offers undo on the same terms, so the client never shows
// an Undo button the server would refuse: once a second player moved (here a corn circle makes the
// other player return a meeple in Betty's turn), nobody may undo until the next random.
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { DOMParser } from "@xmldom/xmldom";
import { describe, it, expect } from "vitest";
import { setDomParserFactory, type XmlDOMParser } from "../XmlUtils.js";
import { Engine } from "./Engine.js";
import { Game } from "./Game.js";

setDomParserFactory(() => new DOMParser() as unknown as XmlDOMParser);

const REPO = process.cwd();
const xml = (file: string) => readFileSync(resolve(join(REPO, "xmls", file)), "utf8");

type Entry = { type: string; payload: Record<string, unknown>; player: number };
type State = { undo: { allowed: boolean }; turnPlayer: number };

const fixture = JSON.parse(
  readFileSync(join(REPO, "engine-tests", "crop-circles", "crop-circles-remove-meeple-1nd-player-2nd-in-row.jcz"), "utf8"),
) as { initialRandom: number; replay: Entry[] };

/** Every state after the setup: [i] = after replay move i. */
function play(): State[] {
  const engine = new Engine(() => "");
  (engine as unknown as { tileDefinitions: string[] }).tileDefinitions = [xml("basic.xml"), xml("corn_circles.xml")];
  engine.processInput(JSON.stringify({
    type: "GAME_SETUP",
    payload: {
      initialRandom: fixture.initialRandom,
      players: 2,
      gameAnnotations: {
        tilePack: {
          className: "com.jcloisterzone.debug.ForcedDrawTilePack",
          params: { drawOrder: ["BA/CFc+", "CC.1/CC.2"], drawLimit: 2 },
        },
      },
      sets: { "basic:1": 1, "corn-circles/1": 1 },
      elements: { "small-follower": 7, farmers: true, phantom: 1, "corn-circle": true },
      rules: {},
      start: [{ tile: "BA/RCr", x: 0, y: 0, rotation: 0 }],
    },
  }));
  return fixture.replay.map((m) => JSON.parse(engine.processInput(JSON.stringify(m))!) as State);
}

describe("undo after another player's move", () => {
  const states = play();
  // replay: #4/#5 Betty places her tile and a follower, #7 Betty COMMIT (random),
  // #8 Betty CIRCLE_REMOVE_OR_DEPLOY, #9 Alice RETURN_MEEPLE
  // (still Betty's turn), #10 Alice COMMIT

  it("is offered while one player made every move since the last random", () => {
    expect(states[4].undo.allowed).toBe(true); // Betty placed her tile
    expect(states[5].undo.allowed).toBe(true); // Betty deployed her follower
  });

  it("is refused once a second player moved since the last random", () => {
    expect(states[9].turnPlayer).toBe(1);
    expect(states[9].undo.allowed).toBe(false); // Alice returned a meeple after Betty's move
  });
});

describe("Undo restores who moved since the last random", () => {
  it("an undone move no longer counts, so a later move by another player still allows undo", () => {
    const game = new Game();
    game.recordMove(true, 0); // a random: nobody moved since
    game.markUndo(); // save point before Alice's move
    game.recordMove(false, 0); // Alice moved
    game.undo(); // Alice takes it back
    game.markUndo(); // save point before Betty's move
    game.recordMove(false, 1); // Betty moved: she is the only mover since the random
    expect(game.isUndoBlocked()).toBe(false);
    expect(game.isUndoAllowed()).toBe(true);
  });

  it("two players moving since the last random still blocks undo", () => {
    const game = new Game();
    game.recordMove(true, 0);
    game.markUndo();
    game.recordMove(false, 0);
    game.markUndo();
    game.recordMove(false, 1);
    expect(game.isUndoBlocked()).toBe(true);
    expect(game.isUndoAllowed()).toBe(false);
  });
});
