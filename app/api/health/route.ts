import { NextResponse } from "next/server";
import { hasSupabaseConfig } from "@/lib/supabase/client";

export const dynamic = "force-dynamic";

export function GET() {
  let prelaunchProject: string | undefined;
  if (process.env.CREWVILLA_PRELAUNCH === "1" && hasSupabaseConfig && process.env.NEXT_PUBLIC_SUPABASE_URL) {
    try {
      prelaunchProject = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).hostname.split(".")[0];
    } catch {
      prelaunchProject = undefined;
    }
  }

  const readiness = {
    supabase: hasSupabaseConfig,
    authBridge: Boolean(hasSupabaseConfig && process.env.SUPABASE_SERVICE_ROLE_KEY && process.env.CLERK_SECRET_KEY),
    realtime: Boolean(process.env.NEXT_PUBLIC_REALTIME_URL),
    livekit: Boolean(process.env.NEXT_PUBLIC_LIVEKIT_URL && process.env.LIVEKIT_API_KEY && process.env.LIVEKIT_API_SECRET),
    billing: Boolean(process.env.STRIPE_SECRET_KEY && process.env.STRIPE_WEBHOOK_SECRET),
  };

  return NextResponse.json(
    {
      status: "ok",
      service: "crewvilla",
      version: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 12) || "local",
      database: hasSupabaseConfig ? "configured" : "demo-mode",
      readiness,
      ...(prelaunchProject ? { prelaunchProject } : {}),
      timestamp: new Date().toISOString(),
    },
    { headers: { "Cache-Control": "no-store, max-age=0" } },
  );
}
