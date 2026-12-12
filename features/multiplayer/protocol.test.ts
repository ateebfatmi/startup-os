import { describe, expect, it } from "vitest";
import { isPlayerSnapshot, normalizeSnapshot, snapshotChanged } from "./protocol";
import type { PlayerSnapshot } from "@/features/virtual-office/types";

const snapshot: PlayerSnapshot = {
  id: "player-123",
  name: "Ateeb",
  x: 1,
  z: 2,
  rotation: 0,
  updatedAt: 1_000,
  color: "#58a77b",
};

describe("multiplayer protocol", () => {
  it("accepts valid snapshots and rejects out-of-bounds payloads", () => {
    expect(isPlayerSnapshot(snapshot)).toBe(true);
    expect(isPlayerSnapshot({ ...snapshot, x: 100 })).toBe(false);
    expect(isPlayerSnapshot({ ...snapshot, color: "red" })).toBe(false);
    expect(isPlayerSnapshot({ ...snapshot, roomId: "not-a-real-room" })).toBe(false);
    expect(isPlayerSnapshot({ ...snapshot, name: "   " })).toBe(false);
    expect(isPlayerSnapshot({ ...snapshot, hairColor: "not-hex" })).toBe(false);
    expect(isPlayerSnapshot({ ...snapshot, skinTone: "rgb(0,0,0)" })).toBe(false);
    expect(isPlayerSnapshot({ ...snapshot, activeAppStatus: "a".repeat(61) })).toBe(false);
    expect(isPlayerSnapshot({ ...snapshot, roomId: "conference-room" })).toBe(true);
  });

  it("normalizes names, statuses, and rotations", () => {
    const normalized = normalizeSnapshot({ ...snapshot, name: "  Teammate\u0007  ", activeAppStatus: "Focusing\u0000", rotation: Math.PI * 3 });
    expect(normalized.name).toBe("Teammate");
    expect(normalized.activeAppStatus).toBe("Focusing");
    expect(normalized.rotation).toBeCloseTo(Math.PI);
    expect(normalizeSnapshot({ ...snapshot, name: "   " }).name).toBe("Teammate");
  });

  it("rate limits stationary snapshots by ignoring insignificant change", () => {
    expect(snapshotChanged(snapshot, { ...snapshot, x: 1.005, updatedAt: 2_000 })).toBe(false);
    expect(snapshotChanged(snapshot, { ...snapshot, x: 1.1, updatedAt: 2_000 })).toBe(true);
    expect(snapshotChanged(snapshot, { ...snapshot, status: "focus", updatedAt: 2_000 })).toBe(true);
    expect(snapshotChanged(snapshot, { ...snapshot, color: "#6c86d9", updatedAt: 2_000 })).toBe(true);
    expect(snapshotChanged(snapshot, { ...snapshot, isGhost: true, updatedAt: 2_000 })).toBe(true);
    expect(snapshotChanged(snapshot, { ...snapshot, isDancing: true, updatedAt: 2_000 })).toBe(true);
    expect(snapshotChanged(snapshot, { ...snapshot, activeAppStatus: "VS Code", updatedAt: 2_000 })).toBe(true);
    expect(snapshotChanged(snapshot, { ...snapshot, hairColor: "#1a1817", glasses: false, updatedAt: 2_000 })).toBe(true);
  });
});
