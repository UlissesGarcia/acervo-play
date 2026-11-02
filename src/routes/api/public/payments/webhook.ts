import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/public/payments/webhook")({
  server: { handlers: { POST: async ({ request }) => {
    const env = new URL(request.url).searchParams.get("env");
    if (env !== "sandbox" && env !== "live") return new Response("Invalid environment", { status: 400 });
    const { verifyPaymentSignature, paymentApi } = await import("@/lib/payments.server");
    const secret = process.env[env === "sandbox" ? "PAYMENTS_SANDBOX_WEBHOOK_SECRET" : "PAYMENTS_LIVE_WEBHOOK_SECRET"];
    const body = await request.text();
    if (!secret || !await verifyPaymentSignature(body, request.headers.get("paddle-signature"), secret)) return new Response("Invalid webhook signature", { status: 401 });
    try {
      const event = JSON.parse(body);
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      if (event.event_type === "transaction.completed") {
        const transaction = await paymentApi(env, `/transactions/${encodeURIComponent(event.data.id)}`);
        const paid = transaction.data;
        if (paid.status !== "completed" || paid.currency_code !== "BRL" || !paid.subscription_id || !paid.customer_id) return Response.json({ received: true });
        const validPrice = paid.items?.some((item: { price?: { import_meta?: { external_id?: string } } }) => item.price?.import_meta?.external_id === "acervo_play_renewal_monthly");
        if (!validPrice) return Response.json({ received: true });
        const subscription = await paymentApi(env, `/subscriptions/${encodeURIComponent(paid.subscription_id)}`);
        const end = subscription.data.current_billing_period?.ends_at;
        if (!end) throw new Error("Missing paid period");
        const customer = await paymentApi(env, `/customers/${encodeURIComponent(paid.customer_id)}`);
        const query = supabaseAdmin.from("checkout_orders").select("id,user_id,paid_until").eq("environment", env);
        const found = paid.custom_data?.orderId ? await query.eq("id", paid.custom_data.orderId).maybeSingle() : await query.eq("subscription_id", paid.subscription_id).maybeSingle();
        if (found.error) throw found.error;
        const order = found.data;
        if (order && (!order.paid_until || new Date(end) > new Date(order.paid_until))) {
          const update = await supabaseAdmin.from("checkout_orders").update({ status: "paid", subscription_id: paid.subscription_id, customer_email: customer.data.email, paid_until: end }).eq("id", order.id);
          if (update.error) throw update.error;
          if (env === "live" && order.user_id) {
            const profile = await supabaseAdmin.from("profiles").update({ expires_at: end }).eq("id", order.user_id);
            if (profile.error) throw profile.error;
          }
        }
      }
      return Response.json({ received: true });
    } catch (error) {
      console.error("Payment webhook processing failed", error instanceof Error ? error.message : "unknown");
      return new Response("Webhook processing failed", { status: 500 });
    }
  } } },
});