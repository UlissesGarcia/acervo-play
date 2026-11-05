import { createFileRoute } from "@tanstack/react-router";
import type { StripeEnv } from "@/lib/stripe.server";

type Admin = Awaited<ReturnType<typeof getAdmin>>;
async function getAdmin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

// Period end of a subscription: dahlia puts it on the item, older payloads
// on the subscription itself.
function subscriptionPeriodEnd(subscription: any): string | null {
  const end = subscription?.items?.data?.[0]?.current_period_end ?? subscription?.current_period_end;
  return end ? new Date(end * 1000).toISOString() : null;
}

async function markOrderPaid(
  admin: Admin,
  env: StripeEnv,
  match: { sessionId?: string; subscriptionId?: string },
  fields: { subscriptionId: string; customerEmail: string | null; paidUntil: string },
) {
  let query = admin.from("checkout_orders").select("id,user_id,paid_until").eq("environment", env);
  const found = match.sessionId
    ? await query.eq("transaction_id", match.sessionId).maybeSingle()
    : await query.eq("subscription_id", match.subscriptionId!).maybeSingle();
  if (found.error) throw found.error;
  const order = found.data;
  if (!order) return;
  if (order.paid_until && new Date(order.paid_until) >= new Date(fields.paidUntil)) return;
  const update = await admin
    .from("checkout_orders")
    .update({
      status: "paid",
      subscription_id: fields.subscriptionId,
      customer_email: fields.customerEmail,
      paid_until: fields.paidUntil,
    })
    .eq("id", order.id);
  if (update.error) throw update.error;
  // Only live payments extend reader access; sandbox never unlocks books.
  if (env === "live" && order.user_id) {
    const profile = await admin.from("profiles").update({ expires_at: fields.paidUntil }).eq("id", order.user_id);
    if (profile.error) throw profile.error;
  }
}

async function handleCheckoutCompleted(env: StripeEnv, session: any) {
  if (session.payment_status === "unpaid") return;
  if (session.mode !== "subscription" || !session.subscription) return;
  const { createStripeClient } = await import("@/lib/stripe.server");
  const stripe = createStripeClient(env);
  const subscription = await stripe.subscriptions.retrieve(session.subscription as string);
  const paidUntil = subscriptionPeriodEnd(subscription);
  if (!paidUntil) throw new Error("Missing paid period");
  const price = subscription.items?.data?.[0]?.price;
  const priceKey = price?.lookup_key ?? price?.metadata?.["lovable_external_id"];
  if (priceKey !== "acervo_play_monthly") return;
  const admin = await getAdmin();
  await markOrderPaid(admin, env, { sessionId: session.id }, {
    subscriptionId: subscription.id,
    customerEmail: session.customer_details?.email ?? session.customer_email ?? null,
    paidUntil,
  });
}

async function handleInvoicePaid(env: StripeEnv, invoice: any) {
  const subscriptionId = typeof invoice.subscription === "string" ? invoice.subscription : invoice.subscription?.id;
  if (!subscriptionId) return;
  const { createStripeClient } = await import("@/lib/stripe.server");
  const stripe = createStripeClient(env);
  const subscription = await stripe.subscriptions.retrieve(subscriptionId);
  const paidUntil = subscriptionPeriodEnd(subscription);
  if (!paidUntil) throw new Error("Missing paid period");
  const admin = await getAdmin();
  await markOrderPaid(admin, env, { subscriptionId }, {
    subscriptionId,
    customerEmail: invoice.customer_email ?? null,
    paidUntil,
  });
}

export const Route = createFileRoute("/api/public/payments/webhook")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const rawEnv = new URL(request.url).searchParams.get("env");
        if (rawEnv !== "sandbox" && rawEnv !== "live") {
          return Response.json({ received: true, ignored: "invalid env" });
        }
        const env: StripeEnv = rawEnv;
        try {
          const { verifyWebhook } = await import("@/lib/stripe.server");
          const event = await verifyWebhook(request, env);
          switch (event.type) {
            case "checkout.session.completed":
            case "checkout.session.async_payment_succeeded":
              await handleCheckoutCompleted(env, event.data.object);
              break;
            case "invoice.paid":
              await handleInvoicePaid(env, event.data.object);
              break;
            default:
              break;
          }
          return Response.json({ received: true });
        } catch (error) {
          console.error("Payment webhook failed:", error instanceof Error ? error.message : "unknown");
          return new Response("Webhook error", { status: 400 });
        }
      },
    },
  },
});
