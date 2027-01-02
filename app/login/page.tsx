"use client";

import { SignIn, ClerkLoaded, ClerkLoading } from "@clerk/nextjs";
import { Check, Command, Headphones, Layers, RefreshCw, ShieldAlert, Sparkles, Users } from "lucide-react";
import { useEffect, useState } from "react";
import { safeNextPath } from "@/features/auth/auth-utils";
import { hasSupabaseConfig } from "@/lib/supabase/client";

const PREVIEW_TEAMMATES = [
  { name: "Sarah Chen", role: "Engineering", room: "Workstations", color: "#c8f560", text: "#173f2b" },
  { name: "Maya Lin", role: "Design Lead", room: "Design Studio", color: "#ff8a4c", text: "#311b13" },
  { name: "Alex Mercer", role: "Founder", room: "Conference Room", color: "#72e5ff", text: "#0f2e20" },
];

export default function LoginPage() {
  const [showShieldsNotice, setShowShieldsNotice] = useState(false);
  const [nextPath, setNextPath] = useState("/office");

  useEffect(() => {
    setNextPath(safeNextPath(new URLSearchParams(window.location.search).get("next")));
    const timer = setTimeout(() => {
      setShowShieldsNotice(true);
    }, 3500);
    return () => clearTimeout(timer);
  }, []);

  return (
    <main className="grid min-h-screen bg-[#f4f1e8] lg:grid-cols-[1.08fr_.92fr]">
      {/* Left Brand Hero */}
      <section className="relative hidden overflow-hidden bg-[linear-gradient(155deg,#173f2b_0%,#0c2419_100%)] p-10 xl:p-14 text-white lg:flex lg:flex-col justify-between">
        <div className="grid-noise absolute inset-0 opacity-45" />
        <div className="pointer-events-none absolute -top-32 -left-24 h-96 w-96 rounded-full bg-[#c8f560]/10 blur-[110px]" />
        <div className="pointer-events-none absolute -bottom-44 -right-32 h-[32rem] w-[32rem] rounded-full border border-[#c8f560]/15 bg-[#c8f560]/[.04]" />

        {/* Brand */}
        <div className="relative flex items-center justify-between">
          <div className="flex items-center gap-2.5 text-xl font-extrabold tracking-[-.02em]">
            <div className="grid h-10 w-10 place-items-center rounded-[14px] bg-[#c8f560] text-[#173f2b] shadow-[0_12px_32px_rgba(200,245,96,.22)]">
              <Command size={21} strokeWidth={2.6} />
            </div>
            <span>CrewVilla</span>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[.07] px-3 py-1 text-[11px] font-semibold text-white/80">
            <span className="h-1.5 w-1.5 rounded-full bg-[#c8f560] animate-pulse" />
            Workspace OS
          </span>
        </div>

        {/* Center Hero + Live HQ Preview Card */}
        <div className="relative my-auto max-w-xl space-y-7 py-6">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#c8f560]/25 bg-[#c8f560]/10 px-3 py-1.5 text-[11px] font-bold tracking-wider text-[#c8f560]">
              <Sparkles size={12} />
              YOUR TEAM, WITH A SENSE OF PLACE
            </span>
            <h1 className="mt-5 text-5xl xl:text-[3.5rem] font-bold leading-[1.02] tracking-[-.05em]">
              Work feels different when you’re actually together.
            </h1>
            <p className="mt-4 max-w-md text-base leading-7 text-white/65">
              Walk into rooms with your team, talk naturally with proximity audio, and ship projects from one shared headquarters.
            </p>
          </div>

          {/* Mini HQ Live Preview Card */}
          <div className="rounded-3xl border border-white/12 bg-white/[.06] p-5 shadow-2xl backdrop-blur-md">
            <div className="flex items-center justify-between border-b border-white/10 pb-3.5">
              <div className="flex items-center gap-2 text-xs font-bold text-white/90">
                <span className="h-2 w-2 rounded-full bg-[#c8f560]" />
                Northstar HQ · Live Floor
              </div>
              <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] font-semibold text-[#c8f560]">
                3 active in office
              </span>
            </div>
            <div className="mt-3.5 grid gap-2.5">
              {PREVIEW_TEAMMATES.map((person) => (
                <div
                  key={person.name}
                  className="flex items-center justify-between rounded-2xl border border-white/[.08] bg-black/20 px-3.5 py-2.5"
                >
                  <div className="flex items-center gap-3">
                    <span
                      className="grid h-8 w-8 place-items-center rounded-xl text-xs font-extrabold"
                      style={{ backgroundColor: person.color, color: person.text }}
                    >
                      {person.name
                        .split(" ")
                        .map((n) => n[0])
                        .join("")}
                    </span>
                    <div>
                      <div className="text-xs font-bold text-white">{person.name}</div>
                      <div className="text-[11px] text-white/55">{person.role}</div>
                    </div>
                  </div>
                  <span className="rounded-lg bg-white/[.07] px-2.5 py-1 text-[11px] font-medium text-white/75">
                    {person.room}
                  </span>
                </div>
              ))}
            </div>
            <div className="mt-4 flex flex-wrap gap-2 pt-1 text-[11px] font-medium text-white/70">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/[.06] px-2.5 py-1">
                <Headphones size={12} className="text-[#c8f560]" /> Proximity Audio
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/[.06] px-2.5 py-1">
                <Layers size={12} className="text-[#c8f560]" /> Plan &amp; Ship
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/[.06] px-2.5 py-1">
                <Users size={12} className="text-[#c8f560]" /> 3D &amp; 2D Office
              </span>
            </div>
          </div>
        </div>

        {/* Bottom trust line */}
        <div className="relative flex items-center gap-5 text-xs text-white/45">
          <span className="inline-flex items-center gap-1.5">
            <Check size={13} className="text-[#c8f560]" /> Instant Google &amp; email sign-in
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Check size={13} className="text-[#c8f560]" /> Isolated team workspaces
          </span>
        </div>
      </section>

      {/* Right Auth Area */}
      <section className="ambient-auth flex items-center justify-center p-5 sm:p-10">
        <div className="w-full max-w-[420px] flex flex-col items-center">
          {/* Mobile Header */}
          <div className="mb-6 flex items-center gap-2 lg:hidden">
            <div className="grid h-9 w-9 place-items-center rounded-xl bg-[#173f2b] text-[#c8f560]">
              <Command size={19} />
            </div>
            <span className="font-extrabold tracking-tight text-xl text-[#173f2b]">CrewVilla</span>
          </div>

          {/* Clean Branded Header above Clerk Card */}
          <div className="mb-5 w-full text-center">
            <h2 className="text-2xl font-extrabold tracking-tight text-[#17211b]">Welcome back to CrewVilla</h2>
            <p className="mt-1 text-sm text-[#68736b]">Sign in to enter your team’s virtual headquarters</p>
          </div>

          {/* Loading Skeleton while Clerk initializes */}
          <ClerkLoading>
            {showShieldsNotice && (
              <div className="mb-4 w-full rounded-2xl border border-amber-300 bg-amber-50/90 p-4 text-xs text-amber-900 shadow-sm backdrop-blur">
                <div className="flex items-start gap-2.5">
                  <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                  <div className="space-y-1">
                    <p className="font-semibold text-amber-950">Using Brave Browser or an Ad-Blocker?</p>
                    <p className="text-amber-800 leading-relaxed">
                      If Google login doesn’t appear, click the lion shield icon in the URL bar and toggle{" "}
                      <strong>Shields DOWN</strong> for this site to allow authentication.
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
                <div className="h-4 w-full rounded bg-black/5" />
                <div className="h-11 w-full rounded-xl border border-black/10 bg-white/70" />
                <div className="h-11 w-full rounded-xl bg-[#173f2b]/20" />
              </div>
            </div>
          </ClerkLoading>

          {/* Active Clerk SignIn Component */}
          <ClerkLoaded>
            <SignIn
              routing="hash"
              forceRedirectUrl={nextPath}
              signUpUrl={nextPath === "/office" ? "/sign-up" : `/sign-up?next=${encodeURIComponent(nextPath)}`}
              appearance={{
                elements: {
                  rootBox: "w-full",
                  cardBox: "w-full shadow-[0_20px_50px_rgba(16,32,24,0.08)] rounded-[24px]",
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
              }}
            />
          </ClerkLoaded>

          {/* Quick Demo Bypass for local evaluation only */}
          {!hasSupabaseConfig && (
            <div className="mt-5 text-center">
              <a
                href="/office?demo=true"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#173f2b]/75 hover:text-[#173f2b] hover:underline transition-colors"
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
