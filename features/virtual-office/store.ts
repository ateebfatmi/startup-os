"use client";

import { create } from "zustand";
import type { Availability, ConnectionState, InteractionKind, PlayerSnapshot } from "./types";
import { DEFAULT_OFFICE_DESIGN, type OfficeDesignSettings } from "./office-design";
import type { OfficeTemplateId } from "@/features/auth/company-intake";
import { normalizeOfficeTemplate } from "./office-templates";
import type { OfficeAssetKey, OfficeObject } from "./office-object-catalog";
import { getOfficeRoomAt } from "./office-data";
import { dispatchOfficeEvent } from "@/features/multiplayer/transport";

type OfficeState = {
  player: PlayerSnapshot;
  remotePlayers: Record<string, PlayerSnapshot>;
  connectionState: ConnectionState;
  transportLabel: string;
  nearbyAction: { kind: InteractionKind; label: string; special?: string; teammateId?: "dev" | "design" | "finance" } | null;
  activePanel: InteractionKind | null;
  viewMode: "3d" | "2d";
  cameraMode: "top" | "follow";
  clickTarget: { x: number; z: number } | null;
  lightingMode: "day" | "sunset" | "night";
  isSitting: boolean;
  isCaffeinated: boolean;
  isGhost: boolean;
  isDancing: boolean;
  isQuietMode: boolean;
  followingPlayerId: string | null;
  locatedPlayerId: string | null;
  claimedDesks: Record<number, { odId: string; name: string }>; // desk index -> owner
  incomingRings: Array<{ id: string; senderName: string; senderId: string; senderPosition: { x: number; z: number }; timestamp: number }>;
  isMapmakerOpen: boolean;
  selectedCatalogAsset: OfficeAssetKey | null;
  activeAppStatus: string | null;
  lofiPlaying: boolean;
  focusDurationMinutes: number;
  focusSecondsLeft: number;
  focusRunning: boolean;
  focusEndsAt: number | null;
  focusStatusMode: "focus" | "do_not_disturb";
  boardroomSlide: number;
  isScreenSharing: boolean;
  screenStream: MediaStream | null;
  presenterName: string | null;
  activeWorkspaceId: string | null;
  teamSize: number;
  officeTemplate: OfficeTemplateId;
  inSpotlight: boolean;
  screenShareError: string | null;
  avatarStatus: Availability;
  zoomLevel: number;
  proximityPlayers: string[];
  activeAITeammate: "dev" | "design" | "finance" | null;
  recentEmotes: Array<{ id: string; playerId: string; emoji: string; x: number; y: number; z: number; createdAt: number }>;
  avatarOutfit: { hat?: string; glasses?: boolean; jacketColor?: string; hairColor?: string; skinTone?: string };
  startupMetrics: { mrr: number; burnRate: number; runwayMonths: number; activePRs: number };
  officeDesign: OfficeDesignSettings;
  officeObjects: OfficeObject[];
  avatarAssetReady: boolean;
  touchInput: { x: number; z: number };
  qualityMode: "high" | "reduced";
  measuredFps: number;
  rendererClass: "unknown" | "hardware" | "software";
  setPlayerTransform: (x: number, z: number, rotation: number) => void;
  setPlayerIdentity: (identity: Pick<PlayerSnapshot, "id" | "name" | "color">) => void;
  upsertRemotePlayer: (player: PlayerSnapshot) => void;
  removeRemotePlayer: (id: string) => void;
  clearRemotePlayers: () => void;
  pruneRemotePlayers: (olderThan: number) => void;
  setConnectionState: (state: ConnectionState, transportLabel?: string) => void;
  setNearbyAction: (action: OfficeState["nearbyAction"]) => void;
  openPanel: (panel: InteractionKind) => void;
  closePanel: () => void;
  setViewMode: (mode: "3d" | "2d") => void;
  toggleViewMode: () => void;
  setCameraMode: (mode: "top" | "follow") => void;
  toggleCameraMode: () => void;
  setClickTarget: (target: { x: number; z: number } | null) => void;
  setLightingMode: (mode: "day" | "sunset" | "night") => void;
  cycleLightingMode: () => void;
  setIsSitting: (sitting: boolean) => void;
  setIsCaffeinated: (caffeinated: boolean) => void;
  setIsGhost: (ghost: boolean) => void;
  setIsDancing: (dancing: boolean) => void;
  toggleQuietMode: () => void;
  setFollowingPlayerId: (id: string | null) => void;
  setLocatedPlayerId: (id: string | null) => void;
  claimDesk: (deskIndex: number, ownerName?: string) => void;
  unclaimDesk: (deskIndex: number) => void;
  syncRemoteDeskClaim: (deskIndex: number, owner: { odId: string; name: string } | null, actorId?: string) => void;
  ringTeammate: (targetId: string) => void;
  receiveIncomingRing: (senderId: string, senderName: string) => void;
  dismissRing: (ringId: string) => void;
  toggleMapmaker: () => void;
  setIsMapmakerOpen: (open: boolean) => void;
  setSelectedCatalogAsset: (asset: OfficeAssetKey | null) => void;
  addOfficeObject: (object: OfficeObject) => void;
  removeOfficeObject: (id: string) => void;
  rotateOfficeObject: (id: string) => void;
  setActiveAppStatus: (status: string | null) => void;
  setLofiPlaying: (playing: boolean) => void;
  toggleLofi: () => void;
  setFocusDuration: (minutes: number) => void;
  setFocusStatusMode: (mode: "focus" | "do_not_disturb") => void;
  startFocusTimer: (now?: number) => void;
  pauseFocusTimer: (now?: number) => void;
  resetFocusTimer: () => void;
  tickFocusTimer: (now?: number) => boolean;
  nextBoardroomSlide: () => void;
  prevBoardroomSlide: () => void;
  setBoardroomSlide: (slide: number) => void;
  setScreenSharing: (active: boolean, stream?: MediaStream | null, presenterName?: string | null) => void;
  setActiveWorkspaceId: (workspaceId: string | null) => void;
  setTeamSize: (teamSize: number) => void;
  setOfficeTemplate: (template: OfficeTemplateId) => void;
  setScreenShareError: (error: string | null) => void;
  activeEmbedObjectId: string | null;
  setActiveEmbedObjectId: (id: string | null) => void;
  updateOfficeObjectEmbedUrl: (id: string, embedUrl: string) => void;
  setProximityPlayers: (players: string[]) => void;
  openAITeammate: (teammate: "dev" | "design" | "finance") => void;
  closeAITeammate: () => void;
  triggerEmote: (emoji: string, playerId?: string) => void;
  setAvatarOutfit: (outfit: Partial<OfficeState["avatarOutfit"]>) => void;
  setAvatarStatus: (status: Availability) => void;
  setZoomLevel: (zoom: number) => void;
  zoomIn: () => void;
  zoomOut: () => void;
  resetZoom: () => void;
  setOfficeDesign: (design: OfficeDesignSettings) => void;
  setOfficeObjects: (objects: OfficeObject[]) => void;
  setAvatarAssetReady: (ready: boolean) => void;
  setTouchInput: (input: { x: number; z: number }) => void;
  setQualityMode: (mode: "high" | "reduced") => void;
  setMeasuredFps: (fps: number) => void;
  setRendererClass: (value: "hardware" | "software") => void;
  canEditLayout: boolean;
  setCanEditLayout: (canEdit: boolean) => void;
  layoutError: string | null;
  setLayoutError: (error: string | null) => void;
};

export function computeRemainingFocusSeconds(
  endsAt: number | null,
  fallbackSeconds: number,
  now = Date.now(),
): number {
  if (!endsAt) return Math.max(0, fallbackSeconds);
  return Math.max(0, Math.ceil((endsAt - now) / 1000));
}

const getSavedAvatarOutfit = () => {
  const defaults = { jacketColor: "#ff8a4c", hairColor: "#36271e", skinTone: "#cda077", glasses: true };
  if (typeof window === "undefined") return defaults;
  try {
    const raw = window.localStorage.getItem("crewvilla-avatar-outfit");
    const savedColor = window.localStorage.getItem("crewvilla-avatar-color");
    if (raw) {
      const parsed = JSON.parse(raw) as unknown;
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        const obj = parsed as Partial<typeof defaults>;
        return {
          ...defaults,
          ...obj,
          jacketColor: obj.jacketColor || savedColor || defaults.jacketColor,
        };
      }
    }
    if (savedColor && /^#[0-9a-f]{6}$/i.test(savedColor)) {
      return { ...defaults, jacketColor: savedColor };
    }
  } catch {
    // Ignore storage access errors
  }
  return defaults;
};

const getSavedViewMode = (): "3d" | "2d" => {
  if (typeof window === "undefined") return "3d";
  try {
    // If running in headless automated test suite (e.g. Playwright CI), use 2d
    if (navigator?.webdriver) return "2d";
    const saved = window.localStorage.getItem("crewvilla-view-mode");
    if (saved === "3d" || saved === "2d") return saved;
  } catch {
    // Ignore storage access errors
  }
  return "3d";
};

const getSavedQualityMode = (): "high" | "reduced" => {
  if (typeof window === "undefined") return "high";
  try {
    const saved = window.localStorage.getItem("crewvilla-3d-quality");
    if (saved === "high" || saved === "reduced") return saved;
  } catch {
    // Ignore storage errors
  }
  return "high";
};

const DEFAULT_OFFICE_OBJECTS: OfficeObject[] = [
  {
    id: "breakroom-arcade-1",
    assetKey: "arcade_machine",
    transform: { x: 7.5, y: 0, z: -5.5, rotationY: 0, scale: 1 },
    interaction: { kind: "arcade", label: "Play Breakroom Arcade (2048 & Snake)" },
  },
];

const getSavedOfficeObjects = (): OfficeObject[] => {
  if (typeof window === "undefined") return DEFAULT_OFFICE_OBJECTS;
  try {
    const saved = window.localStorage.getItem("crewvilla-office-objects");
    if (saved) {
      const parsed: unknown = JSON.parse(saved);
      if (Array.isArray(parsed)) return parsed as OfficeObject[];
    }
  } catch {
    // Ignore storage access errors
  }
  return DEFAULT_OFFICE_OBJECTS;
};

const DEFAULT_DEMO_CLAIMED_DESKS: Record<number, { odId: string; name: string }> = {
  0: { odId: "demo-1", name: "Ateeb (Lead)" },
  1: { odId: "demo-dev", name: "Dev AI" },
  4: { odId: "demo-design", name: "Design AI" },
};

const deskClaimsKey = (workspaceId: string | null) =>
  workspaceId ? `crewvilla-claimed-desks:${workspaceId}` : "crewvilla-claimed-desks";

type DeskClaim = { odId: string; name: string };

const dedupeClaimedDesks = (raw: Record<number, DeskClaim>): Record<number, DeskClaim> => {
  const seenOwners = new Set<string>();
  const deduped: Record<number, DeskClaim> = {};
  for (const [key, claim] of Object.entries(raw)) {
    const deskIndex = Number(key);
    if (!Number.isInteger(deskIndex) || deskIndex < 0 || !claim || typeof claim.odId !== "string" || typeof claim.name !== "string") {
      continue;
    }
    if (seenOwners.has(claim.odId)) continue;
    seenOwners.add(claim.odId);
    deduped[deskIndex] = claim;
  }
  return deduped;
};

const loadClaimedDesks = (workspaceId: string | null): Record<number, DeskClaim> => {
  const fallback = !workspaceId || workspaceId === "northstar-demo" ? DEFAULT_DEMO_CLAIMED_DESKS : {};
  if (typeof window === "undefined") return fallback;
  try {
    const saved = window.localStorage.getItem(deskClaimsKey(workspaceId));
    const parsed = saved ? (JSON.parse(saved) as unknown) : null;
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? dedupeClaimedDesks(parsed as Record<number, DeskClaim>)
      : fallback;
  } catch {
    return fallback;
  }
};

const saveClaimedDesks = (
  workspaceId: string | null,
  claimedDesks: Record<number, { odId: string; name: string }>
) => {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(deskClaimsKey(workspaceId), JSON.stringify(claimedDesks));
  } catch {
    // Ignore storage access errors
  }
};

export const useOfficeStore = create<OfficeState>((set) => {
  const initialOutfit = getSavedAvatarOutfit();
  return {
  player: {
    id: "local",
    name: "You",
    x: 0,
    z: 4.8,
    rotation: Math.PI,
    updatedAt: Date.now(),
    color: initialOutfit.jacketColor || "#ff8a4c",
    hairColor: initialOutfit.hairColor,
    skinTone: initialOutfit.skinTone,
    glasses: initialOutfit.glasses,
    status: "available",
    roomId: "reception",
  },
  remotePlayers: {},
  connectionState: "connecting",
  transportLabel: "Local network",
  nearbyAction: null,
  activePanel: null,
  viewMode: getSavedViewMode(),
  cameraMode: "follow",
  clickTarget: null,
  lightingMode: "day",
  isSitting: false,
  isCaffeinated: false,
  isGhost: false,
  isDancing: false,
  isQuietMode: false,
  followingPlayerId: null,
  locatedPlayerId: null,
  claimedDesks: loadClaimedDesks(null),
  incomingRings: [],
  isMapmakerOpen: false,
  selectedCatalogAsset: null,
  activeAppStatus: null,
  lofiPlaying: false,
  focusDurationMinutes: 25,
  focusSecondsLeft: 25 * 60,
  focusRunning: false,
  focusEndsAt: null,
  focusStatusMode: "focus",
  boardroomSlide: 0,
  isScreenSharing: false,
  screenStream: null,
  presenterName: null,
  activeWorkspaceId: null,
  teamSize: 8,
  officeTemplate: "remote-hq",
  inSpotlight: false,
  screenShareError: null,
  activeEmbedObjectId: null,
  avatarStatus: "available",
  zoomLevel: 1.0,
  proximityPlayers: [],
  activeAITeammate: null,
  recentEmotes: [],
  avatarOutfit: initialOutfit,
  startupMetrics: { mrr: 48200, burnRate: 14500, runwayMonths: 18.4, activePRs: 4 },
  officeDesign: DEFAULT_OFFICE_DESIGN,
  officeObjects: getSavedOfficeObjects(),
  avatarAssetReady: false,
  touchInput: { x: 0, z: 0 },
  setCanEditLayout: (canEditLayout) => set((state) => ({
    canEditLayout,
    isMapmakerOpen: canEditLayout ? state.isMapmakerOpen : false,
    selectedCatalogAsset: canEditLayout ? state.selectedCatalogAsset : null,
  })),
  setLayoutError: (layoutError) => set({ layoutError }),
  canEditLayout: true,
  layoutError: null,
  qualityMode: getSavedQualityMode(),
  measuredFps: 0,
  rendererClass: "unknown",
  setPlayerTransform: (x, z, rotation) => set((state) => {
    const roomId = getOfficeRoomAt(x, z)?.id;
    const inPhoneBooth = Math.hypot(x - 2.4, z - (-6.4)) <= 1.4;
    const inSpotlight = Math.hypot(x - (-7.5), z - (-2.8)) <= 1.25;
    return {
      inSpotlight,
      player: {
        ...state.player,
        x,
        z,
        rotation,
        roomId,
        inPhoneBooth,
        updatedAt: Date.now(),
      },
    };
  }),
  setPlayerIdentity: (identity) => set((state) => ({ player: { ...state.player, ...identity } })),
  upsertRemotePlayer: (player) => set((state) => {
    if (player.id === state.player.id) return state;
    const isExisting = Boolean(state.remotePlayers[player.id]);
    if (!isExisting && Object.keys(state.remotePlayers).length >= 100) return state;
    return { remotePlayers: { ...state.remotePlayers, [player.id]: player } };
  }),
  removeRemotePlayer: (id) => set((state) => {
    const remotePlayers = { ...state.remotePlayers };
    delete remotePlayers[id];
    return { remotePlayers };
  }),
  clearRemotePlayers: () => set({ remotePlayers: {} }),
  pruneRemotePlayers: (olderThan) => set((state) => ({ remotePlayers: Object.fromEntries(Object.entries(state.remotePlayers).filter(([, player]) => player.updatedAt >= olderThan)) })),
  setConnectionState: (connectionState, transportLabel) => set((state) => ({ connectionState, transportLabel: transportLabel ?? state.transportLabel })),
  setNearbyAction: (nearbyAction) => set({ nearbyAction }),
  openPanel: (activePanel) => set({ activePanel }),
  closePanel: () => set({ activePanel: null }),
  setViewMode: (viewMode) => {
    if (typeof window !== "undefined") {
      try { window.localStorage.setItem("crewvilla-view-mode", viewMode); } catch { /* ignore */ }
    }
    set({ viewMode });
  },
  toggleViewMode: () => set((state) => {
    const next = state.viewMode === "3d" ? "2d" : "3d";
    if (typeof window !== "undefined") {
      try { window.localStorage.setItem("crewvilla-view-mode", next); } catch { /* ignore */ }
    }
    return { viewMode: next };
  }),
  setCameraMode: (cameraMode) => set({ cameraMode }),
  toggleCameraMode: () => set((state) => ({ cameraMode: state.cameraMode === "top" ? "follow" : "top" })),
  setClickTarget: (clickTarget) => set({ clickTarget }),
  setLightingMode: (lightingMode) => set({ lightingMode }),
  cycleLightingMode: () => set((state) => {
    const next = state.lightingMode === "day" ? "sunset" : state.lightingMode === "sunset" ? "night" : "day";
    return { lightingMode: next };
  }),
  setIsSitting: (isSitting) => set({ isSitting }),
  setIsCaffeinated: (isCaffeinated) => set({ isCaffeinated }),
  setIsGhost: (isGhost) => set((state) => ({ isGhost, player: { ...state.player, isGhost } })),
  setIsDancing: (isDancing) => set((state) => ({ isDancing, player: { ...state.player, isDancing } })),
  toggleQuietMode: () => set((state) => ({ isQuietMode: !state.isQuietMode })),
  setFollowingPlayerId: (followingPlayerId) => set({ followingPlayerId }),
  setLocatedPlayerId: (locatedPlayerId) => set({ locatedPlayerId }),
  claimDesk: (deskIndex, ownerName) => set((state) => {
    const existingAtTarget = state.claimedDesks[deskIndex];
    if (existingAtTarget && existingAtTarget.odId !== state.player.id) {
      return state;
    }
    const name = ownerName || state.player.name;
    const nextClaimed: Record<number, DeskClaim> = {};
    const releasedIndices: number[] = [];
    for (const [key, claim] of Object.entries(state.claimedDesks)) {
      const idx = Number(key);
      if (claim.odId === state.player.id && idx !== deskIndex) {
        releasedIndices.push(idx);
        continue;
      }
      nextClaimed[idx] = claim;
    }
    nextClaimed[deskIndex] = { odId: state.player.id, name };
    saveClaimedDesks(state.activeWorkspaceId, nextClaimed);
    for (const releasedIndex of releasedIndices) {
      dispatchOfficeEvent({
        type: "desk_claim",
        deskId: String(releasedIndex),
        occupantName: null,
        playerId: state.player.id,
      });
    }
    dispatchOfficeEvent({
      type: "desk_claim",
      deskId: String(deskIndex),
      occupantName: name,
      playerId: state.player.id,
    });
    return {
      claimedDesks: nextClaimed,
      player: { ...state.player, claimedDeskIndex: deskIndex }
    };
  }),
  unclaimDesk: (deskIndex) => set((state) => {
    const claimedDesks = { ...state.claimedDesks };
    delete claimedDesks[deskIndex];
    saveClaimedDesks(state.activeWorkspaceId, claimedDesks);
    dispatchOfficeEvent({
      type: "desk_claim",
      deskId: String(deskIndex),
      occupantName: null,
      playerId: state.player.id,
    });
    return {
      claimedDesks,
      player: { ...state.player, claimedDeskIndex: null }
    };
  }),
  syncRemoteDeskClaim: (deskIndex, owner, actorId?: string) => set((state) => {
    if (!Number.isInteger(deskIndex) || deskIndex < 0 || deskIndex > 20) return state;
    const currentOwner = state.claimedDesks[deskIndex];
    const claimedDesks = { ...state.claimedDesks };
    if (owner) {
      if (currentOwner && currentOwner.odId !== owner.odId) return state;
      for (const [key, claim] of Object.entries(claimedDesks)) {
        if (claim.odId === owner.odId && Number(key) !== deskIndex) {
          delete claimedDesks[Number(key)];
        }
      }
      claimedDesks[deskIndex] = owner;
    } else {
      if (currentOwner && actorId && currentOwner.odId !== actorId) return state;
      delete claimedDesks[deskIndex];
    }
    saveClaimedDesks(state.activeWorkspaceId, claimedDesks);
    return { claimedDesks };
  }),
  ringTeammate: (targetId) => set((state) => {
    if (targetId === state.player.id) {
      const ring = {
        id: `ring-${Date.now()}`,
        senderName: state.player.name,
        senderId: state.player.id,
        senderPosition: { x: state.player.x, z: state.player.z },
        timestamp: Date.now(),
      };
      return { incomingRings: [ring, ...state.incomingRings.slice(0, 4)] };
    }
    dispatchOfficeEvent({
      type: "ring",
      senderId: state.player.id,
      senderName: state.player.name,
      targetId,
      timestamp: Date.now(),
    });
    return {};
  }),
  receiveIncomingRing: (senderId, senderName) => set((state) => {
    const now = Date.now();
    const recentlyRang = state.incomingRings.some((r) => r.senderId === senderId && now - r.timestamp < 2_000);
    if (recentlyRang) return state;
    const sender = state.remotePlayers[senderId];
    const cleanSenderName = senderName.replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, 80) || "Teammate";
    const ring = {
      id: `ring-${now}-${Math.random().toString(36).slice(2, 5)}`,
      senderName: cleanSenderName,
      senderId,
      senderPosition: sender ? { x: sender.x, z: sender.z } : { x: 0, z: 0 },
      timestamp: now,
    };
    return { incomingRings: [ring, ...state.incomingRings.slice(0, 4)] };
  }),
  dismissRing: (ringId) => set((state) => ({
    incomingRings: state.incomingRings.filter((r) => r.id !== ringId)
  })),
  toggleMapmaker: () => set((state) => state.canEditLayout ? { isMapmakerOpen: !state.isMapmakerOpen } : { isMapmakerOpen: false }),
  setIsMapmakerOpen: (isMapmakerOpen) => set((state) => ({ isMapmakerOpen: state.canEditLayout ? isMapmakerOpen : false })),
  setSelectedCatalogAsset: (selectedCatalogAsset) => set({ selectedCatalogAsset }),
  setActiveAppStatus: (activeAppStatus) => set((state) => ({
    activeAppStatus,
    player: { ...state.player, activeAppStatus, updatedAt: Date.now() }
  })),
  addOfficeObject: (object) => set((state) => {
    if (state.officeObjects.some((item) => item.id === object.id) || state.officeObjects.length >= 25) {
      return {};
    }
    const next = [...state.officeObjects, object];
    if (typeof window !== "undefined") {
      try { window.localStorage.setItem("crewvilla-office-objects", JSON.stringify(next)); } catch { /* ignore */ }
    }
    return { officeObjects: next };
  }),
  removeOfficeObject: (id) => set((state) => {
    const next = state.officeObjects.filter((o) => o.id !== id);
    if (typeof window !== "undefined") {
      try { window.localStorage.setItem("crewvilla-office-objects", JSON.stringify(next)); } catch { /* ignore */ }
    }
    return { officeObjects: next };
  }),
  rotateOfficeObject: (id) => set((state) => {
    const next = state.officeObjects.map((o) =>
      o.id === id
        ? { ...o, transform: { ...o.transform, rotationY: (o.transform.rotationY + Math.PI / 2) % (Math.PI * 2) } }
        : o
    );
    if (typeof window !== "undefined") {
      try { window.localStorage.setItem("crewvilla-office-objects", JSON.stringify(next)); } catch { /* ignore */ }
    }
    return { officeObjects: next };
  }),
  setLofiPlaying: (lofiPlaying) => set({ lofiPlaying }),
  toggleLofi: () => set((state) => ({ lofiPlaying: !state.lofiPlaying })),
  nextBoardroomSlide: () => set((state) => ({ boardroomSlide: (state.boardroomSlide + 1) % 3 })),
  prevBoardroomSlide: () => set((state) => ({ boardroomSlide: (state.boardroomSlide - 1 + 3) % 3 })),
  setBoardroomSlide: (boardroomSlide) => set({ boardroomSlide }),
  setScreenSharing: (isScreenSharing, screenStream = null, presenterName = null) => set({ isScreenSharing, screenStream, presenterName, screenShareError: null }),
  setActiveWorkspaceId: (activeWorkspaceId) => set((state) => {
    const claimedDesks = loadClaimedDesks(activeWorkspaceId);
    const ownedEntry = Object.entries(claimedDesks).find(([, owner]) => owner.odId === state.player.id);
    return {
      activeWorkspaceId,
      claimedDesks,
      incomingRings: [],
      recentEmotes: [],
      locatedPlayerId: null,
      followingPlayerId: null,
      activeAITeammate: null,
      activeEmbedObjectId: null,
      isMapmakerOpen: false,
      selectedCatalogAsset: null,
      nearbyAction: null,
      player: {
        ...state.player,
        claimedDeskIndex: ownedEntry ? Number(ownedEntry[0]) : null,
      },
    };
  }),
  setTeamSize: (teamSize) => set({ teamSize: Number.isFinite(teamSize) && teamSize >= 1 ? Math.round(teamSize) : 8 }),
  setOfficeTemplate: (officeTemplate) => set({ officeTemplate: normalizeOfficeTemplate(officeTemplate) }),
  setScreenShareError: (screenShareError) => set({ screenShareError }),
  setActiveEmbedObjectId: (activeEmbedObjectId) => set({ activeEmbedObjectId }),
  updateOfficeObjectEmbedUrl: (id, embedUrl) => set((state) => ({
    officeObjects: state.officeObjects.map((obj) =>
      obj.id === id && obj.interaction ? { ...obj, interaction: { ...obj.interaction, embedUrl } } : obj
    ),
  })),
  setProximityPlayers: (proximityPlayers) => set({ proximityPlayers }),
  openAITeammate: (activeAITeammate) => set({ activeAITeammate }),
  closeAITeammate: () => set({ activeAITeammate: null }),
  triggerEmote: (emoji, playerId = "local") => set((state) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const player = playerId === "local" ? state.player : state.remotePlayers[playerId] || state.player;
    if (playerId === "local") {
      dispatchOfficeEvent({
        type: "emote",
        senderId: state.player.id,
        senderName: state.player.name,
        emote: emoji,
        timestamp: Date.now(),
      });
    }
    const newEmote = { id, playerId, emoji, x: player.x, y: 1.8, z: player.z, createdAt: Date.now() };
    return { recentEmotes: [...state.recentEmotes.slice(-20), newEmote] };
  }),
  setAvatarOutfit: (outfit) => set((state) => {
    const nextOutfit = { ...state.avatarOutfit, ...outfit };
    if (typeof window !== "undefined") {
      try {
        window.localStorage.setItem("crewvilla-avatar-outfit", JSON.stringify(nextOutfit));
        if (nextOutfit.jacketColor) window.localStorage.setItem("crewvilla-avatar-color", nextOutfit.jacketColor);
      } catch {
        // Ignore storage errors
      }
    }
    return {
      avatarOutfit: nextOutfit,
      player: {
        ...state.player,
        color: nextOutfit.jacketColor ?? state.player.color,
        hairColor: nextOutfit.hairColor ?? state.player.hairColor,
        skinTone: nextOutfit.skinTone ?? state.player.skinTone,
        glasses: nextOutfit.glasses ?? state.player.glasses,
        updatedAt: Date.now(),
      },
    };
  }),
  setAvatarStatus: (avatarStatus) => set((state) => ({ avatarStatus, player: { ...state.player, status: avatarStatus, updatedAt: Date.now() } })),
  setFocusDuration: (minutes) => {
    const safeMinutes = Number.isFinite(minutes) ? Math.max(1, Math.min(120, Math.round(minutes))) : 25;
    set((state) => ({
      focusDurationMinutes: safeMinutes,
      focusSecondsLeft: safeMinutes * 60,
      focusRunning: false,
      focusEndsAt: null,
      avatarStatus: "available",
      player: { ...state.player, status: "available", updatedAt: Date.now() },
    }));
  },
  setFocusStatusMode: (focusStatusMode) => set((state) => ({
    focusStatusMode,
    avatarStatus: state.focusRunning ? focusStatusMode : state.avatarStatus,
    player: state.focusRunning
      ? { ...state.player, status: focusStatusMode, updatedAt: Date.now() }
      : state.player,
  })),
  startFocusTimer: (now = Date.now()) => set((state) => {
    const baseSeconds = state.focusSecondsLeft > 0 ? state.focusSecondsLeft : state.focusDurationMinutes * 60;
    const status = state.focusStatusMode;
    return {
      focusRunning: true,
      focusSecondsLeft: baseSeconds,
      focusEndsAt: now + baseSeconds * 1000,
      avatarStatus: status,
      player: { ...state.player, status, updatedAt: now },
    };
  }),
  pauseFocusTimer: (now = Date.now()) => set((state) => {
    const remaining = computeRemainingFocusSeconds(state.focusEndsAt, state.focusSecondsLeft, now);
    return {
      focusRunning: false,
      focusEndsAt: null,
      focusSecondsLeft: remaining,
      avatarStatus: "available",
      player: { ...state.player, status: "available", updatedAt: now },
    };
  }),
  resetFocusTimer: () => set((state) => ({
    focusRunning: false,
    focusEndsAt: null,
    focusSecondsLeft: state.focusDurationMinutes * 60,
    avatarStatus: "available",
    player: { ...state.player, status: "available", updatedAt: Date.now() },
  })),
  tickFocusTimer: (now = Date.now()) => {
    const state = useOfficeStore.getState();
    if (!state.focusRunning) return false;
    const remaining = computeRemainingFocusSeconds(state.focusEndsAt, state.focusSecondsLeft, now);
    if (remaining <= 0) {
      set((current) => ({
        focusRunning: false,
        focusEndsAt: null,
        focusSecondsLeft: 0,
        avatarStatus: "available",
        player: { ...current.player, status: "available", updatedAt: now },
      }));
      return true;
    }
    if (remaining !== state.focusSecondsLeft) {
      set({ focusSecondsLeft: remaining });
    }
    return false;
  },
  setZoomLevel: (zoomLevel) => set({ zoomLevel: Math.max(0.5, Math.min(2.4, zoomLevel)) }),
  zoomIn: () => set((state) => ({ zoomLevel: Math.min(2.4, state.zoomLevel + 0.15) })),
  zoomOut: () => set((state) => ({ zoomLevel: Math.max(0.5, state.zoomLevel - 0.15) })),
  resetZoom: () => set({ zoomLevel: 1.0 }),
  setOfficeDesign: (officeDesign) => set({ officeDesign }),
  setOfficeObjects: (officeObjects) => {
    if (typeof window !== "undefined") {
      try { window.localStorage.setItem("crewvilla-office-objects", JSON.stringify(officeObjects)); } catch { /* ignore */ }
    }
    set({ officeObjects });
  },
  setAvatarAssetReady: (avatarAssetReady) => set({ avatarAssetReady }),
  setTouchInput: (touchInput) => set({ touchInput }),
  setQualityMode: (qualityMode) => {
    if (typeof window !== "undefined") {
      try { window.localStorage.setItem("crewvilla-3d-quality", qualityMode); } catch { /* ignore */ }
    }
    set({ qualityMode });
  },
  setMeasuredFps: (measuredFps) => set({ measuredFps }),
  setRendererClass: (rendererClass) => set({ rendererClass }),
  };
});
