import { describe, expect, it } from "vitest";
import { normalizeTeamSize, parseInviteEmails, recommendedTemplateForSize } from "./company-intake";

describe("company intake helpers", () => {
  it("parses, normalizes, and deduplicates teammate invite emails", () => {
    const result = parseInviteEmails("Alex@Example.com, sam@example.com\ninvalid-email alex@example.com", [
      "founder@example.com",
    ]);
    expect(result.valid).toEqual(["alex@example.com", "sam@example.com"]);
    expect(result.invalid).toEqual(["invalid-email"]);
  });

  it("clamps team size and recommends matching office templates", () => {
    expect(normalizeTeamSize(0)).toBe(1);
    expect(normalizeTeamSize(8000)).toBe(5000);
    expect(recommendedTemplateForSize(4)).toBe("product-studio");
    expect(recommendedTemplateForSize(12)).toBe("remote-hq");
    expect(recommendedTemplateForSize(40)).toBe("client-lab");
  });
});
