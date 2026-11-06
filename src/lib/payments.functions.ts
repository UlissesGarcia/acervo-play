import { createServerFn } from "@tanstack/react-start";
import { getRequestUrl } from "@tanstack/react-start/server";
import { z } from "zod";

const environmentSchema = z.enum(["sandbox", "live"]);
const claimSchema = z.object({ token: z.string().regex(/^[a-f0-9]{64}$/), environment: environmentSchema });

export const PRICE_ID = "acervo_play_monthly";
const OFFER_AMOUNT_CENTS = 1990;

async function hashToken(token: string) {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, "0")).join("");
}

export const beginCheckout = createServerFn({ method: "POST" })
  .inputValidator((value) => z.object({ environment: environmentSchema }).parse(value))
  .handler(async ({ data }) => {
    const { createStripeClient, getStripeErrorMessage } = await import("@/lib/stripe.server");
    const stripe = createStripeClient(data.environment);
    try {
      const prices = await stripe.prices.list({ lookup_keys: [PRICE_ID] });
      const price = prices.data[0];
      if (!price || price.unit_amount !== OFFER_AMOUNT_CENTS || price.currency !== "brl" || price.type !== "recurring") {
        throw new Error("Oferta ainda não disponível neste ambiente");
      }
      const token = Array.from(crypto.getRandomValues(new Uint8Array(32)), (byte) => byte.toString(16).padStart(2, "0")).join("");
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const order = await supabaseAdmin
        .from("checkout_orders")
        .insert({ token_hash: await hashToken(token), environment: data.environment })
        .select("id")
        .single();
      if (order.error || !order.data) throw new Error("Não foi possível preparar o pedido");
      const session = await stripe.checkout.sessions.create({
        line_items: [{ price: price.id, quantity: 1 }],
        mode: "subscription",
        ui_mode: "embedded_page",
        return_url: `${getRequestUrl().origin}/checkout/success`,
        locale: "pt-BR",
        metadata: { orderId: order.data.id },
        subscription_data: { metadata: { orderId: order.data.id } },
      });
      if (!session.client_secret) throw new Error("Pagamento indisponível no momento");
      const saved = await supabaseAdmin.from("checkout_orders").update({ transaction_id: session.id }).eq("id", order.data.id);
      if (saved.error) throw new Error("Não foi possível salvar o pedido");
      return { token, clientSecret: session.client_secret };
    } catch (error) {
      if (error instanceof Error && !("type" in error)) throw error;
      throw new Error(getStripeErrorMessage(error));
    }
  });

export const checkoutStatus = createServerFn({ method: "POST" })
  .inputValidator((value) => claimSchema.parse(value))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: order, error } = await supabaseAdmin
      .from("checkout_orders")
      .select("status,customer_email,user_id,paid_until")
      .eq("token_hash", await hashToken(data.token))
      .eq("environment", data.environment)
      .maybeSingle();
    if (error || !order) throw new Error("Pedido não encontrado");
    return {
      paid: order.status === "paid" && !!order.paid_until && new Date(order.paid_until).getTime() > Date.now(),
      email: order.status === "paid" ? order.customer_email : null,
      claimed: !!order.user_id,
    };
  });

export const registerPaidAccount = createServerFn({ method: "POST" })
  .inputValidator((value) =>
    claimSchema
      .extend({ name: z.string().trim().min(1).max(100), email: z.string().trim().email().max(255), password: z.string().min(8).max(128) })
      .parse(value),
  )
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: order } = await supabaseAdmin
      .from("checkout_orders")
      .select("*")
      .eq("token_hash", await hashToken(data.token))
      .eq("environment", data.environment)
      .single();
    if (!order || order.status !== "paid" || !order.paid_until || new Date(order.paid_until).getTime() <= Date.now()) {
      throw new Error("Aguarde a confirmação do pagamento");
    }
    if (order.user_id) throw new Error("Este pagamento já tem uma conta vinculada");
    if (order.customer_email?.toLowerCase() !== data.email.toLowerCase()) {
      throw new Error("Use o mesmo e-mail informado no pagamento");
    }
    const created = await supabaseAdmin.auth.admin.createUser({
      email: data.email,
      password: data.password,
      user_metadata: { name: data.name },
    });
    if (created.error || !created.data.user) {
      console.error("registerPaidAccount createUser failed:", created.error?.message, created.error?.code, created.error?.status);
      throw new Error("Não foi possível criar a conta. Se já possui conta, fale com o suporte para vincular o pagamento.");
    }
    const userId = created.data.user.id;
    const linked = await supabaseAdmin
      .from("checkout_orders")
      .update({ user_id: userId })
      .eq("id", order.id)
      .is("user_id", null)
      .select("id")
      .maybeSingle();
    if (linked.error || !linked.data) {
      await supabaseAdmin.auth.admin.deleteUser(userId);
      throw new Error("Não foi possível vincular o pedido");
    }
    if (data.environment === "live") {
      const updated = await supabaseAdmin.from("profiles").update({ expires_at: order.paid_until }).eq("id", userId);
      if (updated.error) throw new Error("Conta criada; contate o suporte para liberar o acesso");
    }
    return { ok: true, testMode: data.environment === "sandbox" };
  });
