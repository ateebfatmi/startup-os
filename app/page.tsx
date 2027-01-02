import { OrbitHero } from "@/components/ui/orbit-cards-hero";
import {
  CREWVILLA_BADGE_TEXT,
  CREWVILLA_CORNER_TAGLINE,
  CREWVILLA_LEFT_CARD,
  CREWVILLA_ORBIT_CARDS,
  CREWVILLA_ORBIT_NAV,
  CREWVILLA_RIGHT_CARD,
} from "@/lib/hero-config";
import { getDynamicHeroStats } from "@/lib/hero-stats";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const stats = await getDynamicHeroStats();

  return (
    <main className="min-h-screen w-full bg-[#fbfaf7]">
      <OrbitHero
        brand="CrewVilla"
        titleLine1="A shared office"
        titleLine2="for a closer team."
        subtitle={"CrewVilla brings your startup into one persistent 3D headquarters,\nwith proximity audio, live rooms, and project workflows."}
        primaryCta="Get started free"
        primaryHref="/sign-up"
        secondaryCta="Try live demo"
        secondaryHref="/office?demo=true"
        appLabel="Sign in"
        appHref="/login"
        navItems={CREWVILLA_ORBIT_NAV}
        leftCard={CREWVILLA_LEFT_CARD}
        rightCard={CREWVILLA_RIGHT_CARD}
        badgeText={CREWVILLA_BADGE_TEXT}
        trustedText={stats.trustedText}
        cornerTagline={CREWVILLA_CORNER_TAGLINE}
        orbitCards={CREWVILLA_ORBIT_CARDS}
        ringSeconds={46}
      />
    </main>
  );
}
