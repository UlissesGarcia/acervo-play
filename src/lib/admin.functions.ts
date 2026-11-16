import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { adminRoleChangeError, sortUserAccesses } from "@/lib/admin-access";
import { activityTotals } from "@/lib/reading-activity";

async function assertAdmin(supabase: any, userId: string) {
  const { data } = await supabase.rpc("has_role", { _user_id: userId, _role: "admin" });
  if (!data) throw new Error("Apenas administradores");
}

export const getReadingOverview = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.supabase, context.userId);
    const { data: profiles, error } = await context.supabase.from("profiles").select("id, name, email, owner_id").order("name");
    if (error) throw new Error("Não foi possível carregar os perfis.");
    type BookIdentity = { title: string; author: string | null };
    const progress: { user_id: string; book_id: string; page: number; total_pages: number | null; updated_at: string; books: BookIdentity | null }[] = [];
    const activity: { user_id: string; book_id: string; seconds: number; pages: number[]; updated_at: string; books: BookIdentity | null }[] = [];
    for (let offset = 0; ; offset += 1000) {
      const result = await context.supabase.from("reading_progress").select("user_id, book_id, page, total_pages, updated_at, books(title, author)").order("user_id").order("book_id").range(offset, offset + 999);
      if (result.error) throw new Error("Não foi possível carregar as leituras.");
      progress.push(...(result.data ?? []));
      if ((result.data?.length ?? 0) < 1000) break;
    }
    for (let offset = 0; ; offset += 1000) {
      const result = await context.supabase.from("reading_activity").select("user_id, book_id, seconds, pages, updated_at, books(title, author)").order("id").range(offset, offset + 999);
      if (result.error) throw new Error("Não foi possível carregar o tempo de leitura.");
      activity.push(...(result.data ?? []));
      if ((result.data?.length ?? 0) < 1000) break;
    }
    return (profiles ?? []).map((profile) => {
      const userProgress = progress.filter((row) => row.user_id === profile.id);
      const userActivity = activity.filter((row) => row.user_id === profile.id);
      const bookIds = new Set([...userProgress.map((row) => row.book_id), ...userActivity.map((row) => row.book_id)]);
      return { ...profile, readings: [...bookIds].map((bookId) => {
        const saved = userProgress.find((row) => row.book_id === bookId);
        const sessions = userActivity.filter((row) => row.book_id === bookId);
        const book = saved?.books ?? sessions[0]?.books;
        return { bookId, title: book?.title ?? "Livro indisponível", author: book?.author, page: saved?.page ?? null, totalPages: saved?.total_pages ?? null, ...activityTotals(sessions), updatedAt: [saved?.updated_at, ...sessions.map((row) => row.updated_at)].filter((date): date is string => !!date).sort().at(-1) ?? null };
      }).sort((a, b) => (b.updatedAt ?? "").localeCompare(a.updatedAt ?? "")) };
    });
  });

export const getUserAccesses = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.supabase, context.userId);
    const { data: profiles, error: profileError } = await context.supabase
      .from("profiles").select("id, name, email, owner_id");
    if (profileError) throw new Error("Não foi possível carregar os usuários.");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const lastLogins = new Map<string, string | null>();
    for (let page = 1; ; page++) {
      const { data, error } = await supabaseAdmin.auth.admin.listUsers({ page, perPage: 1000 });
      if (error) throw new Error("Não foi possível carregar os últimos acessos.");
      for (const user of data.users) lastLogins.set(user.id, user.last_sign_in_at ?? null);
      if (data.users.length < 1000) break;
    }
    return sortUserAccesses((profiles ?? []).map((profile) => ({
      id: profile.id,
      name: profile.name,
      email: profile.email,
      family: !!profile.owner_id,
      lastSignInAt: lastLogins.get(profile.id) ?? null,
    })));
  });

export const createMember = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z.object({
      email: z.string().email(),
      password: z.string().min(6),
      name: z.string().min(1).max(100),
      plan: z.enum(["mensal", "anual"]).optional(),
      ownerId: z.string().uuid().optional(),
      role: z.enum(["user", "admin"]).optional(),
    }).parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    const isAdmin = data.role === "admin";
    if (isAdmin && data.ownerId) throw new Error("Perfis familiares não podem ser administradores");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    if (data.ownerId) {
      const { count } = await supabaseAdmin.from("profiles").select("id", { count: "exact", head: true }).eq("owner_id", data.ownerId);
      if ((count ?? 0) >= 3) throw new Error("Limite de 3 perfis familiares atingido");
    }
    const exp = new Date();
    if (data.plan === "anual") exp.setFullYear(exp.getFullYear() + 1);
    else exp.setMonth(exp.getMonth() + 1);
    const { data: created, error } = await supabaseAdmin.auth.admin.createUser({
      email: data.email,
      password: data.password,
      email_confirm: true,
      user_metadata: {
        name: data.name,
        owner_id: data.ownerId ?? "",
        plan: data.plan ?? "mensal",
        expires_at: data.ownerId || isAdmin ? "" : exp.toISOString(),
      },
    });
    if (error) throw new Error(error.message);
    if (!created.user) throw new Error("Não foi possível criar a conta");
    const { error: profileError } = await supabaseAdmin.from("profiles").update({
      owner_id: data.ownerId ?? null,
      plan: data.plan ?? "mensal",
      expires_at: data.ownerId || isAdmin ? null : exp.toISOString(),
    }).eq("id", created.user.id);
    if (profileError) {
      await supabaseAdmin.auth.admin.deleteUser(created.user.id);
      throw new Error("Não foi possível liberar a conta");
    }
    if (isAdmin) {
      const { error: roleError } = await supabaseAdmin.from("user_roles").insert({ user_id: created.user.id, role: "admin" });
      if (roleError) {
        await supabaseAdmin.auth.admin.deleteUser(created.user.id);
        throw new Error("Não foi possível tornar a conta administradora");
      }
    }
    return { ok: true };
  });

export const setMemberAccess = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ id: z.string().uuid(), active: z.boolean() }).parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    if (data.id === context.userId) throw new Error("Você não pode bloquear a si mesmo");
    const { data: targetAdmin, error: roleError } = await context.supabase.rpc("has_role", { _user_id: data.id, _role: "admin" });
    if (roleError) throw new Error("Não foi possível verificar a conta.");
    if (targetAdmin) throw new Error("Contas administradoras não podem ser bloqueadas");
    const { data: profile, error } = await context.supabase.from("profiles").update({ active: data.active }).eq("id", data.id).select("id").single();
    if (error || !profile) throw new Error("Não foi possível alterar o acesso.");
    return { ok: true };
  });

export const deleteMember = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    if (data.id === context.userId) throw new Error("Você não pode excluir a si mesmo");
    const { data: targetAdmin, error: roleError } = await context.supabase.rpc("has_role", { _user_id: data.id, _role: "admin" });
    if (roleError) throw new Error("Não foi possível verificar a conta.");
    if (targetAdmin) throw new Error("Remova o acesso de administrador antes de excluir esta conta");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: kids } = await supabaseAdmin.from("profiles").select("id").eq("owner_id", data.id);
    for (const k of kids ?? []) await supabaseAdmin.auth.admin.deleteUser(k.id);
    const { error } = await supabaseAdmin.auth.admin.deleteUser(data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const setMemberPassword = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ id: z.string().uuid(), password: z.string().min(6) }).parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.auth.admin.updateUserById(data.id, { password: data.password });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const setMemberAdmin = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ id: z.string().uuid(), admin: z.boolean() }).parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    const [{ data: profile, error: profileError }, { data: admins, error: adminsError }] = await Promise.all([
      context.supabase.from("profiles").select("id, owner_id").eq("id", data.id).maybeSingle(),
      context.supabase.from("user_roles").select("user_id").eq("role", "admin"),
    ]);
    if (profileError || adminsError) throw new Error("Não foi possível verificar a conta.");
    if (!profile) throw new Error("Conta não encontrada");
    const adminIds = new Set((admins ?? []).map((row) => row.user_id));
    const refusal = adminRoleChangeError({
      actorId: context.userId,
      targetId: data.id,
      makeAdmin: data.admin,
      targetIsFamily: !!profile.owner_id,
      targetIsAdmin: adminIds.has(data.id),
      adminCount: adminIds.size,
    });
    if (refusal) throw new Error(refusal);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = data.admin
      ? await supabaseAdmin.from("user_roles").insert({ user_id: data.id, role: "admin" })
      : await supabaseAdmin.from("user_roles").delete().eq("user_id", data.id).eq("role", "admin");
    if (error) throw new Error("Não foi possível alterar o acesso de administrador.");
    if (data.admin) await supabaseAdmin.from("profiles").update({ active: true }).eq("id", data.id);
    return { ok: true };
  });
