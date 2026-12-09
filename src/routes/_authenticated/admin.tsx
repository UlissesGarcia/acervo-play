import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { getMe } from "@/lib/session";
import { createMember, deleteMember, setMemberPassword, setMemberAccess, setMemberAdmin, sendNewBookPush } from "@/lib/admin.functions";
import { AppHeader } from "@/components/AppHeader";
import { BookCover } from "@/components/BookCover";
import { AdminUserAccesses, userAccessQueryOptions } from "@/components/AdminUserAccesses";
import { AdminReadingOverview, readingOverviewQueryOptions } from "@/components/AdminReadingOverview";
import { uploadCover, validateCover } from "@/lib/book-covers";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Trash2, UserPlus, KeyRound, CalendarPlus, ImagePlus, Star, LockKeyhole, UnlockKeyhole, ShieldCheck, ShieldOff } from "lucide-react";

export const Route = createFileRoute("/_authenticated/admin")({
  loader: async ({ context }) => {
    const me = await context.queryClient.ensureQueryData({ queryKey: ["me"], queryFn: getMe });
    if (me?.isAdmin) await Promise.all([context.queryClient.ensureQueryData(userAccessQueryOptions), context.queryClient.ensureQueryData(readingOverviewQueryOptions)]);
  },
  head: () => ({ meta: [{ title: "Administração — Acervo Play" }, { name: "description", content: "Gerencie contas e livros." }, { property: "og:title", content: "Administração — Acervo Play" }, { property: "og:description", content: "Gerencie contas e livros." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: Admin,
});

function Admin() {
  const sendNewBookPushFn = useServerFn(sendNewBookPush);
  const me = useQuery({ queryKey: ["me"], queryFn: getMe });
  if (me.isLoading) return <div className="p-10 text-center">Carregando...</div>;
  if (!me.data?.isAdmin)
    return <div className="p-10 text-center">Acesso restrito. <Link to="/biblioteca" className="underline">Voltar</Link></div>;
  return (
    <div className="min-h-screen">
      <AppHeader isAdmin />
      <main className="mx-auto max-w-6xl px-4 py-6">
        <h1 className="text-3xl font-bold">Administração</h1>
        <Tabs defaultValue="contas" className="mt-4">
          <TabsList className="h-auto flex-wrap"><TabsTrigger value="contas">Contas</TabsTrigger><TabsTrigger value="acessos">Acessos</TabsTrigger><TabsTrigger value="leituras">Leituras</TabsTrigger><TabsTrigger value="livros">Livros</TabsTrigger><TabsTrigger value="categorias">Categorias</TabsTrigger></TabsList>
          <TabsContent value="contas"><Accounts /></TabsContent>
          <TabsContent value="acessos"><AdminUserAccesses /></TabsContent>
          <TabsContent value="leituras"><AdminReadingOverview /></TabsContent>
          <TabsContent value="livros"><Books /></TabsContent>
          <TabsContent value="categorias"><Categories /></TabsContent>
        </Tabs>
      </main>
    </div>
  );
}

const box = "rounded-xl border bg-card p-4";

function Accounts() {
  const qc = useQueryClient();
  const create = useServerFn(createMember);
  const del = useServerFn(deleteMember);
  const setPwd = useServerFn(setMemberPassword);
  const setAccess = useServerFn(setMemberAccess);
  const setAdmin = useServerFn(setMemberAdmin);
  const me = useQuery({ queryKey: ["me"], queryFn: getMe });
  const [changingAccess, setChangingAccess] = useState<string | null>(null);
  async function toggleAccess(id: string, active: boolean) {
    if (active && !confirm("Bloquear o acesso deste usuário? Se for titular, os perfis familiares também perderão o acesso.")) return;
    setChangingAccess(id);
    try {
      await setAccess({ data: { id, active: !active } });
      await qc.invalidateQueries({ queryKey: ["profiles"] });
      toast.success(active ? "Acesso bloqueado" : "Acesso liberado");
    } catch (error) { toast.error((error as Error).message); }
    finally { setChangingAccess(null); }
  }
  const list = useQuery({
    queryKey: ["profiles"],
    queryFn: async () => (await supabase.from("profiles").select("*").order("created_at")).data ?? [],
  });
  const adminRoles = useQuery({
    queryKey: ["adminRoles"],
    queryFn: async () => {
      const { data, error } = await supabase.from("user_roles").select("user_id").eq("role", "admin");
      if (error) throw error;
      return data.map((row) => row.user_id);
    },
  });
  const adminIds = new Set(adminRoles.data ?? []);
  const [f, setF] = useState({ name: "", email: "", password: "", plan: "mensal" as "mensal" | "anual", role: "user" as "user" | "admin" });
  const [fam, setFam] = useState<Record<string, { name: string; email: string; password: string }>>({});
  const refresh = () => { qc.invalidateQueries({ queryKey: ["profiles"] }); qc.invalidateQueries({ queryKey: ["adminRoles"] }); };
  async function toggleAdmin(id: string, name: string | null, isAdmin: boolean) {
    const question = isAdmin
      ? `Remover o acesso de administrador de ${name ?? "esta conta"}? A conta volta a ser assinante e passa a depender da validade da assinatura.`
      : `Tornar ${name ?? "esta conta"} administrador? Ela terá acesso total ao painel: contas, livros, categorias e relatórios.`;
    if (!confirm(question)) return;
    await run(setAdmin({ data: { id, admin: !isAdmin } }), isAdmin ? "Acesso de administrador removido" : "Conta agora é administradora");
  }

  async function run(p: Promise<unknown>, msg: string) {
    try { await p; toast.success(msg); refresh(); return true; } catch (e) { toast.error((e as Error).message); return false; }
  }

  async function renew(id: string, plan: string, current: string | null) {
    const base = current && new Date(current) > new Date() ? new Date(current) : new Date();
    if (plan === "anual") base.setFullYear(base.getFullYear() + 1); else base.setMonth(base.getMonth() + 1);
    await run(Promise.resolve(supabase.from("profiles").update({ expires_at: base.toISOString() }).eq("id", id)).then((r) => { if (r.error) throw r.error; }), "Assinatura renovada");
  }

  const [q, setQ] = useState("");
  const [status, setStatus] = useState<"todos" | "ativos" | "inativos" | "admins">("todos");

  const all = list.data ?? [];
  const owners = all
    .filter((p) => !p.owner_id)
    .filter((p) => {
      const term = q.trim().toLowerCase();
      const matches = !term || p.name?.toLowerCase().includes(term) || p.email?.toLowerCase().includes(term);
      if (!matches) return false;
      if (status === "todos") return true;
      if (status === "admins") return adminIds.has(p.id);
      const expired = !p.expires_at || new Date(p.expires_at) < new Date();
      const isActive = p.active && !expired;
      return status === "ativos" ? isActive : !isActive;
    });

  return (
    <div className="mt-4 space-y-6">
      <div className={`${box} flex flex-wrap items-center gap-2`}>
        <Input placeholder="Buscar por nome ou e-mail..." value={q} onChange={(e) => setQ(e.target.value)} className="min-w-[200px] flex-1" />
        <select className="h-9 rounded-md border bg-background px-2 text-sm" value={status} onChange={(e) => setStatus(e.target.value as "todos" | "ativos" | "inativos" | "admins")}>
          <option value="todos">Todas</option>
          <option value="ativos">Ativas</option>
          <option value="inativos">Inativas</option>
          <option value="admins">Administradores</option>
        </select>
      </div>
      <form className={`${box} grid gap-3 md:grid-cols-6`} onSubmit={(e) => { e.preventDefault(); if (f.role === "admin" && !confirm(`Criar ${f.name} como administrador? Essa conta terá acesso total ao painel.`)) return; run(create({ data: f.role === "admin" ? { name: f.name, email: f.email, password: f.password, role: "admin" } : f }), f.role === "admin" ? "Administrador criado" : "Conta criada").then((ok) => { if (ok) setF({ ...f, name: "", email: "", password: "" }); }); }}>
        <div><Label>Nome</Label><Input required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></div>
        <div><Label>E-mail</Label><Input required type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></div>
        <div><Label>Senha</Label><Input required minLength={6} value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} /></div>
        <div><Label htmlFor="new-account-role">Tipo de conta</Label>
          <select id="new-account-role" className="h-9 w-full rounded-md border bg-background px-2 text-sm" value={f.role} onChange={(e) => setF({ ...f, role: e.target.value as "user" | "admin" })}>
            <option value="user">Assinante</option><option value="admin">Administrador</option>
          </select>
        </div>
        {f.role === "user" ? (
          <div><Label>Plano</Label>
            <select className="h-9 w-full rounded-md border bg-background px-2 text-sm" value={f.plan} onChange={(e) => setF({ ...f, plan: e.target.value as "mensal" | "anual" })}>
              <option value="mensal">Mensal</option><option value="anual">Anual</option>
            </select>
          </div>
        ) : <p className="self-end text-xs text-muted-foreground">Acesso total ao painel, sem validade.</p>}
        <Button className="self-end">{f.role === "admin" ? <ShieldCheck className="h-4 w-4" /> : <UserPlus className="h-4 w-4" />} {f.role === "admin" ? "Novo administrador" : "Nova conta"}</Button>
      </form>

      {owners.map((o) => {
        const kids = all.filter((p) => p.owner_id === o.id);
        const expired = !o.expires_at || new Date(o.expires_at) < new Date();
        const ff = fam[o.id] ?? { name: "", email: "", password: "" };
        const isAdmin = adminIds.has(o.id);
        const isMe = o.id === me.data?.user.id;
        return (
          <div key={o.id} className={box}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="font-semibold">{o.name} <span className="text-sm font-normal text-muted-foreground">{o.email}</span></p>
                <div className="mt-1 flex flex-wrap gap-2 text-xs">
                  {isAdmin ? (
                    <Badge className="gap-1"><ShieldCheck className="h-3 w-3" /> Administrador{isMe ? " (você)" : ""}</Badge>
                  ) : <>
                    <Badge variant="secondary">{o.plan}</Badge>
                    <Badge variant={expired || !o.active ? "destructive" : "default"}>
                      {!o.active ? "Bloqueada" : !o.expires_at ? "Vitalícia" : expired ? "Expirada" : `Até ${new Date(o.expires_at).toLocaleDateString("pt-BR")}`}
                    </Badge>
                  </>}
                </div>
              </div>
              <div className="flex flex-wrap gap-1">
                {!isAdmin && <>
                <select className="h-8 rounded-md border bg-background px-2 text-xs" value={o.plan}
                  onChange={(e) => run(Promise.resolve(supabase.from("profiles").update({ plan: e.target.value }).eq("id", o.id)), "Plano alterado")}>
                  <option value="mensal">Mensal</option><option value="anual">Anual</option>
                </select>
                <Button size="sm" variant="outline" onClick={() => renew(o.id, o.plan, o.expires_at)}><CalendarPlus className="h-4 w-4" /> Renovar</Button>
                </>}
                {!isMe && adminRoles.isSuccess && <Button size="sm" variant="outline" onClick={() => void toggleAdmin(o.id, o.name, isAdmin)}>{isAdmin ? <ShieldOff className="h-4 w-4" /> : <ShieldCheck className="h-4 w-4" />}{isAdmin ? "Remover ADM" : "Tornar ADM"}</Button>}
                {!isMe && !isAdmin && <Button size="sm" variant="outline" disabled={changingAccess !== null} onClick={() => void toggleAccess(o.id, o.active)}>{o.active ? <LockKeyhole className="h-4 w-4" /> : <UnlockKeyhole className="h-4 w-4" />}{o.active ? "Bloquear" : "Liberar"}</Button>}
                <PwdButton onSet={(p) => run(setPwd({ data: { id: o.id, password: p } }), "Senha alterada")} />
                {!isMe && !isAdmin && <Button size="sm" variant="ghost" title="Excluir conta" onClick={() => confirm("Excluir conta e perfis da família?") && run(del({ data: { id: o.id } }), "Excluída")}><Trash2 className="h-4 w-4 text-destructive" /></Button>}
              </div>
            </div>
            {(!isAdmin || kids.length > 0) && <div className="mt-3 border-t pt-3">
              <p className="text-xs font-semibold text-muted-foreground">FAMÍLIA ({kids.length}/3)</p>
              {kids.map((k) => (
                <div key={k.id} className="mt-2 flex flex-wrap items-center justify-between gap-2 text-sm">
                  <span className="min-w-0 break-words">{k.name} <span className="break-all text-muted-foreground">{k.email}</span> {!k.active && <Badge variant="destructive">Bloqueado</Badge>}</span>
                  <div className="flex flex-wrap gap-1">
                    <Button size="sm" variant="outline" disabled={changingAccess !== null} onClick={() => void toggleAccess(k.id, k.active)}>{k.active ? <LockKeyhole className="h-4 w-4" /> : <UnlockKeyhole className="h-4 w-4" />}{k.active ? "Bloquear" : "Liberar"}</Button>
                    <PwdButton onSet={(p) => run(setPwd({ data: { id: k.id, password: p } }), "Senha alterada")} />
                    <Button size="sm" variant="ghost" onClick={() => run(del({ data: { id: k.id } }), "Removido")}><Trash2 className="h-4 w-4 text-destructive" /></Button>
                  </div>
                </div>
              ))}
              {kids.length < 3 && !isAdmin && (
                <form className="mt-2 grid gap-2 md:grid-cols-4" onSubmit={(e) => { e.preventDefault(); run(create({ data: { ...ff, ownerId: o.id } }), "Perfil adicionado").then(() => setFam({ ...fam, [o.id]: { name: "", email: "", password: "" } })); }}>
                  <Input placeholder="Nome" required value={ff.name} onChange={(e) => setFam({ ...fam, [o.id]: { ...ff, name: e.target.value } })} />
                  <Input placeholder="E-mail" type="email" required value={ff.email} onChange={(e) => setFam({ ...fam, [o.id]: { ...ff, email: e.target.value } })} />
                  <Input placeholder="Senha" minLength={6} required value={ff.password} onChange={(e) => setFam({ ...fam, [o.id]: { ...ff, password: e.target.value } })} />
                  <Button size="sm" variant="secondary">+ Perfil familiar</Button>
                </form>
              )}
            </div>}
          </div>
        );
      })}
    </div>
  );
}

function PwdButton({ onSet }: { onSet: (p: string) => void }) {
  return (
    <Button size="sm" variant="ghost" title="Trocar senha" onClick={() => { const p = prompt("Nova senha (mín. 6):"); if (p && p.length >= 6) onSet(p); }}>
      <KeyRound className="h-4 w-4" />
    </Button>
  );
}

function Books() {
  const qc = useQueryClient();
  const cats = useQuery({ queryKey: ["cats"], queryFn: async () => (await supabase.from("categories").select("*").order("name")).data ?? [] });
  const books = useQuery({ queryKey: ["adminBooks"], queryFn: async () => (await supabase.from("books").select("*").order("created_at", { ascending: false })).data ?? [] });
  const [f, setF] = useState({ title: "", author: "", category_id: "" });
  const [file, setFile] = useState<File | null>(null);
  const [cover, setCover] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!cover) { setPreview(null); return; }
    const url = URL.createObjectURL(cover);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [cover]);

  async function upload(e: React.FormEvent) {
    e.preventDefault();
    if (!file) return;
    const form = e.currentTarget as HTMLFormElement;
    setBusy(true);
    const path = `${crypto.randomUUID()}.pdf`;
    const uploaded: string[] = [];
    try {
      const up = await supabase.storage.from("books").upload(path, file, { contentType: "application/pdf" });
      if (up.error) throw up.error;
      uploaded.push(path);
      const coverPath = cover ? await uploadCover(cover) : null;
      if (coverPath) uploaded.push(coverPath);
      const { data: insertedBook, error } = await supabase.from("books").insert({ title: f.title, author: f.author || null, category_id: f.category_id || null, file_path: path, cover_path: coverPath }).select("id").single();
      if (error) throw error;
      if (insertedBook) {
        try { await sendNewBookPushFn({ data: { bookId: insertedBook.id, title: f.title, author: f.author || null } }); }
        catch (pushError) { console.error("[Push] Livro salvo, mas o aviso não foi enviado:", pushError); }
      }
      toast.success("Livro adicionado");
      setF({ title: "", author: "", category_id: f.category_id }); setFile(null); setCover(null);
      form.reset();
      qc.invalidateQueries();
    } catch (error) {
      if (uploaded.length) await supabase.storage.from("books").remove(uploaded);
      toast.error((error as Error).message);
    } finally { setBusy(false); }
  }

  async function toggleFeatured(id: string, featured: boolean) {
    const { error } = await supabase.from("books").update({ featured: !featured }).eq("id", id);
    if (error) { toast.error(error.message); return; }
    qc.invalidateQueries({ queryKey: ["adminBooks"] });
  }

  async function remove(id: string, path: string, coverPath: string | null) {
    if (!confirm("Excluir livro?")) return;
    const { error } = await supabase.from("books").delete().eq("id", id);
    if (error) { toast.error(error.message); return; }
    await supabase.storage.from("books").remove(coverPath ? [path, coverPath] : [path]);
    qc.invalidateQueries();
  }

  return (
    <div className="mt-4 space-y-4">
      <form onSubmit={upload} className={`${box} grid gap-3 md:grid-cols-3`}>
        <div><Label>Título</Label><Input required value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></div>
        <div><Label>Autor</Label><Input value={f.author} onChange={(e) => setF({ ...f, author: e.target.value })} /></div>
        <div><Label>Categoria</Label>
          <select className="h-9 w-full rounded-md border bg-background px-2 text-sm" value={f.category_id} onChange={(e) => setF({ ...f, category_id: e.target.value })}>
            <option value="">—</option>{cats.data?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </div>
        <div><Label>Arquivo PDF</Label><Input type="file" accept="application/pdf" required onChange={(e) => setFile(e.target.files?.[0] ?? null)} /></div>
        <div className="space-y-1"><Label htmlFor="new-book-cover">Capa (opcional)</Label><Input id="new-book-cover" type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={(e) => {
          const selected = e.target.files?.[0];
          if (!selected) { setCover(null); return; }
          try { validateCover(selected); setCover(selected); } catch (error) { toast.error((error as Error).message); e.target.value = ""; setCover(null); }
        }} /><p className="text-xs text-muted-foreground">JPG, PNG ou WebP · até 5 MB</p>{preview && <img src={preview} alt="Prévia da capa" className="aspect-[2/3] w-20 rounded-md object-contain" />}</div>
        <Button className="self-end" disabled={busy}>{busy ? "Enviando..." : "Adicionar livro"}</Button>
      </form>
      <div className={box}>
        {books.data?.length === 0 && <p className="text-sm text-muted-foreground">Nenhum livro ainda.</p>}
        {books.data?.map((b) => (
          <div key={b.id} className="flex flex-wrap items-center gap-3 border-b py-3 last:border-0">
            <BookCover path={b.cover_path} title={b.title} compact />
            <div className="min-w-0 flex-1 break-words text-sm"><b>{b.title}</b><p className="text-muted-foreground">{cats.data?.find((c) => c.id === b.category_id)?.name}</p></div>
            <div className="flex items-center gap-1">
              <Button size="sm" variant="ghost" title={b.featured ? "Remover dos destaques" : "Destacar na página inicial"} aria-label={b.featured ? `Remover ${b.title} dos destaques` : `Destacar ${b.title}`} onClick={() => toggleFeatured(b.id, b.featured)}>
                <Star className={`h-4 w-4 ${b.featured ? "fill-amber-400 text-amber-400" : "text-muted-foreground"}`} />
              </Button>
              <ExistingCoverControl id={b.id} path={b.cover_path} />
              <Button size="sm" variant="ghost" title="Excluir livro" aria-label={`Excluir ${b.title}`} onClick={() => remove(b.id, b.file_path, b.cover_path)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function ExistingCoverControl({ id, path }: { id: string; path: string | null }) {
  const input = useRef<HTMLInputElement>(null);
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  async function replace(file: File) {
    setBusy(true);
    let newPath: string | null = null;
    try {
      newPath = await uploadCover(file);
      const { data, error } = await supabase.from("books").update({ cover_path: newPath }).eq("id", id).select("id").single();
      if (error || !data) throw error ?? new Error("Não foi possível salvar a capa.");
      if (path) await supabase.storage.from("books").remove([path]);
      qc.invalidateQueries({ queryKey: ["adminBooks"] });
      qc.invalidateQueries({ queryKey: ["library"] });
      toast.success("Capa salva");
    } catch (error) {
      if (newPath) await supabase.storage.from("books").remove([newPath]);
      toast.error((error as Error).message);
    } finally { setBusy(false); if (input.current) input.current.value = ""; }
  }
  return <>
    <input ref={input} type="file" className="hidden" accept="image/jpeg,image/png,image/webp" aria-label="Selecionar capa" onChange={(e) => { const file = e.target.files?.[0]; if (file) void replace(file); }} />
    <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => input.current?.click()}><ImagePlus className="h-4 w-4" />{busy ? "Enviando..." : path ? "Trocar capa" : "Adicionar capa"}</Button>
  </>;
}

function Categories() {
  const qc = useQueryClient();
  const cats = useQuery({ queryKey: ["cats"], queryFn: async () => (await supabase.from("categories").select("*").order("name")).data ?? [] });
  const [name, setName] = useState("");
  return (
    <div className="mt-4 space-y-4">
      <form className={`${box} flex gap-2`} onSubmit={async (e) => { e.preventDefault(); const { error } = await supabase.from("categories").insert({ name }); if (error) { toast.error(error.message); return; } setName(""); qc.invalidateQueries(); }}>
        <Input placeholder="Nova categoria" required value={name} onChange={(e) => setName(e.target.value)} />
        <Button>Adicionar</Button>
      </form>
      <div className={`${box} flex flex-wrap gap-2`}>
        {cats.data?.map((c) => (
          <Badge key={c.id} variant="secondary" className="gap-2 py-1">
            {c.name}
            <button onClick={async () => { await supabase.from("categories").delete().eq("id", c.id); qc.invalidateQueries(); }}>×</button>
          </Badge>
        ))}
      </div>
    </div>
  );
}
