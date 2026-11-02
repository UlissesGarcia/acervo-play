import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const environmentSchema = z.enum(["sandbox", "live"]);
const claimSchema = z.object({ token: z.string().regex(/^[a-f0-9]{64}$/), environment: environmentSchema });

export const beginCheckout = createServerFn({ method: "POST" })
  .inputValidator((value) => z.object({ environment: environmentSchema }).parse(value))
  .handler(async ({ data }) => {
    const { paymentApi, tokenHash } = await import("@/lib/payments.server");
    const prices = await paymentApi(data.environment, "/prices?external_id=acervo_play_renewal_monthly");
    const price = prices.data?.[0];
    if (!price || price.unit_price?.amount !== "3990" || price.unit_price?.currency_code !== "BRL") throw new Error("Oferta ainda não disponível neste ambiente");
    const discounts = await paymentApi(data.environment, "/discounts?per_page=200");
    const discount = discounts.data?.find((row: { custom_data?: { campaign?: string }; amount: string; currency_code: string; maximum_recurring_intervals: number; restrict_to?: string[] }) => row.custom_data?.campaign === "acervo_play_first_year" && row.amount === "2000" && row.currency_code === "BRL" && row.maximum_recurring_intervals === 12 && row.restrict_to?.includes(price.id));
    if (!discount) throw new Error("Desconto ainda não disponível neste ambiente");
    const token = Array.from(crypto.getRandomValues(new Uint8Array(32)), byte => byte.toString(16).padStart(2,"0")).join("");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const order = await supabaseAdmin.from("checkout_orders").insert({ token_hash: await tokenHash(token), environment: data.environment }).select("id").single();
    if (order.error || !order.data) throw new Error("Não foi possível preparar o pedido");
    const transaction = await paymentApi(data.environment, "/transactions", { method: "POST", body: JSON.stringify({
      items: [{ price_id: price.id, quantity: 1 }], discount_id: discount.id, collection_mode: "automatic", custom_data: { orderId: order.data.id },
    }) });
    const saved = await supabaseAdmin.from("checkout_orders").update({ transaction_id: transaction.data.id }).eq("id", order.data.id);
    if (saved.error) throw new Error("Não foi possível salvar o pedido");
    return { token, transactionId: transaction.data.id as string };
  });

export const checkoutStatus = createServerFn({ method: "POST" })
  .inputValidator((value) => claimSchema.parse(value))
  .handler(async ({ data }) => {
    const { tokenHash } = await import("@/lib/payments.server");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: order, error } = await supabaseAdmin.from("checkout_orders").select("status,customer_email,user_id,paid_until").eq("token_hash", await tokenHash(data.token)).eq("environment", data.environment).maybeSingle();
    if (error || !order) throw new Error("Pedido não encontrado");
    return { paid: order.status === "paid" && !!order.paid_until && new Date(order.paid_until).getTime() > Date.now(), email: order.status === "paid" ? order.customer_email : null, claimed: !!order.user_id };
  });

export const registerPaidAccount = createServerFn({ method: "POST" })
  .inputValidator((value) => claimSchema.extend({ name: z.string().trim().min(1).max(100), email: z.string().trim().email().max(255), password: z.string().min(8).max(128) }).parse(value))
  .handler(async ({ data }) => {
    const { tokenHash } = await import("@/lib/payments.server");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: order } = await supabaseAdmin.from("checkout_orders").select("*").eq("token_hash", await tokenHash(data.token)).eq("environment", data.environment).single();
    if (!order || order.status !== "paid" || !order.paid_until || new Date(order.paid_until).getTime() <= Date.now()) throw new Error("Aguarde a confirmação do pagamento");
    if (order.user_id) throw new Error("Este pagamento já tem uma conta vinculada");
    if (order.customer_email?.toLowerCase() !== data.email.toLowerCase()) throw new Error("Use o mesmo e-mail informado no pagamento");
    const created = await supabaseAdmin.auth.admin.createUser({ email: data.email, password: data.password, user_metadata: { name: data.name } });
    if (created.error || !created.data.user) throw new Error("Não foi possível criar a conta. Se já possui conta, fale com o suporte para vincular o pagamento.");
    const userId = created.data.user.id;
    const linked = await supabaseAdmin.from("checkout_orders").update({ user_id: userId }).eq("id", order.id).is("user_id", null).select("id").maybeSingle();
    if (linked.error || !linked.data) {
      await supabaseAdmin.auth.admin.deleteUser(userId);
      throw new Error("Não foi possível vincular o pedido");
    }
    if (data.environment === "live") {
      const updated = await supabaseAdmin.from("profiles").update({ expires_at: order.paid_until }).eq("id", userId);
      if (updated.error) throw new Error("Conta criada; contate o suporte para liberar o acesso");
    }
    await supabaseAdmin.auth.resetPasswordForEmail(data.email, { redirectTo: `${process.env["SITE_URL"] || "https://acervoplay.app"}/reset-password` });
    return { ok: true, testMode: data.environment === "sandbox" };
  });