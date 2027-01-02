import type { OrbitFloatingCard, OrbitNavItem, OrbitRingCard } from "@/components/ui/orbit-cards-hero";

export const CREWVILLA_ORBIT_NAV: OrbitNavItem[] = [
  { label: "3D Office", href: "/office?demo=true" },
  { label: "Huddles", href: "/office?demo=true" },
  { label: "Workspace OS", href: "/office?demo=true", active: true },
  { label: "Sign up", href: "/sign-up" },
];

export const CREWVILLA_ORBIT_CARDS: OrbitRingCard[] = [
  { title: "3D Office", subtitle: "Walk rooms in real time." },
  { title: "Proximity", subtitle: "Spatial 3m voice zones." },
  { title: "Plan & Ship", subtitle: "Track sprints together." },
  { title: "Huddles", subtitle: "Instant room video." },
  { title: "Whiteboard", subtitle: "Live team canvas." },
  { title: "AI Copilot", subtitle: "Workspace intelligence." },
];

export const CREWVILLA_LEFT_CARD: OrbitFloatingCard = {
  title: "Proximity audio\nby default.",
  description: "Walk up to talk,\nstep away to focus.",
};

export const CREWVILLA_RIGHT_CARD: OrbitFloatingCard = {
  title: "Your whole team,\nin one HQ.",
  description: "Rooms, tasks, and\nlive huddles synced.",
};

export const CREWVILLA_BADGE_TEXT = "CREWVILLA • WORKSPACE OS —";
export const CREWVILLA_CORNER_TAGLINE = "One HQ.\nZero friction.";
