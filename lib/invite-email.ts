import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { hasIntegrationStorageConfig } from "@/lib/integrations";

export type InviteEmailParams = {
  to: string;
  inviteUrl: string;
  workspaceName: string;
  inviterName: string;
  role: string;
};

export type InviteEmailResult = {
  sent: boolean;
  provider?: "resend" | "supabase";
  reason?: string;
};

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export async function sendWorkspaceInviteEmail({
  to,
  inviteUrl,
  workspaceName,
  inviterName,
  role,
}: InviteEmailParams): Promise<InviteEmailResult> {
  const resendApiKey = process.env.RESEND_API_KEY?.trim();
  if (resendApiKey) {
    const from =
      process.env.INVITE_FROM_EMAIL?.trim() ||
      process.env.RESEND_FROM_EMAIL?.trim() ||
      "CrewVilla <onboarding@resend.dev>";

    const safeWorkspace = escapeHtml(workspaceName);
    const safeInviter = escapeHtml(inviterName);
    const safeRole = escapeHtml(role);
    const safeUrl = escapeHtml(inviteUrl);

    try {
      const response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${resendApiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from,
          to: [to],
          subject: `You're invited to join ${workspaceName} on CrewVilla`,
          text: `${inviterName} invited you to join ${workspaceName} on CrewVilla as a ${role}.\n\nAccept your invitation: ${inviteUrl}\n\nThis invitation expires in 7 days.`,
          html: `
            <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;max-width:560px;margin:0 auto;padding:24px;color:#173f2b;background:#fffdf7;border:1px solid rgba(0,0,0,0.08);border-radius:16px;">
              <p style="font-size:12px;font-weight:700;letter-spacing:0.16em;text-transform:uppercase;color:#4b7a5e;margin:0 0 12px;">CrewVilla Workspace Invite</p>
              <h1 style="font-size:22px;line-height:1.3;margin:0 0 12px;">Join ${safeWorkspace}</h1>
              <p style="font-size:15px;line-height:1.6;color:#39483e;margin:0 0 20px;">
                <strong>${safeInviter}</strong> invited you to collaborate in <strong>${safeWorkspace}</strong> as a <strong>${safeRole}</strong>.
              </p>
              <a href="${safeUrl}" style="display:inline-block;padding:12px 20px;background:#173f2b;color:#c8f560;text-decoration:none;font-weight:700;border-radius:10px;">
                Accept invitation
              </a>
              <p style="font-size:12px;line-height:1.5;color:#68736b;margin:20px 0 0;">
                Or copy this link: <a href="${safeUrl}" style="color:#173f2b;">${safeUrl}</a><br />
                This link was sent specifically to ${escapeHtml(to)} and expires in 7 days.
              </p>
            </div>
          `,
        }),
      });

      if (response.ok) {
        return { sent: true, provider: "resend" };
      }
      const errBody = (await response.json().catch(() => ({}))) as { message?: string };
      return {
        sent: false,
        reason: errBody.message || `Email provider returned HTTP ${response.status}`,
      };
    } catch (error) {
      return {
        sent: false,
        reason: error instanceof Error ? error.message : "Failed to contact email provider",
      };
    }
  }

  if (hasIntegrationStorageConfig()) {
    try {
      const { error } = await createSupabaseAdminClient().auth.admin.inviteUserByEmail(to, {
        redirectTo: inviteUrl,
        data: {
          workspace_name: workspaceName,
          inviter_name: inviterName,
          role,
          invite_url: inviteUrl,
        },
      });
      if (!error) {
        return { sent: true, provider: "supabase" };
      }
      return { sent: false, reason: error.message };
    } catch (error) {
      return {
        sent: false,
        reason: error instanceof Error ? error.message : "Supabase email invite failed",
      };
    }
  }

  return {
    sent: false,
    reason: "Email delivery is not configured on the server (set RESEND_API_KEY and INVITE_FROM_EMAIL).",
  };
}
