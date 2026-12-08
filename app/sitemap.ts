import type { MetadataRoute } from "next";
import { getSiteOrigin } from "@/lib/site-url";

export default function sitemap(): MetadataRoute.Sitemap {
  const origin = getSiteOrigin();
  return [
    { url: origin, changeFrequency: "monthly", priority: 1 },
    { url: `${origin}/login`, changeFrequency: "monthly", priority: 0.6 },
    { url: `${origin}/sign-up`, changeFrequency: "monthly", priority: 0.6 },
  ];
}
