import { OFFICE_BOUNDS } from "@/features/virtual-office/collision";
import type { PlayerSnapshot } from "@/features/virtual-office/types";
import { OFFICE_ROOMS } from "@/features/virtual-office/office-data";

export const NETWORK_RATE_HZ = 12;
export const STALE_PLAYER_MS = 10_000;
export const STALE_PLAYER_SWEEP_MS = 2_000;
const MAX_NAME_LENGTH = 80;
const MAX_STATUS_TAG_LENGTH = 60;
const HEX_COLOR_RE = /^#[0-9a-f]{6}$/i;
const AVAILABILITY = new Set(["available", "focus", "do_not_disturb", "away"]);
const ROOM_IDS = new Set(OFFICE_ROOMS.map((room) => room.id));

function stripControlChars(value: string): string {
  return value.replace(/[\u0000-\u001f\u007f]/g, "");
}

export function isPlayerSnapshot(value: unknown): value is PlayerSnapshot {
  if (!value || typeof value !== "object") return false;
  const snapshot = value as Partial<PlayerSnapshot>;
  return (
    typeof snapshot.id === "string" && snapshot.id.length >= 4 && snapshot.id.length <= 100 &&
    typeof snapshot.name === "string" && snapshot.name.trim().length >= 1 && snapshot.name.length <= MAX_NAME_LENGTH &&
    typeof snapshot.x === "number" && Number.isFinite(snapshot.x) && snapshot.x >= OFFICE_BOUNDS.minX && snapshot.x <= OFFICE_BOUNDS.maxX &&
    typeof snapshot.z === "number" && Number.isFinite(snapshot.z) && snapshot.z >= OFFICE_BOUNDS.minZ && snapshot.z <= OFFICE_BOUNDS.maxZ &&
    typeof snapshot.rotation === "number" && Number.isFinite(snapshot.rotation) && Math.abs(snapshot.rotation) <= Math.PI * 4 &&
    typeof snapshot.updatedAt === "number" && Number.isFinite(snapshot.updatedAt) &&
    typeof snapshot.color === "string" && HEX_COLOR_RE.test(snapshot.color) &&
    (snapshot.hairColor === undefined || (typeof snapshot.hairColor === "string" && HEX_COLOR_RE.test(snapshot.hairColor))) &&
    (snapshot.skinTone === undefined || (typeof snapshot.skinTone === "string" && HEX_COLOR_RE.test(snapshot.skinTone))) &&
    (snapshot.glasses === undefined || typeof snapshot.glasses === "boolean") &&
    (snapshot.isGhost === undefined || typeof snapshot.isGhost === "boolean") &&
    (snapshot.isDancing === undefined || typeof snapshot.isDancing === "boolean") &&
    (snapshot.inPhoneBooth === undefined || typeof snapshot.inPhoneBooth === "boolean") &&
    (snapshot.activeAppStatus === undefined || snapshot.activeAppStatus === null || (typeof snapshot.activeAppStatus === "string" && snapshot.activeAppStatus.length <= MAX_STATUS_TAG_LENGTH)) &&
    (snapshot.roomId === undefined || ROOM_IDS.has(snapshot.roomId)) &&
    (snapshot.status === undefined || AVAILABILITY.has(snapshot.status))
  );
}

export function normalizeSnapshot(snapshot: PlayerSnapshot): PlayerSnapshot {
  const cleanName = stripControlChars(snapshot.name).trim().slice(0, MAX_NAME_LENGTH) || "Teammate";
  const cleanAppStatus = typeof snapshot.activeAppStatus === "string"
    ? stripControlChars(snapshot.activeAppStatus).trim().slice(0, MAX_STATUS_TAG_LENGTH) || null
    : null;
  return {
    ...snapshot,
    name: cleanName,
    activeAppStatus: cleanAppStatus,
    hairColor: snapshot.hairColor && HEX_COLOR_RE.test(snapshot.hairColor) ? snapshot.hairColor : undefined,
    skinTone: snapshot.skinTone && HEX_COLOR_RE.test(snapshot.skinTone) ? snapshot.skinTone : undefined,
    x: Math.max(OFFICE_BOUNDS.minX, Math.min(OFFICE_BOUNDS.maxX, snapshot.x)),
    z: Math.max(OFFICE_BOUNDS.minZ, Math.min(OFFICE_BOUNDS.maxZ, snapshot.z)),
    rotation: Math.atan2(Math.sin(snapshot.rotation), Math.cos(snapshot.rotation)),
  };
}

export function snapshotChanged(previous: PlayerSnapshot | null, current: PlayerSnapshot) {
  if (!previous) return true;
  return (
    Math.hypot(current.x - previous.x, current.z - previous.z) > 0.015 ||
    Math.abs(current.rotation - previous.rotation) > 0.025 ||
    current.roomId !== previous.roomId ||
    current.status !== previous.status ||
    current.name !== previous.name ||
    current.color !== previous.color ||
    current.hairColor !== previous.hairColor ||
    current.skinTone !== previous.skinTone ||
    current.glasses !== previous.glasses ||
    current.isGhost !== previous.isGhost ||
    current.isDancing !== previous.isDancing ||
    current.activeAppStatus !== previous.activeAppStatus
  );
}
