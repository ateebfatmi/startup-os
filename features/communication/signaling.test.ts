import { describe, expect, it } from "vitest";
import { createSignalingTransport, isSignalMessage } from "./signaling";

describe("call signaling protocol", () => {
  it("accepts a directed WebRTC offer", () => {
    expect(isSignalMessage({ roomId: "weekly", sourceId: "player-a", sourceName: "A", targetId: "player-b", type: "offer", payload: { type: "offer", sdp: "v=0" } })).toBe(true);
  });

  it("rejects unknown signaling event types", () => {
    expect(isSignalMessage({ roomId: "weekly", sourceId: "player-a", sourceName: "A", type: "delete-workspace" })).toBe(false);
  });

  it("does not throw when sending on a disconnected local signaling transport", async () => {
    const transport = createSignalingTransport("local-ws", "room-closed-test");
    await transport.connect(() => {});
    await transport.disconnect();
    await expect(
      transport.send({
        roomId: "room-closed-test",
        sourceId: "player-a",
        sourceName: "A",
        type: "join",
      }),
    ).resolves.toBeUndefined();
  });
});
