// A new game's starting configuration is turned by a random quarter turn (GAME_SETUP
// `randomStartRotation`), never a Count of Carcassonne one. See StartRotation.ts.
import { describe, it, expect } from "vitest";
import { GameSetupMessage } from "../io/message/GameSetupMessage.js";
import { rotateStartConfiguration } from "./StartRotation.js";

function item(tile: string, x: number, y: number, rotation: number): GameSetupMessage.PlacedTileItem {
  const it = new GameSetupMessage.PlacedTileItem();
  it.tile = tile;
  it.x = x;
  it.y = y;
  it.rotation = rotation;
  return it;
}

// initialRandom r gives the quarter turn trunc(r * 4)
const R0 = 0.1;
const R90 = 0.3;
const R180 = 0.6;
const R270 = 0.9;

describe("rotateStartConfiguration", () => {
  const spielDoch = () => [item("SD/CC", 0, 0, 0), item("SD/RRR", 1, 0, 270)];

  it("turns positions clockwise around 0,0 and adds the turn to each tile", () => {
    const r = rotateStartConfiguration(spielDoch(), R90)!;
    expect(r.rotation).toBe(90);
    expect(r.start.map((s) => [s.tile, s.x, s.y, s.rotation])).toEqual([
      ["SD/CC", 0, 0, 90],
      ["SD/RRR", 0, 1, 0],
    ]);
  });

  it("covers every quarter turn", () => {
    expect(rotateStartConfiguration(spielDoch(), R0)!.start.map((s) => [s.x, s.y, s.rotation])).toEqual([
      [0, 0, 0],
      [1, 0, 270],
    ]);
    expect(rotateStartConfiguration(spielDoch(), R180)!.start.map((s) => [s.x, s.y, s.rotation])).toEqual([
      [0, 0, 180],
      [-1, 0, 90],
    ]);
    expect(rotateStartConfiguration(spielDoch(), R270)!.start.map((s) => [s.x, s.y, s.rotation])).toEqual([
      [0, 0, 270],
      [0, -1, 180],
    ]);
  });

  it("turns a single start tile too", () => {
    const r = rotateStartConfiguration([item("BA/RCr", 0, 0, 0)], R180)!;
    expect(r.start.map((s) => [s.x, s.y, s.rotation])).toEqual([[0, 0, 180]]);
  });

  it("never turns a Count of Carcassonne configuration", () => {
    const count = [item("CO/1", -2, -1, 0), item("CO/7", 0, 0, 0), item("RI/s", 2, -1, 0)];
    expect(rotateStartConfiguration(count, R90)).toBeNull();
  });

  it("is the same for the same initialRandom (every player's engine agrees)", () => {
    expect(rotateStartConfiguration(spielDoch(), 0.4242)).toEqual(rotateStartConfiguration(spielDoch(), 0.4242));
  });
});
