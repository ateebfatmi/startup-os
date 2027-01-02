"use client";

import { useUser } from "@clerk/nextjs";
import { createLocalWorkspace } from "@/features/workspace/workspace-service";
import { useOfficeStore } from "@/features/virtual-office/store";

import { Building2, Check, Command, Loader2, Plus, Sparkles, UserPlus, UserRound, Users, X } from "lucide-react";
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

const templates = [
  { id: "product-studio", title: "Product studio", note: "Open tables, 2 focus pods, 1 meeting room" },
  { id: "remote-hq", title: "Remote HQ", note: "Balanced home for meetings & deep work" },
  { id: "client-lab", title: "Client lab", note: "Project zones + large presentation room" },
] as const;

const templateThemeMap: Record<OfficeTemplateId, OfficeTheme> = {
  "product-studio": "atelier",
  "remote-hq": "biophilic",
  "client-lab": "midnight",
};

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
    <main className="ambient-auth flex min-h-screen flex-col justify-center bg-[#f4f1e8] px-5 py-4 md:px-8 md:py-5 lg:h-screen lg:overflow-hidden">
      <div className="mx-auto flex w-full max-w-6xl flex-col">
        {/* Compact Header */}
        <header className="flex items-center justify-between">
          <div className="flex items-center gap-2.5 text-lg font-extrabold tracking-tight text-[#17211b]">
            <div className="grid h-8 w-8 place-items-center rounded-xl bg-[#173f2b] text-[#c8f560] shadow-sm">
              <Command size={17} strokeWidth={2.5} />
            </div>
            CrewVilla
          </div>
          <button
            type="button"
            onClick={() => router.push("/login")}
            className="rounded-full border border-black/10 bg-white/80 px-3.5 py-1.5 text-xs font-semibold text-[#536058] transition hover:border-black/25 hover:text-[#17211b]"
          >
            {hasSupabaseConfig ? "Use another account" : "Back to sign in"}
          </button>
        </header>

        {/* Main 2-Column Single-Screen Layout */}
        <div className="mt-4 grid gap-5 lg:grid-cols-[0.78fr_1.22fr] lg:items-stretch">
          {/* Left Premium Dark HQ Preview Card */}
          <aside className="relative flex flex-col justify-between overflow-hidden rounded-[26px] bg-[linear-gradient(145deg,#173f2b_0%,#0e281b_100%)] p-6 text-white shadow-[0_24px_60px_rgba(16,32,24,0.16)]">
            <div className="grid-noise pointer-events-none absolute inset-0 opacity-45" />
            <div className="pointer-events-none absolute -bottom-28 -right-24 h-72 w-72 rounded-full border border-[#c8f560]/15 bg-[#c8f560]/[.06]" />

            <div className="relative">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[10px] font-bold uppercase tracking-widest text-[#c8f560]">
                <Sparkles size={11} /> Founder &amp; Organization Setup
              </span>
              <h1 className="mt-4 break-words text-3xl font-extrabold leading-[1.06] tracking-[-.04em] xl:text-4xl">
                {committedName.trim() ? `Build ${committedName.trim()} HQ.` : "Give your team a place to meet."}
              </h1>
              <p className="mt-2.5 text-sm leading-6 text-white/70">
                Sizing your <strong className="text-white">{selectedTemplate.title}</strong> floor plan for{" "}
                {employeeCount} {employeeCount === 1 ? "person" : "people"}.
              </p>
            </div>

            {/* Live HQ Blueprint Card */}
            <div className="relative mt-5 rounded-2xl border border-white/12 bg-white/[.07] p-4 backdrop-blur-sm">
              <div className="flex items-center gap-3">
                <span
                  className="grid h-10 w-10 shrink-0 place-items-center rounded-xl text-sm font-bold text-white shadow-md ring-2 ring-white/20"
                  style={{ background: avatarColor }}
                >
                  {(committedDisplayName.trim() || committedName.trim() || "CV").slice(0, 2).toUpperCase()}
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-white">{committedName.trim() || "Your Organization"}</p>
                  <p className="truncate text-xs text-white/65">
                    {committedDisplayName.trim() || "Founder"} · {workspaceType}
                  </p>
                </div>
              </div>

              <div className="mt-3.5 grid grid-cols-3 gap-2 text-center">
                <div className="rounded-xl bg-black/20 px-2 py-2">
                  <p className="text-sm font-extrabold text-[#c8f560]">{sizedDesks}</p>
                  <p className="text-[10px] uppercase tracking-wider text-white/55">Desks</p>
                </div>
                <div className="rounded-xl bg-black/20 px-2 py-2">
                  <p className="text-sm font-extrabold text-white">{employeeCount}</p>
                  <p className="text-[10px] uppercase tracking-wider text-white/55">People</p>
                </div>
                <div className="rounded-xl bg-black/20 px-2 py-2">
                  <p className="text-sm font-extrabold text-white">{inviteEmails.length}</p>
                  <p className="text-[10px] uppercase tracking-wider text-white/55">Invites</p>
                </div>
              </div>

              <div className="mt-3.5 space-y-2 border-t border-white/10 pt-3 text-xs text-white/80">
                <CheckLine>{selectedTemplate.title} with spatial audio rooms</CheckLine>
                <CheckLine>
                  {inviteEmails.length > 0
                    ? `${inviteEmails.length} teammate invite${inviteEmails.length > 1 ? "s" : ""} ready to send`
                    : "Invite teammates anytime from Team settings"}
                </CheckLine>
              </div>
            </div>
          </aside>

          {/* Right Form Card */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void createWorkspace();
            }}
            className="flex flex-col justify-between rounded-[26px] border border-black/[.08] bg-[#fffdf7] p-5 shadow-[0_24px_60px_rgba(16,32,24,0.08)] md:p-6"
          >
            <div className="space-y-4">
              {/* Row 1: Display Name & Org Name */}
              <div className="grid gap-3.5 sm:grid-cols-2">
                <Field label="Your display name" icon={<UserRound size={16} />}>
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
                    className="h-10 w-full rounded-xl border-0 bg-transparent pl-9 pr-10 text-sm outline-none focus:outline-none focus-visible:outline-none focus-visible:ring-0"
                    placeholder="Ateeb Fatmi"
                  />
                  {displayName.trim() && displayName.trim() !== committedDisplayName && (
                    <button
                      type="button"
                      aria-label="Apply display name"
                      onClick={() => setCommittedDisplayName(displayName.trim())}
                      className="absolute right-1.5 top-1/2 grid h-7 w-7 -translate-y-1/2 place-items-center rounded-lg bg-[#173f2b] text-[#c8f560] shadow-sm transition hover:bg-[#205339]"
                    >
                      <Check size={14} strokeWidth={2.6} />
                    </button>
                  )}
                </Field>

                <Field label="Organization name" icon={<Building2 size={16} />}>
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
                    className="h-10 w-full rounded-xl border-0 bg-transparent pl-9 pr-10 text-sm outline-none focus:outline-none focus-visible:outline-none focus-visible:ring-0"
                    placeholder="e.g. Acme Studio"
                  />
                  {name.trim() && name.trim() !== committedName && (
                    <button
                      type="button"
                      aria-label="Apply organization name"
                      onClick={() => setCommittedName(name.trim())}
                      className="absolute right-1.5 top-1/2 grid h-7 w-7 -translate-y-1/2 place-items-center rounded-lg bg-[#173f2b] text-[#c8f560] shadow-sm transition hover:bg-[#205339]"
                    >
                      <Check size={14} strokeWidth={2.6} />
                    </button>
                  )}
                </Field>
              </div>

              {/* Row 2: Number of people */}
              <fieldset>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <legend className="text-xs font-bold uppercase tracking-wider text-[#536058]">
                    Number of people in your office
                  </legend>
                  <span className="rounded-full bg-[#eef6e6] px-2.5 py-0.5 text-[11px] font-semibold text-[#173f2b]">
                    Recommended: {templates.find((t) => t.id === recommendedTemplate)?.title}
                  </span>
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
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
                        className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
                          active
                            ? "border-[#173f2b] bg-[#173f2b] text-[#c8f560]"
                            : "border-black/10 bg-white text-[#536058] hover:border-black/25"
                        }`}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                  <label className="ml-auto flex h-8 items-center gap-1.5 rounded-xl border border-black/10 bg-white px-2.5 text-xs focus-within:border-[#4b7a5e]">
                    <Users size={13} className="text-[#68736b]" />
                    <span className="font-semibold text-[#536058]">Exact:</span>
                    <input
                      type="number"
                      min={1}
                      max={5000}
                      aria-label="Number of employees"
                      value={employeeCount}
                      onChange={(event) => handleTeamSizeChange(Number(event.target.value))}
                      className="w-12 bg-transparent font-bold text-[#17211b] outline-none"
                    />
                  </label>
                </div>
              </fieldset>

              {/* Row 3: Invite Members & Avatar Jacket side-by-side */}
              <div className="grid gap-4 sm:grid-cols-[1.25fr_0.75fr] sm:items-start">
                <fieldset>
                  <legend className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#536058]">
                    <UserPlus size={13} className="text-[#4b7a5e]" /> Invite team members (optional)
                  </legend>
                  <div className="mt-2 flex gap-1.5">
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
                      className="h-9 flex-1 rounded-xl border border-black/10 bg-white px-3 text-xs outline-none focus:border-[#4b7a5e]"
                    />
                    <button
                      type="button"
                      onClick={() => addInviteEmails(inviteInput)}
                      className="inline-flex h-9 items-center gap-1 rounded-xl border border-black/10 bg-white px-3 text-xs font-bold text-[#173f2b] hover:border-black/25"
                    >
                      <Plus size={13} /> Add
                    </button>
                  </div>
                  {inviteEmails.length > 0 && (
                    <div className="mt-2 flex max-h-12 flex-wrap gap-1.5 overflow-y-auto">
                      {inviteEmails.map((email) => (
                        <span
                          key={email}
                          className="inline-flex items-center gap-1 rounded-full bg-[#eef6e6] px-2.5 py-0.5 text-[11px] font-semibold text-[#173f2b]"
                        >
                          {email}
                          <button
                            type="button"
                            aria-label={`Remove ${email}`}
                            onClick={() => setInviteEmails((current) => current.filter((item) => item !== email))}
                            className="rounded-full p-0.5 hover:bg-black/10"
                          >
                            <X size={10} />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                </fieldset>

                <fieldset>
                  <legend className="text-xs font-bold uppercase tracking-wider text-[#536058]">
                    Avatar jacket
                  </legend>
                  <div className="mt-2 flex gap-2">
                    {avatarColors.map((color) => (
                      <button
                        type="button"
                        key={color}
                        aria-label={`Avatar color ${color}`}
                        aria-pressed={avatarColor === color}
                        onClick={() => setAvatarColor(color)}
                        className={`grid h-9 w-9 place-items-center rounded-xl border-2 border-white shadow-sm transition-transform hover:scale-105 ${
                          avatarColor === color ? "ring-2 ring-[#173f2b]" : ""
                        }`}
                        style={{ background: color }}
                      >
                        {avatarColor === color && <Check size={14} className="text-white" strokeWidth={3} />}
                      </button>
                    ))}
                  </div>
                </fieldset>
              </div>

              {/* Row 4: 3-Column Horizontal Office Layout */}
              <fieldset>
                <legend className="text-xs font-bold uppercase tracking-wider text-[#536058]">
                  Choose an office layout
                </legend>
                <div className="mt-2 grid gap-2.5 sm:grid-cols-3">
                  {templates.map((item) => {
                    const active = template === item.id;
                    return (
                      <button
                        type="button"
                        key={item.id}
                        aria-pressed={active}
                        onClick={() => setTemplate(item.id)}
                        className={`flex flex-col justify-between rounded-2xl border p-3 text-left transition ${
                          active
                            ? "border-[#173f2b] bg-[#eef6e6] shadow-sm"
                            : "border-black/[.08] bg-white hover:border-black/25"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span
                            className={`grid h-7 w-7 place-items-center rounded-lg ${
                              active ? "bg-[#173f2b] text-[#c8f560]" : "bg-black/5 text-[#68736b]"
                            }`}
                          >
                            <Users size={14} />
                          </span>
                          {item.id === recommendedTemplate && (
                            <span className="rounded-full bg-[#173f2b]/10 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wide text-[#173f2b]">
                              Best fit
                            </span>
                          )}
                        </div>
                        <div className="mt-2.5">
                          <strong className="block text-xs font-bold text-[#17211b]">{item.title}</strong>
                          <span className="mt-0.5 block text-[11px] leading-4 text-[#68736b]">{item.note}</span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </fieldset>
            </div>

            <div className="mt-4">
              {message && <p className="mb-3 rounded-xl bg-red-50 px-3 py-2 text-xs font-medium text-red-800">{message}</p>}
              <Button
                type="submit"
                className="h-11 w-full rounded-xl bg-[#173f2b] text-sm font-bold text-[#c8f560] shadow-sm hover:bg-[#205339]"
                disabled={submitting || !name.trim() || !displayName.trim()}
              >
                {submitting ? (
                  <>
                    <Loader2 className="animate-spin" size={16} /> Creating your office…
                  </>
                ) : (
                  "Create organization office"
                )}
              </Button>
            </div>
          </form>
        </div>
      </div>
    </main>
  );
}

function CheckLine({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-2.5">
      <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-[#c8f560] text-[#173f2b]">
        <Check size={12} strokeWidth={3} />
      </span>
      <span>{children}</span>
    </div>
  );
}

function Field({ label, icon, children }: { label: string; icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <label className="text-xs font-bold uppercase tracking-wider text-[#536058]">
      {label}
      <div className="relative mt-1.5 flex h-10 items-center rounded-xl border border-black/10 bg-white transition focus-within:border-[#173f2b] focus-within:ring-2 focus-within:ring-[#173f2b]/15">
        <span className="pointer-events-none absolute left-3 text-[#68736b]">{icon}</span>
        {children}
      </div>
    </label>
  );
}
