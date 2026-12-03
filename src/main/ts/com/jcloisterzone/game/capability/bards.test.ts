// Bards of Carcassonne — checked against the rules on
// wikicarpedia.com/car/Bards_of_Carcassonne_(Fan_Expansion) (copy: EngineToTS/bards-rules.txt).
// The pack holds only the 7 Lute tiles (plus the start tile), so every draw is a Lute tile.
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { DOMParser } from "@xmldom/xmldom";
import { describe, it, expect } from "vitest";
import { setDomParserFactory, type XmlDOMParser } from "../../XmlUtils.js";
import { Engine } from "../../engine/Engine.js";
import { City } from "../../feature/City.js";
import { Castle } from "../../feature/Castle.js";
import { Field } from "../../feature/Field.js";
import type { Feature } from "../../feature/Feature.js";
import { FeaturePointer } from "../../board/pointer/FeaturePointer.js";
import { Location } from "../../board/Location.js";
import { Position } from "../../board/Position.js";
import { List } from "../../../../io/vavr/SeqTypes.js";
import { HashSet } from "../../../../io/vavr/Set.js";
import { HashMap } from "../../../../io/vavr/Map.js";
import type { GameState } from "../state/GameState.js";
import { PlacementOption } from "../../board/PlacementOption.js";
import { Rotation } from "../../board/Rotation.js";
import { DeployMeeple } from "../../reducers/DeployMeeple.js";
import { BardsLuteCapability, type BardsLuteModel } from "./BardsLuteCapability.js";

setDomParserFactory(() => new DOMParser() as unknown as XmlDOMParser);

const REPO = process.cwd();
type Ptr = { position: [number, number]; feature: string; location: string };
type State = {
  phase: string;
  action: { items: Array<{ type: string; tileId?: string; options?: Array<Record<string, unknown>> }> };
  tokens?: { BARDS_NOTE?: Ptr[] };
};

function newGame(
  rules: Record<string, unknown> = {},
  onlyLuteTile: string | null = null,
  extraElements: Record<string, unknown> = {},
) {
  const engine = new Engine((p) => readFileSync(p, "utf8"));
  engine.processInput("%load " + resolve(join(REPO, "xmls/basic.xml")));
  engine.processInput("%load " + resolve(join(REPO, "xmls/bards-of-carcassonne.xml")));
  // only the start tile of the base game: every draw is a Lute tile
  const basicTiles = [...readFileSync(join(REPO, "xmls/basic.xml"), "utf8").matchAll(/<ref[^>]*tile="([^"]+)"/g)]
    .map((m) => m[1])
    .filter((id) => id !== "BA/RCr");
  // optionally a single Lute tile in the pack (and only the start tile's own copy of BA/RCr)
  const luteOff = onlyLuteTile === null
    ? []
    : [...readFileSync(join(REPO, "xmls/bards-of-carcassonne.xml"), "utf8").matchAll(/<ref[^>]*tile="([^"]+)"/g)]
        .map((m) => m[1])
        .filter((id) => id !== onlyLuteTile);
  const send = (msg: unknown): State => JSON.parse(engine.processInput(JSON.stringify(msg))!) as State;
  const s0 = send({
    type: "GAME_SETUP",
    payload: {
      sets: { "basic:1": 1, "bards-of-carcassonne": 1 },
      tiles: Object.fromEntries([
        ...basicTiles.map((id) => [id, 0]),
        ...luteOff.map((id) => [id, 0]),
        ...(onlyLuteTile === null ? [] : [["BA/RCr", 1]]),
      ]),
      elements: { "small-follower": 7, farmers: true, "bards-lute": true, ...extraElements },
      rules: { "inn-and-cathedral-final-scoring": "zero", ...rules },
      start: [{ tile: "BA/RCr", x: 0, y: 0, rotation: 0 }],
      players: 2,
      initialRandom: 0.3,
      gameAnnotations: null,
    },
  });
  return { engine, send, s0 };
}

/** Place the drawn Lute tile on its first legal spot; returns the state in BardsLutePhase. */
function placeLuteTile(send: (m: unknown) => State, s: State): State {
  const tp = s.action.items.find((i) => i.type === "TilePlacement")!;
  const opt = tp.options![0] as { position: [number, number]; rotations: number[] };
  return send({
    type: "PLACE_TILE",
    payload: { tileId: tp.tileId, rotation: "R" + opt.rotations[0], position: opt.position },
  });
}

describe("Bards of Carcassonne", () => {
  it("a note must go on an unoccupied feature of the Lute tile just placed — nowhere else", () => {
    const { send, s0 } = newGame();
    const s1 = placeLuteTile(send, s0);
    expect(s1.phase).toBe("BardsLutePhase");
    const item = s1.action.items.find((i) => i.type === "BardsLute")!;
    const options = item.options as unknown as Ptr[];
    expect(options.length).toBeGreaterThan(0);
    // every option lies on the Lute tile just placed
    const lutePos = options[0].position;
    expect(options.every((o) => o.position[0] === lutePos[0] && o.position[1] === lutePos[1])).toBe(true);
    // a feature of another tile (the start tile's city) is refused
    expect(() =>
      send({ type: "PLACE_TOKEN", payload: { token: "BARDS_NOTE", pointer: { position: [0, 0], feature: "City", location: "N" } } }),
    ).toThrow(/Invalid Bards' note placement/);
    // the note is mandatory: no pass
    expect(() => send({ type: "PASS", payload: {} })).toThrow();
  });

  it("a note may go on a road and on a field, not only on a city", () => {
    // crfc.l (city N, road W–E, a field on each side of the road) placed east of the start tile,
    // continuing its road — every one of its features is free
    const { send } = newGame({}, "bards-of-carcassonne/crfc.l");
    const s1 = send({ type: "PLACE_TILE", payload: { tileId: "bards-of-carcassonne/crfc.l", rotation: "R0", position: [1, 0] } });
    expect(s1.phase).toBe("BardsLutePhase");
    const options = s1.action.items.find((i) => i.type === "BardsLute")!.options as unknown as Ptr[];
    const features = options.map((o) => o.feature).sort();
    expect(features).toEqual(["City", "Field", "Field", "Road"]);
    const road = options.find((o) => o.feature === "Road")!;
    expect(send({ type: "PLACE_TOKEN", payload: { token: "BARDS_NOTE", pointer: road } }).tokens?.BARDS_NOTE).toEqual([road]);
  });

  it("no meeple on the feature that got the note this turn", () => {
    const { send, s0 } = newGame();
    const s1 = placeLuteTile(send, s0);
    const note = (s1.action.items.find((i) => i.type === "BardsLute")!.options as unknown as Ptr[])[0];
    const s2 = send({ type: "PLACE_TOKEN", payload: { token: "BARDS_NOTE", pointer: note } });
    expect(s2.phase).toBe("ActionPhase");
    expect(s2.tokens?.BARDS_NOTE).toEqual([note]);
    const meepleOptions = s2.action.items.flatMap((i) => (i.options ?? []) as unknown as Ptr[]);
    expect(
      meepleOptions.some(
        (o) => o.position[0] === note.position[0] && o.position[1] === note.position[1] && o.location === note.location,
      ),
    ).toBe(false);
  });

  // scoring is checked on the city the note went on: +1 per tile; advanced variant: per note;
  // unfinished with a note: nothing
  function noteOnCity(rules: Record<string, unknown> = {}) {
    const { engine, send, s0 } = newGame(rules);
    const s1 = placeLuteTile(send, s0);
    const options = s1.action.items.find((i) => i.type === "BardsLute")!.options as unknown as Ptr[];
    const cityNote = options.find((o) => o.feature === "City");
    expect(cityNote).toBeDefined();
    send({ type: "PLACE_TOKEN", payload: { token: "BARDS_NOTE", pointer: cityNote } });
    const state = engine.getGame()!.getState() as GameState;
    const fp = [...BardsLuteCapability.getNotes(state)][0];
    const city = state.getFeature(fp) as City;
    expect(city).toBeInstanceOf(City);
    return { state, city, fp };
  }

  const bardItem = (expr: { getItems(): Iterable<{ getName(): string; getPoints(): number }> }) =>
    [...expr.getItems()].find((i) => i.getName() === "bardsnotes");

  it("a completed city with a note: +1 per tile", () => {
    const { state, city } = noteOnCity();
    const tiles = city.getTilePositions().size();
    expect(bardItem(city.getStructurePoints(state, true))!.getPoints()).toBe(tiles);
  });

  it("an unfinished city with a note scores nothing", () => {
    const { state, city } = noteOnCity();
    const expr = city.getStructurePoints(state, false);
    expect(expr.getPoints()).toBe(0);
    expect(bardItem(expr)).toBeDefined();
  });

  it("two notes: basic +1 per tile once, advanced variant +1 per tile per note", () => {
    for (const [rules, factor] of [[{}, 1], [{ "bards-notes-stack": true }, 2]] as const) {
      const { state, city, fp } = noteOnCity(rules);
      // a second note elsewhere on the same city (another of its places)
      const other = [...city.getPlaces()].find((p) => !p.equals(fp))!;
      const withTwo = state.mapCapabilityModel<BardsLuteModel>(BardsLuteCapability as never, (n) => n.add(other as FeaturePointer));
      const c2 = withTwo.getFeature(fp) as City;
      const tiles = c2.getTilePositions().size();
      expect(bardItem(c2.getStructurePoints(withTwo, true))!.getPoints()).toBe(tiles * factor);
    }
  });

  // Field scoring: a field with a note gets +1 per completed city / castle, +1 for the City of
  // Carcassonne and +2 per besieged completed city (Cathars double it) — advanced: per note.
  // The field and its neighbouring cities are constructed on a real Bards game state (Cathars
  // element on; the Count element needs its City of Carcassonne tiles, so the field carries the
  // City of Carcassonne as its own flag, as the Count sets it): the state answers the field's city
  // lookups with the constructed cities.
  type Neighbour = "city" | "besieged" | "castle";
  function fieldBonus(opts: {
    neighbours: Neighbour[];
    coc?: boolean;
    notes?: number;
    stack?: boolean;
  }): { farmers: number | undefined; barnConnected: number | undefined; barn: number | undefined } {
    const { engine } = newGame(opts.stack ? { "bards-notes-stack": true } : {}, null, { siege: true });
    let state = engine.getGame()!.getState() as GameState;
    // the field: two places far from the board; the notes lie on the first `notes` of them
    const places = [Location.NL, Location.NR].map((loc) => new FeaturePointer(new Position(50, 50), Field, loc));
    const cities = new Map<string, Feature>();
    const adjoining = opts.neighbours.map((kind, i) => {
      const fp = new FeaturePointer(new Position(60 + i, 50), City, Location.N);
      const feature = kind === "castle"
        ? (Object.create(Castle.prototype) as Castle)
        : (Object.assign(Object.create(City.prototype) as City, {
            isCompleted: () => true,
            hasModifier: (_s: GameState, m: unknown) => m === City.BESIEGED && kind === "besieged",
          }) as City);
      cities.set(`${60 + i},50`, feature);
      return fp;
    });
    const field = new Field(List.ofAll(places), HashSet.ofAll(adjoining), opts.coc ?? false, HashMap.empty());
    for (const fp of places.slice(0, opts.notes ?? 1)) {
      state = state.mapCapabilityModel<BardsLuteModel>(BardsLuteCapability as never, (n) => n.add(fp));
    }
    const lookup = Object.create(state) as GameState;
    (lookup as unknown as { getFeaturePartOf: (p: Position) => Feature | null }).getFeaturePartOf = (p: Position) =>
      cities.get(`${p.x},${p.y}`) ?? null;
    const player = state.getPlayers().getPlayer(0);
    return {
      farmers: bardItem(field.getPoints(lookup, null, player))?.getPoints(),
      barnConnected: bardItem(field.getPointsWhenBarnIsConnected(lookup, player))?.getPoints(),
      barn: bardItem(field.getBarnPoints(lookup))?.getPoints(),
    };
  }
  const all = (n: number) => ({ farmers: n, barnConnected: n, barn: n });

  it("field: a besieged completed city doubles the bard's bonus (Cathars)", () => {
    expect(fieldBonus({ neighbours: ["besieged"] })).toEqual(all(2));
  });

  it("field: besieged city, two notes, advanced variant: 2 per note", () => {
    expect(fieldBonus({ neighbours: ["besieged"], notes: 2, stack: true })).toEqual(all(4));
  });

  it("field: the City of Carcassonne alone counts as a completed city", () => {
    expect(fieldBonus({ neighbours: [], coc: true })).toEqual(all(1));
  });

  it("field: a completed city and the City of Carcassonne", () => {
    expect(fieldBonus({ neighbours: ["city"], coc: true })).toEqual(all(2));
  });

  it("field: a normal completed city or a castle still gives 1; no note, no bonus", () => {
    expect(fieldBonus({ neighbours: ["city"] })).toEqual(all(1));
    expect(fieldBonus({ neighbours: ["castle"] })).toEqual(all(1));
    expect(fieldBonus({ neighbours: ["city"], notes: 0 })).toEqual(all(undefined as unknown as number));
  });

  it("a Lute tile is placed only where at least one of its features stays unoccupied", () => {
    // Spot (0,0) for cc.l R0 (city N+E, one field S+W): the start tiles around it match its edges —
    // a one-edge city N (0,-1) and W-facing city E (1,0), plain fields S (0,1) and W (-1,0).
    // Followers in both cities and farmers in both fields: every feature of cc.l would be occupied.
    const engine = new Engine((p) => readFileSync(p, "utf8"));
    engine.processInput("%load " + resolve(join(REPO, "xmls/basic.xml")));
    engine.processInput("%load " + resolve(join(REPO, "xmls/bards-of-carcassonne.xml")));
    engine.processInput(JSON.stringify({
      type: "GAME_SETUP",
      payload: {
        sets: { "basic:1": 1, "bards-of-carcassonne": 1 },
        elements: { "small-follower": 7, farmers: true, "bards-lute": true },
        rules: {},
        start: [
          { tile: "BA/C", x: 0, y: -1, rotation: 180 },
          { tile: "BA/C", x: 1, y: 0, rotation: 270 },
          { tile: "BA/L", x: 0, y: 1, rotation: 0 },
          { tile: "BA/L", x: -1, y: 0, rotation: 0 },
        ],
        players: 1,
        initialRandom: 0.3,
        gameAnnotations: { drawOrder: ["bards-of-carcassonne/cc.l"] },
      },
    }));
    let state = engine.getGame()!.getState() as GameState;
    const tile = state.getDrawnTile()!;
    expect(tile.getId()).toBe("bards-of-carcassonne/cc.l");
    const player = state.getPlayers().getPlayer(0);
    const featureAt = (x: number, y: number, cls: typeof City | typeof Field) =>
      state.getTileFeatures2(new Position(x, y)).find((t) => t._2 instanceof cls).get()._1;
    const occupy = (fps: FeaturePointer[]) => {
      let s = state;
      fps.forEach((fp, i) => {
        s = new DeployMeeple(player.getMeepleFromSupply(s, `0.small.${i + 1}`)!, fp).apply(s);
      });
      return s;
    };
    const cityN = featureAt(0, -1, City), cityE = featureAt(1, 0, City);
    const fieldS = featureAt(0, 1, Field), fieldW = featureAt(-1, 0, Field);
    const cap = state.getCapabilities().get(BardsLuteCapability as never) as unknown as BardsLuteCapability;
    const spot = new PlacementOption(new Position(0, 0), Rotation.R0, null);
    // the edges match, so without the Bards rule the spot would be legal
    expect(state.getTilePlacements(tile).toArray().some((p) => p.getPosition().equals(spot.getPosition()) && p.getRotation() === Rotation.R0)).toBe(true);
    // everything occupied: no note could go anywhere — not allowed
    state = occupy([cityN, cityE, fieldS, fieldW]);
    expect(cap.isTilePlacementAllowed(state, tile, spot)).toBe(false);
    // the field free (only the cities occupied): the note can go on the field — allowed
    state = engine.getGame()!.getState() as GameState;
    expect(cap.isTilePlacementAllowed(occupy([cityN, cityE]), tile, spot)).toBe(true);
  });

  it("notes stay on the board for the whole game — also after their feature is scored", () => {
    // rc.l north of the start tile, turned so its city cap faces south: closes the start city
    const { send } = newGame({}, "bards-of-carcassonne/rc.l");
    const s1 = send({ type: "PLACE_TILE", payload: { tileId: "bards-of-carcassonne/rc.l", rotation: "R180", position: [0, -1] } });
    expect(s1.phase).toBe("BardsLutePhase");
    const cityNote = (s1.action.items.find((i) => i.type === "BardsLute")!.options as unknown as Ptr[]).find((o) => o.feature === "City")!;
    const s2 = send({ type: "PLACE_TOKEN", payload: { token: "BARDS_NOTE", pointer: cityNote } });
    expect(s2.tokens?.BARDS_NOTE).toEqual([cityNote]);
    send({ type: "PASS", payload: {} });
    const s3 = send({ type: "COMMIT", payload: { random: 0.5 } });
    expect(s3.tokens?.BARDS_NOTE).toEqual([cityNote]);
  });
});
