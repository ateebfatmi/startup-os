import { beforeEach, describe, expect, it, vi } from "vitest";
import { CallEngine } from "./call-engine";
import type { SignalingTransport } from "./signaling";
import type { CallParticipant, SignalMessage } from "./types";

function makeTrack(kind: "audio" | "video"): MediaStreamTrack {
  let enabled = true;
  return {
    kind,
    id: `${kind}-${Math.random().toString(36).slice(2, 7)}`,
    readyState: "live",
    get enabled() {
      return enabled;
    },
    set enabled(value: boolean) {
      enabled = value;
    },
    stop: vi.fn(),
    addEventListener: vi.fn(),
  } as unknown as MediaStreamTrack;
}

function makeStream(tracks: MediaStreamTrack[]): MediaStream {
  const list = [...tracks];
  return {
    getTracks: () => list,
    getAudioTracks: () => list.filter((t) => t.kind === "audio"),
    getVideoTracks: () => list.filter((t) => t.kind === "video"),
    addTrack: (track: MediaStreamTrack) => {
      list.push(track);
    },
    removeTrack: (track: MediaStreamTrack) => {
      const idx = list.indexOf(track);
      if (idx >= 0) list.splice(idx, 1);
    },
  } as unknown as MediaStream;
}

describe("CallEngine resilience", () => {
  let participants: Map<string, CallParticipant>;
  let signaling: SignalingTransport;
  let sent: SignalMessage[];

  beforeEach(() => {
    participants = new Map();
    sent = [];
    signaling = {
      connect: vi.fn(async () => {}),
      send: vi.fn(async (msg: SignalMessage) => {
        sent.push(msg);
      }),
      disconnect: vi.fn(async () => {}),
    };
    const store = new Map<string, string>();
    Object.defineProperty(globalThis, "window", {
      value: {
        localStorage: {
          getItem: (k: string) => store.get(k) ?? null,
          setItem: (k: string, v: string) => { store.set(k, v); },
        },
      },
      configurable: true,
      writable: true,
    });
  });

  it("falls back to audio-only when join(true) fails with NotFoundError for camera", async () => {
    const getUserMedia = vi.fn(async (constraints: MediaStreamConstraints) => {
      if (constraints.video) {
        const err = new Error("Requested device not found");
        err.name = "NotFoundError";
        throw err;
      }
      return makeStream([makeTrack("audio")]);
    });
    Object.defineProperty(globalThis, "navigator", {
      value: { mediaDevices: { getUserMedia } },
      configurable: true,
    });

    const engine = new CallEngine(
      "room-1",
      { id: "user-1", name: "Founder" },
      signaling,
      {
        onParticipant: (p) => participants.set(p.id, p),
        onParticipantChange: (id, patch) => {
          const cur = participants.get(id);
          if (cur) participants.set(id, { ...cur, ...patch });
        },
        onParticipantLeave: (id) => participants.delete(id),
      },
      [],
    );

    await engine.join(true);
    const local = participants.get("user-1");
    expect(local).toBeDefined();
    expect(local?.microphoneEnabled).toBe(true);
    expect(local?.cameraEnabled).toBe(false);
    expect(sent.some((m) => m.type === "join")).toBe(true);

    await engine.leave();
    expect(signaling.disconnect).toHaveBeenCalled();
  });

  it("acquires a video track dynamically when toggling camera on after an audio-only join", async () => {
    const getUserMedia = vi.fn(async (constraints: MediaStreamConstraints) => {
      const tracks: MediaStreamTrack[] = [];
      if (constraints.audio) tracks.push(makeTrack("audio"));
      if (constraints.video) tracks.push(makeTrack("video"));
      return makeStream(tracks);
    });
    Object.defineProperty(globalThis, "navigator", {
      value: { mediaDevices: { getUserMedia } },
      configurable: true,
    });

    const engine = new CallEngine(
      "room-2",
      { id: "user-2", name: "Founder" },
      signaling,
      {
        onParticipant: (p) => participants.set(p.id, p),
        onParticipantChange: (id, patch) => {
          const cur = participants.get(id);
          if (cur) participants.set(id, { ...cur, ...patch });
        },
        onParticipantLeave: (id) => participants.delete(id),
      },
      [],
    );

    await engine.join(false);
    expect(participants.get("user-2")?.cameraEnabled).toBe(false);

    await engine.setCamera(true);
    const updated = participants.get("user-2");
    expect(updated?.cameraEnabled).toBe(true);
    expect(updated?.stream?.getVideoTracks()).toHaveLength(1);
    expect(sent.some((m) => m.type === "media-state" && (m.payload as { cameraEnabled?: boolean })?.cameraEnabled)).toBe(true);

    await engine.leave();
  });

  it("stops local media tracks and disconnects signaling even when leave signal fails", async () => {
    const audioTrack = makeTrack("audio");
    const getUserMedia = vi.fn(async () => makeStream([audioTrack]));
    Object.defineProperty(globalThis, "navigator", {
      value: { mediaDevices: { getUserMedia } },
      configurable: true,
    });
    signaling.send = vi.fn(async (msg: SignalMessage) => {
      if (msg.type === "leave") throw new Error("Signaling socket already closed");
      sent.push(msg);
    });

    const engine = new CallEngine(
      "room-3",
      { id: "user-3", name: "Founder" },
      signaling,
      {
        onParticipant: (p) => participants.set(p.id, p),
        onParticipantChange: () => {},
        onParticipantLeave: (id) => participants.delete(id),
      },
      [],
    );

    await engine.join(false);
    await expect(engine.leave()).resolves.toBeUndefined();
    expect(audioTrack.stop).toHaveBeenCalledTimes(1);
    expect(signaling.disconnect).toHaveBeenCalledTimes(1);
  });
});
