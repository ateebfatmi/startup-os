import { describe, expect, it } from "vitest";
import type { PlayerSnapshot } from "@/features/virtual-office/types";
import { computeProximityGroup, computeSpatialGain, SPOTLIGHT_POS } from "./use-proximity-audio";

const player = (id: string, x: number, z = 0): PlayerSnapshot => ({ id, name: id, x, z, rotation: 0, updatedAt: 1, color: "#58a77b" });

describe("proximity grouping", () => {
  it("forms the same deterministic room for every nearby member", () => {
    const players = [player("local-a", 0), player("local-b", 2), player("local-c", 3)];
    const first = computeProximityGroup(players, "local-a", null);
    const second = computeProximityGroup(players, "local-c", null);
    expect(first?.roomId).toBe(second?.roomId);
    expect(first?.memberIds).toEqual(["local-a", "local-b", "local-c"]);
  });

  it("uses hysteresis to avoid rapid group switching at the boundary", () => {
    const close = [player("local-a", 0), player("local-b", 3)];
    const active = computeProximityGroup(close, "local-a", null);
    expect(computeProximityGroup([player("local-a", 0), player("local-b", 4)], "local-a", active)?.memberIds).toContain("local-b");
    expect(computeProximityGroup([player("local-a", 0), player("local-b", 4.8)], "local-a", active)).toBeNull();
  });

  it("excludes ghost players and disconnects when local player pauses audio", () => {
    const ghostPeer: PlayerSnapshot = { ...player("local-b", 1), isGhost: true };
    const dndPeer: PlayerSnapshot = { ...player("local-c", 1), status: "do_not_disturb" };
    expect(computeProximityGroup([player("local-a", 0), ghostPeer, dndPeer], "local-a", null)).toBeNull();
    expect(computeProximityGroup([{ ...player("local-a", 0), status: "do_not_disturb" }, player("local-b", 1)], "local-a", null)).toBeNull();
    expect(computeProximityGroup([player("local-a", 0), player("local-b", 1)], "local-a", null, { paused: true })).toBeNull();
  });

  it("supports tight quiet mode radius", () => {
    const players = [player("local-a", 0), player("local-b", 2.0)];
    expect(computeProximityGroup(players, "local-a", null, { enterRadius: 1.15, exitRadius: 1.65 })).toBeNull();
    expect(computeProximityGroup([player("local-a", 0), player("local-b", 0.9)], "local-a", null, { enterRadius: 1.15, exitRadius: 1.65 })?.memberIds).toEqual(["local-a", "local-b"]);
  });

  it("connects the entire office when any participant stands on Town Hall Spotlight", () => {
    const speaker = player("local-a", SPOTLIGHT_POS.x, SPOTLIGHT_POS.z);
    const farTeammate = player("local-b", 12, 8);
    const ghostTeammate: PlayerSnapshot = { ...player("local-c", 4, 4), isGhost: true };
    const group = computeProximityGroup([speaker, farTeammate, ghostTeammate], "local-a", null, { spotlightActive: true });
    expect(group?.roomId).toBe("proximity-townhall-spotlight");
    expect(group?.memberIds).toEqual(["local-a", "local-b"]);
  });

  it("attenuates spatial gain by distance and keeps full volume in spotlight", () => {
    expect(computeSpatialGain(0.5)).toBe(1);
    expect(computeSpatialGain(2.6)).toBeGreaterThan(0.3);
    expect(computeSpatialGain(2.6)).toBeLessThan(0.7);
    expect(computeSpatialGain(4.4)).toBe(0);
    expect(computeSpatialGain(20, 4.4, true)).toBe(1);
    expect(computeSpatialGain(Number.NaN)).toBe(1);
    expect(computeSpatialGain(-1)).toBe(1);
    expect(computeSpatialGain(2.0, 0.8)).toBe(0);
  });
});
