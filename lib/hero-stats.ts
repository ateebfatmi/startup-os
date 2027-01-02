import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export interface PublicHeroStats {
  workspaceCount: number;
  memberCount: number;
  trustedText: string;
}

export async function getDynamicHeroStats(): Promise<PublicHeroStats> {
  try {
    const supabase = createSupabaseAdminClient();
    const [{ count: workspaceCount }, { count: memberCount }] = await Promise.all([
      supabase.from("workspaces").select("id", { count: "exact", head: true }),
      supabase.from("memberships").select("id", { count: "exact", head: true }),
    ]);

    const ws = workspaceCount ?? 0;
    const members = memberCount ?? 0;

    if (ws > 0 || members > 0) {
      return {
        workspaceCount: ws,
        memberCount: members,
        trustedText: `Active across ${ws} ${ws === 1 ? "HQ" : "HQs"}\nand ${members} team ${members === 1 ? "seat" : "seats"}.`,
      };
    }
  } catch {
    // Fall back cleanly when Supabase service credentials are not configured in local dev
  }

  return {
    workspaceCount: 0,
    memberCount: 0,
    trustedText: "Built for distributed\nstartup teams.",
  };
}
