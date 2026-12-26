import { describe, expect, it } from "vitest";
import { sequenceBlocks } from "@/lib/sequencing";

describe("start times for imported timed plans", () => {
  it("syncs weapon lanes at shared blocks", () => {
    const seq = sequenceBlocks([
      { scope: "shared", weapons: [], duration: 15 },
      { scope: "weapon", weapons: ["foil"], duration: 20 },
      { scope: "weapon", weapons: ["foil"], duration: 20 },
      { scope: "weapon", weapons: ["epee"], duration: 30 },
      { scope: "weapon", weapons: ["saber"], duration: 40 },
      { scope: "shared", weapons: [], duration: 10 },
    ] as const);
    expect(seq.map((b) => b.start)).toEqual([0, 15, 35, 15, 15, 55]);
  });

  it("respects explicit starts", () => {
    const seq = sequenceBlocks([
      { scope: "shared", weapons: [], duration: 10 },
      { scope: "weapon", weapons: ["foil"], duration: 10, start: 30 },
      { scope: "weapon", weapons: ["foil"], duration: 10 },
    ]);
    expect(seq.map((b) => b.start)).toEqual([0, 30, 40]);
  });
});
