/**
 * River flow (Cliffs and Waterfalls): does a river network still allow water to flow from its
 * springs to its lakes? A pure check over an abstract board, used by RiverFlowCapability.
 *
 * Model
 * - A tile holds river PARTS. A part has 2 sides (a stretch the water passes through; a WATERFALL
 *   when it has a `flow` side = where the water leaves) or 1 side (an END: spring, lake, a branch
 *   of a junction, or "free" = no known kind).
 * - Parts joined across tile edges form SEGMENTS: a run of 2-sided parts between two endpoints.
 *   An endpoint is a 1-sided part, an OPEN edge (no tile placed there yet), or nothing (a loop).
 * - A segment flows one way. Waterfalls fix it; a spring endpoint makes it flow away from the
 *   spring, a lake endpoint into the lake. Anything else is still undecided — players decide it
 *   later by what they place.
 * - JUNCTION: the 1-sided branches of a fork tile meet in its centre. Every junction needs at
 *   least one branch flowing IN and one flowing OUT (two springs → fork → one lake, or one spring
 *   → fork → two lakes; the players decide). An open-ended branch is still free.
 *   A DIRECTED fork defines the flow of each branch (`dir`: in / out) — such a branch fixes its
 *   segment like a lake (in) or a spring (out) does.
 * - Only networks containing a waterfall or a directed fork are restricted; others keep the free
 *   river rules.
 *
 * A placement is legal when no segment is forced both ways and the undecided segments can still
 * be given directions so that every junction keeps an inflow and an outflow (a small backtracking
 * search — river networks are tiny).
 */

export type Side = "N" | "E" | "S" | "W";
export type EndKind = "spring" | "lake" | "junction" | "free";

/** A river part on the board: its board sides (already rotated). */
export interface FlowPart {
  sides: Side[];
  /** 2-sided parts: the side where the water leaves (a waterfall), else null */
  flow: Side | null;
  /** 1-sided parts: what this end is */
  end: EndKind | null;
  /** a junction branch with a DEFINED flow (a directed fork): water leaves the tile through it
   *  ("out") or comes in through it ("in"); undefined/null = decided in play */
  dir?: "in" | "out" | null;
}

/** The river parts of the tile at (x, y), or null when no tile is placed there. */
export type PartsAt = (x: number, y: number) => FlowPart[] | null;

const DX: Record<Side, number> = { N: 0, E: 1, S: 0, W: -1 };
const DY: Record<Side, number> = { N: -1, E: 0, S: 1, W: 0 };
const OPPOSITE: Record<Side, Side> = { N: "S", E: "W", S: "N", W: "E" };

interface PartRef {
  x: number;
  y: number;
  i: number;
  part: FlowPart;
  key: string;
}

type Endpoint =
  | { kind: "open" }
  | { kind: "none" }
  | { kind: "end"; ref: PartRef };

interface Segment {
  a: Endpoint;
  b: Endpoint;
  /** directions the waterfalls / springs / lakes allow: +1 = a → b, -1 = b → a */
  forced: Set<1 | -1>;
}

const keyOf = (x: number, y: number, i: number): string => `${x},${y}#${i}`;
const tileKey = (x: number, y: number): string => `${x},${y}`;

class Board {
  private readonly cache = new Map<string, FlowPart[] | null>();
  constructor(private readonly partsAt: PartsAt) {}

  parts(x: number, y: number): FlowPart[] | null {
    const k = tileKey(x, y);
    if (!this.cache.has(k)) this.cache.set(k, this.partsAt(x, y));
    return this.cache.get(k)!;
  }

  ref(x: number, y: number, i: number): PartRef {
    return { x, y, i, part: this.parts(x, y)![i], key: keyOf(x, y, i) };
  }

  /** What lies across `side` of (x, y): the part there joined to this side, or null = open edge. */
  across(x: number, y: number, side: Side): PartRef | null {
    const nx = x + DX[side];
    const ny = y + DY[side];
    const parts = this.parts(nx, ny);
    if (!parts) return null;
    const back = OPPOSITE[side];
    const i = parts.findIndex((p) => p.sides.includes(back));
    // a placed tile without a river on that side cannot happen (river edges match river edges);
    // treat it as an open edge rather than failing
    return i < 0 ? null : this.ref(nx, ny, i);
  }
}

/** All parts connected to `start`: along the river and through junctions. */
function component(board: Board, start: PartRef): PartRef[] {
  const seen = new Map<string, PartRef>();
  const queue: PartRef[] = [start];
  while (queue.length) {
    const r = queue.pop()!;
    if (seen.has(r.key)) continue;
    seen.set(r.key, r);
    for (const side of r.part.sides) {
      const n = board.across(r.x, r.y, side);
      if (n && !seen.has(n.key)) queue.push(n);
    }
    if (r.part.end === "junction") {
      board.parts(r.x, r.y)!.forEach((p, i) => {
        if (p.end === "junction" && !seen.has(keyOf(r.x, r.y, i))) queue.push(board.ref(r.x, r.y, i));
      });
    }
  }
  return [...seen.values()];
}

const isThrough = (p: FlowPart): boolean => p.sides.length === 2;
const otherSide = (p: FlowPart, side: Side): Side => (p.sides[0] === side ? p.sides[1] : p.sides[0]);

/** Split a component into segments. */
function segments(board: Board, parts: PartRef[]): Segment[] {
  const out: Segment[] = [];
  const visited = new Set<string>(); // 2-sided parts already in a segment
  const endPairs = new Set<string>(); // segments of length 0 (two ends facing each other)

  // Walk from the endpoint `a`, leaving tile (x, y) through `side`.
  const walk = (a: Endpoint, x: number, y: number, side: Side, forced: Set<1 | -1>): Segment => {
    for (;;) {
      const n = board.across(x, y, side);
      if (!n) return { a, b: { kind: "open" }, forced };
      if (!isThrough(n.part)) return { a, b: { kind: "end", ref: n }, forced };
      if (visited.has(n.key)) return { a, b: { kind: "none" }, forced }; // closed a loop
      visited.add(n.key);
      const exit = otherSide(n.part, OPPOSITE[side]);
      if (n.part.flow) forced.add(n.part.flow === exit ? 1 : -1);
      x = n.x;
      y = n.y;
      side = exit;
    }
  };

  // 1) from every end (spring, lake, junction branch, free end)
  for (const r of parts) {
    if (isThrough(r.part)) continue;
    const side = r.part.sides[0];
    const n = board.across(r.x, r.y, side);
    if (n && isThrough(n.part) && visited.has(n.key)) continue; // found from its other end
    if (n && !isThrough(n.part)) {
      const pair = [r.key, n.key].sort().join("|");
      if (endPairs.has(pair)) continue;
      endPairs.add(pair);
    }
    out.push(walk({ kind: "end", ref: r }, r.x, r.y, side, new Set()));
  }
  // 2) runs of 2-sided parts with an open end (and no end part on the other side)
  for (const r of parts) {
    if (!isThrough(r.part) || visited.has(r.key)) continue;
    const openSide = r.part.sides.find((s) => board.across(r.x, r.y, s) === null);
    if (!openSide) continue;
    visited.add(r.key);
    const exit = otherSide(r.part, openSide);
    const forced = new Set<1 | -1>();
    if (r.part.flow) forced.add(r.part.flow === exit ? 1 : -1);
    out.push(walk({ kind: "open" }, r.x, r.y, exit, forced));
  }
  // 3) what is left is a loop of 2-sided parts
  for (const r of parts) {
    if (!isThrough(r.part) || visited.has(r.key)) continue;
    visited.add(r.key);
    const exit = r.part.sides[1];
    const forced = new Set<1 | -1>();
    if (r.part.flow) forced.add(r.part.flow === exit ? 1 : -1);
    out.push(walk({ kind: "none" }, r.x, r.y, exit, forced));
  }
  return out;
}

/** What an endpoint requires of its segment's direction (+1 = a → b), from the a or b side. */
function endpointRequirement(e: Endpoint, atA: boolean): 1 | -1 | null {
  if (e.kind !== "end") return null;
  const { end, dir } = e.ref.part;
  // water flows away from a spring, and away from a directed fork through its "out" branch
  if (end === "spring" || (end === "junction" && dir === "out")) return atA ? 1 : -1;
  // and into a lake, or into a directed fork through its "in" branch
  if (end === "lake" || (end === "junction" && dir === "in")) return atA ? -1 : 1;
  return null;
}

/** A part that gives its network a direction: a waterfall or a directed fork branch. */
const isDirected = (p: FlowPart): boolean => !!p.flow || !!p.dir;

const junctionOf = (e: Endpoint): string | null =>
  e.kind === "end" && e.ref.part.end === "junction" ? tileKey(e.ref.x, e.ref.y) : null;

interface JunctionNeed {
  inFixed: number;
  outFixed: number;
}

/**
 * Is the river around the tile at (x, y) consistent? Checks the network(s) the tile's river parts
 * belong to (only those containing a waterfall are restricted).
 */
export function isFlowConsistent(partsAt: PartsAt, x: number, y: number): boolean {
  const board = new Board(partsAt);
  const tileParts = board.parts(x, y);
  if (!tileParts || tileParts.length === 0) return true;

  const checked = new Set<string>();
  for (let i = 0; i < tileParts.length; i++) {
    if (checked.has(keyOf(x, y, i))) continue;
    // each separate river through this tile is its own network (e.g. two rivers crossing a tile)
    const comp = component(board, board.ref(x, y, i));
    for (const r of comp) checked.add(r.key);
    if (!comp.some((r) => isDirected(r.part))) continue; // no waterfall / directed fork: free river rules
    if (!componentConsistent(board, comp)) return false;
  }
  return true;
}

function componentConsistent(board: Board, comp: PartRef[]): boolean {
  const segs = segments(board, comp);

  // fixed directions: waterfalls plus spring / lake endpoints
  const dirs: Array<1 | -1 | null> = [];
  for (const s of segs) {
    const forced = new Set(s.forced);
    const ra = endpointRequirement(s.a, true);
    const rb = endpointRequirement(s.b, false);
    if (ra) forced.add(ra);
    if (rb) forced.add(rb);
    if (forced.size > 1) return false; // e.g. a waterfall flowing towards a spring
    dirs.push(forced.size === 1 ? [...forced][0] : null);
  }

  // junctions: fixed inflows / outflows and the undecided segments touching them
  const needs = new Map<string, JunctionNeed>();
  const need = (j: string): JunctionNeed => {
    let n = needs.get(j);
    if (!n) {
      n = { inFixed: 0, outFixed: 0 };
      needs.set(j, n);
    }
    return n;
  };
  const free: number[] = [];
  segs.forEach((s, idx) => {
    const ja = junctionOf(s.a);
    const jb = junctionOf(s.b);
    if (ja) need(ja);
    if (jb) need(jb);
    const d = dirs[idx];
    if (d === null) {
      if (ja || jb) free.push(idx);
      return;
    }
    // +1 = a → b: the water leaves junction a and enters junction b
    if (ja) {
      if (d === 1) need(ja).outFixed++;
      else need(ja).inFixed++;
    }
    if (jb) {
      if (d === 1) need(jb).inFixed++;
      else need(jb).outFixed++;
    }
  });
  if (needs.size === 0) return true;

  // undecided segments still to assign, per junction (a loop back into the same junction counts
  // as both an inflow and an outflow whichever way it goes)
  const freeCount = new Map<string, number>();
  for (const idx of free) {
    const ja = junctionOf(segs[idx].a);
    const jb = junctionOf(segs[idx].b);
    if (ja && ja === jb) {
      need(ja).inFixed++;
      need(ja).outFixed++;
      continue;
    }
    if (ja) freeCount.set(ja, (freeCount.get(ja) ?? 0) + 1);
    if (jb) freeCount.set(jb, (freeCount.get(jb) ?? 0) + 1);
  }
  const vars = free.filter((idx) => {
    const ja = junctionOf(segs[idx].a);
    return !(ja && ja === junctionOf(segs[idx].b));
  });

  const satisfiable = (j: string): boolean => {
    const n = needs.get(j)!;
    const f = freeCount.get(j) ?? 0;
    const missing = (n.inFixed > 0 ? 0 : 1) + (n.outFixed > 0 ? 0 : 1);
    return missing <= f;
  };

  const search = (k: number): boolean => {
    for (const j of needs.keys()) if (!satisfiable(j)) return false;
    if (k === vars.length) return true;
    const s = segs[vars[k]];
    const ja = junctionOf(s.a);
    const jb = junctionOf(s.b);
    for (const d of [1, -1] as const) {
      // apply: +1 → out of a, into b
      if (ja) {
        freeCount.set(ja, freeCount.get(ja)! - 1);
        if (d === 1) needs.get(ja)!.outFixed++;
        else needs.get(ja)!.inFixed++;
      }
      if (jb) {
        freeCount.set(jb, freeCount.get(jb)! - 1);
        if (d === 1) needs.get(jb)!.inFixed++;
        else needs.get(jb)!.outFixed++;
      }
      const ok = search(k + 1);
      // undo
      if (ja) {
        freeCount.set(ja, freeCount.get(ja)! + 1);
        if (d === 1) needs.get(ja)!.outFixed--;
        else needs.get(ja)!.inFixed--;
      }
      if (jb) {
        freeCount.set(jb, freeCount.get(jb)! + 1);
        if (d === 1) needs.get(jb)!.inFixed--;
        else needs.get(jb)!.outFixed--;
      }
      if (ok) return true;
    }
    return false;
  };
  return search(0);
}
