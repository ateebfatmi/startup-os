import { OrbitHero } from "@/components/ui/orbit-cards-hero";

const settings = {
  brand: "Mindly",
  titleLine1: "A clearer mind",
  titleLine2: "for a brighter you.",
  subtitle:
    "Mindly helps you capture ideas, organize your thoughts,\nand stay focused — all in one beautiful space.",
  primaryCta: "Get started free",
  secondaryCta: "Watch video",
  ringSeconds: 46,
};

export default function OrbitDemoPage() {
  return (
    <div className="w-full bg-background">
      <OrbitHero
        brand={settings.brand}
        titleLine1={settings.titleLine1}
        titleLine2={settings.titleLine2}
        subtitle={settings.subtitle}
        primaryCta={settings.primaryCta}
        secondaryCta={settings.secondaryCta}
        ringSeconds={settings.ringSeconds}
      />
    </div>
  );
}
