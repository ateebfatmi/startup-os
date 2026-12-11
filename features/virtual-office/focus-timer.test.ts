import { beforeEach, describe, expect, it } from "vitest";
import { computeRemainingFocusSeconds, useOfficeStore } from "./store";
import { isSfxMuted, playChime, setSfxMuted } from "./audio";

describe("persistent focus timer & SFX preferences", () => {
  beforeEach(() => {
    setSfxMuted(false);
    useOfficeStore.getState().setFocusStatusMode("focus");
    useOfficeStore.getState().setFocusDuration(25);
  });

  it("computes remaining seconds from deadline without drift", () => {
    const start = 1_700_000_000_000;
    const endsAt = start + 1500_000;
    expect(computeRemainingFocusSeconds(endsAt, 1500, start + 10_200)).toBe(1490);
    expect(computeRemainingFocusSeconds(endsAt, 1500, endsAt + 2000)).toBe(0);
    expect(computeRemainingFocusSeconds(null, 420, start)).toBe(420);
  });

  it("syncs avatar status on start, pause, and natural completion", () => {
    const now = 1_700_000_000_000;
    const store = useOfficeStore.getState();

    store.setFocusDuration(15);
    store.setFocusStatusMode("do_not_disturb");
    store.startFocusTimer(now);

    let current = useOfficeStore.getState();
    expect(current.focusRunning).toBe(true);
    expect(current.focusSecondsLeft).toBe(900);
    expect(current.avatarStatus).toBe("do_not_disturb");
    expect(current.player.status).toBe("do_not_disturb");

    // 5 seconds elapsed -> pause preserves remaining time & restores available
    current.pauseFocusTimer(now + 5000);
    current = useOfficeStore.getState();
    expect(current.focusRunning).toBe(false);
    expect(current.focusSecondsLeft).toBe(895);
    expect(current.avatarStatus).toBe("available");

    // Resume and advance past end -> completes and restores available
    current.startFocusTimer(now + 10_000);
    const completed = useOfficeStore.getState().tickFocusTimer(now + 10_000 + 896_000);
    expect(completed).toBe(true);

    current = useOfficeStore.getState();
    expect(current.focusRunning).toBe(false);
    expect(current.focusSecondsLeft).toBe(0);
    expect(current.avatarStatus).toBe("available");
    expect(current.player.status).toBe("available");

    // Changing duration mid-focus resets running state and restores available status on both avatarStatus and player.status
    current.startFocusTimer(now + 1_000_000);
    current.setFocusDuration(10);
    current = useOfficeStore.getState();
    expect(current.focusRunning).toBe(false);
    expect(current.avatarStatus).toBe("available");
    expect(current.player.status).toBe("available");
  });

  it("toggles SFX mute cleanly without throwing in headless test environment", () => {
    expect(isSfxMuted()).toBe(false);
    setSfxMuted(true);
    expect(isSfxMuted()).toBe(true);
    expect(() => playChime()).not.toThrow();
    setSfxMuted(false);
    expect(isSfxMuted()).toBe(false);
  });

  it("clamps focus duration, deduplicates/caps office objects at 25, and resets transient state", () => {
    const store = useOfficeStore.getState();

    store.setFocusDuration(0);
    expect(useOfficeStore.getState().focusDurationMinutes).toBe(1);
    store.setFocusDuration(999);
    expect(useOfficeStore.getState().focusDurationMinutes).toBe(120);

    store.setOfficeObjects([]);
    for (let i = 0; i < 30; i++) {
      store.addOfficeObject({
        id: `obj-${i}`,
        assetKey: "planter",
        transform: { x: i, y: 0, z: 0, rotationY: 0, scale: 1 },
        interaction: null,
      });
    }
    store.addOfficeObject({
      id: "obj-0",
      assetKey: "planter",
      transform: { x: 99, y: 0, z: 0, rotationY: 0, scale: 1 },
      interaction: null,
    });
    expect(useOfficeStore.getState().officeObjects).toHaveLength(25);

    store.rotateOfficeObject("obj-0");
    expect(useOfficeStore.getState().officeObjects[0].transform.rotationY).toBeCloseTo(Math.PI / 2, 5);

    store.triggerEmote("🚀");
    store.setFollowingPlayerId("peer-1");
    store.setActiveEmbedObjectId("obj-embed-1");
    store.setIsMapmakerOpen(true);
    store.setSelectedCatalogAsset("planter");
    store.setActiveWorkspaceId("ws-wave45-next");
    const afterReset = useOfficeStore.getState();
    expect(afterReset.recentEmotes).toHaveLength(0);
    expect(afterReset.followingPlayerId).toBeNull();
    expect(afterReset.activeAITeammate).toBeNull();
    expect(afterReset.activeEmbedObjectId).toBeNull();
    expect(afterReset.isMapmakerOpen).toBe(false);
    expect(afterReset.selectedCatalogAsset).toBeNull();
    afterReset.setOfficeObjects([]);
    afterReset.setActiveWorkspaceId(null);
  });
});
