"use client";

import { useUser } from "@clerk/nextjs";
import { createLocalWorkspace } from "@/features/workspace/workspace-service";
import { useOfficeStore } from "@/features/virtual-office/store";

import { Building2, Check, Command, Loader2, Plus, UserPlus, UserRound, Users, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { buildWorkspaceSlug } from "@/features/auth/auth-utils";
import {
  TEAM_SIZE_PRESETS,
  type OfficeTemplateId,
  type WorkspaceType,
  clearInviteEmailsDraft,
  normalizeTeamSize,
  parseInviteEmails,
  readCompanyIntakeDraft,
  recommendedTemplateForSize,
} from "@/features/auth/company-intake";
import { DEFAULT_OFFICE_DESIGN, type OfficeTheme } from "@/features/virtual-office/office-design";
import { saveOfficeDesign } from "@/features/workspace/office-design-service";
import { createSupabaseBrowserClient, hasSupabaseConfig } from "@/lib/supabase/client";

const templateThemeMap: Record<OfficeTemplateId, OfficeTheme> = {
  "product-studio": "atelier",
  "remote-hq": "biophilic",
  "client-lab": "midnight",
};

const templates = [
  { id: "product-studio", title: "Product studio", note: "Open tables, two focus pods, one meeting room" },
  { id: "remote-hq", title: "Remote HQ", note: "A balanced home for meetings and focused work" },
  { id: "client-lab", title: "Client lab", note: "Project zones with a larger presentation room" },
] as const;

const avatarColors = ["#ff8a4c", "#58a77b", "#6c86d9", "#d06fa9", "#7863c6"] as const;

function safeStorageSet(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    /* Ignore storage quota/private mode errors */
  }
}

export default function OnboardingPage() {
  const router = useRouter();
  const { user: clerkUser } = useUser();
  const [displayName, setDisplayName] = useState("");
  const [committedDisplayName, setCommittedDisplayName] = useState("");
  const [name, setName] = useState("");
  const [committedName, setCommittedName] = useState("");
  const [employeeCount, setEmployeeCount] = useState<number>(8);
  const [workspaceType, setWorkspaceType] = useState<WorkspaceType>("Startup");
  const [template, setTemplate] = useState<OfficeTemplateId>("remote-hq");
  const [avatarColor, setAvatarColor] = useState<(typeof avatarColors)[number]>("#ff8a4c");
  const [inviteInput, setInviteInput] = useState("");
  const [inviteEmails, setInviteEmails] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const draft = readCompanyIntakeDraft();
    if (draft.displayName) {
      setDisplayName(draft.displayName);
      setCommittedDisplayName(draft.displayName);
    }
    if (draft.companyName) {
      setName(draft.companyName);
      setCommittedName(draft.companyName);
    }
    if (draft.teamSize) setEmployeeCount(draft.teamSize);
    if (draft.workspaceType) setWorkspaceType(draft.workspaceType);
    if (draft.template) setTemplate(draft.template);
    if (draft.inviteEmails) setInviteEmails(draft.inviteEmails);
    const clerkName = clerkUser?.fullName || clerkUser?.primaryEmailAddress?.emailAddress?.split("@")[0];
    if (clerkName) {
      setDisplayName((current) => current || clerkName);
      setCommittedDisplayName((current) => current || clerkName);
    }

    if (!hasSupabaseConfig) return;
    void createSupabaseBrowserClient()
      .auth.getUser()
      .then(({ data }) => {
        if (!active) return;
        const fallback = data.user?.user_metadata.display_name as string | undefined;
        if (fallback) {
          setDisplayName((current) => current || fallback);
          setCommittedDisplayName((current) => current || fallback);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [clerkUser]);

  const handleTeamSizeChange = (count: number) => {
    const normalized = normalizeTeamSize(count);
    setEmployeeCount(normalized);
    setTemplate(recommendedTemplateForSize(normalized));
  };

  const addInviteEmails = (raw: string): string[] => {
    if (!raw.trim()) return inviteEmails;
    const { valid, invalid } = parseInviteEmails(raw, inviteEmails);
    if (invalid.length > 0) {
      setMessage(`Invalid teammate email: ${invalid[0]}`);
      return inviteEmails;
    }
    const next = [...inviteEmails, ...valid];
    setInviteEmails(next);
    setInviteInput("");
    setMessage(null);
    return next;
  };

  const createWorkspace = async () => {
    const profileName = displayName.trim();
    const workspaceName = name.trim();
    if (!profileName) {
      setMessage("Enter the name your teammates should see.");
      return;
    }
    if (!workspaceName) {
      setMessage("Enter your organization name before continuing.");
      return;
    }
    if (!Number.isFinite(employeeCount) || employeeCount < 1) {
      setMessage("Enter the number of people in your office.");
      return;
    }
    setSubmitting(true);
    setMessage(null);

    try {
      const persistLocalMetadata = (workspaceId: string) => {
        safeStorageSet("crewvilla-workspace-id", workspaceId);
        safeStorageSet("crewvilla-display-name", profileName);
        safeStorageSet("crewvilla-workspace-name", workspaceName);
        safeStorageSet("crewvilla-team-size", String(employeeCount));
        safeStorageSet("crewvilla-workspace-type", workspaceType);
        safeStorageSet("crewvilla-office-template", template);
        safeStorageSet("crewvilla-avatar-color", avatarColor);
        safeStorageSet("crewvilla-onboarding-complete", "true");
        useOfficeStore.getState().setAvatarOutfit({ jacketColor: avatarColor });
      };

      if (!hasSupabaseConfig) {
        const workspace = await createLocalWorkspace(workspaceName, { teamSize: employeeCount });
        await saveOfficeDesign(workspace.id, {
          ...DEFAULT_OFFICE_DESIGN,
          theme: templateThemeMap[template],
          accentColor: avatarColor,
        }).catch(() => {});
        persistLocalMetadata(workspace.id);
        router.push("/office");
        return;
      }

      const supabase = createSupabaseBrowserClient();
      let {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user && clerkUser) {
        const bridgeRes = await fetch("/api/auth/supabase-bridge", { method: "POST" });
        if (bridgeRes.ok) {
          const refreshed = await supabase.auth.getUser();
          user = refreshed.data.user;
        }
      }

      if (!user) {
        if (!clerkUser) {
          setMessage("Your session expired. Sign in again to continue.");
          return;
        }
        const workspace = await createLocalWorkspace(workspaceName, {
          teamSize: employeeCount,
          allowClientFallback: true,
        });
        persistLocalMetadata(workspace.id);
        router.push("/office");
        router.refresh();
        return;
      }

      const { error: profileError } = await supabase
        .from("profiles")
        .upsert(
          {
            id: user.id,
            display_name: profileName,
            avatar_config: { model: "crewvilla-avatar-v1", color: avatarColor },
          },
          { onConflict: "id" },
        );
      if (profileError) {
        setMessage(profileError.message);
        return;
      }

      const slug = buildWorkspaceSlug(workspaceName, user.id);
      const { data: workspaceId, error } = await supabase.rpc("create_workspace", {
        workspace_name: workspaceName,
        workspace_slug: slug,
        template_key: template,
        workspace_type: workspaceType,
      });
      if (error || !workspaceId) {
        setMessage(error?.message ?? "The workspace could not be created.");
        return;
      }

      const finalInviteEmails = inviteInput.trim() ? addInviteEmails(inviteInput) : inviteEmails;
      if (finalInviteEmails.length > 0) {
        await Promise.allSettled(
          finalInviteEmails.map((email) =>
            fetch("/api/workspace/invitations", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                workspaceId: String(workspaceId),
                email,
                role: "member",
              }),
            }),
          ),
        );
      }
      clearInviteEmailsDraft();

      await saveOfficeDesign(String(workspaceId), {
        ...DEFAULT_OFFICE_DESIGN,
        theme: templateThemeMap[template],
        accentColor: avatarColor,
      }).catch(() => {});

      persistLocalMetadata(String(workspaceId));
      router.push("/office");
      router.refresh();
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : "The workspace could not be created.");
    } finally {
      setSubmitting(false);
    }
  };

  const recommendedTemplate = recommendedTemplateForSize(employeeCount);
  const selectedTemplate = templates.find((item) => item.id === template) || templates[1];
  const sizedDesks = Math.max(4, Math.min(24, employeeCount));

  return (
    <main className="ambient-auth min-h-screen bg-[#f4f1e8] p-5 md:p-10">
      <div className="mx-auto max-w-5xl">
        <div className="flex items-center gap-2.5 font-extrabold tracking-tight">
          <div className="grid h-9 w-9 place-items-center rounded-xl bg-[#173f2b] text-[#c8f560]">
            <Command size={19} />
          </div>
          CrewVilla
        </div>
        <div className="mt-10 grid gap-8 lg:grid-cols-[.68fr_1.32fr]">
          <aside>
            <span className="eyebrow">Founder &amp; Organization Setup</span>
            <h1 className="mt-3 break-words text-4xl font-extrabold tracking-[-.05em]">
              {committedName.trim() ? `Build ${committedName.trim()} HQ.` : "Give your team a place to meet."}
            </h1>
            <p className="mt-4 leading-7 text-[#68736b]">
              Sizing your {selectedTemplate.title} layout for {employeeCount}{" "}
              {employeeCount === 1 ? "person" : "people"} ({sizedDesks} workstations + shared meeting rooms).
            </p>
            <div className="mt-6 rounded-2xl border border-black/10 bg-[#fffdf7] p-4 shadow-sm">
              <div className="flex items-center gap-3">
                <span
                  className="grid h-10 w-10 shrink-0 place-items-center rounded-xl text-sm font-bold text-white shadow-sm"
                  style={{ background: avatarColor }}
                >
                  {(committedDisplayName.trim() || committedName.trim() || "CV").slice(0, 2).toUpperCase()}
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-[#17211b]">{committedName.trim() || "Your Organization"}</p>
                  <p className="truncate text-xs text-[#68736b]">
                    {committedDisplayName.trim() || "Founder"} · {workspaceType}
                  </p>
                </div>
              </div>
              <div className="mt-4 space-y-2.5 text-xs text-[#4a5b51]">
                <CheckLine>
                  <span>
                    <strong>{selectedTemplate.title}</strong> ({sizedDesks} desks sized for {employeeCount})
                  </span>
                </CheckLine>
                <CheckLine>
                  <span>
                    {inviteEmails.length > 0
                      ? `${inviteEmails.length} teammate invite${inviteEmails.length > 1 ? "s" : ""} ready to send`
                      : "Add teammates anytime from Team settings"}
                  </span>
                </CheckLine>
                <CheckLine>Keyboard-ready 3D &amp; 2D office with spatial audio</CheckLine>
              </div>
            </div>
          </aside>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void createWorkspace();
            }}
            className="surface-card rounded-[28px] p-5 shadow-panel md:p-7"
          >
            <div className="grid gap-5 sm:grid-cols-2">
              <Field label="Your display name" icon={<UserRound size={18} />}>
                <input
                  value={displayName}
                  onChange={(event) => setDisplayName(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      event.preventDefault();
                      setCommittedDisplayName(displayName.trim());
                    }
                  }}
                  autoComplete="name"
                  className="h-12 w-full bg-transparent pl-11 pr-11 outline-none"
                  placeholder="Ateeb Fatmi"
                />
                {displayName.trim() && displayName.trim() !== committedDisplayName && (
                  <button
                    type="button"
                    aria-label="Apply display name"
                    onClick={() => setCommittedDisplayName(displayName.trim())}
                    className="mr-2 grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-[#173f2b] text-[#c8f560] transition hover:bg-[#205339]"
                  >
                    <Check size={15} strokeWidth={2.6} />
                  </button>
                )}
              </Field>
              <Field label="Organization name" icon={<Building2 size={18} />}>
                <input
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      event.preventDefault();
                      setCommittedName(name.trim());
                    }
                  }}
                  autoComplete="organization"
                  className="h-12 w-full bg-transparent pl-11 pr-11 outline-none"
                  placeholder="e.g. Acme Studio"
                />
                {name.trim() && name.trim() !== committedName && (
                  <button
                    type="button"
                    aria-label="Apply organization name"
                    onClick={() => setCommittedName(name.trim())}
                    className="mr-2 grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-[#173f2b] text-[#c8f560] transition hover:bg-[#205339]"
                  >
                    <Check size={15} strokeWidth={2.6} />
                  </button>
                )}
              </Field>
            </div>

            <fieldset className="mt-7">
              <legend className="text-sm font-bold">Number of people in your office</legend>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                {TEAM_SIZE_PRESETS.map((preset) => {
                  const active =
                    (preset.label === "1–5" && employeeCount <= 5) ||
                    (preset.label === "6–15" && employeeCount >= 6 && employeeCount <= 15) ||
                    (preset.label === "16–30" && employeeCount >= 16 && employeeCount <= 30) ||
                    (preset.label === "31–50" && employeeCount >= 31 && employeeCount <= 50) ||
                    (preset.label === "50+" && employeeCount > 50);
                  return (
                    <button
                      type="button"
                      key={preset.label}
                      aria-pressed={active}
                      onClick={() => handleTeamSizeChange(preset.value)}
                      className={`rounded-full border px-4 py-2 text-sm font-semibold transition ${
                        active
                          ? "border-[#315e45] bg-[#173f2b] text-white"
                          : "border-black/10 bg-white text-[#68736b] hover:border-black/25"
                      }`}
                    >
                      {preset.label} people
                    </button>
                  );
                })}
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-3">
                <label className="flex items-center gap-2 rounded-xl border border-black/10 bg-white px-3.5 py-2 text-sm focus-within:border-[#4b7a5e]">
                  <Users size={16} className="text-[#68736b]" />
                  <span className="font-semibold text-[#536058]">Exact count:</span>
                  <input
                    type="number"
                    min={1}
                    max={5000}
                    aria-label="Number of employees"
                    value={employeeCount}
                    onChange={(event) => handleTeamSizeChange(Number(event.target.value))}
                    className="w-20 bg-transparent font-bold text-[#17211b] outline-none"
                  />
                </label>
                <span className="rounded-full bg-[#eef6e6] px-3 py-1.5 text-xs font-semibold text-[#173f2b]">
                  Recommended:{" "}
                  {employeeCount <= 5
                    ? "Product studio (up to 6 desks)"
                    : employeeCount <= 25
                      ? "Remote HQ (8–25 desks + conference room)"
                      : "Client lab (multi-zone floor for 25+ people)"}
                </span>
              </div>
            </fieldset>

            <fieldset className="mt-7">
              <legend className="flex items-center gap-2 text-sm font-bold">
                <UserPlus size={16} className="text-[#4b7a5e]" /> Invite team members (optional)
              </legend>
              <div className="mt-3 flex gap-2">
                <input
                  type="text"
                  value={inviteInput}
                  onChange={(event) => setInviteInput(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === ",") {
                      event.preventDefault();
                      addInviteEmails(inviteInput);
                    }
                  }}
                  placeholder="teammate@company.com"
                  aria-label="Teammate email"
                  className="h-11 flex-1 rounded-xl border border-black/10 bg-white px-4 text-sm outline-none focus:border-[#4b7a5e]"
                />
                <button
                  type="button"
                  onClick={() => addInviteEmails(inviteInput)}
                  className="inline-flex h-11 items-center gap-1.5 rounded-xl border border-black/10 bg-white px-4 text-sm font-semibold text-[#173f2b] hover:border-black/25"
                >
                  <Plus size={15} /> Add
                </button>
              </div>
              {inviteEmails.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-2">
                  {inviteEmails.map((email) => (
                    <span
                      key={email}
                      className="inline-flex items-center gap-1.5 rounded-full bg-[#eef6e6] px-3 py-1 text-xs font-semibold text-[#173f2b]"
                    >
                      {email}
                      <button
                        type="button"
                        aria-label={`Remove ${email}`}
                        onClick={() => setInviteEmails((current) => current.filter((item) => item !== email))}
                        className="rounded-full p-0.5 hover:bg-black/10"
                      >
                        <X size={12} />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </fieldset>

            <fieldset className="mt-7">
              <legend className="text-sm font-bold">Choose your avatar jacket</legend>
              <div className="mt-3 flex gap-3">
                {avatarColors.map((color) => (
                  <button
                    type="button"
                    key={color}
                    aria-label={`Avatar color ${color}`}
                    aria-pressed={avatarColor === color}
                    onClick={() => setAvatarColor(color)}
                    className={`grid h-12 w-12 place-items-center rounded-2xl border-4 border-white shadow-md ${
                      avatarColor === color ? "ring-2 ring-[#173f2b]" : ""
                    }`}
                    style={{ background: color }}
                  >
                    {avatarColor === color && <Check size={17} className="text-white" />}
                  </button>
                ))}
              </div>
            </fieldset>

            <fieldset className="mt-7">
              <legend className="text-sm font-bold">Choose an office layout</legend>
              <div className="mt-3 grid gap-3">
                {templates.map((item) => (
                  <button
                    type="button"
                    key={item.id}
                    aria-pressed={template === item.id}
                    onClick={() => setTemplate(item.id)}
                    className={`flex items-center gap-4 rounded-2xl border p-4 text-left transition ${
                      template === item.id
                        ? "border-[#315e45] bg-[#eef6e6]"
                        : "border-black/[.08] bg-white hover:border-black/20"
                    }`}
                  >
                    <span
                      className={`grid h-11 w-11 place-items-center rounded-xl ${
                        template === item.id ? "bg-[#173f2b] text-[#c8f560]" : "bg-black/5 text-[#68736b]"
                      }`}
                    >
                      <Users size={19} />
                    </span>
                    <span className="flex-1">
                      <span className="flex items-center gap-2">
                        <strong className="text-sm">{item.title}</strong>
                        {item.id === recommendedTemplate && (
                          <span className="rounded-full bg-[#eef6e6] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[#173f2b]">
                            Recommended
                          </span>
                        )}
                      </span>
                      <span className="mt-1 block text-xs leading-5 text-[#68736b]">{item.note}</span>
                    </span>
                    {template === item.id && <Check size={18} className="text-[#315e45]" />}
                  </button>
                ))}
              </div>
            </fieldset>

            {message && <p className="mt-5 rounded-xl bg-red-50 p-3 text-sm text-red-800">{message}</p>}
            <Button type="submit" className="mt-7 w-full" disabled={submitting || !name.trim() || !displayName.trim()}>
              {submitting ? (
                <>
                  <Loader2 className="animate-spin" size={17} /> Creating your office…
                </>
              ) : (
                "Create organization office"
              )}
            </Button>
            <button
              type="button"
              className="mt-3 w-full py-2 text-sm text-[#68736b] hover:underline"
              onClick={() => router.push("/login")}
            >
              {hasSupabaseConfig ? "Use another account" : "Back to sign in"}
            </button>
          </form>
        </div>
      </div>
    </main>
  );
}

function CheckLine({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-3">
      <span className="grid h-7 w-7 place-items-center rounded-full bg-[#c8f560]">
        <Check size={15} />
      </span>
      {children}
    </div>
  );
}

function Field({ label, icon, children }: { label: string; icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <label className="text-sm font-bold">
      {label}
      <div className="relative mt-2 flex h-12 items-center rounded-xl border border-black/10 bg-white focus-within:border-[#4b7a5e]">
        <span className="pointer-events-none absolute left-4 text-[#68736b]">{icon}</span>
        {children}
      </div>
    </label>
  );
}
