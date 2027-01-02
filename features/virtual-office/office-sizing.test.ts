import { describe, expect, it } from "vitest";
import { getOfficeSizingForTeamSize } from "./office-sizing";

describe("getOfficeSizingForTeamSize", () => {
  it("sizes compact studios for 1-5 people", () => {
    const plan = getOfficeSizingForTeamSize(4);
    expect(plan.tier).toBe("compact");
    expect(plan.deskCount).toBe(4);
    expect(plan.desks3D).toHaveLength(4);
    expect(plan.desks2D).toHaveLength(4);
  });

  it("sizes studio HQs for 6-15 people", () => {
    const plan = getOfficeSizingForTeamSize(12);
    expect(plan.tier).toBe("studio");
    expect(plan.deskCount).toBe(12);
    expect(plan.desks3D).toHaveLength(12);
  });

  it("sizes growth and scale offices up to 24 desks inside workstation bounds", () => {
    const growth = getOfficeSizingForTeamSize(18);
    expect(growth.tier).toBe("growth");
    expect(growth.deskCount).toBe(18);

    const scale = getOfficeSizingForTeamSize(60);
    expect(scale.tier).toBe("scale");
    expect(scale.deskCount).toBe(24);
    for (const desk of scale.desks3D) {
      expect(desk.x).toBeGreaterThanOrEqual(-4.5);
      expect(desk.x).toBeLessThanOrEqual(4.5);
      expect(desk.z).toBeGreaterThanOrEqual(-3.0);
      expect(desk.z).toBeLessThanOrEqual(3.0);
    }
  });
});
