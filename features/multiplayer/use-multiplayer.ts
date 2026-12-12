"use client";

import { useEffect } from "react";
import { useOfficeStore } from "@/features/virtual-office/store";
import { playChime } from "@/features/virtual-office/audio";
import type { PlayerSnapshot } from "@/features/virtual-office/types";
import { NETWORK_RATE_HZ, snapshotChanged, STALE_PLAYER_MS, STALE_PLAYER_SWEEP_MS } from "./protocol";
import { createTransport, setActiveMultiplayerTransport } from "./transport";

const AVATAR_COLORS = ["#58a77b", "#6c86d9", "#d06fa9", "#e5a13e", "#7863c6"];

function getSavedOutfitColor(): string | null {
  try {
    const rawOutfit = window.localStorage.getItem("crewvilla-avatar-outfit");
    if (rawOutfit) {
      const parsed = JSON.parse(rawOutfit) as { jacketColor?: unknown };
      if (typeof parsed.jacketColor === "string" && /^#[0-9a-f]{6}$/i.test(parsed.jacketColor)) {
        return parsed.jacketColor;
      }
    }
  } catch {
    // Ignore malformed outfit JSON
  }
  const savedColor = window.localStorage.getItem("crewvilla-avatar-color");
  return savedColor && /^#[0-9a-f]{6}$/i.test(savedColor) ? savedColor : null;
}

function getSessionIdentity() {
  let id: string | null = null;
  try {
    const storedId = window.sessionStorage.getItem("crewvilla-player-id");
    id = storedId ?? crypto.randomUUID();
    if (!storedId) window.sessionStorage.setItem("crewvilla-player-id", id);
  } catch {
    id = crypto.randomUUID();
  }
  const colorIndex = Array.from(id).reduce((total, char) => total + char.charCodeAt(0), 0) % AVATAR_COLORS.length;
  const color = getSavedOutfitColor() ?? AVATAR_COLORS[colorIndex];
  let displayName = "Teammate";
  try {
    displayName = window.localStorage.getItem("crewvilla-display-name") || "Teammate";
  } catch {
    // Ignore storage access errors in private contexts
  }
  return { id, name: displayName, color };
}

export function useMultiplayer(workspaceId: string) {
  useEffect(() => {
    const identity = getSessionIdentity();
    const store = useOfficeStore.getState();
    store.clearRemotePlayers();
    store.setPlayerIdentity(identity);
    const transport = createTransport(workspaceId, identity.id);
    setActiveMultiplayerTransport(transport);
    let previous: PlayerSnapshot | null = null;
    let disposed = false;

    void transport.connect({
      onPlayer: (player) => useOfficeStore.getState().upsertRemotePlayer(player),
      onLeave: (id) => useOfficeStore.getState().removeRemotePlayer(id),
      onState: (state, label) => useOfficeStore.getState().setConnectionState(state, label),
      onOfficeEvent: (event) => {
        const currentStore = useOfficeStore.getState();
        if (event.type === "emote") {
          currentStore.triggerEmote(event.emote, event.senderId);
        } else if (event.type === "ring") {
          if (
            (event.targetId === currentStore.player.id || event.targetId === "all") &&
            currentStore.avatarStatus !== "do_not_disturb"
          ) {
            currentStore.receiveIncomingRing(event.senderId, event.senderName);
            playChime();
          }
        } else if (event.type === "desk_claim") {
          const deskIndex = Number(event.deskId);
          if (!Number.isNaN(deskIndex)) {
            currentStore.syncRemoteDeskClaim(
              deskIndex,
              event.occupantName ? { odId: event.playerId, name: event.occupantName } : null,
              event.playerId
            );
          }
        }
      },
    }).then(() => {
      if (!disposed) void transport.publish(useOfficeStore.getState().player);
    }).catch(() => {});

    const publishTimer = window.setInterval(() => {
      const current = useOfficeStore.getState().player;
      if (snapshotChanged(previous, current)) {
        previous = { ...current };
        void transport.publish(current);
      }
    }, Math.round(1000 / NETWORK_RATE_HZ));
    const pruneTimer = window.setInterval(() => useOfficeStore.getState().pruneRemotePlayers(Date.now() - STALE_PLAYER_MS), STALE_PLAYER_SWEEP_MS);

    return () => {
      disposed = true;
      setActiveMultiplayerTransport(null);
      useOfficeStore.getState().clearRemotePlayers();
      window.clearInterval(publishTimer);
      window.clearInterval(pruneTimer);
      void transport.disconnect();
    };
  }, [workspaceId]);
}
