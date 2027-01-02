"use client";

import { ClerkLoaded, ClerkLoading, SignUp } from "@clerk/nextjs";
import { RefreshCw, ShieldAlert } from "lucide-react";
import { useEffect, useState } from "react";
import { AuthShell } from "@/components/auth-shell";
import { safeNextPath } from "@/features/auth/auth-utils";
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

  useEffect(() => {
    const requestedNext = new URLSearchParams(window.location.search).get("next");
    setNextPath(requestedNext ? safeNextPath(requestedNext) : "/onboarding");
    const timer = setTimeout(() => setShowShieldsNotice(true), 3500);
    return () => clearTimeout(timer);
  }, []);

  return (
    <AuthShell
      eyebrow="SPATIAL WORKSPACE OS"
      headline="Build your shared headquarters in minutes."
      subheadline="Set up your organization name, team size, and 3D office layout in one quick onboarding flow."
      cardTitle="Create your CrewVilla HQ"
      cardSubtitle="Get your team into a shared virtual office in under a minute"
    >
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
