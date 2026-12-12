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
type State = {
  undo: { allowed: boolean };
  turnPlayer: number;
  phase?: string;
  action?: { items: Array<{ type: string }> };
};

const fixture = JSON.parse(
  readFileSync(join(REPO, "engine-tests", "crop-circles", "crop-circles-remove-meeple-1nd-player-2nd-in-row.jcz"), "utf8"),
) as { initialRandom: number; replay: Entry[] };

/** Every state after the setup: [i] = after replay move i. */
function playGame(xmlFiles: string[], setup: Record<string, unknown>, replay: Entry[]): State[] {
  const engine = new Engine(() => "");
  (engine as unknown as { tileDefinitions: string[] }).tileDefinitions = xmlFiles.map(xml);
  engine.processInput(JSON.stringify({ type: "GAME_SETUP", payload: { players: 2, rules: {}, ...setup } }));
  return replay.map((m) => JSON.parse(engine.processInput(JSON.stringify(m))!) as State);
}

function play(): State[] {
  return playGame(["basic.xml", "corn_circles.xml"], {
    initialRandom: fixture.initialRandom,
    gameAnnotations: {
      tilePack: {
        className: "com.jcloisterzone.debug.ForcedDrawTilePack",
        params: { drawOrder: ["BA/CFc+", "CC.1/CC.2"], drawLimit: 2 },
      },
    },
    sets: { "basic:1": 1, "corn-circles/1": 1 },
    elements: { "small-follower": 7, farmers: true, phantom: 1, "corn-circle": true },
    start: [{ tile: "BA/RCr", x: 0, y: 0, rotation: 0 }],
  }, fixture.replay);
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

describe("undo around a Royal Privilege token", () => {
  // Alice's second monastery (18 points) crosses a pile: after her COMMIT she lays the token, then
  // confirms it with PLACE_TOKEN_CONFIRM (random). Until then she may undo the token.
  const rp = JSON.parse(
    readFileSync(join(REPO, "engine-tests", "royal-privileges", "token-revealed-whole-board.jcz"), "utf8"),
  ) as { initialRandom: number; setup: { start: unknown[] } };
  const L = (player: number, x: number, y: number): Entry =>
    ({ type: "PLACE_TILE", payload: { tileId: "BA/L", rotation: "R0", position: [x, y] }, player });
  const monk = (player: number, x: number, y: number): Entry => ({
    type: "DEPLOY_MEEPLE",
    payload: { pointer: { position: [x, y], location: "I", feature: "Monastery" }, meepleId: `${player}.small.1` },
    player,
  });
  const play = (tail: Entry[]): State[] => playGame(["basic.xml"], {
    initialRandom: rp.initialRandom,
    gameAnnotations: {
      tilePack: { className: "com.jcloisterzone.debug.ForcedDrawTilePack", params: { drawOrder: ["BA/L", "BA/L", "BA/L", "BA/L"] } },
    },
    sets: { "basic:1": 1 },
    tiles: { "BA/L": 30 },
    elements: { "small-follower": 7, farmers: true, "royal-privileges": true },
    start: rp.setup.start,
  }, [
    L(0, 0, 0), monk(0, 0, 0), { type: "COMMIT", payload: { random: 0.3 }, player: 0 },
    L(1, 0, 2), { type: "PASS", payload: {}, player: 1 }, { type: "COMMIT", payload: { random: 0.3 }, player: 1 },
    L(0, 4, 0), monk(0, 4, 0), { type: "COMMIT", payload: { random: 0.3 }, player: 0 },
    { type: "PLACE_TOKEN", payload: { token: "ROYAL_PRIVILEGE", pointer: [2, 0] }, player: 0 },
    ...tail,
  ]);

  it("Alice may undo the token she laid, until she confirms it", () => {
    const states = play([]);
    expect(states[9].phase).toBe("RoyalPrivilegePlacementPhase");
    expect(states[9].action?.items[0].type).toBe("PlaceTokenConfirm");
    expect(states[9].undo.allowed).toBe(true);
  });

  it("after Alice's PLACE_TOKEN_CONFIRM, Betty may undo the tile she placed", () => {
    const states = play([{ type: "PLACE_TOKEN_CONFIRM", payload: { random: 0.3 }, player: 0 }, L(1, 0, 3)]);
    expect(states[10].undo.allowed).toBe(false); // the confirmation's random
    expect(states[11].turnPlayer).toBe(1);
    expect(states[11].undo.allowed).toBe(true);
  });

  it("a 7.4 alpha replay (no PLACE_TOKEN_CONFIRM after the token) still goes on, and Betty may undo her tile", () => {
    const states = play([L(1, 0, 3)]);
    expect(states[10].turnPlayer).toBe(1);
    expect(states[10].undo.allowed).toBe(true);
  });
});

/** A recorded game from engine-tests, replayed through the Engine (undo is decided there). */
function playFixture(file: string, xmlFiles: string[], rules: Record<string, unknown> = {}): State[] {
  const jcz = JSON.parse(readFileSync(join(REPO, "engine-tests", file), "utf8")) as {
    initialRandom: number;
    setup: { sets: unknown; elements: unknown; start: unknown[]; rules?: Record<string, unknown> };
    gameAnnotations: { drawOrder?: string[]; endTurn?: number };
    replay: Entry[];
  };
  const ann = jcz.gameAnnotations;
  return playGame(xmlFiles, {
    initialRandom: jcz.initialRandom,
    gameAnnotations: {
      tilePack: {
        className: "com.jcloisterzone.debug.ForcedDrawTilePack",
        params: { drawOrder: ann.drawOrder ?? [], drawLimit: ann.endTurn ?? null },
      },
    },
    sets: jcz.setup.sets,
    elements: jcz.setup.elements,
    rules: { ...(jcz.setup.rules ?? {}), ...rules },
    start: jcz.setup.start,
  }, jcz.replay);
}

// OPEN (2026-12-12): the previous turn ends with another player's move that carries no random, so the
// next turn player's own moves count as "another player moved since the last random" and cannot be
// undone for the whole turn. Server 1.84 refuses the same UNDO ('the player changed mid-turn'), so
// both must change together, e.g. with the engine telling the server which moves end a turn. These
// tests state the wanted behaviour and are expected to fail until then (it.fails).
describe("OPEN: undo in the turn after another player ended the previous one without a random", () => {
  it.fails("bazaar: after Alice's PASS ends the auction, Betty may undo the tile she placed", () => {
    // #3 Alice COMMIT (random), #4 Betty BAZAAR_BID, #5 Alice PASS (auction over, Betty's turn),
    // #6 Betty PLACE_TILE, #7 Betty PASS
    const states = playFixture("bridge-bazaar-and-castles/bazaar-place-from-supply.jcz", ["basic.xml", "bridges_castles_and_bazaars.xml"]);
    expect(states[5].turnPlayer).toBe(1);
    expect(states[5].undo.allowed).toBe(true); // after #6, Betty's tile
  });

  it.fails("courier: after Betty's courier move ends her turn, Alice may undo the tile she placed", () => {
    // #6 Betty COMMIT (random), #7 Betty DEPLOY_MEEPLE, #8 Betty PASS (Alice's turn),
    // #9 Alice PLACE_TILE, #10 Alice DEPLOY_MEEPLE
    const states = playFixture("courier/courier-not-moving-to-coc.jcz", ["basic.xml", "the-courier.xml", "count.xml"], {
      "coc-final-scoring": "market-only",
    });
    expect(states[8].turnPlayer).toBe(0);
    expect(states[8].undo.allowed).toBe(true); // after #9, Alice's tile
  });
});
