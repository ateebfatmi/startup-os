import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/supabase/client", () => ({ hasSupabaseConfig: true }));
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({
    auth: { getUser: async () => ({ data: { user: null } }) },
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

import { GET as acceptInviteGet } from "@/app/api/workspace/invitations/accept/route";
import { DELETE as integrationsDelete, GET as integrationsGet } from "@/app/api/integrations/route";
import { GET as integrationsCallbackGet } from "@/app/api/integrations/[provider]/callback/route";
import { GET as billingStatusGet } from "@/app/api/billing/status/route";
import { POST as billingWebhookPost } from "@/app/api/billing/webhook/route";
import { createProject, createTask, deleteProject, deleteTask, fetchTaskComments, fetchWorkspaceProjects, fetchWorkspaceTasks, createTaskComment } from "@/features/workspace/project-service";
import { describeActivity, fetchWorkspaceActivity } from "@/features/workspace/activity-service";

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
});
