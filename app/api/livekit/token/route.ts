import { AccessToken } from "livekit-server-sdk";
import { NextResponse } from "next/server";
import { z } from "zod";
import { hasSupabaseConfig } from "@/lib/supabase/client";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const TokenRequestSchema = z.object({
  roomName: z.string().trim().min(1).max(128).regex(/^[a-zA-Z0-9_-]+$/, "Invalid room name"),
  workspaceId: z.string().uuid().optional(),
  identity: z.string().trim().min(1).max(128).optional(),
  name: z.string().trim().max(80).optional(),
  isProximity: z.boolean().optional(),
});

export async function POST(req: Request) {
  try {
    let json: unknown;
    try {
      json = await req.json();
    } catch {
      return NextResponse.json({ error: "Invalid request payload" }, { status: 400 });
    }
    const parsed = TokenRequestSchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid request payload", details: parsed.error.format() }, { status: 400 });
    }

    const { roomName, workspaceId, identity, name, isProximity } = parsed.data;
    let resolvedIdentity = identity || "local-user";
    let scopedRoomName = roomName;

    if (hasSupabaseConfig) {
      const supabase = await createSupabaseServerClient();
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
      }
      if (!workspaceId) {
        return NextResponse.json({ error: "Valid workspaceId is required" }, { status: 400 });
      }
      const { data: membership } = await supabase
        .from("workspace_members")
        .select("role")
        .eq("workspace_id", workspaceId)
        .eq("user_id", user.id)
        .maybeSingle();
      if (!membership) {
        return NextResponse.json({ error: "Workspace membership required" }, { status: 403 });
      }
      // Bind identity strictly to the authenticated session user and isolate rooms per workspace.
      resolvedIdentity = user.id;
      scopedRoomName = `${workspaceId}:${roomName}`;
    } else if (!identity) {
      return NextResponse.json({ error: "Invalid request payload" }, { status: 400 });
    }

    const apiKey = process.env.LIVEKIT_API_KEY;
    const apiSecret = process.env.LIVEKIT_API_SECRET;
    const livekitUrl = process.env.NEXT_PUBLIC_LIVEKIT_URL;

    // Graceful fallback for local evaluation / unconfigured credentials
    if (!apiKey || !apiSecret || !livekitUrl) {
      return NextResponse.json({
        configured: false,
        message: "LiveKit credentials not configured. Running in mesh WebRTC fallback mode.",
      }, { status: 200, headers: { "Cache-Control": "private, no-store, max-age=0" } });
    }

    const at = new AccessToken(apiKey, apiSecret, {
      identity: resolvedIdentity,
      name: name || resolvedIdentity,
      ttl: "2h",
    });

    at.addGrant({
      roomJoin: true,
      room: scopedRoomName,
      canPublish: true,
      canSubscribe: true,
      canPublishData: true,
    });

    const token = await at.toJwt();

    return NextResponse.json({
      configured: true,
      token,
      url: livekitUrl,
      roomName: scopedRoomName,
      identity: resolvedIdentity,
      isProximity: Boolean(isProximity),
    }, { headers: { "Cache-Control": "private, no-store, max-age=0" } });
  } catch (error) {
    console.error("[LiveKit Token API Error]", error);
    return NextResponse.json({ error: "Failed to create LiveKit token" }, { status: 500 });
  }
}
