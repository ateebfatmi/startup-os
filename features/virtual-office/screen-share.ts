"use client";

import { useOfficeStore } from "./store";
import { playChime } from "./audio";

export async function startScreenShare(presenterName = "You") {
  if (typeof window === "undefined" || !navigator.mediaDevices?.getDisplayMedia) {
    useOfficeStore.getState().setScreenShareError("Screen sharing is not supported in this browser environment.");
    return false;
  }
  useOfficeStore.getState().setScreenShareError(null);
  const existing = useOfficeStore.getState().screenStream;
  if (existing) {
    existing.getTracks().forEach((track) => track.stop());
  }

  try {
    const stream = await navigator.mediaDevices.getDisplayMedia({
      video: {
        displaySurface: "monitor",
      },
      audio: false,
    });

    useOfficeStore.getState().setScreenSharing(true, stream, presenterName);
    playChime();

    // Listen for user stopping share via browser UI
    const track = stream.getVideoTracks()[0];
    if (track) {
      track.onended = () => {
        stopScreenShare();
      };
    }

    return true;
  } catch (err: unknown) {
    if ((err as Error)?.name !== "NotAllowedError") {
      const message = err instanceof Error ? err.message : "Screen sharing could not start in this browser.";
      useOfficeStore.getState().setScreenShareError(message);
    }
    return false;
  }
}

export function stopScreenShare() {
  const stream = useOfficeStore.getState().screenStream;
  if (stream) {
    stream.getTracks().forEach((track) => track.stop());
  }
  useOfficeStore.getState().setScreenSharing(false, null, null);
  playChime();
}
