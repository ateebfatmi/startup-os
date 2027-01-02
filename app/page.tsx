import { OrbitHero } from "@/components/ui/orbit-cards-hero";

export default function HomePage() {
  return (
    <main className="min-h-screen w-full bg-[#ECEBE4]">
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
        ringSeconds={46}
      />
    </main>
  );
}
