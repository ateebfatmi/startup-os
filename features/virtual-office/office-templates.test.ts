import { describe, expect, it } from "vitest";
import { COLLIDERS } from "./collision";
import { INTERACTION_ZONES, OFFICE_ROOMS } from "./office-data";
import {
  getCollidersForTemplate,
  getInteractionZonesForTemplate,
  getRoomsForTemplate,
  normalizeOfficeTemplate,
} from "./office-templates";

describe("office templates", () => {
  it("normalizes unknown template keys safely to remote-hq", () => {
    expect(normalizeOfficeTemplate("product-studio")).toBe("product-studio");
    expect(normalizeOfficeTemplate("client-lab")).toBe("client-lab");
    expect(normalizeOfficeTemplate("unknown")).toBe("remote-hq");
    expect(normalizeOfficeTemplate(null)).toBe("remote-hq");
  });

  it("removes collaboration dividers in product-studio and conference-founder divider in client-lab", () => {
    const studioColliders = getCollidersForTemplate("product-studio", COLLIDERS);
    expect(studioColliders.some((c) => c.id === "divider-collab-n")).toBe(false);
    expect(studioColliders.some((c) => c.id === "divider-collab-s")).toBe(false);

    const clientLabColliders = getCollidersForTemplate("client-lab", COLLIDERS);
    expect(clientLabColliders.some((c) => c.id === "wall-conf-founder")).toBe(false);
    expect(clientLabColliders.some((c) => c.id === "founder-desk")).toBe(false);

    expect(getCollidersForTemplate("remote-hq", COLLIDERS)).toEqual(COLLIDERS);
  });

  it("customizes room names and bounds per template", () => {
    const studioRooms = getRoomsForTemplate("product-studio", OFFICE_ROOMS);
    expect(studioRooms.find((r) => r.id === "founder-cabin")?.shortName).toBe("Focus Pod A");
    expect(studioRooms.find((r) => r.id === "manager-cabin")?.shortName).toBe("Focus Pod B");

    const clientRooms = getRoomsForTemplate("client-lab", OFFICE_ROOMS);
    expect(clientRooms.find((r) => r.id === "founder-cabin")).toBeUndefined();
    expect(clientRooms.find((r) => r.id === "conference-room")?.bounds.maxX).toBe(0.5);
    expect(clientRooms.find((r) => r.id === "conference-room")?.shortName).toBe("Presentation Hall");

    const clientZones = getInteractionZonesForTemplate("client-lab", INTERACTION_ZONES);
    expect(clientZones.find((z) => z.id === "meeting")?.label).toBe("Presentation Hall");
  });
});
