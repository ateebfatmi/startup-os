"use client";

import { ClerkLoaded, ClerkLoading, SignUp } from "@clerk/nextjs";
import { Command, RefreshCw, ShieldAlert } from "lucide-react";
import { useEffect, useState } from "react";
import { safeNextPath } from "@/features/auth/auth-utils";
import { hasSupabaseConfig } from "@/lib/supabase/client";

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
    <main className="grid min-h-screen bg-[#f4f1e8] lg:grid-cols-[1.08fr_.92fr]">
      {/* Left Brand Hero */}
      <section className="relative hidden overflow-hidden bg-[linear-gradient(145deg,#173f2b_0%,#0f2e20_100%)] p-12 text-white lg:flex lg:flex-col">
        <div className="grid-noise absolute inset-0 opacity-50" />
        <div className="absolute -bottom-48 -right-40 h-[34rem] w-[34rem] rounded-full border border-[#c8f560]/15 bg-[#c8f560]/[.045]" />
        <div className="relative flex items-center gap-2.5 text-xl font-extrabold tracking-[-.02em]">
          <div className="grid h-10 w-10 place-items-center rounded-[14px] bg-[#c8f560] text-[#173f2b] shadow-[0_12px_32px_rgba(200,245,96,.18)]">
            <Command size={21} strokeWidth={2.6} />
          </div>
          CrewVilla
        </div>
        <div className="relative my-auto max-w-lg">
          <span className="inline-flex rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-bold tracking-wider text-[#c8f560]">
            SPATIAL WORKSPACE OS
          </span>
          <h1 className="mt-6 text-6xl font-bold leading-[.98] tracking-[-.065em]">
            Build your shared headquarters in minutes.
          </h1>
          <p className="mt-6 max-w-md text-lg leading-8 text-white/62">
            Walk into rooms with your team, ship projects on one board, and collaborate without endless calendar invites.
          </p>
        </div>
        <p className="relative text-sm text-white/40">Spatial collaboration for small, ambitious teams.</p>
      </section>

      {/* Right Auth Area */}
      <section className="ambient-auth flex items-center justify-center p-5 sm:p-10">
        <div className="w-full max-w-md flex flex-col items-center">
          <div className="mb-6 flex items-center gap-2 lg:hidden">
            <div className="grid h-9 w-9 place-items-center rounded-xl bg-[#173f2b] text-[#c8f560]">
              <Command size={19} />
            </div>
            <span className="font-extrabold tracking-tight text-xl text-[#173f2b]">CrewVilla</span>
          </div>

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
              <div className="flex flex-col items-center text-center">
                <div className="h-10 w-10 rounded-2xl bg-[#173f2b]/10 mb-4" />
                <div className="h-6 w-48 rounded-lg bg-black/10 mb-2" />
                <div className="h-4 w-64 rounded-md bg-black/5" />
              </div>
              <div className="mt-8 space-y-4">
                <div className="h-11 w-full rounded-xl border border-black/10 bg-white" />
                <div className="h-10 w-full rounded-xl bg-[#173f2b]/20" />
              </div>
            </div>
          </ClerkLoading>

          <ClerkLoaded>
            <SignUp
              forceRedirectUrl={nextPath}
              signInUrl={nextPath === "/office" ? "/login" : `/login?next=${encodeURIComponent(nextPath)}`}
              appearance={{
                elements: {
                  formButtonPrimary: "bg-[#173f2b] hover:bg-[#205339] text-[#c8f560] transition-colors font-semibold",
                  card: "shadow-panel rounded-[24px] border border-black/10 bg-[#fffdf7] w-full",
                  headerTitle: "text-2xl font-extrabold text-[#173f2b]",
                  headerSubtitle: "text-[#68736b]",
                },
              }}
            />
          </ClerkLoaded>

          {!hasSupabaseConfig && (
            <div className="mt-4 text-center">
              <a
                href="/office?demo=true"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#173f2b]/70 hover:text-[#173f2b] hover:underline transition-colors"
              >
                Continue without signing in (Local Demo Mode) &rarr;
              </a>
            </div>
          )}
        </div>
      </section>
    </main>
  );
}
