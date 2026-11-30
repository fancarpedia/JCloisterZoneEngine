import { Location } from "../../board/Location.js";
import type { PlacementOption } from "../../board/PlacementOption.js";
import { Position } from "../../board/Position.js";
import type { Rotation } from "../../board/Rotation.js";
import type { Tile } from "../../board/Tile.js";
import { TileModifier } from "../../board/TileModifier.js";
import { contentAsLocations, getElementStreamByTagName, type XmlElement } from "../../XmlUtils.js";
import { Capability } from "../Capability.js";
import type { GameState } from "../state/GameState.js";
import { RiverCapability } from "./RiverCapability.js";
import { isFlowConsistent, type EndKind, type FlowPart, type Side } from "./RiverFlow.js";

/** One <river> of a tile, in tile coordinates (unrotated). */
export interface RiverFlowPartDef {
  sides: Location[];
  /** a waterfall: the side where the water leaves */
  flow: Location | null;
  /** a 1-sided river: what this end is */
  end: EndKind | null;
  /** a branch of a directed fork (1-sided with flow): water leaves through it or comes in */
  dir: "in" | "out" | null;
}

/** The river parts of a tile with their flow data — attached to every river tile. */
export class RiverFlowModifier extends TileModifier {
  constructor(readonly parts: RiverFlowPartDef[]) {
    super("RiverFlow");
  }
}

const SIDES: ReadonlySet<string> = new Set(["N", "E", "S", "W"]);
/** XML end="…" → the end kind: a fork branch is one branch of the tile's junction */
const END_KINDS: Readonly<Record<string, EndKind>> = { spring: "spring", lake: "lake", fork: "junction" };

/**
 * Cliffs and Waterfalls — river flow. A waterfall (`<river flow="S">N S</river>`, the water leaves
 * at S) gives its river a direction: water flows from springs to lakes, a junction needs an inflow
 * and an outflow. A tile may only be placed where the flow stays possible. Placement only — no
 * scoring effect. Works with both the River (start tile = source) and Fishermen. See RiverFlow.ts.
 *
 * Ends of a 1-sided river: `end="spring|lake|fork"` if set (fork = a branch of the tile's junction,
 * its direction decided in play); else the tile group (river-spring → spring, river-lake → lake);
 * else 2+ unmarked ends on one tile form a junction; a single unmarked end is unknown ("free").
 */
export class RiverFlowCapability extends Capability<void> {
  override initTile(_state: GameState, tile: Tile, tileElement: XmlElement): Tile {
    const els = getElementStreamByTagName(tileElement, "river").toArray();
    if (els.length === 0) return tile;
    const group = tileElement.getAttribute("group") ?? "";
    const parts: Array<RiverFlowPartDef & { flowSide: string | null }> = els.map((el) => {
      const sides = contentAsLocations(el)
        .toArray()
        .flatMap((loc) => (loc.isInner() ? [] : loc.splitToSides().toArray()));
      const flowAttr = el.getAttribute("flow");
      let flow: Location | null = null;
      let dir: "in" | "out" | null = null;
      if (flowAttr) {
        if (!SIDES.has(flowAttr)) throw new Error(`${tile.getId()}: river flow="${flowAttr}" must be N, E, S or W`);
        if (sides.length === 2) {
          // a waterfall: the water leaves through one of its two sides
          if (!sides.some((s) => s.toString() === flowAttr)) {
            throw new Error(`${tile.getId()}: river flow="${flowAttr}" must be one of its sides`);
          }
          flow = Location.valueOf(flowAttr);
        } else if (sides.length === 1) {
          // a branch of a directed fork: flow = where the water leaves the tile — out through this
          // branch when it is its own side, else this branch brings the water in
          dir = sides[0].toString() === flowAttr ? "out" : "in";
        } else {
          throw new Error(`${tile.getId()}: river flow="${flowAttr}" needs a river with 1 or 2 sides`);
        }
      }
      const endAttr = el.getAttribute("end");
      let end: EndKind | null = null;
      if (endAttr) {
        if (!(endAttr in END_KINDS)) throw new Error(`${tile.getId()}: river end="${endAttr}" must be spring, lake or fork`);
        if (sides.length !== 1) throw new Error(`${tile.getId()}: river end="${endAttr}" needs a river with 1 side`);
        end = END_KINDS[endAttr];
      }
      return { sides, flow, end, dir, flowSide: flowAttr || null };
    });
    // unmarked 1-sided ends: by tile group, else a junction (2+ on the tile), else unknown
    const unmarked = parts.filter((p) => p.sides.length === 1 && p.end === null);
    for (const p of unmarked) {
      if (group === "river-spring") p.end = "spring";
      else if (group === "river-lake") p.end = "lake";
      else p.end = unmarked.length >= 2 ? "junction" : "free";
    }
    this.checkDirectedFork(tile, parts);
    return tile.addTileModifier(
      new RiverFlowModifier(parts.map(({ sides, flow, end, dir }) => ({ sides, flow, end, dir }))),
    );
  }

  /** A directed fork (branches with flow): every in-branch points at an out-branch of the tile, it
   *  has an inflow and an outflow, and a spring / lake end cannot contradict its own flow. */
  private checkDirectedFork(tile: Tile, parts: Array<RiverFlowPartDef & { flowSide: string | null }>): void {
    for (const p of parts) {
      if (p.dir === "in" && p.end === "spring") throw new Error(`${tile.getId()}: a spring cannot flow in (flow="${p.flowSide}")`);
      if (p.dir === "out" && p.end === "lake") throw new Error(`${tile.getId()}: a lake cannot flow out (flow="${p.flowSide}")`);
    }
    const branches = parts.filter((p) => p.end === "junction" && p.dir);
    if (branches.length === 0) return;
    const outSides = new Set(branches.filter((p) => p.dir === "out").map((p) => p.sides[0].toString()));
    if (outSides.size === 0 || branches.every((p) => p.dir === "out")) {
      throw new Error(`${tile.getId()}: a fork with flow needs a branch flowing in and one flowing out`);
    }
    for (const p of branches) {
      if (p.dir === "in" && !outSides.has(p.flowSide!)) {
        throw new Error(`${tile.getId()}: fork branch ${p.sides[0]} flow="${p.flowSide}" must name a branch the water leaves through`);
      }
    }
  }

  override isTilePlacementAllowed(state: GameState, tile: Tile, placement: PlacementOption): boolean {
    const own = RiverFlowCapability.modifierOf(tile);
    if (!own) return true; // no river on the tile
    const pos = placement.getPosition();
    const riverStart = state.hasCapability(RiverCapability as never);
    const partsAt = (x: number, y: number): FlowPart[] | null => {
      if (x === pos.x && y === pos.y) return RiverFlowCapability.boardParts(own, placement.getRotation(), false);
      const pt = state.getPlacedTile(new Position(x, y));
      if (!pt) return null;
      const mod = RiverFlowCapability.modifierOf(pt.getTile());
      // the River: the river ends of the start tile are its source (the spring, or the fork drawn first)
      const isStart = riverStart && x === 0 && y === 0;
      return mod ? RiverFlowCapability.boardParts(mod, pt.getRotation(), isStart) : [];
    };
    return isFlowConsistent(partsAt, pos.x, pos.y);
  }

  static modifierOf(tile: Tile): RiverFlowModifier | null {
    for (const m of tile.getTileModifiers()) if (m instanceof RiverFlowModifier) return m;
    return null;
  }

  /** The tile's river parts on the board (rotated). */
  static boardParts(mod: RiverFlowModifier, rot: Rotation, isRiverStart: boolean): FlowPart[] {
    const side = (l: Location): Side => l.rotateCW(rot).toString() as Side;
    return mod.parts.map((p) => ({
      sides: p.sides.map(side),
      flow: p.flow ? side(p.flow) : null,
      // the River start tile is the source: a directed fork placed there keeps its own flow
      end: p.sides.length === 1 ? (isRiverStart && !p.dir ? "spring" : p.end) : null,
      // in / out does not change with rotation
      dir: p.dir,
    }));
  }
}

Capability.register(RiverFlowCapability);
