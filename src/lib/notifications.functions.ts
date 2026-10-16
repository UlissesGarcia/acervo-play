import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const getSubscriptionNotice = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const [{ data: profile, error }, { data: isAdmin, error: roleError }] = await Promise.all([
      context.supabase.from("profiles").select("active, expires_at, owner_id").eq("id", context.userId).maybeSingle(),
      context.supabase.rpc("has_role", { _user_id: context.userId, _role: "admin" }),
    ]);
    if (error || roleError) throw new Error("Não foi possível consultar o vencimento.");
    if (!profile || isAdmin) return { userId: context.userId, active: false, expiresAt: null };
    if (profile.owner_id) {
      // Only the verified caller's stored family owner may be read, and only
      // subscription fields are returned; never accept an owner ID from input.
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const { data: owner, error: ownerError } = await supabaseAdmin.from("profiles").select("active, expires_at").eq("id", profile.owner_id).maybeSingle();
      if (ownerError) throw new Error("Não foi possível consultar o vencimento.");
      return { userId: context.userId, active: profile.active && !!owner?.active, expiresAt: owner?.expires_at ?? null };
    }
    return { userId: context.userId, active: profile.active, expiresAt: profile.expires_at };
  });