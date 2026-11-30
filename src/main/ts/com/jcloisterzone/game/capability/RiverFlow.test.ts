// River flow (Cliffs and Waterfalls) — the pure check. Coordinates: x grows east, y grows south.
import { describe, it, expect } from "vitest";
import { isFlowConsistent, type EndKind, type FlowPart, type Side } from "./RiverFlow.js";

type Board = Record<string, FlowPart[]>;

const through = (a: Side, b: Side, flow: Side | null = null): FlowPart => ({ sides: [a, b], flow, end: null });
const end = (side: Side, kind: EndKind): FlowPart => ({ sides: [side], flow: null, end: kind });
const spring = (side: Side) => end(side, "spring");
const lake = (side: Side) => end(side, "lake");
/** a fork tile: its branches meet in the centre */
const fork = (...sides: Side[]): FlowPart[] => sides.map((s) => end(s, "junction"));

const check = (board: Board, x: number, y: number): boolean =>
  isFlowConsistent((bx, by) => board[`${bx},${by}`] ?? null, x, y);

describe("river flow: waterfalls, springs and lakes", () => {
  it("a waterfall must flow away from the spring", () => {
    expect(check({ "0,0": [spring("E")], "1,0": [through("W", "E", "E")] }, 1, 0)).toBe(true);
    expect(check({ "0,0": [spring("E")], "1,0": [through("W", "E", "W")] }, 1, 0)).toBe(false);
  });

  it("a waterfall must flow into the lake", () => {
    expect(check({ "1,0": [through("W", "E", "E")], "2,0": [lake("W")] }, 1, 0)).toBe(true);
    expect(check({ "1,0": [through("W", "E", "W")], "2,0": [lake("W")] }, 1, 0)).toBe(false);
  });

  it("a spring or lake placed later must respect a waterfall already there", () => {
    // waterfall flowing east; a spring placed east of it (downstream) is illegal, a lake is fine
    expect(check({ "1,0": [through("W", "E", "E")], "2,0": [spring("W")] }, 2, 0)).toBe(false);
    expect(check({ "1,0": [through("W", "E", "E")], "2,0": [lake("W")] }, 2, 0)).toBe(true);
  });

  it("follows the river around curves and across plain river tiles", () => {
    // spring (0,0) → (1,0) curve W-S → (1,1) waterfall N-S flowing S: away from the spring
    const board = (flow: Side): Board => ({
      "0,0": [spring("E")],
      "1,0": [through("W", "S")],
      "1,1": [through("N", "S", flow)],
    });
    expect(check(board("S"), 1, 1)).toBe(true);
    expect(check(board("N"), 1, 1)).toBe(false);
  });

  it("two waterfalls on one river must agree", () => {
    expect(check({ "0,0": [through("W", "E", "E")], "1,0": [through("W", "E", "E")] }, 1, 0)).toBe(true);
    expect(check({ "0,0": [through("W", "E", "E")], "1,0": [through("W", "E", "W")] }, 1, 0)).toBe(false);
  });

  it("a river without a waterfall keeps the free rules (spring to spring is fine)", () => {
    expect(check({ "0,0": [spring("E")], "1,0": [through("W", "E")], "2,0": [spring("W")] }, 2, 0)).toBe(true);
  });

  it("two separate rivers on one tile are separate networks", () => {
    // N-S river with a waterfall (fine), W-E river from spring to spring without one (free)
    const board: Board = {
      "0,0": [through("N", "S", "S"), through("W", "E")],
      "-1,0": [spring("E")],
      "1,0": [spring("W")],
    };
    expect(check(board, 0, 0)).toBe(true);
  });
});

describe("river flow: a directed fork (each branch has a defined flow)", () => {
  // <river flow="S">N</river> <river flow="S">W</river> <river flow="S">S</river>:
  // N and W bring the water in, it leaves through S
  const branch = (side: Side, dir: "in" | "out"): FlowPart => ({ sides: [side], flow: null, end: "junction", dir });
  const directedFork = (): FlowPart[] => [branch("N", "in"), branch("W", "in"), branch("S", "out")];

  it("N and W take only a spring, S only a lake", () => {
    expect(check({ "0,0": directedFork(), "0,-1": [spring("S")] }, 0, -1)).toBe(true);
    expect(check({ "0,0": directedFork(), "0,-1": [lake("S")] }, 0, -1)).toBe(false);
    expect(check({ "0,0": directedFork(), "-1,0": [spring("E")] }, -1, 0)).toBe(true);
    expect(check({ "0,0": directedFork(), "-1,0": [lake("E")] }, -1, 0)).toBe(false);
    expect(check({ "0,0": directedFork(), "0,1": [lake("N")] }, 0, 1)).toBe(true);
    expect(check({ "0,0": directedFork(), "0,1": [spring("N")] }, 0, 1)).toBe(false);
  });

  it("or another fork: flowing away into N, flowing in from S", () => {
    // a second directed fork north whose S branch is its OUT: it flows into our N — fine
    const northOut: FlowPart[] = [branch("N", "in"), branch("E", "in"), branch("S", "out")];
    expect(check({ "0,0": directedFork(), "0,-1": northOut }, 0, -1)).toBe(true);
    // turned around, its S branch is an IN: both would take the water — illegal
    const northIn: FlowPart[] = [branch("S", "in"), branch("E", "in"), branch("N", "out")];
    expect(check({ "0,0": directedFork(), "0,-1": northIn }, 0, -1)).toBe(false);
    // a fork south: its N branch must bring the water in
    const southIn: FlowPart[] = [branch("N", "in"), branch("W", "in"), branch("S", "out")];
    expect(check({ "0,0": directedFork(), "0,1": southIn }, 0, 1)).toBe(true);
  });

  it("a waterfall next to it must follow its flow", () => {
    expect(check({ "0,0": directedFork(), "0,1": [through("N", "S", "S")] }, 0, 1)).toBe(true);
    expect(check({ "0,0": directedFork(), "0,1": [through("N", "S", "N")] }, 0, 1)).toBe(false);
  });

  it("an undecided fork after it gets the inflow it needs", () => {
    // undirected fork south (N, E, W): our S flows into its N; its other branches stay open
    expect(check({ "0,0": directedFork(), "0,1": fork("N", "E", "W") }, 0, 1)).toBe(true);
  });
});

describe("river flow: junctions (decided by play, need one inflow and one outflow)", () => {
  // spring (0,0) → waterfall (1,0) flowing E into the fork at (2,0) with branches W, N, E
  const base = (): Board => ({
    "0,0": [spring("E")],
    "1,0": [through("W", "E", "E")],
    "2,0": fork("W", "N", "E"),
  });

  it("other branches still open: fine", () => {
    expect(check(base(), 2, 0)).toBe(true);
  });

  it("one branch in from a spring, one out to a lake: the last branch may go either way", () => {
    const b = { ...base(), "3,0": [lake("W")] };
    expect(check(b, 3, 0)).toBe(true);
    const withSpring = { ...b, "2,-1": [spring("S")] }; // a second inflow: still has the outflow east
    expect(check(withSpring, 2, -1)).toBe(true);
  });

  it("all branches flowing in is illegal: the last one must lead to a lake", () => {
    const b = { ...base(), "3,0": [spring("W")], "2,-1": [spring("S")] };
    expect(check(b, 2, -1)).toBe(false);
    const ok = { ...base(), "3,0": [spring("W")], "2,-1": [lake("S")] };
    expect(check(ok, 2, -1)).toBe(true);
  });

  it("all branches flowing out is illegal too (needs an inflow)", () => {
    // waterfall west of the fork flowing W (out), lakes on the other two branches
    const b: Board = {
      "1,0": [through("W", "E", "W")],
      "2,0": fork("W", "N", "E"),
      "3,0": [lake("W")],
      "2,-1": [lake("S")],
    };
    expect(check(b, 2, -1)).toBe(false);
  });

  it("forks joined by a river without a waterfall: the stretch can only flow one way", () => {
    // J1 (0,0) W/E and J2 (2,0) W/E joined by a plain stretch (1,0).
    // J1 gets its inflow from a waterfall in the west, so the stretch must flow J1 → J2 (J1's outflow).
    const board = (eastEnd: FlowPart): Board => ({
      "-1,0": [through("W", "E", "E")],
      "0,0": fork("W", "E"),
      "1,0": [through("W", "E")],
      "2,0": fork("W", "E"),
      "3,0": [eastEnd],
    });
    // J2 then has the stretch as inflow and needs its outflow east: a lake is fine, a spring is not
    expect(check(board(lake("W")), 3, 0)).toBe(true);
    expect(check(board(spring("W")), 3, 0)).toBe(false);
  });

  it("an open branch keeps a junction satisfiable", () => {
    const b: Board = {
      "-1,0": [through("W", "E", "E")],
      "0,0": fork("W", "E", "S"),
      "1,0": [spring("W")],
      // S branch open: it can still become the outflow
    };
    expect(check(b, 1, 0)).toBe(true);
  });
});
