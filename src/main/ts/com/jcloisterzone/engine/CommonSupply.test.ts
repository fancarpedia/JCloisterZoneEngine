// The common supply (CommonSupply.ts, the state's TS-only `commonSupply`): what lies there at the
// start of a game with these expansions, and what leaves it when a piece goes to the board.
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { DOMParser } from "@xmldom/xmldom";
import { describe, it, expect } from "vitest";
import { setDomParserFactory, type XmlDOMParser } from "../XmlUtils.js";
import { Engine } from "./Engine.js";

setDomParserFactory(() => new DOMParser() as unknown as XmlDOMParser);

const REPO = process.cwd();
type Item = { kind: string; id: string; count: number };
type State = { commonSupply: Item[] };

const XMLS = ["basic", "traders_and_builders", "goldmines", "ferries", "king_and_robber", "cleric-and-serf", "princess_and_dragon", "bards-of-carcassonne"];

function newGame(): State {
  const engine = new Engine((p) => readFileSync(p, "utf8"));
  for (const x of XMLS) engine.processInput("%load " + resolve(join(REPO, `xmls/${x}.xml`)));
  return JSON.parse(
    engine.processInput(
      JSON.stringify({
        type: "GAME_SETUP",
        payload: {
          sets: {
            "basic:1": 1,
            "traders-and-builders:1": 1,
            goldmines: 1,
            ferries: 1,
            "king-and-robber:1": 1,
            "cleric-and-serf": 1,
            "princess-and-dragon:1": 1,
            "bards-of-carcassonne": 1,
          },
          elements: {
            "small-follower": 7,
            traders: true,
            gold: true,
            ferry: true,
            king: true,
            robber: true,
            cleric: true,
            serf: true,
            fairy: true,
            dragon: true,
            mage: true,
            witch: true,
            courier: true,
            "bards-lute": true,
            "royal-privileges": true,
            "mini-follower": 3,
          },
          rules: {},
          start: [{ tile: "BA/RCr", x: 0, y: 0, rotation: 0 }],
          players: 2,
          initialRandom: 0.3,
          gameAnnotations: null,
        },
      }),
    )!,
  ) as State;
}

/** tiles of `file` (the refs' counts of its first tile set: the game's edition) whose <tile>
 *  definition matches `test` */
function xmlTiles(file: string, test: RegExp): number {
  const xml = readFileSync(join(REPO, `xmls/${file}.xml`), "utf8");
  const firstSet = /<tile-set [\s\S]*?<\/tile-set>/.exec(xml)![0];
  const ids = new Set(
    [...xml.matchAll(/<tile id="([^"]+)"[^>]*>([\s\S]*?)<\/tile>/g)].filter((m) => test.test(m[0])).map((m) => m[1]),
  );
  return [...firstSet.matchAll(/<ref(?: count="(\d+)")? tile="([^"]+)"/g)]
    .filter((m) => ids.has(m[2]))
    .reduce((sum, m) => sum + Number(m[1] ?? 1), 0);
}

describe("common supply", () => {
  it("at the start: every piece of the game, in the strip's order", () => {
    const supply = newGame().commonSupply;
    // the Royal Privilege tokens all lie in their piles: none here yet
    expect(supply.map((i) => i.id)).toEqual([
      "WINE", "GRAIN", "CLOTH", "KING", "ROBBER", "SERF", "CLERIC", "CLOISTER_TOKEN",
      "fairy", "dragon", "mage", "witch", "courier", "FERRY", "BARDS_NOTE", "GOLD", "MiniFollower", "MiniFollower",
    ]);
    // the Mini Meeples still to earn, per player: 3 each, none earned yet
    expect(supply.filter((i) => i.id === "MiniFollower")).toEqual([
      { kind: "meeple", id: "MiniFollower", count: 3, player: 0 },
      { kind: "meeple", id: "MiniFollower", count: 3, player: 1 },
    ]);
    const count = Object.fromEntries(supply.map((i) => [i.id, i.count]));
    expect(count).toMatchObject({
      KING: 1,
      CLOISTER_TOKEN: 14,
      fairy: 1,
      // one ferry per ferry tile, one note per lute tile, two gold per gold mine tile
      FERRY: xmlTiles("ferries", /<ferry/),
      BARDS_NOTE: xmlTiles("bards-of-carcassonne", /bards-lute="true"/),
      GOLD: xmlTiles("goldmines", /<goldmine/) * 2,
    });
    // tiles are counted, not good symbols: one wine per tile with a wine city
    expect(count.WINE).toBe(xmlTiles("traders_and_builders", /resource="wine"/));
  });

  it("a drawn ferry tile still counts its ferry until the ferry is placed", () => {
    const engine = new Engine((p) => readFileSync(p, "utf8"));
    engine.processInput("%load " + resolve(join(REPO, "xmls/basic.xml")));
    engine.processInput("%load " + resolve(join(REPO, "xmls/ferries.xml")));
    // only ferry tiles to draw (the copies of a tile share one Tile object: the drawn copy must
    // not look "already counted" because its twins are still in the pack)
    const basic = [...readFileSync(join(REPO, "xmls/basic.xml"), "utf8").matchAll(/<ref[^>]*tile="([^"]+)"/g)]
      .map((m) => m[1])
      .filter((id) => id !== "BA/RCr");
    const send = (msg: unknown): State & { phase: string } =>
      JSON.parse(engine.processInput(JSON.stringify(msg))!) as State & { phase: string };
    const s0 = send({
      type: "GAME_SETUP",
      payload: {
        sets: { "basic:1": 1, ferries: 1 },
        tiles: Object.fromEntries([...basic.map((id) => [id, 0]), ["BA/RCr", 1]]),
        elements: { "small-follower": 7, ferry: true },
        rules: {},
        start: [{ tile: "BA/RCr", x: 0, y: 0, rotation: 0 }],
        players: 2,
        initialRandom: 0.3,
        gameAnnotations: null,
      },
    });
    expect(s0.phase).toBe("TilePhase");
    const ferries = (s: State) => s.commonSupply.find((i) => i.id === "FERRY")?.count ?? 0;
    expect(ferries(s0)).toBe(xmlTiles("ferries", /<ferry/));
  });
});
