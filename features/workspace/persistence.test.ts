import { describe, expect, it } from "vitest";
import { describeActivity, type ActivityEvent } from "./activity-service";
import { MAX_WORKSPACE_FILE_BYTES, validateWorkspaceFile } from "./document-service";
import { loadOfficeDesign, saveOfficeDesign } from "./office-design-service";
import { DEFAULT_OFFICE_DESIGN } from "@/features/virtual-office/office-design";
import { addMeetingResource, deleteMeetingResource, fetchMeetingCollaboration, saveMeetingNotes } from "./meeting-collaboration-service";

describe("workspace persistence", () => {
  const withMockStorage = async (fn: (store: Map<string, string>) => Promise<void>) => {
    const store = new Map<string, string>();
    Object.defineProperty(globalThis, "window", {
      value: {
        localStorage: {
          getItem: (key: string) => store.get(key) ?? null,
          setItem: (key: string, val: string) => store.set(key, val),
        },
      },
      configurable: true,
    });
    await fn(store);
  };
  it("formats audited activity into human language", () => {
    const event: ActivityEvent = {
      id: "1",
      workspaceId: "workspace-1",
      actorId: "user-1",
      actorName: "Ateeb",
      verb: "insert",
      objectType: "projects",
      objectId: "project-1",
      name: "Launch",
      createdAt: new Date().toISOString(),
    };
    expect(describeActivity(event)).toBe("created project “Launch”");
  });

  it("accepts supported files within the private upload limit", () => {
    expect(() => validateWorkspaceFile({ name: "brief.pdf", type: "application/pdf", size: 1024 })).not.toThrow();
    expect(validateWorkspaceFile({ name: "notes.md", type: "", size: 512 })).toBe("text/markdown");
    expect(validateWorkspaceFile({ name: "logo.svg", type: "image/svg+xml", size: 512 })).toBe("image/svg+xml");
  });

  it("rejects oversized and executable uploads", () => {
    expect(() => validateWorkspaceFile({ name: "huge.pdf", type: "application/pdf", size: MAX_WORKSPACE_FILE_BYTES + 1 })).toThrow("25 MB");
    expect(() => validateWorkspaceFile({ name: "script.exe", type: "application/x-msdownload", size: 1024 })).toThrow("Unsupported");
    expect(() => validateWorkspaceFile({ name: "index.html", type: "", size: 256 })).toThrow("Unsupported");
  });

  it("saves and restores office design with graceful fallback on corrupt JSON", async () => {
    await withMockStorage(async (store) => {
      store.set("crewvilla-office-design:ws-local-design", "{corrupt-json");
      expect(await loadOfficeDesign("ws-local-design")).toEqual(DEFAULT_OFFICE_DESIGN);

      const custom = { theme: "midnight" as const, accentColor: "#c8f560", terraceEnabled: false, plantsEnabled: true };
      await saveOfficeDesign("ws-local-design", custom);
      expect(await loadOfficeDesign("ws-local-design")).toEqual(custom);
    });
  });

  it("validates meeting resource links and persists notes/resources locally", async () => {
    await withMockStorage(async () => {
      await expect(
        addMeetingResource({
          workspaceId: "ws-local-meet",
          meetingId: "m-1",
          title: "Bad Link",
          url: "javascript:alert(1)",
          description: "",
        }),
      ).rejects.toThrow();

      await saveMeetingNotes({ workspaceId: "ws-local-meet", meetingId: "m-1", notes: "Ship cleanly" });
      await addMeetingResource({
        workspaceId: "ws-local-meet",
        meetingId: "m-1",
        title: "Spec",
        url: "https://crewvilla.vercel.app/spec",
        description: "Launch doc",
      });
      const state = await fetchMeetingCollaboration("ws-local-meet", "m-1");
      expect(state.notes).toBe("Ship cleanly");
      expect(state.resources).toHaveLength(1);
      await deleteMeetingResource("ws-local-meet", "m-1", state.resources[0].id);
      expect((await fetchMeetingCollaboration("ws-local-meet", "m-1")).resources).toHaveLength(0);
    });
  });
});
