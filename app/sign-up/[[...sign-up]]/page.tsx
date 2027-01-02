"use client";

import { ClerkLoaded, ClerkLoading, SignUp } from "@clerk/nextjs";
import { ArrowRight, Building2, Pencil, Plus, RefreshCw, ShieldAlert, UserPlus, Users, X } from "lucide-react";
import { useEffect, useState } from "react";
import { AuthShell } from "@/components/auth-shell";
import { safeNextPath } from "@/features/auth/auth-utils";
import {
  TEAM_SIZE_PRESETS,
  WORKSPACE_TYPES,
  type WorkspaceType,
  parseInviteEmails,
  readCompanyIntakeDraft,
  recommendedTemplateForSize,
  saveCompanyIntakeDraft,
} from "@/features/auth/company-intake";
import { hasSupabaseConfig } from "@/lib/supabase/client";

const clerkAppearance = {
  elements: {
    rootBox: "w-full",
    cardBox: "w-full shadow-[0_24px_60px_rgba(16,32,24,0.09)] rounded-[24px]",
    card: "rounded-[24px] border border-black/[.08] bg-[#fffdf7] w-full shadow-none",
    headerTitle: "hidden",
    headerSubtitle: "hidden",
    formButtonPrimary:
      "h-11 rounded-xl bg-[#173f2b] hover:bg-[#205339] text-[#c8f560] transition-colors font-bold shadow-sm",
    formFieldInput:
      "h-11 rounded-xl border-black/15 bg-white focus:border-[#173f2b] focus:ring-[#173f2b]/20",
    socialButtonsBlockButton:
      "h-11 rounded-xl border border-black/12 bg-white hover:bg-black/[.02] transition-colors",
    socialButtonsBlockButtonText: "font-semibold text-neutral-800",
    footerActionLink: "font-bold text-[#173f2b] hover:text-[#205339]",
  },
};

export default function SignUpPage() {
  const [showShieldsNotice, setShowShieldsNotice] = useState(false);
  const [nextPath, setNextPath] = useState("/onboarding");
  const [step, setStep] = useState<"company" | "account">("company");

  const [displayName, setDisplayName] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [teamSize, setTeamSize] = useState<number>(12);
  const [workspaceType, setWorkspaceType] = useState<WorkspaceType>("Startup");
  const [inviteInput, setInviteInput] = useState("");
  const [inviteEmails, setInviteEmails] = useState<string[]>([]);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    const requestedNext = new URLSearchParams(window.location.search).get("next");
    const resolvedNext = requestedNext ? safeNextPath(requestedNext) : "/onboarding";
    setNextPath(resolvedNext);
    if (resolvedNext.startsWith("/invite/")) {
      setStep("account");
    }

    const draft = readCompanyIntakeDraft();
    if (draft.displayName) setDisplayName(draft.displayName);
    if (draft.companyName) setCompanyName(draft.companyName);
    if (draft.teamSize) setTeamSize(draft.teamSize);
    if (draft.workspaceType) setWorkspaceType(draft.workspaceType);
    if (draft.inviteEmails) setInviteEmails(draft.inviteEmails);

    const timer = setTimeout(() => setShowShieldsNotice(true), 3500);
    return () => clearTimeout(timer);
  }, []);

  const addInviteEmails = (raw: string): string[] => {
    if (!raw.trim()) return inviteEmails;
    const { valid, invalid } = parseInviteEmails(raw, inviteEmails);
    if (invalid.length > 0) {
      setFormError(`Invalid email address: ${invalid[0]}`);
      return inviteEmails;
    }
    const merged = [...inviteEmails, ...valid];
    setInviteEmails(merged);
    setInviteInput("");
    setFormError(null);
    return merged;
  };

  const removeInviteEmail = (email: string) => {
    setInviteEmails((current) => current.filter((item) => item !== email));
  };

  const handleContinue = (event: React.FormEvent) => {
    event.preventDefault();
    const trimmedCompany = companyName.trim();
    if (!trimmedCompany) {
      setFormError("Enter your company or organization name to continue.");
      return;
    }

    let nextEmails = inviteEmails;
    if (inviteInput.trim()) {
      const { valid, invalid } = parseInviteEmails(inviteInput, inviteEmails);
      if (invalid.length > 0) {
        setFormError(`Invalid teammate email: ${invalid[0]}`);
        return;
      }
      nextEmails = [...inviteEmails, ...valid];
      setInviteEmails(nextEmails);
      setInviteInput("");
    }

    setFormError(null);
    saveCompanyIntakeDraft({
      displayName,
      companyName: trimmedCompany,
      teamSize,
      workspaceType,
      template: recommendedTemplateForSize(teamSize),
      inviteEmails: nextEmails,
    });
    setStep("account");
  };

  return (
    <AuthShell
      eyebrow="SPATIAL WORKSPACE OS"
      headline="Build your shared headquarters in minutes."
      subheadline="Set up your organization name, team size, and 3D office layout in one quick onboarding flow."
      cardTitle={step === "company" ? "Tell us about your company" : "Create your CrewVilla HQ"}
      cardSubtitle={
        step === "company"
          ? "Step 1 of 2 · Company details & initial team"
          : "Step 2 of 2 · Create your account to launch your HQ"
      }
    >
      {step === "company" ? (
        <form
          onSubmit={handleContinue}
          className="w-full rounded-[24px] border border-black/[.08] bg-[#fffdf7] p-6 shadow-[0_24px_60px_rgba(16,32,24,0.09)]"
        >
          <div className="space-y-4">
            <label className="block">
              <span className="text-xs font-bold uppercase tracking-wider text-[#536058]">
                Company / Organization name *
              </span>
              <div className="mt-1.5 flex h-11 items-center gap-2.5 rounded-xl border border-black/15 bg-white px-3.5 focus-within:border-[#173f2b]">
                <Building2 size={16} className="shrink-0 text-[#68736b]" />
                <input
                  type="text"
                  value={companyName}
                  onChange={(e) => {
                    setCompanyName(e.target.value);
                    if (formError) setFormError(null);
                  }}
                  placeholder="e.g. Northstar Labs"
                  autoComplete="organization"
                  className="w-full bg-transparent text-sm text-[#17211b] outline-none placeholder:text-black/35"
                />
              </div>
            </label>

            <label className="block">
              <span className="text-xs font-bold uppercase tracking-wider text-[#536058]">Your name</span>
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="e.g. Ateeb Fatmi"
                autoComplete="name"
                className="mt-1.5 h-11 w-full rounded-xl border border-black/15 bg-white px-3.5 text-sm text-[#17211b] outline-none focus:border-[#173f2b] placeholder:text-black/35"
              />
            </label>

            <div>
              <span className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#536058]">
                <Users size={13} /> Team size
              </span>
              <div className="mt-1.5 grid grid-cols-5 gap-1.5">
                {TEAM_SIZE_PRESETS.map((preset) => {
                  const active = teamSize === preset.value;
                  return (
                    <button
                      key={preset.label}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setTeamSize(preset.value)}
                      className={`h-9 rounded-xl border text-xs font-bold transition-colors ${
                        active
                          ? "border-[#173f2b] bg-[#173f2b] text-[#c8f560]"
                          : "border-black/12 bg-white text-[#536058] hover:border-black/25"
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-[#536058]">Company type</span>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {WORKSPACE_TYPES.map((item) => {
                  const active = workspaceType === item;
                  return (
                    <button
                      key={item}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setWorkspaceType(item)}
                      className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors ${
                        active
                          ? "border-[#173f2b] bg-[#eef6e6] text-[#173f2b]"
                          : "border-black/12 bg-white text-[#536058] hover:border-black/25"
                      }`}
                    >
                      {item}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <span className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#536058]">
                <UserPlus size={13} /> Team members to invite (optional)
              </span>
              <div className="mt-1.5 flex gap-2">
                <input
                  type="text"
                  value={inviteInput}
                  onChange={(e) => {
                    setInviteInput(e.target.value);
                    if (formError) setFormError(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === ",") {
                      e.preventDefault();
                      addInviteEmails(inviteInput);
                    }
                  }}
                  placeholder="teammate@company.com"
                  className="h-10 flex-1 rounded-xl border border-black/15 bg-white px-3 text-sm text-[#17211b] outline-none focus:border-[#173f2b] placeholder:text-black/35"
                />
                <button
                  type="button"
                  onClick={() => addInviteEmails(inviteInput)}
                  className="inline-flex h-10 items-center gap-1 rounded-xl border border-black/15 bg-white px-3 text-xs font-bold text-[#173f2b] hover:bg-black/[.03]"
                >
                  <Plus size={14} /> Add
                </button>
              </div>
              {inviteEmails.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {inviteEmails.map((email) => (
                    <span
                      key={email}
                      className="inline-flex items-center gap-1.5 rounded-full bg-[#eef6e6] px-2.5 py-1 text-xs font-medium text-[#173f2b]"
                    >
                      {email}
                      <button
                        type="button"
                        aria-label={`Remove ${email}`}
                        onClick={() => removeInviteEmail(email)}
                        className="rounded-full p-0.5 hover:bg-black/10"
                      >
                        <X size={11} />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>

          {formError && (
            <p role="alert" className="mt-4 rounded-xl bg-red-50 px-3 py-2 text-xs font-medium text-red-800">
              {formError}
            </p>
          )}

          <button
            type="submit"
            className="mt-5 flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#173f2b] text-sm font-bold text-[#c8f560] shadow-sm transition-colors hover:bg-[#205339]"
          >
            Continue to account <ArrowRight size={15} />
          </button>

          <div className="mt-4 flex items-center justify-between text-xs text-[#68736b]">
            <a href={nextPath === "/office" ? "/login" : `/login?next=${encodeURIComponent(nextPath)}`} className="font-semibold text-[#173f2b] hover:underline">
              Already have an account? Sign in
            </a>
            <button
              type="button"
              onClick={() => setStep("account")}
              className="font-semibold text-[#68736b] hover:text-[#173f2b] hover:underline"
            >
              Skip for now
            </button>
          </div>
        </form>
      ) : (
        <>
          {companyName.trim() && (
            <div className="mb-3 flex items-center justify-between gap-3 rounded-2xl border border-[#173f2b]/15 bg-[#eef6e6]/90 px-4 py-2.5 text-xs text-[#173f2b]">
              <div className="min-w-0">
                <p className="truncate font-bold">{companyName.trim()}</p>
                <p className="text-[#4a5b51]">
                  {workspaceType} · Up to {teamSize} people
                  {inviteEmails.length > 0 ? ` · ${inviteEmails.length} invite${inviteEmails.length > 1 ? "s" : ""}` : ""}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setStep("company")}
                className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[#173f2b]/20 bg-white px-2.5 py-1 font-semibold text-[#173f2b] hover:bg-black/[.03]"
              >
                <Pencil size={11} /> Edit
              </button>
            </div>
          )}

          <ClerkLoading>
            {showShieldsNotice && (
              <div className="mb-4 w-full rounded-2xl border border-amber-300 bg-amber-50/90 p-4 text-xs text-amber-900 shadow-sm backdrop-blur">
                <div className="flex items-start gap-2.5">
                  <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                  <div className="space-y-1">
                    <p className="font-semibold text-amber-950">Using Brave Browser or an Ad-Blocker?</p>
                    <p className="text-amber-800 leading-relaxed">
                      If sign-up doesn’t appear, click the shield icon in your URL bar and toggle{" "}
                      <strong>Shields DOWN</strong> for this site.
                    </p>
                    <button
                      type="button"
                      onClick={() => window.location.reload()}
                      className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-amber-200/80 px-2.5 py-1 text-xs font-semibold text-amber-900 hover:bg-amber-300 transition-colors"
                    >
                      <RefreshCw className="h-3 w-3" /> Reload page
                    </button>
                  </div>
                </div>
              </div>
            )}
            <div className="w-full rounded-[24px] border border-black/10 bg-[#fffdf7] p-8 shadow-panel animate-pulse">
              <div className="space-y-4">
                <div className="h-11 w-full rounded-xl border border-black/10 bg-white" />
                <div className="h-11 w-full rounded-xl bg-[#173f2b]/20" />
              </div>
            </div>
          </ClerkLoading>

          <ClerkLoaded>
            <SignUp
              forceRedirectUrl={nextPath}
              signInUrl={nextPath === "/office" ? "/login" : `/login?next=${encodeURIComponent(nextPath)}`}
              appearance={clerkAppearance}
            />
          </ClerkLoaded>
        </>
      )}

      {!hasSupabaseConfig && (
        <div className="mt-5 text-center">
          <a
            href="/office?demo=true"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#173f2b]/75 hover:text-[#173f2b] hover:underline transition-colors"
          >
            Continue without signing up (Local Demo Mode) &rarr;
          </a>
        </div>
      )}
    </AuthShell>
  );
}
