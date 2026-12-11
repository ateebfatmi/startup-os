import { NextResponse } from "next/server";
import type Stripe from "stripe";
import { createStripeClient } from "@/lib/stripe";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

const status = (value: Stripe.Subscription.Status) => value === "active" || value === "trialing" || value === "past_due" || value === "unpaid" ? value : value === "canceled" ? "cancelled" : "inactive";

export async function POST(request: Request) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  const signature = request.headers.get("stripe-signature");
  if (!secret || !signature) return NextResponse.json({ error: "Webhook is not configured" }, { status: 503 });
  let stripe: ReturnType<typeof createStripeClient>;
  try { stripe = createStripeClient(); }
  catch { return NextResponse.json({ error: "Webhook is not configured" }, { status: 503 }); }
  let event: Stripe.Event;
  try { event = stripe.webhooks.constructEvent(await request.text(), signature, secret); }
  catch { return NextResponse.json({ error: "Invalid signature" }, { status: 400 }); }
  if (event.type.startsWith("customer.subscription.")) {
    const subscription = event.data.object as Stripe.Subscription;
    const workspaceId = subscription.metadata?.workspaceId;
    if (workspaceId) {
      const item = subscription.items.data[0];
      const priceId = item?.price?.id;
      const rawPlan = subscription.metadata.plan;
      const businessPriceId = process.env.STRIPE_BUSINESS_PRICE_ID;
      const plan = rawPlan === "pro" || rawPlan === "business"
        ? rawPlan
        : priceId && businessPriceId && priceId === businessPriceId
        ? "business"
        : "pro";
      const currentPeriodEnd =
        typeof item?.current_period_end === "number" && Number.isFinite(item.current_period_end)
          ? new Date(item.current_period_end * 1000).toISOString()
          : null;
      const customerId = typeof subscription.customer === "string" ? subscription.customer : subscription.customer?.id ?? null;
      const { error } = await createSupabaseAdminClient().from("workspace_billing").upsert({
        workspace_id: workspaceId,
        stripe_customer_id: customerId,
        stripe_subscription_id: subscription.id,
        plan,
        status: status(subscription.status),
        seats: item?.quantity || 1,
        current_period_end: currentPeriodEnd,
        cancel_at_period_end: subscription.cancel_at_period_end,
        updated_at: new Date().toISOString(),
      });
      if (error) {
        console.error("Stripe subscription update could not be persisted", { code: error.code, eventId: event.id });
        return NextResponse.json({ error: "Subscription update could not be persisted" }, { status: 500 });
      }
    }
  }
  return NextResponse.json({ received: true });
}
