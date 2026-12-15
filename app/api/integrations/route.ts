import { NextResponse } from "next/server";
import { z } from "zod";
import { hasSupabaseConfig } from "@/lib/supabase/client";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { hasIntegrationStorageConfig, integrationProviders, isProviderConfigured } from "@/lib/integrations";
import { isLocalWorkspaceId, isUuid } from "@/features/workspace/workspace-service";

const emptyProvidersPayload = (storageConfigured: boolean) => ({
  providers: integrationProviders.map((provider) => ({ provider, configured: false, connection: null })),
  storageConfigured,
});

export async function GET(request: Request) {
  const workspaceId = new URL(request.url).searchParams.get("workspaceId");
  if (!workspaceId) return NextResponse.json({ error: "Missing workspaceId" }, { status: 400 });
  if (!hasSupabaseConfig || isLocalWorkspaceId(workspaceId)) {
    return NextResponse.json(emptyProvidersPayload(false));
  }
  if (!isUuid(workspaceId)) {
    return NextResponse.json({ error: "Valid workspaceId is required" }, { status: 400 });
  }
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { data: membership } = await supabase
    .from("workspace_members")
    .select("role")
    .eq("workspace_id", workspaceId)
    .eq("user_id", user.id)
    .maybeSingle();
  if (!membership || !["owner", "admin"].includes(membership.role)) {
    return NextResponse.json({ error: "Owner or admin access required" }, { status: 403 });
  }
  if (!hasIntegrationStorageConfig()) {
    return NextResponse.json(emptyProvidersPayload(false), { headers: { "Cache-Control": "private, no-store" } });
  }
  try {
    const { data, error } = await createSupabaseAdminClient()
      .from("integration_connections")
      .select("provider, external_account_id, external_account_name, scopes, expires_at, updated_at")
      .eq("workspace_id", workspaceId);
    if (error) {
      console.error("Failed to load integration connections", { code: error.code, message: error.message });
      return NextResponse.json({ error: "Could not load integrations" }, { status: 400 });
    }
    return NextResponse.json(
      {
        providers: integrationProviders.map((provider) => ({
          provider,
          configured: isProviderConfigured(provider),
          connection: data?.find((item) => item.provider === provider) || null,
        })),
        storageConfigured: true,
      },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (err) {
    console.error("Failed to initialize integration storage client", err);
    return NextResponse.json({ error: "Integration service is temporarily unavailable" }, { status: 503 });
  }
}

export async function DELETE(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Malformed JSON request" }, { status: 400 });
  }
  const parsed = z.object({ workspaceId: z.string().uuid(), provider: z.enum(["google_calendar", "slack", "github", "linear", "spotify"]) }).safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Invalid request parameters" }, { status: 400 });
  const input = parsed.data;
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { data: membership } = await supabase
    .from("workspace_members")
    .select("role")
    .eq("workspace_id", input.workspaceId)
    .eq("user_id", user.id)
    .maybeSingle();
  if (!membership || !["owner", "admin"].includes(membership.role)) {
    return NextResponse.json({ error: "Owner or admin access required" }, { status: 403 });
  }
  if (!hasIntegrationStorageConfig()) {
    return NextResponse.json({ error: "Integration storage is not configured on the server" }, { status: 503 });
  }
  const { error } = await createSupabaseAdminClient()
    .from("integration_connections")
    .delete()
    .eq("workspace_id", input.workspaceId)
    .eq("provider", input.provider);
  if (error) return NextResponse.json({ error: "Could not disconnect integration" }, { status: 400 });
  return NextResponse.json({ success: true });
}
