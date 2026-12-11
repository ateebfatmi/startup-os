"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useOfficeStore } from "@/features/virtual-office/store";
import { CallEngine } from "./call-engine";
import { createSignalingTransport } from "./signaling";
import { useCallStore } from "./store";
import { loadIceServers } from "./ice";

export function useHuddle(workspaceId: string, roomId: string) {
  const engine = useRef<CallEngine | null>(null);
  const currentRoom = useRef<string | null>(null);
  const joinSeq = useRef(0);
  const [activeRoomId, setActiveRoomId] = useState<string | null>(null);
  const [screenShareError, setScreenShareError] = useState<string | null>(null);
  const status = useCallStore((state) => state.status);
  const participants = useCallStore((state) => state.participants);
  const error = useCallStore((state) => state.error);

  const join = useCallback(async (withVideo: boolean, targetRoomId = roomId) => {
    if (engine.current && currentRoom.current === targetRoomId) return;
    if (!navigator.mediaDevices?.getUserMedia) {
      useCallStore.getState().setStatus("error", "Camera and microphone access are unavailable in this browser.");
      return;
    }
    const seq = ++joinSeq.current;
    if (engine.current) { await engine.current.leave(); engine.current = null; currentRoom.current = null; setActiveRoomId(null); useCallStore.getState().reset(); }
    setScreenShareError(null);
    const identity = useOfficeStore.getState().player;
    useCallStore.getState().setStatus("requesting_permission");
    const iceServers = await loadIceServers();
    if (joinSeq.current !== seq) return;
    const nextEngine = new CallEngine(targetRoomId, { id: identity.id, name: identity.name }, createSignalingTransport(workspaceId, targetRoomId), {
      onParticipant: (participant) => useCallStore.getState().upsertParticipant(participant),
      onParticipantChange: (id, patch) => useCallStore.getState().updateParticipant(id, patch),
      onParticipantLeave: (id) => useCallStore.getState().removeParticipant(id),
    }, iceServers);
    engine.current = nextEngine;
    currentRoom.current = targetRoomId;
    try {
      await nextEngine.join(withVideo);
      if (joinSeq.current !== seq) {
        await nextEngine.leave();
        return;
      }
      setActiveRoomId(targetRoomId);
      useCallStore.getState().setStatus("connected");
    } catch (reason) {
      await nextEngine.leave();
      if (joinSeq.current !== seq) return;
      engine.current = null;
      currentRoom.current = null;
      setActiveRoomId(null);
      const message = reason instanceof DOMException && reason.name === "NotAllowedError" ? "Camera or microphone permission was not granted." : "The huddle could not start. Check your media devices and connection.";
      useCallStore.getState().setStatus("error", message);
    }
  }, [roomId, workspaceId]);

  const leave = useCallback(async () => {
    joinSeq.current += 1;
    await engine.current?.leave();
    engine.current = null;
    currentRoom.current = null;
    setActiveRoomId(null);
    setScreenShareError(null);
    useCallStore.getState().reset();
  }, []);

  const toggleMicrophone = useCallback(() => {
    const local = Object.values(useCallStore.getState().participants).find((participant) => participant.isLocal);
    if (local) void engine.current?.setMicrophone(!local.microphoneEnabled);
  }, []);
  const toggleCamera = useCallback(() => {
    const local = Object.values(useCallStore.getState().participants).find((participant) => participant.isLocal);
    if (!local) return;
    void engine.current?.setCamera(!local.cameraEnabled).catch((reason) => {
      setScreenShareError(reason instanceof Error ? reason.message : "Could not toggle camera in this browser.");
    });
  }, []);
  const toggleScreenShare = useCallback(async () => {
    const local = Object.values(useCallStore.getState().participants).find((participant) => participant.isLocal);
    if (!local || !engine.current) return;
    setScreenShareError(null);
    try {
      if (local.screenSharing) await engine.current.stopScreenShare();
      else await engine.current.startScreenShare();
    } catch (reason) {
      if (!(reason instanceof DOMException && reason.name === "NotAllowedError")) {
        setScreenShareError(reason instanceof Error ? reason.message : "Screen sharing could not start in this browser.");
      }
    }
  }, []);

  useEffect(() => {
    const cleanup = () => { joinSeq.current += 1; void engine.current?.leave(); engine.current = null; currentRoom.current = null; useCallStore.getState().reset(); };
    window.addEventListener("pagehide", cleanup);
    return () => { window.removeEventListener("pagehide", cleanup); cleanup(); };
  }, []);
  return { status, participants, error, screenShareError, activeRoomId, join, leave, toggleMicrophone, toggleCamera, toggleScreenShare };
}

export type HuddleController = ReturnType<typeof useHuddle>;
