"use client";

import { Check, CreditCard, Loader2, ShieldCheck, Sparkles, Users } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { hasSupabaseConfig } from "@/lib/supabase/client";
import { isLocalWorkspaceId } from "./workspace-service";

type Billing = {
  plan: "free" | "pro" | "business";
  status: string;
  seats: number;
  current_period_end: string | null;
  cancel_at_period_end: boolean;
};

const plans = [
  {
    id: "free" as const,
    name: "Free",
    monthlyPrice: 0,
    description: "For small teams exploring CrewVilla",
    features: ["Up to 5 team members", "1 persistent office", "Basic avatars & proximity audio", "Channels & DMs"],
    checkoutable: false,
  },
  {
    id: "pro" as const,
    name: "Pro",
    monthlyPrice: 12,
    description: "For focused startup teams",
    features: ["Unlimited members & rooms", "Custom office builder & files", "Unlimited huddles & screen share", "OKRs, whiteboard & activity"],
    checkoutable: true,
  },
  {
    id: "business" as const,
    name: "Business",
    monthlyPrice: 24,
    description: "For scaling organizations",
    features: ["Everything in Pro", "Role-based room permissions", "Custom branding & audit logs", "Priority support & controls"],
    checkoutable: true,
  },
];

export function BillingView({ workspaceId, canManage }: { workspaceId: string; canManage: boolean }) {
  const isLocalDemo = !hasSupabaseConfig || isLocalWorkspaceId(workspaceId);
  const initialSeats = (() => {
    if (typeof window === "undefined") return 1;
    const saved = Number(window.localStorage.getItem("crewvilla-team-size") || "1");
    return Number.isFinite(saved) && saved >= 1 ? Math.round(saved) : 1;
  })();

  const [billing, setBilling] = useState<Billing>({
    plan: "free",
    status: isLocalDemo ? "active (local)" : "inactive",
    seats: initialSeats,
    current_period_end: null,
    cancel_at_period_end: false,
  });
  const [seatEstimate, setSeatEstimate] = useState<number>(initialSeats);
  const [annual, setAnnual] = useState(true);
  const [loading, setLoading] = useState(!isLocalDemo);
  const [working, setWorking] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isLocalDemo) {
      setLoading(false);
      return;
    }
    let active = true;
    setLoading(true);
    void fetch(`/api/billing/status?workspaceId=${encodeURIComponent(workspaceId)}`, { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) throw new Error("Could not load billing");
        return response.json();
      })
      .then((body) => {
        if (active) {
          setBilling(body.billing);
          setSeatEstimate(Math.max(1, body.billing?.seats || initialSeats));
        }
      })
      .catch((cause) => {
        if (active) setError(cause instanceof Error ? cause.message : "Could not load billing");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [initialSeats, isLocalDemo, workspaceId]);

  const checkout = async (plan: "pro" | "business") => {
    setWorking(plan);
    setError(null);
    try {
      const response = await fetch("/api/billing/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ workspaceId, plan, seats: Math.max(1, seatEstimate) }),
      });
      const body = (await response.json().catch(() => ({}))) as { url?: string; error?: string };
      if (!response.ok || !body.url) throw new Error(body.error || "Checkout failed");
      window.location.assign(body.url);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Checkout failed");
      setWorking(null);
    }
  };

  const portal = async () => {
    setWorking("portal");
    setError(null);
    try {
      const response = await fetch("/api/billing/portal", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ workspaceId }),
      });
      const body = (await response.json().catch(() => ({}))) as { url?: string; error?: string };
      if (!response.ok || !body.url) throw new Error(body.error || "Portal failed");
      window.location.assign(body.url);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Portal failed");
      setWorking(null);
    }
  };

  const periodLabel = billing.current_period_end
    ? `${billing.cancel_at_period_end ? " · Ends " : " · Renews "}${new Date(billing.current_period_end).toLocaleDateString()}`
    : "";

  return (
    <div className="mx-auto max-w-6xl space-y-7 p-4 md:p-7">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-bold tracking-[.18em] text-[#4b7a5e]">
            <CreditCard size={15} /> BILLING &amp; PLAN
          </div>
          <h2 className="mt-2 text-3xl font-bold">Invest in your team’s operating system</h2>
          <p className="mt-1 text-sm text-[#68736b]">Subscription state is synchronized from signed Stripe webhooks.</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2 rounded-xl border border-black/10 bg-white px-3 py-1.5 text-xs font-semibold text-[#526057]">
            <Users size={14} className="text-[#4b7a5e]" />
            Seats:
            <input
              type="number"
              min={1}
              max={5000}
              aria-label="Seat count"
              value={seatEstimate}
              onChange={(e) => setSeatEstimate(Math.max(1, Math.min(5000, Number(e.target.value) || 1)))}
              className="w-14 bg-transparent font-bold text-[#17211b] outline-none"
            />
          </label>
          <div className="flex rounded-xl border border-black/10 bg-white p-0.5 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setAnnual(false)}
              className={`cursor-pointer rounded-lg px-3 py-1.5 ${!annual ? "bg-[#173f2b] text-[#c8f560]" : "text-[#526057]"}`}
            >
              Monthly
            </button>
            <button
              type="button"
              onClick={() => setAnnual(true)}
              className={`cursor-pointer rounded-lg px-3 py-1.5 ${annual ? "bg-[#173f2b] text-[#c8f560]" : "text-[#526057]"}`}
            >
              Annual (-20%)
            </button>
          </div>
        </div>
      </div>

      {isLocalDemo && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
          Billing checkout is disabled in local/preview mode. Connect Supabase and Stripe production settings to enable live checkout.
        </div>
      )}
      {!canManage && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
          Only workspace owners and admins can manage billing.
        </div>
      )}
      {error && <div className="rounded-2xl bg-red-50 p-4 text-sm text-red-800">{error}</div>}

      {loading ? (
        <div className="grid place-items-center p-16">
          <Loader2 className="animate-spin" />
        </div>
      ) : (
        <>
          <section className="flex flex-wrap items-center justify-between gap-4 rounded-[24px] bg-[#173f2b] p-5 text-white">
            <div>
              <div className="text-xs uppercase text-white/55">Current plan</div>
              <div className="mt-1 text-2xl font-bold capitalize">{billing.plan}</div>
              <div className="mt-1 text-xs text-white/60">
                {billing.status} · {billing.seats} seat{billing.seats === 1 ? "" : "s"}
                {periodLabel}
              </div>
            </div>
            {billing.plan !== "free" && (
              <Button onClick={() => void portal()} disabled={!canManage || working === "portal"} className="bg-[#c8f560] text-[#173f2b]">
                Manage subscription
              </Button>
            )}
          </section>

          <div className="grid gap-4 md:grid-cols-3">
            {plans.map((plan) => {
              const unitPrice = annual ? Math.round(plan.monthlyPrice * 0.8) : plan.monthlyPrice;
              const estTotal = unitPrice * seatEstimate;
              const isCurrent = billing.plan === plan.id;
              return (
                <article key={plan.id} className="flex flex-col rounded-[24px] border border-black/[.08] bg-[#fffdf7] p-6">
                  <div className="flex items-start justify-between">
                    <div>
                      <h3 className="text-xl font-bold">{plan.name}</h3>
                      <p className="mt-1 text-sm text-[#68736b]">{plan.description}</p>
                    </div>
                    {plan.id === "pro" ? <Sparkles className="text-[#4b7a5e]" /> : <ShieldCheck className="text-[#4b7a5e]" />}
                  </div>
                  <div className="mt-6">
                    <span className="text-4xl font-bold">${unitPrice}</span>
                    <span className="text-sm text-[#68736b]"> / seat / month</span>
                    {unitPrice > 0 && (
                      <div className="mt-1 text-xs font-medium text-[#4b7a5e]">
                        Est. ${estTotal.toLocaleString()}/mo for {seatEstimate} seat{seatEstimate === 1 ? "" : "s"}
                      </div>
                    )}
                  </div>
                  <ul className="mt-5 flex-1 space-y-2">
                    {plan.features.map((feature) => (
                      <li key={feature} className="flex items-center gap-2 text-sm">
                        <Check size={15} className="text-[#4b7a5e]" /> {feature}
                      </li>
                    ))}
                  </ul>
                  <Button
                    className="mt-6 w-full"
                    variant={isCurrent ? "outline" : "solid"}
                    disabled={!plan.checkoutable || isLocalDemo || !canManage || isCurrent || working !== null}
                    onClick={() => {
                      if (plan.id === "pro" || plan.id === "business") void checkout(plan.id);
                    }}
                  >
                    {working === plan.id ? <Loader2 className="animate-spin" size={17} /> : null}
                    {isCurrent ? "Current plan" : `Choose ${plan.name}`}
                  </Button>
                </article>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
