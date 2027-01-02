"use client";

import { Check, Command, Headphones, Layers, Sparkles, Users } from "lucide-react";
import { useState } from "react";

const ROOM_PREVIEWS = [
  {
    id: "workstations",
    label: "Workstations",
    occupancy: "4 active",
    activity: "Quiet focus · Lo-fi ambient",
    members: [
      { name: "Sarah Chen", role: "Staff Engineer", status: "Shipping API v2", color: "#c8f560", text: "#173f2b" },
      { name: "Liam Patel", role: "Frontend", status: "Reviewing PR #42", color: "#a8d4ed", text: "#102838" },
    ],
  },
  {
    id: "design",
    label: "Design Studio",
    occupancy: "2 in huddle",
    activity: "Proximity audio · 3m zone",
    members: [
      { name: "Maya Lin", role: "Design Lead", status: "Whiteboard session", color: "#ff8a4c", text: "#311b13" },
      { name: "Noah Kim", role: "Product", status: "Listening in", color: "#d7b4e6", text: "#2c1738" },
    ],
  },
  {
    id: "conference",
    label: "Conference",
    occupancy: "Standup",
    activity: "Screen share active",
    members: [
      { name: "Alex Mercer", role: "Founder", status: "Presenting Q1 roadmap", color: "#72e5ff", text: "#0f2e20" },
      { name: "Elena Vance", role: "Operations", status: "Taking meeting notes", color: "#c8f560", text: "#173f2b" },
    ],
  },
] as const;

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
  const [activeRoomId, setActiveRoomId] = useState<(typeof ROOM_PREVIEWS)[number]["id"]>("workstations");
  const activeRoom = ROOM_PREVIEWS.find((room) => room.id === activeRoomId) || ROOM_PREVIEWS[0];

  return (
    <main className="grid min-h-screen bg-[#f4f1e8] lg:grid-cols-[1.06fr_.94fr]">
      {/* Left Interactive Hero */}
      <section className="relative hidden overflow-hidden bg-[linear-gradient(155deg,#173f2b_0%,#0b2116_100%)] p-10 xl:p-14 text-white lg:flex lg:flex-col justify-between">
        <div className="grid-noise absolute inset-0 opacity-45" />
        <div className="pointer-events-none absolute -top-32 -left-24 h-96 w-96 rounded-full bg-[#c8f560]/12 blur-[120px]" />
        <div className="pointer-events-none absolute -bottom-44 -right-32 h-[32rem] w-[32rem] rounded-full border border-[#c8f560]/15 bg-[#c8f560]/[.04]" />

        {/* Top Bar */}
        <div className="relative flex items-center justify-between">
          <div className="flex items-center gap-2.5 text-xl font-extrabold tracking-[-.02em]">
            <div className="grid h-10 w-10 place-items-center rounded-[14px] bg-[#c8f560] text-[#173f2b] shadow-[0_12px_32px_rgba(200,245,96,.24)]">
              <Command size={21} strokeWidth={2.6} />
            </div>
            <span>CrewVilla</span>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[.07] px-3 py-1 text-[11px] font-semibold text-white/85 backdrop-blur-sm">
            <span className="h-1.5 w-1.5 rounded-full bg-[#c8f560] animate-pulse" />
            Workspace OS
          </span>
        </div>

        {/* Hero Copy + Interactive Live Floor Preview */}
        <div className="relative my-auto max-w-xl space-y-7 py-6">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#c8f560]/25 bg-[#c8f560]/10 px-3 py-1.5 text-[11px] font-bold tracking-wider text-[#c8f560]">
              <Sparkles size={12} />
              {eyebrow}
            </span>
            <h1 className="mt-5 text-5xl xl:text-[3.4rem] font-bold leading-[1.03] tracking-[-.05em]">
              {headline}
            </h1>
            <p className="mt-4 max-w-md text-base leading-7 text-white/65">{subheadline}</p>
          </div>

          {/* Interactive Live Office Floor Preview */}
          <div className="rounded-3xl border border-white/12 bg-white/[.06] p-5 shadow-2xl backdrop-blur-md">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3.5">
              <div className="flex items-center gap-2 text-xs font-bold text-white/95">
                <span className="h-2 w-2 rounded-full bg-[#c8f560]" />
                Interactive HQ Preview
              </div>
              <div className="flex gap-1 rounded-xl bg-black/25 p-1">
                {ROOM_PREVIEWS.map((room) => (
                  <button
                    key={room.id}
                    type="button"
                    onClick={() => setActiveRoomId(room.id)}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition cursor-pointer ${
                      activeRoomId === room.id
                        ? "bg-[#c8f560] text-[#173f2b]"
                        : "text-white/65 hover:text-white"
                    }`}
                  >
                    {room.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-3.5 flex items-center justify-between text-[11px] text-white/60">
              <span>{activeRoom.activity}</span>
              <span className="rounded-full bg-white/10 px-2.5 py-0.5 font-semibold text-[#c8f560]">
                {activeRoom.occupancy}
              </span>
            </div>

            <div className="mt-3 grid gap-2.5">
              {activeRoom.members.map((person) => (
                <div
                  key={person.name}
                  className="flex items-center justify-between rounded-2xl border border-white/[.08] bg-black/25 px-3.5 py-2.5 transition"
                >
                  <div className="flex items-center gap-3">
                    <span
                      className="grid h-8 w-8 place-items-center rounded-xl text-xs font-extrabold shadow-sm"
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
                  <span className="rounded-lg bg-white/[.07] px-2.5 py-1 text-[11px] font-medium text-white/80">
                    {person.status}
                  </span>
                </div>
              ))}
            </div>

            <div className="mt-4 flex flex-wrap gap-2 pt-1 text-[11px] font-medium text-white/75">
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

        {/* Bottom Trust Strip */}
        <div className="relative flex flex-wrap items-center gap-5 text-xs text-white/50">
          <span className="inline-flex items-center gap-1.5">
            <Check size={13} className="text-[#c8f560]" /> Instant Google &amp; email sign-in
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Check size={13} className="text-[#c8f560]" /> Isolated team workspaces
          </span>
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
