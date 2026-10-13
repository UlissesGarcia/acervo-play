import { supabase } from "@/integrations/supabase/client";

export async function getMe() {
  const { data: u } = await supabase.auth.getUser();
  if (!u.user) return null;
  const [{ data: profile }, { data: roles }, { data: access }] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", u.user.id).maybeSingle(),
    supabase.from("user_roles").select("role").eq("user_id", u.user.id),
    supabase.rpc("has_access", { _uid: u.user.id }),
  ]);
  return {
    user: u.user,
    profile,
    isAdmin: !!roles?.some((r) => r.role === "admin"),
    hasAccess: !!access,
  };
}

export async function signOut() {
  await supabase.auth.signOut();
  window.location.href = "/auth";
}
