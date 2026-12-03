"use client";

export const MEDIA_MIC_KEY = "crewvilla-selected-mic";
export const MEDIA_SPEAKER_KEY = "crewvilla-selected-speaker";
export const MEDIA_CAMERA_KEY = "crewvilla-selected-camera";
export const MEDIA_DEVICES_CHANGED_EVENT = "crewvilla:media-devices-changed";

export function getSavedMediaPreferences() {
  if (typeof window === "undefined") {
    return { micId: "", speakerId: "", cameraId: "" };
  }
  try {
    return {
      micId: window.localStorage.getItem(MEDIA_MIC_KEY) || "",
      speakerId: window.localStorage.getItem(MEDIA_SPEAKER_KEY) || "",
      cameraId: window.localStorage.getItem(MEDIA_CAMERA_KEY) || "",
    };
  } catch {
    return { micId: "", speakerId: "", cameraId: "" };
  }
}

export async function applySpeakerDevice(element: HTMLMediaElement | null, sinkId?: string) {
  if (!element) return;
  const targetSinkId = sinkId ?? getSavedMediaPreferences().speakerId;
  if (!targetSinkId) return;
  const sinkCapable = element as HTMLMediaElement & { setSinkId?: (id: string) => Promise<void> };
  if (typeof sinkCapable.setSinkId !== "function") return;
  try {
    await sinkCapable.setSinkId(targetSinkId);
  } catch {
    // Ignore when browser disallows sink routing or unplugged device is stale.
  }
}
