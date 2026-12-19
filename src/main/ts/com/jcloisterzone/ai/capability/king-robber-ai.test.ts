// King & Robber for the AI: KingAiCapability and RobberAiCapability.
import { describe, it, expect } from "vitest";
import { AiCapabilities } from "./index.js";

const BASE = { "small-follower": 7, farmers: true };

describe("the AI is offered for King & Robber", () => {
  it("with every scoring rule", () => {
    for (const scoring of ["default", "10/20", "15/40", "continuously"]) {
      const s = AiCapabilities.support({ ...BASE, king: true, robber: true }, { "king-and-robber-scoring": scoring });
      expect(s.ok, scoring).toBe(true);
    }
  });

  it("with the King or the Robber alone", () => {
    const king = AiCapabilities.support({ ...BASE, king: true }).capabilities.map((c) => c.id);
    expect(king).toContain("king");
    expect(king).not.toContain("robber");
    const robber = AiCapabilities.support({ ...BASE, robber: true }).capabilities.map((c) => c.id);
    expect(robber).toContain("robber");
    expect(robber).not.toContain("king");
  });
});
