import { describe, expect, it } from "vitest";
import { SpatialPartitioning } from "./spatial.js";
import { MovementUpdateSchema, type ServerPlayer } from "./types.js";

function makePlayer(id: string, x: number, z: number): ServerPlayer {
  return {
    id,
    userId: id,
    workspaceId: "ws-1",
    name: id,
    color: "#c8f560",
    x,
    z,
    rotation: 0,
    animation: "idle",
    status: "available",
    socketId: `sock-${id}`,
    updatedAt: Date.now(),
  };
}

describe("SpatialPartitioning & MovementUpdateSchema", () => {
  it("queries players in current and adjacent 8 cells only", () => {
    const spatial = new SpatialPartitioning(10);
    spatial.updatePlayer(makePlayer("p-near", 2, 2));
    spatial.updatePlayer(makePlayer("p-adj", 12, 5));
    spatial.updatePlayer(makePlayer("p-far", 35, 35));

    const nearby = spatial.getNearbyPlayerIds(1, 1);
    expect(nearby).toContain("p-near");
    expect(nearby).toContain("p-adj");
    expect(nearby).not.toContain("p-far");
  });

  it("removes players cleanly across cells", () => {
    const spatial = new SpatialPartitioning(10);
    const p1 = makePlayer("p1", 1, 1);
    spatial.updatePlayer(p1);
    spatial.updatePlayer({ ...p1, x: 25, z: 25 });
    expect(spatial.getNearbyPlayerIds(1, 1)).not.toContain("p1");
    expect(spatial.getNearbyPlayerIds(25, 25)).toContain("p1");

    spatial.removePlayer("p1");
    expect(spatial.getNearbyPlayerIds(25, 25)).not.toContain("p1");
  });

  it("validates bounded movement payloads", () => {
    expect(
      MovementUpdateSchema.safeParse({ x: 4, z: -2, rotation: 1.57, animation: "walking", status: "available" }).success,
    ).toBe(true);
    expect(MovementUpdateSchema.safeParse({ x: 999, z: 0, rotation: 0 }).success).toBe(false);
  });
});
