import { beforeEach, describe, expect, it } from "vitest";
import {
  addKeyResult,
  createMeeting,
  createObjective,
  deleteKeyResult,
  deleteMeeting,
  deleteObjective,
  fetchMeetings,
  fetchNotifications,
  fetchObjectives,
  markNotificationRead,
  updateKeyResult,
  updateMeetingStatus,
  updateObjectiveStatus,
} from "./operating-system-service";
import { DEMO_WORKSPACE } from "./workspace-service";

function installMemoryStorage() {
  const store = new Map<string, string>();
  const storage = {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
    clear: () => {
      store.clear();
    },
    key: (index: number) => Array.from(store.keys())[index] ?? null,
    get length() {
      return store.size;
    },
  };
  Object.defineProperty(globalThis, "window", {
    value: { localStorage: storage },
    configurable: true,
    writable: true,
  });
}

describe("operating-system-service demo lifecycle", () => {
  const workspaceId = DEMO_WORKSPACE.id;

  beforeEach(() => {
    installMemoryStorage();
  });

  it("supports creating objectives, adding/updating/removing KRs, completing, and deleting", async () => {
    await createObjective({
      workspaceId,
      title: "Close Series Seed",
      description: "Validate 10 paying design partners",
      dueAt: null,
      keyResultTitle: "Paying teams",
      targetValue: 10,
    });

    let objectives = await fetchObjectives(workspaceId);
    const created = objectives.find((o) => o.title === "Close Series Seed");
    expect(created).toBeDefined();
    expect(created?.keyResults).toHaveLength(1);

    await addKeyResult({
      workspaceId,
      objectiveId: created!.id,
      title: "Monthly retention",
      targetValue: 90,
      unit: "percent",
    });

    objectives = await fetchObjectives(workspaceId);
    const withSecondKr = objectives.find((o) => o.id === created!.id);
    expect(withSecondKr?.keyResults).toHaveLength(2);

    await updateKeyResult(workspaceId, created!.id, withSecondKr!.keyResults[1].id, 75);
    objectives = await fetchObjectives(workspaceId);
    expect(objectives.find((o) => o.id === created!.id)?.keyResults[1].currentValue).toBe(75);

    await deleteKeyResult(workspaceId, created!.id, withSecondKr!.keyResults[1].id);
    objectives = await fetchObjectives(workspaceId);
    expect(objectives.find((o) => o.id === created!.id)?.keyResults).toHaveLength(1);

    await updateObjectiveStatus(workspaceId, created!.id, "completed");
    objectives = await fetchObjectives(workspaceId);
    expect(objectives.find((o) => o.id === created!.id)?.status).toBe("completed");

    await deleteObjective(workspaceId, created!.id);
    objectives = await fetchObjectives(workspaceId);
    expect(objectives.some((o) => o.id === created!.id)).toBe(false);
  });

  it("supports scheduling, updating status, and deleting meetings", async () => {
    const start = new Date(Date.now() + 7200_000).toISOString();
    const end = new Date(Date.now() + 9000_000).toISOString();
    await createMeeting({
      workspaceId,
      title: "Architecture review",
      agenda: "Evaluate spatial audio scaling",
      startsAt: start,
      endsAt: end,
      timezone: "UTC",
    });

    let meetings = await fetchMeetings(workspaceId);
    const added = meetings.find((m) => m.title === "Architecture review");
    expect(added).toBeDefined();

    await updateMeetingStatus(workspaceId, added!.id, "completed");
    meetings = await fetchMeetings(workspaceId);
    expect(meetings.find((m) => m.id === added!.id)?.status).toBe("completed");

    await deleteMeeting(workspaceId, added!.id);
    meetings = await fetchMeetings(workspaceId);
    expect(meetings.some((m) => m.id === added!.id)).toBe(false);
  });

  it("persists local notification read receipts", async () => {
    let notes = await fetchNotifications();
    expect(notes[0].readAt).toBeNull();
    await markNotificationRead(notes[0].id);
    notes = await fetchNotifications();
    expect(notes[0].readAt).not.toBeNull();
  });

  it("recovers safely when local storage contains non-array JSON payloads", async () => {
    window.localStorage.setItem("crewvilla-meetings:local-corrupt", JSON.stringify({ broken: true }));
    window.localStorage.setItem("crewvilla-objectives:local-corrupt", JSON.stringify("invalid"));

    const meetings = await fetchMeetings("local-corrupt");
    const objectives = await fetchObjectives("local-corrupt");
    expect(Array.isArray(meetings)).toBe(true);
    expect(meetings.length).toBeGreaterThan(0);
    expect(Array.isArray(objectives)).toBe(true);
    expect(objectives.length).toBeGreaterThan(0);
  });
});
