import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  applySpeakerDevice,
  getSavedMediaPreferences,
  MEDIA_CAMERA_KEY,
  MEDIA_MIC_KEY,
  MEDIA_SPEAKER_KEY,
} from "./audio-devices";

function installMemoryWindow(storageMap: Map<string, string>) {
  Object.defineProperty(globalThis, "window", {
    value: {
      localStorage: {
        getItem: (key: string) => storageMap.get(key) ?? null,
        setItem: (key: string, value: string) => storageMap.set(key, value),
      },
    },
    configurable: true,
    writable: true,
  });
}

describe("audio-devices preferences", () => {
  const store = new Map<string, string>();

  beforeEach(() => {
    store.clear();
    installMemoryWindow(store);
  });

  it("reads saved mic, speaker, and camera device IDs cleanly", () => {
    expect(getSavedMediaPreferences()).toEqual({ micId: "", speakerId: "", cameraId: "" });
    store.set(MEDIA_MIC_KEY, "mic-1");
    store.set(MEDIA_SPEAKER_KEY, "spk-2");
    store.set(MEDIA_CAMERA_KEY, "cam-3");
    expect(getSavedMediaPreferences()).toEqual({ micId: "mic-1", speakerId: "spk-2", cameraId: "cam-3" });
  });

  it("applies saved sinkId safely and swallows unsupported sink errors", async () => {
    store.set(MEDIA_SPEAKER_KEY, "spk-9");
    const setSinkId = vi.fn().mockResolvedValue(undefined);
    await applySpeakerDevice({ setSinkId } as unknown as HTMLMediaElement);
    expect(setSinkId).toHaveBeenCalledWith("spk-9");

    const failingSink = vi.fn().mockRejectedValue(new Error("Disallowed"));
    await expect(applySpeakerDevice({ setSinkId: failingSink } as unknown as HTMLMediaElement)).resolves.toBeUndefined();
    await expect(applySpeakerDevice(null)).resolves.toBeUndefined();
  });
});
