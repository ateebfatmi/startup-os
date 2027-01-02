import { NextResponse } from "next/server";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { hasSupabaseConfig } from "@/lib/supabase/client";
import {
  CreateInvitationSchema,
  RevokeInvitationSchema,
  generateRawToken,
  hashToken,
} from "@/features/workspace/invitations";
import { isLocalWorkspaceId } from "@/features/workspace/workspace-service";
import { getSiteOrigin } from "@/lib/site-url";
import { sendWorkspaceInviteEmail } from "@/lib/invite-email";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const workspaceId = searchParams.get("workspaceId");
  if (!workspaceId) return NextResponse.json({ error: "Missing workspaceId" }, { status: 400 });

  if (!hasSupabaseConfig || isLocalWorkspaceId(workspaceId)) {
    return NextResponse.json({ invitations: [], isLocalDemo: true });
  }

  try {
    const supabase = await createSupabaseServerClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { data, error } = await supabase
      .from("workspace_invitations")
      .select("id, workspace_id, email, role, invited_by, expires_at, accepted_at, created_at, profiles:invited_by(display_name)")
      .eq("workspace_id", workspaceId)
      .order("created_at", { ascending: false });

    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ invitations: data });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Internal server error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "Malformed JSON request" }, { status: 400 });
    }
    const validated = CreateInvitationSchema.parse(body);

    const rawToken = generateRawToken();
    const tokenHash = hashToken(rawToken);
    const expiresAt = new Date(Date.now() + 7 * 86400 * 1000).toISOString();

    if (!hasSupabaseConfig || isLocalWorkspaceId(validated.workspaceId)) {
      const origin = getSiteOrigin(request.url);
      return NextResponse.json({
        invitation: {
          id: `inv-local-${Date.now()}`,
          workspaceId: validated.workspaceId,
          email: validated.email,
          role: validated.role,
          tokenHash,
          invitedBy: "demo-user-1",
          expiresAt,
          createdAt: new Date().toISOString(),
          status: "pending",
        },
        rawToken,
        inviteUrl: `${origin}/invite/accept?token=${rawToken}`,
        emailDelivery: { sent: false, reason: "Local demo mode does not send real emails." },
        isLocalDemo: true,
      });
    }

    const supabase = await createSupabaseServerClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { data: membership } = await supabase
      .from("workspace_members")
      .select("role")
      .eq("workspace_id", validated.workspaceId)
      .eq("user_id", user.id)
      .maybeSingle();

    if (!membership || !["owner", "admin"].includes(membership.role)) {
      return NextResponse.json({ error: "Unauthorized: Only owners and admins can create invitations" }, { status: 403 });
    }

    const { data, error } = await supabase
      .from("workspace_invitations")
      .insert({
        workspace_id: validated.workspaceId,
        email: validated.email,
        role: validated.role,
        token_hash: tokenHash,
        invited_by: user.id,
        expires_at: expiresAt,
      })
      .select()
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 400 });

    const origin = getSiteOrigin(request.url);
    const inviteUrl = `${origin}/invite/accept?token=${rawToken}`;

    const [{ data: workspaceRow }, { data: inviterProfile }] = await Promise.all([
      supabase.from("workspaces").select("name").eq("id", validated.workspaceId).maybeSingle(),
      supabase.from("profiles").select("display_name").eq("id", user.id).maybeSingle(),
    ]);

    const workspaceName = workspaceRow?.name || "CrewVilla";
    const inviterName = inviterProfile?.display_name || user.email || "A teammate";
    const emailDelivery = await sendWorkspaceInviteEmail({
      to: validated.email,
      inviteUrl,
      workspaceName,
      inviterName,
      role: validated.role,
    });

    return NextResponse.json({
      invitation: data,
      rawToken,
      inviteUrl,
      emailDelivery,
    });
  } catch (err: unknown) {
    const message = err instanceof z.ZodError
      ? err.issues[0]?.message || "Invalid invitation payload"
      : err instanceof Error ? err.message : "Failed to create invitation";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function DELETE(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const workspaceId = searchParams.get("workspaceId");
    const invitationId = searchParams.get("invitationId");

    const validated = RevokeInvitationSchema.parse({ workspaceId, invitationId });

    if (!hasSupabaseConfig || isLocalWorkspaceId(validated.workspaceId)) {
      return NextResponse.json({ success: true, isLocalDemo: true });
    }

    const supabase = await createSupabaseServerClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { data: membership } = await supabase
      .from("workspace_members")
      .select("role")
      .eq("workspace_id", validated.workspaceId)
      .eq("user_id", user.id)
      .maybeSingle();

    if (!membership || !["owner", "admin"].includes(membership.role)) {
      return NextResponse.json({ error: "Unauthorized: Only owners and admins can revoke invitations" }, { status: 403 });
    }

    const { data, error } = await supabase
      .from("workspace_invitations")
      .delete()
      .eq("id", validated.invitationId)
      .eq("workspace_id", validated.workspaceId)
      .select("id")
      .maybeSingle();

    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    if (!data) return NextResponse.json({ error: "Invitation not found" }, { status: 404 });
    return NextResponse.json({ success: true });
  } catch (err: unknown) {
    const message = err instanceof z.ZodError
      ? err.issues[0]?.message || "Invalid revoke request"
      : err instanceof Error ? err.message : "Failed to revoke invitation";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
