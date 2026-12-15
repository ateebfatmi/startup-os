import { describe, expect, it, vi } from "vitest";

const serverSession = vi.hoisted(() => ({
  user: null as { id: string } | null,
  role: null as string | null,
}));

vi.mock("@/lib/supabase/client", () => ({
  hasSupabaseConfig: true,
  createSupabaseBrowserClient: () => ({
    auth: { getUser: async () => ({ data: { user: null } }) },
  }),
}));
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({
    auth: { getUser: async () => ({ data: { user: serverSession.user } }) },
    from: () => {
      const query = {
        select: () => query,
        eq: () => query,
        maybeSingle: async () => ({ data: serverSession.role ? { role: serverSession.role } : null, error: null }),
      };
      return query;
    },
  }),
}));
vi.mock("@/lib/supabase/admin", () => ({
  createSupabaseAdminClient: () => ({}),
}));
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: () => undefined,
  }),
}));

import { GET as acceptInviteGet, POST as acceptInvitePost } from "@/app/api/workspace/invitations/accept/route";
import { DELETE as integrationsDelete, GET as integrationsGet } from "@/app/api/integrations/route";
import { GET as integrationsCallbackGet } from "@/app/api/integrations/[provider]/callback/route";
import { GET as integrationsConnectGet } from "@/app/api/integrations/[provider]/connect/route";
import { GET as billingStatusGet } from "@/app/api/billing/status/route";
import { POST as billingCheckoutPost } from "@/app/api/billing/checkout/route";
import { POST as billingPortalPost } from "@/app/api/billing/portal/route";
import { POST as billingWebhookPost } from "@/app/api/billing/webhook/route";
import { POST as livekitTokenPost } from "@/app/api/livekit/token/route";
import { POST as invitationsPost } from "@/app/api/workspace/invitations/route";
import { PATCH as membersPatch } from "@/app/api/workspace/members/route";
import { isProviderConfigured } from "@/lib/integrations";
import { createProject, createTask, deleteProject, deleteTask, fetchTaskComments, fetchWorkspaceProjects, fetchWorkspaceTasks, createTaskComment } from "@/features/workspace/project-service";
import { describeActivity, fetchWorkspaceActivity } from "@/features/workspace/activity-service";
import { createLocalWorkspace, isLocalWorkspaceId } from "@/features/workspace/workspace-service";
import { fetchMeetings, fetchObjectives } from "@/features/workspace/operating-system-service";
import { fetchWorkspaceDocuments } from "@/features/workspace/document-service";
import { acceptInvitationByToken, createWorkspaceInvitation, fetchWorkspaceMembers, getInvitationPreview, revokeWorkspaceInvitation } from "@/features/workspace/member-service";

describe("invite accept, integrations, and billing status route contracts", () => {
  it("returns readable validation error for short invite tokens", async () => {
    const res = await acceptInviteGet(new Request("http://localhost/api/workspace/invitations/accept?token=short"));
    expect(res.status).toBe(400);
    const body = (await res.json()) as { error: string };
    expect(body.error).not.toContain("[");
    expect(body.error.length).toBeGreaterThan(5);
  });

  it("allows demo workspace status reads for integrations and billing without failing 401", async () => {
    const intRes = await integrationsGet(new Request("http://localhost/api/integrations?workspaceId=northstar-demo"));
    expect(intRes.status).toBe(200);
    const intBody = (await intRes.json()) as { providers: Array<{ configured: boolean }> };
    expect(intBody.providers.every((p) => p.configured === false)).toBe(true);

    const billRes = await billingStatusGet(new Request("http://localhost/api/billing/status?workspaceId=northstar-demo"));
    expect(billRes.status).toBe(200);
    const billBody = (await billRes.json()) as { billing: { plan: string; status: string } };
    expect(billBody.billing.plan).toBe("free");
    expect(billBody.billing.status).toBe("inactive");
  });

  it("returns 400 cleanly on malformed or invalid DELETE /api/integrations requests", async () => {
    const badJson = await integrationsDelete(new Request("http://localhost/api/integrations", { method: "DELETE", body: "{not-json" }));
    expect(badJson.status).toBe(400);

    const badPayload = await integrationsDelete(
      new Request("http://localhost/api/integrations", {
        method: "DELETE",
        body: JSON.stringify({ workspaceId: "not-a-uuid", provider: "github" }),
      }),
    );
    expect(badPayload.status).toBe(400);
  });

  it("returns 503 for Stripe webhook when secret key is missing and clears state on OAuth denial", async () => {
    const prevWebhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
    const prevStripeKey = process.env.STRIPE_SECRET_KEY;
    process.env.STRIPE_WEBHOOK_SECRET = "whsec_test";
    delete process.env.STRIPE_SECRET_KEY;
    try {
      const webhookRes = await billingWebhookPost(
        new Request("http://localhost/api/billing/webhook", {
          method: "POST",
          headers: { "stripe-signature": "t=1,v1=deadbeef" },
          body: "{}",
        }),
      );
      expect(webhookRes.status).toBe(503);
    } finally {
      if (prevWebhookSecret === undefined) delete process.env.STRIPE_WEBHOOK_SECRET;
      else process.env.STRIPE_WEBHOOK_SECRET = prevWebhookSecret;
      if (prevStripeKey !== undefined) process.env.STRIPE_SECRET_KEY = prevStripeKey;
    }

    const deniedRes = await integrationsCallbackGet(
      new Request("https://crewvilla.vercel.app/api/integrations/github/callback?error=access_denied"),
      { params: Promise.resolve({ provider: "github" }) },
    );
    expect(deniedRes.status).toBe(307);
    expect(deniedRes.headers.get("location")).toContain("integration_error=access_denied");
    expect(deniedRes.headers.get("set-cookie")).toContain("crewvilla_oauth_state_github=");
  });

  it("handles local non-UUID workspaces in project-service even when Supabase is configured", async () => {
    const localWorkspaceId = "ws-local-wave40";
    const project = await createProject({ workspaceId: localWorkspaceId, name: "Wave 40 Launch" });
    const task = await createTask({
      workspaceId: localWorkspaceId,
      projectId: project.id,
      title: "Harden local fallback",
    });
    await createTaskComment({ workspaceId: localWorkspaceId, taskId: task.id, body: "Verified" });

    expect((await fetchWorkspaceProjects(localWorkspaceId)).map((p) => p.id)).toContain(project.id);
    expect((await fetchWorkspaceTasks(localWorkspaceId)).map((t) => t.id)).toContain(task.id);
    expect((await fetchTaskComments(localWorkspaceId, task.id))).toHaveLength(1);

    await deleteProject(localWorkspaceId, project.id);
    const detachedTask = (await fetchWorkspaceTasks(localWorkspaceId)).find((t) => t.id === task.id);
    expect(detachedTask?.projectId).toBeNull();

    await deleteTask(localWorkspaceId, task.id);
    expect(await fetchWorkspaceTasks(localWorkspaceId)).toHaveLength(0);
    expect(await fetchTaskComments(localWorkspaceId, task.id)).toHaveLength(0);
  });

  it("handles local activity queries cleanly and formats workspace resource verbs", async () => {
    expect(await fetchWorkspaceActivity("ws-local-wave45")).toEqual([]);
    expect(
      describeActivity({
        id: "1",
        workspaceId: "ws-local-wave45",
        actorId: "u1",
        actorName: "Ateeb",
        verb: "insert",
        objectType: "office_objects",
        objectId: "o1",
        name: "Planter",
        createdAt: new Date().toISOString(),
      }),
    ).toBe("created office object “Planter”");
    expect(
      describeActivity({
        id: "2",
        workspaceId: "ws-local-wave45",
        actorId: "u1",
        actorName: "Ateeb",
        verb: "update",
        objectType: "whiteboard_documents",
        objectId: "w1",
        name: null,
        createdAt: new Date().toISOString(),
      }),
    ).toBe("updated whiteboard");
  });

  it("guards local workspace creation when Supabase is configured and handles non-UUID invites cleanly", async () => {
    await expect(createLocalWorkspace("Wave 49 Studio")).rejects.toThrow("Local workspaces are only available in demo mode");

    const localWsId = "ws-local-wave49";
    const invite = await createWorkspaceInvitation({
      workspaceId: localWsId,
      email: "teammate@wave49.dev",
      role: "admin",
    });
    const preview = await getInvitationPreview(invite.rawToken);
    expect(preview.workspaceId).toBe(localWsId);
    expect(preview.role).toBe("admin");

    const accepted = await acceptInvitationByToken(invite.rawToken);
    expect(accepted.workspaceId).toBe(localWsId);
    const members = await fetchWorkspaceMembers(localWsId);
    expect(members.some((m) => m.email === "teammate@wave49.dev" && m.role === "admin")).toBe(true);

    await revokeWorkspaceInvitation({ workspaceId: localWsId, invitationId: invite.invitation.id });
  });

  it("returns 400 on malformed JSON and 503 when Stripe billing is unconfigured for checkout/portal", async () => {
    const badCheckout = await billingCheckoutPost(
      new Request("http://localhost/api/billing/checkout", { method: "POST", body: "{not-json" }),
    );
    expect(badCheckout.status).toBe(400);

    const badPortal = await billingPortalPost(
      new Request("http://localhost/api/billing/portal", { method: "POST", body: "{not-json" }),
    );
    expect(badPortal.status).toBe(400);

    const validUuid = "11111111-1111-4111-8111-111111111111";
    const invalidCheckout = await billingCheckoutPost(
      new Request("http://localhost/api/billing/checkout", {
        method: "POST",
        body: JSON.stringify({ workspaceId: "not-a-uuid", plan: "pro", seats: 3 }),
      }),
    );
    expect(invalidCheckout.status).toBe(400);

    const prevStripeKey = process.env.STRIPE_SECRET_KEY;
    delete process.env.STRIPE_SECRET_KEY;
    try {
      const checkoutUnconfigured = await billingCheckoutPost(
        new Request("http://localhost/api/billing/checkout", {
          method: "POST",
          body: JSON.stringify({ workspaceId: validUuid, plan: "pro", seats: 3 }),
        }),
      );
      expect(checkoutUnconfigured.status).toBe(503);

      const portalNoKey = await billingPortalPost(
        new Request("http://localhost/api/billing/portal", {
          method: "POST",
          body: JSON.stringify({ workspaceId: validUuid }),
        }),
      );
      expect(portalNoKey.status).toBe(503);
    } finally {
      if (prevStripeKey !== undefined) process.env.STRIPE_SECRET_KEY = prevStripeKey;
    }
  });

  it("handles local-prefixed workspaces safely across OS, docs, and activity when Supabase is configured", async () => {
    const localId = "local-wave53";
    expect(isLocalWorkspaceId(localId)).toBe(true);
    expect(isLocalWorkspaceId("ws-local-wave53")).toBe(true);
    expect(isLocalWorkspaceId("11111111-1111-4111-8111-111111111111")).toBe(false);
    expect(await fetchWorkspaceActivity(localId)).toEqual([]);
    expect((await fetchMeetings(localId)).length).toBeGreaterThan(0);
    expect((await fetchObjectives(localId)).length).toBeGreaterThan(0);
    expect(await fetchWorkspaceDocuments(localId)).toEqual([]);

    const missingConnectWs = await integrationsConnectGet(
      new Request("https://crewvilla.vercel.app/api/integrations/github/connect?workspaceId=northstar-demo"),
      { params: Promise.resolve({ provider: "github" }) },
    );
    expect(missingConnectWs.status).toBe(400);

    const localIntegrations = await integrationsGet(new Request("http://localhost/api/integrations?workspaceId=ws-local-wave65"));
    expect(localIntegrations.status).toBe(200);
    const localBilling = await billingStatusGet(new Request("http://localhost/api/billing/status?workspaceId=ws-local-wave65"));
    expect(localBilling.status).toBe(200);

    const malformedInvite = await invitationsPost(
      new Request("http://localhost/api/workspace/invitations", { method: "POST", body: "{not-json" }),
    );
    expect(malformedInvite.status).toBe(400);

    const malformedAccept = await acceptInvitePost(
      new Request("http://localhost/api/workspace/invitations/accept", { method: "POST", body: "{not-json" }),
    );
    expect(malformedAccept.status).toBe(400);

    const malformedMemberPatch = await membersPatch(
      new Request("http://localhost/api/workspace/members", { method: "PATCH", body: "{not-json" }),
    );
    expect(malformedMemberPatch.status).toBe(400);

    const localMemberPatch = await membersPatch(
      new Request("http://localhost/api/workspace/members", {
        method: "PATCH",
        body: JSON.stringify({ workspaceId: "ws-local-wave65", userId: "u1", role: "admin" }),
      }),
    );
    expect(localMemberPatch.status).toBe(200);

    const prevLkKey = process.env.LIVEKIT_API_KEY;
    const prevLkSecret = process.env.LIVEKIT_API_SECRET;
    const prevLkUrl = process.env.NEXT_PUBLIC_LIVEKIT_URL;
    process.env.LIVEKIT_API_KEY = "test_key";
    process.env.LIVEKIT_API_SECRET = "test_secret_123456789012345678901234";
    process.env.NEXT_PUBLIC_LIVEKIT_URL = "wss://test.livekit.cloud";
    try {
      const unauthLivekit = await livekitTokenPost(
        new Request("http://localhost/api/livekit/token", {
          method: "POST",
          body: JSON.stringify({ roomName: "boardroom", identity: "user_1" }),
        }),
      );
      expect(unauthLivekit.status).toBe(401);
    } finally {
      if (prevLkKey === undefined) delete process.env.LIVEKIT_API_KEY;
      else process.env.LIVEKIT_API_KEY = prevLkKey;
      if (prevLkSecret === undefined) delete process.env.LIVEKIT_API_SECRET;
      else process.env.LIVEKIT_API_SECRET = prevLkSecret;
      if (prevLkUrl === undefined) delete process.env.NEXT_PUBLIC_LIVEKIT_URL;
      else process.env.NEXT_PUBLIC_LIVEKIT_URL = prevLkUrl;
    }
  });

  it("returns unconfigured integration cards gracefully when service role key is missing", async () => {
    const validWs = "11111111-1111-4111-8111-111111111111";
    const invalidWsRes = await integrationsGet(new Request("http://localhost/api/integrations?workspaceId=not-a-uuid"));
    expect(invalidWsRes.status).toBe(400);

    const prevServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    const prevGhId = process.env.GITHUB_OAUTH_CLIENT_ID;
    const prevGhSecret = process.env.GITHUB_OAUTH_CLIENT_SECRET;
    const prevEncKey = process.env.INTEGRATION_ENCRYPTION_KEY;
    const prevStateSecret = process.env.INTEGRATION_STATE_SECRET;
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    process.env.GITHUB_OAUTH_CLIENT_ID = "gh-client";
    process.env.GITHUB_OAUTH_CLIENT_SECRET = "gh-secret";
    process.env.INTEGRATION_ENCRYPTION_KEY = Buffer.alloc(32, 7).toString("base64");
    process.env.INTEGRATION_STATE_SECRET = "state-secret";

    try {
      expect(isProviderConfigured("github")).toBe(false);

      serverSession.user = { id: "user-member" };
      serverSession.role = "member";
      const memberRes = await integrationsGet(new Request(`http://localhost/api/integrations?workspaceId=${validWs}`));
      expect(memberRes.status).toBe(403);

      serverSession.user = { id: "user-owner" };
      serverSession.role = "owner";
      const ownerRes = await integrationsGet(new Request(`http://localhost/api/integrations?workspaceId=${validWs}`));
      expect(ownerRes.status).toBe(200);
      const ownerBody = (await ownerRes.json()) as { providers: Array<{ configured: boolean; connection: unknown }>; storageConfigured: boolean };
      expect(ownerBody.storageConfigured).toBe(false);
      expect(ownerBody.providers).toHaveLength(3);
      expect(ownerBody.providers.every((p) => !p.configured && p.connection === null)).toBe(true);

      const deleteNoStorage = await integrationsDelete(
        new Request("http://localhost/api/integrations", {
          method: "DELETE",
          body: JSON.stringify({ workspaceId: validWs, provider: "github" }),
        }),
      );
      expect(deleteNoStorage.status).toBe(503);
    } finally {
      serverSession.user = null;
      serverSession.role = null;
      if (prevServiceKey === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY;
      else process.env.SUPABASE_SERVICE_ROLE_KEY = prevServiceKey;
      if (prevGhId === undefined) delete process.env.GITHUB_OAUTH_CLIENT_ID;
      else process.env.GITHUB_OAUTH_CLIENT_ID = prevGhId;
      if (prevGhSecret === undefined) delete process.env.GITHUB_OAUTH_CLIENT_SECRET;
      else process.env.GITHUB_OAUTH_CLIENT_SECRET = prevGhSecret;
      if (prevEncKey === undefined) delete process.env.INTEGRATION_ENCRYPTION_KEY;
      else process.env.INTEGRATION_ENCRYPTION_KEY = prevEncKey;
      if (prevStateSecret === undefined) delete process.env.INTEGRATION_STATE_SECRET;
      else process.env.INTEGRATION_STATE_SECRET = prevStateSecret;
    }
  });
});
