import type { MetadataRoute } from "next";
import { getSiteOrigin } from "@/lib/site-url";

export default function robots(): MetadataRoute.Robots {
  const origin = getSiteOrigin();
  return {
    rules: [
      { userAgent: "*", allow: ["/", "/login", "/sign-up"], disallow: ["/office", "/onboarding", "/invite", "/reset-password", "/api"] },
    ],
    sitemap: `${origin}/sitemap.xml`,
  };
}
