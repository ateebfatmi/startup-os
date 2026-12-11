"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useOfficeStore } from "@/features/virtual-office/store";
import type { PlayerSnapshot } from "@/features/virtual-office/types";
import type { HuddleController } from "./use-huddle";

const ENTER_RADIUS = 3.2;
const EXIT_RADIUS = 4.4;
export const SPOTLIGHT_POS = { x: -7.5, z: -2.8, radius: 1.25 } as const;

export function isAtSpotlight(x: number, z: number): boolean {
  return Math.hypot(x - SPOTLIGHT_POS.x, z - SPOTLIGHT_POS.z) <= SPOTLIGHT_POS.radius;
}

export function computeSpatialGain(distance: number, maxRadius = EXIT_RADIUS, isSpotlight = false): number {
  if (isSpotlight) return 1;
  if (!Number.isFinite(distance) || distance <= 0.8) return 1;
  if (maxRadius <= 0.8 || distance >= maxRadius) return 0;
  const normalized = (distance - 0.8) / (maxRadius - 0.8);
  return Math.max(0.08, Number((1 - normalized * 0.92).toFixed(3)));
}

export type ProximityGroup = { roomId: string; memberIds: string[]; names: string[] } | null;

function roomHash(ids: string[]) {
  let hash = 2166136261;
  for (const character of ids.sort().join("|")) { hash ^= character.charCodeAt(0); hash = Math.imul(hash, 16777619); }
  return `proximity-${(hash >>> 0).toString(36)}`;
}

export function computeProximityGroup(
  players: PlayerSnapshot[],
  localId: string,
  previous: ProximityGroup,
  options?: { enterRadius?: number; exitRadius?: number; paused?: boolean; spotlightActive?: boolean },
): ProximityGroup {
  if (options?.paused) return null;
  const enterRadius = options?.enterRadius ?? ENTER_RADIUS;
  const exitRadius = options?.exitRadius ?? EXIT_RADIUS;
  const local = players.find((player) => player.id === localId);
  if (!local || local.isGhost || local.status === "do_not_disturb") return null;
  const byId = new Map(players.map((player) => [player.id, player]));

  const spotlightBroadcast = Boolean(options?.spotlightActive) || players.some((p) => !p.isGhost && p.status !== "do_not_disturb" && isAtSpotlight(p.x, p.z));
  if (spotlightBroadcast) {
    const broadcastIds = players.filter((p) => !p.isGhost && p.status !== "do_not_disturb").map((p) => p.id).sort();
    return broadcastIds.length > 1
      ? {
          roomId: "proximity-townhall-spotlight",
          memberIds: broadcastIds,
          names: broadcastIds.filter((id) => id !== localId).map((id) => byId.get(id)?.name || "Teammate"),
        }
      : null;
  }

  const members = new Set([localId]);
  let changed = true;
  while (changed) {
    changed = false;
    for (const candidate of players) {
      if (members.has(candidate.id) || candidate.isGhost || candidate.status === "do_not_disturb") continue;
      const threshold = previous?.memberIds.includes(candidate.id) ? exitRadius : enterRadius;
      if ([...members].some((id) => { const member = byId.get(id)!; return Math.hypot(member.x - candidate.x, member.z - candidate.z) <= threshold; })) {
        members.add(candidate.id); changed = true;
      }
    }
  }
  const ids = [...members].sort();
  return ids.length > 1 ? { roomId: roomHash(ids), memberIds: ids, names: ids.filter((id) => id !== localId).map((id) => byId.get(id)?.name || "Teammate") } : null;
}

export function useProximityAudio(huddle: HuddleController) {
  const [enabled, setEnabled] = useState(false);
  const [group, setGroup] = useState<ProximityGroup>(null);
  const groupRef = useRef<ProximityGroup>(null);
  const inSpotlight = useOfficeStore((state) => state.inSpotlight);

  useEffect(() => {
    const sample = () => {
      const state = useOfficeStore.getState();
      const players = [state.player, ...Object.values(state.remotePlayers)];
      const next = computeProximityGroup(players, state.player.id, groupRef.current, {
        paused: state.isGhost || state.avatarStatus === "do_not_disturb",
        spotlightActive: state.inSpotlight,
        enterRadius: state.isQuietMode ? 1.15 : ENTER_RADIUS,
        exitRadius: state.isQuietMode ? 1.65 : EXIT_RADIUS,
      });
      if (
        groupRef.current?.roomId === next?.roomId &&
        groupRef.current?.names.join("|") === next?.names.join("|")
      ) {
        return;
      }
      groupRef.current = next;
      setGroup(next);
    };
    sample();
    const timer = window.setInterval(sample, 350);
    return () => window.clearInterval(timer);
  }, []);

  const { activeRoomId, join, leave, status } = huddle;
  useEffect(() => {
    if (!enabled) {
      if (activeRoomId?.startsWith("proximity-")) void leave();
      return;
    }
    if (!group) {
      if (activeRoomId?.startsWith("proximity-")) void leave();
      return;
    }
    if (activeRoomId && !activeRoomId.startsWith("proximity-")) return;
    if (activeRoomId !== group.roomId && status !== "requesting_permission" && status !== "joining" && status !== "error") {
      void join(false, group.roomId);
    }
  }, [activeRoomId, enabled, group, join, leave, status]);

  const toggle = useCallback(() => {
    setEnabled((value) => {
      if (!value && status === "error") void leave();
      return !value;
    });
  }, [leave, status]);
  const active = enabled && Boolean(group) && activeRoomId === group?.roomId && status === "connected";
  const spotlightActive = inSpotlight || group?.roomId === "proximity-townhall-spotlight";
  return { enabled, active, group, toggle, status, spotlightActive };
}

export type ProximityAudioController = ReturnType<typeof useProximityAudio>;
