import { afterEach, describe, expect, it, vi } from "vitest";
import { sendWorkspaceInviteEmail } from "./invite-email";

describe("sendWorkspaceInviteEmail", () => {
  const prevResendKey = process.env.RESEND_API_KEY;
  const prevFrom = process.env.INVITE_FROM_EMAIL;
  const prevSupabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const prevServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  afterEach(() => {
    vi.unstubAllGlobals();
    if (prevResendKey === undefined) delete process.env.RESEND_API_KEY;
    else process.env.RESEND_API_KEY = prevResendKey;
    if (prevFrom === undefined) delete process.env.INVITE_FROM_EMAIL;
    else process.env.INVITE_FROM_EMAIL = prevFrom;
    if (prevSupabaseUrl === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    else process.env.NEXT_PUBLIC_SUPABASE_URL = prevSupabaseUrl;
    if (prevServiceKey === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    else process.env.SUPABASE_SERVICE_ROLE_KEY = prevServiceKey;
  });

  it("sends the invitation email directly to the specific invitee via Resend", async () => {
    process.env.RESEND_API_KEY = "re_test_123";
    process.env.INVITE_FROM_EMAIL = "CrewVilla <invites@crewvilla.app>";

    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ id: "email_1" }),
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await sendWorkspaceInviteEmail({
      to: "alex@acme.dev",
      inviteUrl: "https://crewvilla.vercel.app/invite/accept?token=tok_123",
      workspaceName: "Acme <Labs>",
      inviterName: "Ateeb",
      role: "member",
    });

    expect(result).toEqual({ sent: true, provider: "resend" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://api.resend.com/emails");
    const payload = JSON.parse(String(init.body)) as {
      from: string;
      to: string[];
      subject: string;
      html: string;
      text: string;
    };
    expect(payload.from).toBe("CrewVilla <invites@crewvilla.app>");
    expect(payload.to).toEqual(["alex@acme.dev"]);
    expect(payload.subject).toContain("Acme <Labs>");
    expect(payload.html).toContain("Acme &lt;Labs&gt;");
    expect(payload.text).toContain("https://crewvilla.vercel.app/invite/accept?token=tok_123");
  });

  it("returns sent: false cleanly when no server email provider is configured", async () => {
    delete process.env.RESEND_API_KEY;
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;

    const result = await sendWorkspaceInviteEmail({
      to: "alex@acme.dev",
      inviteUrl: "https://crewvilla.vercel.app/invite/accept?token=tok_123",
      workspaceName: "CrewVilla Labs",
      inviterName: "Ateeb",
      role: "member",
    });

    expect(result.sent).toBe(false);
    expect(result.reason).toContain("RESEND_API_KEY");
  });
});
