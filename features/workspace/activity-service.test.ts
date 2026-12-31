import { beforeEach, describe, expect, it } from "vitest";
import { describeActivity, fetchWorkspaceActivity, recordLocalActivity } from "./activity-service";

describe("local workspace activity audit trail", () => {
  beforeEach(() => {
    const store = new Map<string, string>();
    Object.defineProperty(globalThis, "window", {
      configurable: true,
      value: {
        localStorage: {
          getItem: (key: string) => store.get(key) ?? null,
          setItem: (key: string, value: string) => store.set(key, value),
        },
      },
    });
    window.localStorage.setItem("crewvilla-display-name", "Founder One");
  });

  it("records and returns local workspace activity newest-first", async () => {
    const workspaceId = "local-org-123";
    recordLocalActivity({ workspaceId, verb: "insert", objectType: "projects", objectId: "p1", name: "Launch Beta" });
    recordLocalActivity({ workspaceId, verb: "insert", objectType: "tasks", objectId: "t1", name: "Ship Onboarding" });

    const events = await fetchWorkspaceActivity(workspaceId);
    expect(events).toHaveLength(2);
    expect(events[0]?.actorName).toBe("Founder One");
    expect(describeActivity(events[0]!)).toContain("created task");
  });
});
