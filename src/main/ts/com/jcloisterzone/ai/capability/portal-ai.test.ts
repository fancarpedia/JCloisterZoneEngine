// The magic portal for the AI: which places of the board the search looks at
// (PortalAiCapability.portalOptions).
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { DOMParser } from "@xmldom/xmldom";
import { describe, it, expect } from "vitest";
import { setDomParserFactory, type XmlDOMParser } from "../../XmlUtils.js";
import { MeepleAction } from "../../action/MeepleAction.js";
import { Engine } from "../../engine/Engine.js";
import type { GameState } from "../../game/state/GameState.js";
import { portalOptions } from "./PortalAiCapability.js";

setDomParserFactory(() => new DOMParser() as unknown as XmlDOMParser);
const xml = (name: string) => readFileSync(resolve(join(process.cwd(), "xmls", name)), "utf8");

/** Three monasteries in a row share one field; the portal tile (three roads) goes below the
 *  middle one. Returns the follower action after the tile is placed. */
function afterPortalTile(elements: Record<string, unknown>): { state: GameState; action: MeepleAction } {
  const engine = new Engine(() => "");
  (engine as unknown as { tileDefinitions: string[] }).tileDefinitions = [
    xml("basic.xml"),
    xml("princess_and_dragon.xml"),
    xml("tower.xml"),
    `<?xml version="1.0" encoding="utf-8"?><defs><sets><tile-set id="one"><ref count="4" tile="BA/L" /><ref count="1" tile="DG/RRR.g" /></tile-set></sets></defs>`,
  ];
  const L = (x: number, y: number) => ({ tile: "BA/L", x, y, rotation: 0 });
  const send = (msg: unknown) => JSON.parse(engine.processInput(JSON.stringify(msg))!) as Record<string, unknown>;
  send({
    type: "GAME_SETUP",
    payload: {
      initialRandom: 0.5,
      players: 2,
      gameAnnotations: { drawOrder: ["DG/RRR.g", "BA/L"] },
      sets: { one: 1 },
      elements: { "small-follower": 7, farmers: true, portal: true, ...elements },
      rules: {},
      start: [L(0, 0), L(1, 0), L(2, 0)],
    },
  });
  send({ type: "PLACE_TILE", payload: { tileId: "DG/RRR.g", rotation: "R0", position: [1, 1] }, player: 0 });
  const state = (engine as unknown as { state: GameState }).state;
  const action = state
    .getPlayerActions()!
    .getActions()
    .toArray()
    .find((a) => a instanceof MeepleAction) as MeepleAction;
  return { state, action };
}

/** The places of the big field on the three monastery tiles (not on the portal tile). */
function fieldPlacesElsewhere(options: Iterable<{ getPosition(): { y: number }; getFeature(): unknown; toString(): string }>): number {
  let n = 0;
  for (const fp of options) if (fp.getPosition().y === 0 && fp.toString().includes("Field")) n++;
  return n;
}

describe("the magic portal: the places the AI looks at", () => {
  it("the engine offers every place of the field", () => {
    const { action } = afterPortalTile({});
    expect(fieldPlacesElsewhere(action.getOptions())).toBe(3);
  });

  it("in the plain game one place of a feature is enough", () => {
    const { state, action } = afterPortalTile({});
    const options = portalOptions(state, action);
    expect(fieldPlacesElsewhere(options)).toBe(1);
    // the three monasteries are three features: all still there
    let monasteries = 0;
    for (const fp of options) if (fp.toString().includes("Monastery")) monasteries++;
    expect(monasteries).toBe(3);
  });

  it("with towers every place matters", () => {
    const { state, action } = afterPortalTile({ tower: 1 });
    expect(fieldPlacesElsewhere(portalOptions(state, action))).toBe(3);
  });

  it("with the dragon every place matters", () => {
    const { state, action } = afterPortalTile({ dragon: 1 });
    expect(fieldPlacesElsewhere(portalOptions(state, action))).toBe(3);
  });
});
