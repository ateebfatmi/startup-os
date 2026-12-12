import { describe, expect, it } from "vitest";
import { OFFICE_OBJECT_CATALOG, sanitizeEmbedUrl } from "./office-object-catalog";

describe("office object catalog & web embed sanitization", () => {
  it("routes custom_embed interactive screens to the dedicated embed panel", () => {
    expect(OFFICE_OBJECT_CATALOG.custom_embed.interaction?.kind).toBe("embed");
  });

  it("allows safe HTTPS URLs and converts YouTube links into privacy-enhanced embeds", () => {
    expect(sanitizeEmbedUrl("https://www.figma.com/file/abc123")).toBe("https://www.figma.com/file/abc123");
    expect(sanitizeEmbedUrl("https://www.youtube.com/watch?v=dQw4w9WgXcQ")).toBe("https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ");
    expect(sanitizeEmbedUrl("https://m.youtube.com/watch?v=dQw4w9WgXcQ")).toBe("https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ");
    expect(sanitizeEmbedUrl("https://www.youtube.com/shorts/dQw4w9WgXcQ")).toBe("https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ");
    expect(sanitizeEmbedUrl("https://youtu.be/dQw4w9WgXcQ")).toBe("https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ");
  });

  it("rejects insecure, credentialed, private-network, or malformed embed URLs", () => {
    expect(sanitizeEmbedUrl("javascript:alert(1)")).toBeNull();
    expect(sanitizeEmbedUrl("data:text/html,<script>alert(1)</script>")).toBeNull();
    expect(sanitizeEmbedUrl("http://example.com/unencrypted")).toBeNull();
    expect(sanitizeEmbedUrl("https://user:pass@example.com/secret")).toBeNull();
    expect(sanitizeEmbedUrl("https://localhost:3000/office")).toBeNull();
    expect(sanitizeEmbedUrl("https://127.0.0.1/admin")).toBeNull();
    expect(sanitizeEmbedUrl("https://169.254.169.254/latest/meta-data")).toBeNull();
    expect(sanitizeEmbedUrl("https://10.0.0.1/internal")).toBeNull();
    expect(sanitizeEmbedUrl("https://192.168.1.10/router")).toBeNull();
    expect(sanitizeEmbedUrl("https://[::1]/local")).toBeNull();
    expect(sanitizeEmbedUrl("https://service.internal/docs")).toBeNull();
    expect(sanitizeEmbedUrl("not a url")).toBeNull();
    expect(sanitizeEmbedUrl("")).toBeNull();
  });
});
