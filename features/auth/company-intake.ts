export const TEAM_SIZE_PRESETS = [
  { label: "1–5", value: 5, hint: "Boutique studio" },
  { label: "6–15", value: 12, hint: "Startup HQ" },
  { label: "16–30", value: 24, hint: "Growing floor" },
  { label: "31–50", value: 40, hint: "Multi-team office" },
  { label: "50+", value: 60, hint: "Enterprise HQ" },
] as const;

export const WORKSPACE_TYPES = ["Startup", "Agency", "Remote team", "Community"] as const;
export type WorkspaceType = (typeof WORKSPACE_TYPES)[number];

export type OfficeTemplateId = "product-studio" | "remote-hq" | "client-lab";

export type CompanyIntakeDraft = {
  displayName: string;
  companyName: string;
  teamSize: number;
  workspaceType: WorkspaceType;
  template: OfficeTemplateId;
  inviteEmails: string[];
};

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function recommendedTemplateForSize(count: number): OfficeTemplateId {
  if (count <= 5) return "product-studio";
  if (count <= 25) return "remote-hq";
  return "client-lab";
}

export function normalizeTeamSize(count: number): number {
  return Math.max(1, Math.min(5000, Math.round(count) || 1));
}

export function parseInviteEmails(raw: string, existing: string[] = []): { valid: string[]; invalid: string[] } {
  const seen = new Set(existing.map((item) => item.toLowerCase()));
  const valid: string[] = [];
  const invalid: string[] = [];

  for (const token of raw.split(/[\s,;]+/)) {
    const candidate = token.trim().toLowerCase();
    if (!candidate) continue;
    if (!EMAIL_PATTERN.test(candidate)) {
      invalid.push(token.trim());
      continue;
    }
    if (!seen.has(candidate) && existing.length + valid.length < 25) {
      seen.add(candidate);
      valid.push(candidate);
    }
  }

  return { valid, invalid };
}

function safeStorageGet(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeStorageSet(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    /* Ignore storage quota/private mode errors */
  }
}

export function readCompanyIntakeDraft(): Partial<CompanyIntakeDraft> {
  if (typeof window === "undefined") return {};
  const displayName = safeStorageGet("crewvilla-display-name") || undefined;
  const companyName = safeStorageGet("crewvilla-workspace-name") || undefined;
  const rawSize = Number(safeStorageGet("crewvilla-team-size"));
  const teamSize = Number.isFinite(rawSize) && rawSize >= 1 ? normalizeTeamSize(rawSize) : undefined;
  const rawType = safeStorageGet("crewvilla-workspace-type") as WorkspaceType | null;
  const workspaceType = rawType && WORKSPACE_TYPES.includes(rawType) ? rawType : undefined;
  const rawTemplate = safeStorageGet("crewvilla-office-template") as OfficeTemplateId | null;
  const template =
    rawTemplate && ["product-studio", "remote-hq", "client-lab"].includes(rawTemplate)
      ? rawTemplate
      : undefined;

  let inviteEmails: string[] | undefined;
  try {
    const parsed = JSON.parse(safeStorageGet("crewvilla-invite-emails") || "[]");
    if (Array.isArray(parsed)) {
      inviteEmails = parsed.filter((item): item is string => typeof item === "string" && EMAIL_PATTERN.test(item)).slice(0, 25);
    }
  } catch {
    inviteEmails = undefined;
  }

  return { displayName, companyName, teamSize, workspaceType, template, inviteEmails };
}

export function saveCompanyIntakeDraft(draft: CompanyIntakeDraft): void {
  if (typeof window === "undefined") return;
  if (draft.displayName.trim()) {
    safeStorageSet("crewvilla-display-name", draft.displayName.trim());
  }
  if (draft.companyName.trim()) {
    safeStorageSet("crewvilla-workspace-name", draft.companyName.trim());
  }
  safeStorageSet("crewvilla-team-size", String(normalizeTeamSize(draft.teamSize)));
  safeStorageSet("crewvilla-workspace-type", draft.workspaceType);
  safeStorageSet("crewvilla-office-template", draft.template);
  safeStorageSet("crewvilla-invite-emails", JSON.stringify(draft.inviteEmails.slice(0, 25)));
}

export function clearInviteEmailsDraft(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem("crewvilla-invite-emails");
  } catch {
    /* Ignore storage errors */
  }
}
