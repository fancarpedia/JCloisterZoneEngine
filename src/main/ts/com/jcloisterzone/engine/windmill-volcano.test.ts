// The windmill and Děčínský Sněžník may not go on the volcano tile just placed: the dragon has come to it, and no meeple
// may be deployed on the dragon's tile (DragonCapability.isMeepleDeploymentAllowed). The windmill
// offers itself (WindmillCapability.onActionPhaseEntered), as does Děčínský Sněžník, so they have
// to ask the same as the followers do (Capability.isMeepleDeploymentAllowedAt).
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { DOMParser } from "@xmldom/xmldom";
import { describe, it, expect } from "vitest";
import { setDomParserFactory, type XmlDOMParser } from "../XmlUtils.js";
import { Engine } from "./Engine.js";

setDomParserFactory(() => new DOMParser() as unknown as XmlDOMParser);

const REPO = process.cwd();
type Item = { type: string; meeple?: string; tileId?: string; options?: Array<{ position: [number, number]; rotations: number[] }> };
type State = { phase: string; action: { items: Item[] } | null };

const refs = (file: string) =>
  [...readFileSync(join(REPO, `xmls/${file}.xml`), "utf8").matchAll(/<ref[^>]*tile="([^"]+)"/g)].map((m) => m[1]);

/** a game whose only tiles to draw are `tiles` (plus the start tile); places the first on its
 *  first spot */
function placeOnly(tile: string, ...more: string[]): State {
  return start(tile, ...more).placeFirst(tile);
}

type Game = { placeFirst(tile: string): State; send(msg: unknown): State };

function start(tile: string, ...more: string[]): Game {
  const engine = new Engine((p) => readFileSync(p, "utf8"));
  engine.processInput("%load " + resolve(join(REPO, "xmls/basic.xml")));
  engine.processInput("%load " + resolve(join(REPO, "xmls/princess_and_dragon.xml")));
  const send = (msg: unknown): State => JSON.parse(engine.processInput(JSON.stringify(msg))!) as State;
  const all = [tile, ...more];
  const off = [...refs("basic"), ...refs("princess_and_dragon")].filter((id) => !all.includes(id) && id !== "BA/RCr");
  const s0 = send({
    type: "GAME_SETUP",
    payload: {
      sets: { "basic:1": 1, "princess-and-dragon:1": 1 },
      tiles: Object.fromEntries([...off.map((id) => [id, 0]), ["BA/RCr", 1], ...all.map((id) => [id, 1])]),
      elements: { "small-follower": 7, windmill: 1, "decinsky-sneznik": 1, dragon: true, portal: true, farmers: true },
      rules: {},
      start: [{ tile: "BA/RCr", x: 0, y: 0, rotation: 0 }],
      players: 2,
      initialRandom: 0.3,
      gameAnnotations: null,
    },
  });
  let last = s0;
  return {
    send: (msg) => (last = send(msg)),
    placeFirst(expected: string) {
      const tp = last.action!.items.find((i) => i.type === "TilePlacement")!;
      expect(tp.tileId).toBe(expected);
      const opt = tp.options![0];
      return (last = send({ type: "PLACE_TILE", payload: { tileId: expected, rotation: "R" + opt.rotations[0], position: opt.position } }));
    },
  };
}

const offered = (s: State, meeple: string) => (s.action?.items ?? []).some((i) => i.meeple === meeple);
const windmillOffered = (s: State) => offered(s, "Windmill");

describe("windmill, Děčínský Sněžník and the volcano", () => {
  it("not offered on a volcano tile just placed (the dragon is there)", () => {
    const s = placeOnly("DG/F.v");
    expect(windmillOffered(s)).toBe(false);
    expect(offered(s, "DecinskySneznik")).toBe(false);
  });

  it("offered on an ordinary field tile", () => {
    const s = placeOnly("BA/L");
    expect(windmillOffered(s)).toBe(true);
    expect(offered(s, "DecinskySneznik")).toBe(true);
  });

  it("no follower on the volcano tile the next turn either, through a Magic Portal: the dragon stands there (owner's ruling 2026-12-27)", () => {
    const game = start("DG/F.v", "DG/RRR.g");
    const s1 = game.placeFirst("DG/F.v");
    expect(offered(s1, "SmallFollower")).toBe(false); // nothing on the volcano tile just placed
    game.send({ type: "COMMIT", payload: { random: 0.0 }, player: 0 });
    const s2 = game.placeFirst("DG/RRR.g");
    const volcano = (s1 as unknown as { neutralFigures: { dragon: { position: [number, number] } } }).neutralFigures.dragon.position;
    const onVolcano = (s2.action?.items ?? []).some(
      (i) =>
        i.meeple === "SmallFollower" &&
        (i as unknown as { options: Array<{ position: [number, number] }> }).options.some(
          (o) => o.position[0] === volcano[0] && o.position[1] === volcano[1],
        ),
    );
    expect(onVolcano).toBe(false);
  });
});
