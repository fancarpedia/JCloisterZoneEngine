import { describe, it, expect } from "vitest";
import { Position } from "../board/Position.js";
import { Rotation } from "../board/Rotation.js";
import { PlacementOption } from "../board/PlacementOption.js";
import { FamiliesCapability } from "../game/capability/FamiliesCapability.js";
import { FamiliesModifier } from "../feature/modifier/FamiliesModifier.js";
import { loadFixture, replayFixture } from "./fixture-replay.test-helper.js";

// Family Feud (wikicarpedia): merging family colours and the tile placement filter.
// The replays that prove the same rules in play are in engine-tests/family-feud/.

const merge = (a: string | null, b: string | null) => FamiliesCapability.FAMILY.mergeValues(a, b);

describe("Family Feud families", () => {
  it("merge: a grey Gambler's Luck token takes the other colour", () => {
    expect(merge("grey", "orange")).toBe("orange");
    expect(merge("orange", "grey")).toBe("orange");
    expect(merge("grey", "blue")).toBe("blue");
    expect(merge("blue", "grey")).toBe("blue");
    expect(merge("grey", "grey")).toBe("grey");
  });

  it("merge: the same colour stays, different colours conflict, no colour takes the other", () => {
    expect(merge("orange", "orange")).toBe("orange");
    expect(merge("blue", "blue")).toBe("blue");
    expect(merge("orange", "blue")).toBe(FamiliesModifier.CONFLICT);
    expect(merge("blue", "orange")).toBe(FamiliesModifier.CONFLICT);
    expect(merge(null, "orange")).toBe("orange");
    expect(merge("blue", null)).toBe("blue");
  });

  it("placement: family-feud/cccc+= next to a blue and an orange city is allowed only with each half on its own family", () => {
    // family-feud-two-families-side-by-side: after 6 messages Alice holds cccc+=; (1,-1) has the open
    // blue city on its west side and the open orange city on its south side
    const state = replayFixture(loadFixture("family-feud", "family-feud-two-families-side-by-side"), 6);
    const tile = state.getDrawnTile()!;
    expect(tile.getId()).toBe("family-feud/cccc+=");
    const allowed = (rot: Rotation) =>
      new FamiliesCapability().isTilePlacementAllowed(state, tile, new PlacementOption(new Position(1, -1), rot, null));
    expect(allowed(Rotation.R180)).toBe(true); // blue half west, orange half south
    expect(allowed(Rotation.R0)).toBe(false); // orange half west joins blue
    expect(allowed(Rotation.R90)).toBe(false); // blue half also south, joins orange
    expect(allowed(Rotation.R270)).toBe(false); // orange half west and south
  });
});
