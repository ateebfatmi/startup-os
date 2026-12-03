import { beforeEach, describe, expect, it } from "vitest";
import {
  computeNextReactions,
  createDefaultChannels,
  createWorkspaceChannel,
  loadWorkspaceMessaging,
  sendWorkspaceMessage,
  toggleWorkspaceReaction,
} from "./messaging-service";

describe("messaging-service local fallback & reaction state", () => {
  beforeEach(() => {
    const store = new Map<string, string>();
    Object.defineProperty(globalThis, "window", {
      value: {
        localStorage: {
          getItem: (key: string) => store.get(key) ?? null,
          setItem: (key: string, val: string) => store.set(key, val),
        },
        addEventListener: () => {},
        removeEventListener: () => {},
      },
      configurable: true,
    });
  });

  it("toggles emoji reactions cleanly without empty keys", () => {
    const added = computeNextReactions({}, "🚀", "Ateeb");
    expect(added).toEqual({ "🚀": ["Ateeb"] });
    const removed = computeNextReactions(added, "🚀", "Ateeb");
    expect(removed).toEqual({});
  });

  it("creates channels, sends messages, and toggles reactions in demo workspace storage", async () => {
    const ws = "northstar-demo";
    const initial = await loadWorkspaceMessaging(ws);
    expect(initial.persistentBackend).toBe("local");
    expect(initial.channels.map((c) => c.name)).toEqual(createDefaultChannels(ws).map((c) => c.name));

    const ch = await createWorkspaceChannel(ws, { name: "Launch Ops!", description: "Release prep", isPrivate: true });
    expect(ch.name).toBe("launch-ops");

    const msg = await sendWorkspaceMessage(ws, { channelId: ch.id, content: "Ready to ship", senderName: "Ateeb" });
    expect(msg.content).toBe("Ready to ship");

    const loadedAfterSend = await loadWorkspaceMessaging(ws);
    expect(loadedAfterSend.messages.some((m) => m.id === msg.id)).toBe(true);

    const updated = await toggleWorkspaceReaction(ws, loadedAfterSend.messages, msg.id, "🔥", "Ateeb");
    expect(updated.find((m) => m.id === msg.id)?.reactions).toEqual({ "🔥": ["Ateeb"] });
  });
});
