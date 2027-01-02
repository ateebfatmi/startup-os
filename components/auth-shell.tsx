"use client";

import { Command } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { OrbitHero } from "@/components/ui/orbit-cards-hero";
import {
  CREWVILLA_BADGE_TEXT,
  CREWVILLA_CORNER_TAGLINE,
  CREWVILLA_LEFT_CARD,
  CREWVILLA_ORBIT_CARDS,
  CREWVILLA_RIGHT_CARD,
} from "@/lib/hero-config";

function splitHeadline(headline: string): [string, string] {
  const words = headline.trim().split(/\s+/);
  if (words.length <= 3) return [headline, ""];
  const mid = Math.ceil(words.length / 2);
  return [words.slice(0, mid).join(" "), words.slice(mid).join(" ")];
}

export function AuthShell({
  eyebrow,
  headline,
  subheadline,
  cardTitle,
  cardSubtitle,
  children,
}: {
  eyebrow: string;
  headline: string;
  subheadline: string;
  cardTitle: string;
  cardSubtitle: string;
  children: React.ReactNode;
}) {
  const [titleLine1, titleLine2] = splitHeadline(headline);
  const [trustedText, setTrustedText] = useState("Built for distributed\nstartup teams.");

  useEffect(() => {
    let active = true;
    fetch("/api/public/hero-stats", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { trustedText?: string } | null) => {
        if (active && data?.trustedText) {
          setTrustedText(data.trustedText);
        }
      })
      .catch(() => {
        // Keep fallback copy if stats endpoint is unavailable
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <main className="grid min-h-screen bg-[#f4f1e8] lg:grid-cols-[1.15fr_.85fr]">
      {/* Left OrbitHero Showcase */}
      <section className="relative hidden overflow-hidden border-r border-black/10 bg-[#fbfaf7] lg:flex lg:flex-col lg:justify-between">
        <div className="relative z-10 flex items-center justify-between px-8 pt-6">
          <Link href="/" className="flex items-center gap-2.5 text-lg font-extrabold tracking-[-.02em] text-[#141414]">
            <div className="grid h-9 w-9 place-items-center rounded-[12px] bg-[#173f2b] text-[#c8f560]">
              <Command size={18} strokeWidth={2.5} />
            </div>
            <span>CrewVilla</span>
          </Link>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-black/10 bg-white/75 px-3 py-1 text-[11px] font-semibold text-[#173f2b] backdrop-blur-sm">
            <span className="h-1.5 w-1.5 rounded-full bg-[#173f2b]" />
            {eyebrow}
          </span>
        </div>

        <div className="my-auto w-full">
          <OrbitHero
            brand="CrewVilla"
            titleLine1={titleLine1}
            titleLine2={titleLine2}
            subtitle={subheadline}
            primaryCta="Try live demo"
            primaryHref="/office?demo=true"
            secondaryCta="Home"
            secondaryHref="/"
            leftCard={CREWVILLA_LEFT_CARD}
            rightCard={CREWVILLA_RIGHT_CARD}
            badgeText={CREWVILLA_BADGE_TEXT}
            trustedText={trustedText}
            cornerTagline={CREWVILLA_CORNER_TAGLINE}
            orbitCards={CREWVILLA_ORBIT_CARDS}
            hideNav
            ringSeconds={46}
          />
        </div>
      </section>

      {/* Right Auth Column */}
      <section className="ambient-auth flex items-center justify-center p-5 sm:p-10">
        <div className="w-full max-w-[420px] flex flex-col items-center">
          {/* Mobile Brand Header */}
          <div className="mb-6 flex items-center gap-2 lg:hidden">
            <div className="grid h-9 w-9 place-items-center rounded-xl bg-[#173f2b] text-[#c8f560]">
              <Command size={19} />
            </div>
            <span className="font-extrabold tracking-tight text-xl text-[#173f2b]">CrewVilla</span>
          </div>

          <div className="mb-5 w-full text-center">
            <h2 className="text-2xl font-extrabold tracking-tight text-[#17211b]">{cardTitle}</h2>
            <p className="mt-1 text-sm text-[#68736b]">{cardSubtitle}</p>
          </div>

          {children}
        </div>
      </section>
    </main>
  );
}
