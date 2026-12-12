import type { Collider, InteractionKind } from "./types";

export type OfficeAssetKey =
  | "planter"
  | "floor_lamp"
  | "lounge_bench"
  | "whiteboard"
  | "focus_pod"
  | "standing_desk"
  | "conference_table"
  | "coffee_machine"
  | "bookshelf"
  | "arcade_machine"
  | "custom_embed";
export type OfficeObjectTransform = { x: number; y: number; z: number; rotationY: number; scale: number };
export type OfficeObject = {
  id: string;
  assetKey: OfficeAssetKey;
  transform: OfficeObjectTransform;
  interaction: { kind: InteractionKind; label: string; embedUrl?: string } | null;
};

export const OFFICE_OBJECT_CATALOG: Record<OfficeAssetKey, { label: string; width: number; depth: number; interaction?: { kind: InteractionKind; label: string } }> = {
  planter: { label: "Architectural planter", width: 0.9, depth: 0.9 },
  floor_lamp: { label: "Brass floor lamp", width: 0.65, depth: 0.65 },
  lounge_bench: { label: "Tailored lounge bench", width: 2.4, depth: 0.9 },
  whiteboard: { label: "Collaboration whiteboard", width: 2.4, depth: 0.45, interaction: { kind: "whiteboard", label: "Open collaborative whiteboard" } },
  focus_pod: { label: "Acoustic focus pod", width: 1.5, depth: 1.5, interaction: { kind: "focus", label: "Start a focus session" } },
  standing_desk: { label: "Ergonomic standing desk", width: 1.8, depth: 0.9 },
  conference_table: { label: "Executive conference table", width: 3.2, depth: 1.4, interaction: { kind: "meeting", label: "Join conference meeting" } },
  coffee_machine: { label: "Espresso coffee station", width: 1.1, depth: 0.8 },
  bookshelf: { label: "Walnut design library", width: 2.0, depth: 0.6 },
  arcade_machine: { label: "Retro arcade station", width: 1.2, depth: 1.1, interaction: { kind: "arcade", label: "Play Breakroom Arcade (2048 & Snake)" } },
  custom_embed: { label: "Interactive Web Screen", width: 2.0, depth: 0.2, interaction: { kind: "embed", label: "Open Interactive Web Screen" } },
};

function isBlockedEmbedHostname(hostname: string): boolean {
  const lower = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (
    lower === "localhost" ||
    lower === "0.0.0.0" ||
    lower === "::1" ||
    lower.endsWith(".localhost") ||
    lower.endsWith(".local") ||
    lower.endsWith(".internal") ||
    lower.startsWith("fe80:") ||
    lower.startsWith("fc") ||
    lower.startsWith("fd")
  ) {
    return true;
  }
  const ipv4 = lower.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4) {
    const [, a, b] = ipv4.map(Number);
    if (
      a === 127 ||
      a === 10 ||
      a === 0 ||
      (a === 169 && b === 254) ||
      (a === 192 && b === 168) ||
      (a === 172 && b >= 16 && b <= 31)
    ) {
      return true;
    }
  }
  if (typeof window !== "undefined" && window.location?.hostname && lower === window.location.hostname.toLowerCase()) {
    return true;
  }
  return false;
}

export function sanitizeEmbedUrl(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 2048) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:") return null;
    if (parsed.username || parsed.password) return null;
    if (isBlockedEmbedHostname(parsed.hostname)) return null;
    if (parsed.hostname === "www.youtube.com" || parsed.hostname === "youtube.com" || parsed.hostname === "m.youtube.com") {
      const watchId = parsed.searchParams.get("v");
      const pathMatch = parsed.pathname.match(/^\/(?:shorts|live|embed)\/([a-zA-Z0-9_-]{6,20})/);
      const videoId = watchId || pathMatch?.[1] || null;
      if (videoId && /^[a-zA-Z0-9_-]{6,20}$/.test(videoId)) {
        return `https://www.youtube-nocookie.com/embed/${videoId}`;
      }
    }
    if (parsed.hostname === "youtu.be") {
      const videoId = parsed.pathname.slice(1);
      if (videoId && /^[a-zA-Z0-9_-]{6,20}$/.test(videoId)) {
        return `https://www.youtube-nocookie.com/embed/${videoId}`;
      }
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

export const OFFICE_ASSET_KEYS = Object.keys(OFFICE_OBJECT_CATALOG) as OfficeAssetKey[];

export function officeObjectCollider(object: OfficeObject): Collider {
  const asset = OFFICE_OBJECT_CATALOG[object.assetKey];
  const quarterTurn = Math.abs(Math.sin(object.transform.rotationY)) > Math.SQRT1_2;
  return {
    id: `custom-${object.id}`,
    x: object.transform.x,
    z: object.transform.z,
    width: (quarterTurn ? asset.depth : asset.width) * object.transform.scale,
    depth: (quarterTurn ? asset.width : asset.depth) * object.transform.scale,
  };
}
