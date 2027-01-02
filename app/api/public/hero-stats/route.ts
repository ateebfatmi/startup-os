import { NextResponse } from "next/server";
import { getDynamicHeroStats } from "@/lib/hero-stats";

export const dynamic = "force-dynamic";

export async function GET() {
  const stats = await getDynamicHeroStats();
  return NextResponse.json(stats, {
    headers: { "Cache-Control": "no-store" },
  });
}
