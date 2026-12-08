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

import { GET as acceptInviteGet } from "@/app/api/workspace/invitations/accept/route";
import { DELETE as integrationsDelete, GET as integrationsGet } from "@/app/api/integrations/route";
import { GET as billingStatusGet } from "@/app/api/billing/status/route";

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
});
