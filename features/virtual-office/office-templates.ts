import type { OfficeTemplateId } from "@/features/auth/company-intake";
import type { Collider, InteractionZone, OfficeRoom } from "./types";

export type TemplateMeta = {
  id: OfficeTemplateId;
  label: string;
  description: string;
};

export const OFFICE_TEMPLATES: Record<OfficeTemplateId, TemplateMeta> = {
  "product-studio": {
    id: "product-studio",
    label: "Product Studio",
    description: "Open studio tables, 2 focus pods, and 1 cozy meeting room",
  },
  "remote-hq": {
    id: "remote-hq",
    label: "Remote HQ",
    description: "Balanced headquarters with cabins, workstations, and meeting rooms",
  },
  "client-lab": {
    id: "client-lab",
    label: "Client Lab",
    description: "Expanded presentation hall, client welcome lounge, and project lab",
  },
};

export function normalizeOfficeTemplate(value: unknown): OfficeTemplateId {
  if (value === "product-studio" || value === "remote-hq" || value === "client-lab") {
    return value;
  }
  return "remote-hq";
}

export function getCollidersForTemplate(template: OfficeTemplateId, baseColliders: Collider[]): Collider[] {
  if (template === "product-studio") {
    // Open loft flow between Workstations and Open Studio Lounge
    return baseColliders.filter((item) => item.id !== "divider-collab-n" && item.id !== "divider-collab-s");
  }
  if (template === "client-lab") {
    // Merge Conference + Founder Cabin into an expanded Presentation Hall
    return baseColliders.filter((item) => item.id !== "wall-conf-founder" && item.id !== "founder-desk");
  }
  return baseColliders;
}

const ROOM_OVERRIDES: Record<OfficeTemplateId, Record<string, Partial<OfficeRoom> & { hidden?: boolean }>> = {
  "remote-hq": {},
  "product-studio": {
    "conference-room": {
      shortName: "Studio Meeting",
      name: "Studio Meeting Room",
      description: "Cozy team & sprint syncs",
    },
    "founder-cabin": {
      shortName: "Focus Pod A",
      name: "Focus Pod A",
      description: "Quiet deep-focus acoustic pod",
      color: "#3f5a4a",
    },
    "manager-cabin": {
      shortName: "Focus Pod B",
      name: "Focus Pod B",
      description: "Quiet deep-focus acoustic pod",
      color: "#3f5a4a",
    },
    collaboration: {
      shortName: "Open Studio",
      name: "Open Studio Lounge",
      description: "Open loft tables & sketching",
    },
    "server-room": {
      shortName: "Maker Corner",
      name: "Maker & Infra Corner",
      description: "Build & hardware station",
    },
  },
  "client-lab": {
    "conference-room": {
      shortName: "Presentation Hall",
      name: "Large Presentation Hall",
      description: "Expanded client demos & pitches (24' x 10')",
      bounds: { minX: -12.0, maxX: 0.5, minZ: -9.0, maxZ: -3.0 },
      labelPosition: { x: -5.8, z: -8.2 },
    },
    "founder-cabin": {
      hidden: true,
    },
    collaboration: {
      shortName: "Discovery Zone",
      name: "Client Discovery Zone",
      description: "Workshops & architecture reviews",
    },
    "project-room": {
      shortName: "Client Project Lab",
      name: "Client Project Lab",
      description: "Dedicated delivery & sprint room",
    },
    "waiting-area": {
      shortName: "Client Lounge",
      name: "Client Welcome Lounge",
      description: "Client hospitality & briefing lounge",
    },
  },
};

export function getRoomsForTemplate(template: OfficeTemplateId, baseRooms: OfficeRoom[]): OfficeRoom[] {
  const overrides = ROOM_OVERRIDES[template];
  return baseRooms.flatMap((room) => {
    const patch = overrides[room.id];
    if (!patch) return [room];
    if (patch.hidden) return [];
    const { hidden: _hidden, ...rest } = patch;
    void _hidden;
    return [{ ...room, ...rest }];
  });
}

export function getInteractionZonesForTemplate(
  template: OfficeTemplateId,
  baseZones: InteractionZone[],
): InteractionZone[] {
  if (template === "product-studio") {
    return baseZones.map((zone) => {
      if (zone.id === "meeting") return { ...zone, label: "Studio Meeting Room" };
      if (zone.id === "founder") return { ...zone, label: "Focus Pod A", hint: "Enter quiet deep-focus session" };
      if (zone.id === "manager") return { ...zone, label: "Focus Pod B", hint: "Enter quiet deep-focus session" };
      if (zone.id === "whiteboard") return { ...zone, label: "Open Studio Wall" };
      return zone;
    });
  }
  if (template === "client-lab") {
    return baseZones.map((zone) => {
      if (zone.id === "meeting") return { ...zone, label: "Presentation Hall", hint: "Start client demo & presentation" };
      if (zone.id === "founder") return { ...zone, label: "Presentation Podium", hint: "Client pitch & executive briefing" };
      if (zone.id === "projects") return { ...zone, label: "Client Project Lab" };
      return zone;
    });
  }
  return baseZones;
}
