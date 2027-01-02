"use client";

import { useUser } from "@clerk/nextjs";
import { createLocalWorkspace } from "@/features/workspace/workspace-service";
import { useOfficeStore } from "@/features/virtual-office/store";

import { Building2, Check, Command, Loader2, UserRound, Users } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { buildWorkspaceSlug } from "@/features/auth/auth-utils";
import {
  type OfficeTemplateId,
  type WorkspaceType,
  clearInviteEmailsDraft,
  readCompanyIntakeDraft,
} from "@/features/auth/company-intake";
import { createSupabaseBrowserClient, hasSupabaseConfig } from "@/lib/supabase/client";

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
  const [name, setName] = useState("");
  const [employeeCount, setEmployeeCount] = useState<number>(8);
  const [workspaceType, setWorkspaceType] = useState<WorkspaceType>("Startup");
  const [template, setTemplate] = useState<OfficeTemplateId>("remote-hq");
  const [avatarColor, setAvatarColor] = useState<(typeof avatarColors)[number]>("#ff8a4c");
  const [inviteEmails, setInviteEmails] = useState<string[]>([]);
  const [hasSignUpDraft, setHasSignUpDraft] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const draft = readCompanyIntakeDraft();
    if (draft.displayName) setDisplayName(draft.displayName);
    if (draft.companyName) setName(draft.companyName);
    if (draft.teamSize) setEmployeeCount(draft.teamSize);
    if (draft.workspaceType) setWorkspaceType(draft.workspaceType);
    if (draft.template) setTemplate(draft.template);
    if (draft.inviteEmails) setInviteEmails(draft.inviteEmails);
    if (draft.companyName || draft.teamSize || (draft.inviteEmails && draft.inviteEmails.length > 0)) {
      setHasSignUpDraft(true);
    }
    const clerkName = clerkUser?.fullName || clerkUser?.primaryEmailAddress?.emailAddress?.split("@")[0];
    if (clerkName) setDisplayName((current) => current || clerkName);

    if (!hasSupabaseConfig) return;
    void createSupabaseBrowserClient()
      .auth.getUser()
      .then(({ data }) => {
        if (!active) return;
        const fallback = data.user?.user_metadata.display_name as string | undefined;
        if (fallback) setDisplayName((current) => current || fallback);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [clerkUser]);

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

      if (inviteEmails.length > 0) {
        await Promise.allSettled(
          inviteEmails.map((email) =>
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

      persistLocalMetadata(String(workspaceId));
      router.push("/office");
      router.refresh();
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : "The workspace could not be created.");
    } finally {
      setSubmitting(false);
    }
  };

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
            <h1 className="mt-3 text-4xl font-extrabold tracking-[-.05em]">Give your team a place to meet.</h1>
            <p className="mt-4 leading-7 text-[#68736b]">
              Tell us your organization name and how many people will work in your office so we can size your 3D headquarters.
            </p>
            <div className="mt-7 space-y-3 text-sm">
              <CheckLine>Custom organization headquarters</CheckLine>
              <CheckLine>Right-sized desks &amp; meeting rooms</CheckLine>
              <CheckLine>Keyboard-ready 3D &amp; 2D office</CheckLine>
              <CheckLine>Project, chat, and whiteboard spaces</CheckLine>
            </div>
          </aside>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void createWorkspace();
            }}
            className="surface-card rounded-[28px] p-5 shadow-panel md:p-7"
          >
            {hasSignUpDraft && (
              <div className="mb-5 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#173f2b]/12 bg-[#eef6e6] px-4 py-2.5 text-xs font-semibold text-[#173f2b]">
                <span>
                  {workspaceType} · {employeeCount} people
                  {inviteEmails.length > 0
                    ? ` · ${inviteEmails.length} teammate invite${inviteEmails.length > 1 ? "s" : ""} queued`
                    : ""}
                </span>
                <span className="text-[#4b7a5e]">Saved from sign-up</span>
              </div>
            )}
            <div className="grid gap-5 sm:grid-cols-2">
              <Field label="Your display name" icon={<UserRound size={18} />}>
                <input
                  value={displayName}
                  onChange={(event) => setDisplayName(event.target.value)}
                  autoComplete="name"
                  className="h-12 w-full bg-transparent pl-11 pr-4 outline-none"
                  placeholder="Ateeb Fatmi"
                />
              </Field>
              <Field label="Organization name" icon={<Building2 size={18} />}>
                <input
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  autoComplete="organization"
                  className="h-12 w-full bg-transparent pl-11 pr-4 outline-none"
                  placeholder="e.g. Acme Studio"
                />
              </Field>
            </div>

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
                      <strong className="block text-sm">{item.title}</strong>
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
