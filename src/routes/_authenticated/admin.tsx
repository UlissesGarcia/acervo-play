import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { getMe } from "@/lib/session";
import { createMember, deleteMember, setMemberPassword } from "@/lib/admin.functions";
import { AppHeader } from "@/components/AppHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Trash2, UserPlus, KeyRound, CalendarPlus } from "lucide-react";

export const Route = createFileRoute("/_authenticated/admin")({
  head: () => ({ meta: [{ title: "Administração — Estante" }, { name: "description", content: "Gerencie contas e livros." }, { property: "og:title", content: "Administração — Estante" }, { property: "og:description", content: "Gerencie contas e livros." }] }),
  component: Admin,
});

function Admin() {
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
          <TabsList><TabsTrigger value="contas">Contas</TabsTrigger><TabsTrigger value="livros">Livros</TabsTrigger><TabsTrigger value="categorias">Categorias</TabsTrigger></TabsList>
          <TabsContent value="contas"><Accounts /></TabsContent>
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
  const list = useQuery({
    queryKey: ["profiles"],
    queryFn: async () => (await supabase.from("profiles").select("*").order("created_at")).data ?? [],
  });
  const [f, setF] = useState({ name: "", email: "", password: "", plan: "mensal" as "mensal" | "anual" });
  const [fam, setFam] = useState<Record<string, { name: string; email: string; password: string }>>({});
  const refresh = () => qc.invalidateQueries({ queryKey: ["profiles"] });

  async function run(p: Promise<unknown>, msg: string) {
    try { await p; toast.success(msg); refresh(); } catch (e) { toast.error((e as Error).message); }
  }

  async function renew(id: string, plan: string, current: string | null) {
    const base = current && new Date(current) > new Date() ? new Date(current) : new Date();
    if (plan === "anual") base.setFullYear(base.getFullYear() + 1); else base.setMonth(base.getMonth() + 1);
    await run(Promise.resolve(supabase.from("profiles").update({ expires_at: base.toISOString() }).eq("id", id)).then((r) => { if (r.error) throw r.error; }), "Assinatura renovada");
  }

  const all = list.data ?? [];
  const owners = all.filter((p) => !p.owner_id);

  return (
    <div className="mt-4 space-y-6">
      <form className={`${box} grid gap-3 md:grid-cols-5`} onSubmit={(e) => { e.preventDefault(); run(create({ data: f }), "Conta criada").then(() => setF({ ...f, name: "", email: "", password: "" })); }}>
        <div><Label>Nome</Label><Input required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></div>
        <div><Label>E-mail</Label><Input required type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></div>
        <div><Label>Senha</Label><Input required minLength={6} value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} /></div>
        <div><Label>Plano</Label>
          <select className="h-9 w-full rounded-md border bg-background px-2 text-sm" value={f.plan} onChange={(e) => setF({ ...f, plan: e.target.value as "mensal" | "anual" })}>
            <option value="mensal">Mensal</option><option value="anual">Anual</option>
          </select>
        </div>
        <Button className="self-end"><UserPlus className="h-4 w-4" /> Nova conta</Button>
      </form>

      {owners.map((o) => {
        const kids = all.filter((p) => p.owner_id === o.id);
        const expired = !o.expires_at || new Date(o.expires_at) < new Date();
        const ff = fam[o.id] ?? { name: "", email: "", password: "" };
        return (
          <div key={o.id} className={box}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="font-semibold">{o.name} <span className="text-sm font-normal text-muted-foreground">{o.email}</span></p>
                <div className="mt-1 flex flex-wrap gap-2 text-xs">
                  <Badge variant="secondary">{o.plan}</Badge>
                  <Badge variant={expired || !o.active ? "destructive" : "default"}>
                    {!o.active ? "Bloqueada" : expired ? "Expirada" : `Até ${new Date(o.expires_at!).toLocaleDateString("pt-BR")}`}
                  </Badge>
                </div>
              </div>
              <div className="flex flex-wrap gap-1">
                <select className="h-8 rounded-md border bg-background px-2 text-xs" value={o.plan}
                  onChange={(e) => run(Promise.resolve(supabase.from("profiles").update({ plan: e.target.value }).eq("id", o.id)), "Plano alterado")}>
                  <option value="mensal">Mensal</option><option value="anual">Anual</option>
                </select>
                <Button size="sm" variant="outline" onClick={() => renew(o.id, o.plan, o.expires_at)}><CalendarPlus className="h-4 w-4" /> Renovar</Button>
                <Button size="sm" variant="outline" onClick={() => run(Promise.resolve(supabase.from("profiles").update({ active: !o.active }).eq("id", o.id)), o.active ? "Bloqueada" : "Liberada")}>{o.active ? "Bloquear" : "Liberar"}</Button>
                <PwdButton onSet={(p) => run(setPwd({ data: { id: o.id, password: p } }), "Senha alterada")} />
                <Button size="sm" variant="ghost" onClick={() => confirm("Excluir conta e perfis da família?") && run(del({ data: { id: o.id } }), "Excluída")}><Trash2 className="h-4 w-4 text-destructive" /></Button>
              </div>
            </div>
            <div className="mt-3 border-t pt-3">
              <p className="text-xs font-semibold text-muted-foreground">FAMÍLIA ({kids.length}/3)</p>
              {kids.map((k) => (
                <div key={k.id} className="mt-2 flex items-center justify-between text-sm">
                  <span>{k.name} <span className="text-muted-foreground">{k.email}</span></span>
                  <div className="flex gap-1">
                    <PwdButton onSet={(p) => run(setPwd({ data: { id: k.id, password: p } }), "Senha alterada")} />
                    <Button size="sm" variant="ghost" onClick={() => run(del({ data: { id: k.id } }), "Removido")}><Trash2 className="h-4 w-4 text-destructive" /></Button>
                  </div>
                </div>
              ))}
              {kids.length < 3 && (
                <form className="mt-2 grid gap-2 md:grid-cols-4" onSubmit={(e) => { e.preventDefault(); run(create({ data: { ...ff, ownerId: o.id } }), "Perfil adicionado").then(() => setFam({ ...fam, [o.id]: { name: "", email: "", password: "" } })); }}>
                  <Input placeholder="Nome" required value={ff.name} onChange={(e) => setFam({ ...fam, [o.id]: { ...ff, name: e.target.value } })} />
                  <Input placeholder="E-mail" type="email" required value={ff.email} onChange={(e) => setFam({ ...fam, [o.id]: { ...ff, email: e.target.value } })} />
                  <Input placeholder="Senha" minLength={6} required value={ff.password} onChange={(e) => setFam({ ...fam, [o.id]: { ...ff, password: e.target.value } })} />
                  <Button size="sm" variant="secondary">+ Perfil familiar</Button>
                </form>
              )}
            </div>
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
  const [busy, setBusy] = useState(false);

  async function upload(e: React.FormEvent) {
    e.preventDefault();
    if (!file) return;
    setBusy(true);
    const path = `${crypto.randomUUID()}.pdf`;
    const up = await supabase.storage.from("books").upload(path, file, { contentType: "application/pdf" });
    if (up.error) { setBusy(false); { toast.error(up.error.message); return; } }
    const { error } = await supabase.from("books").insert({ title: f.title, author: f.author || null, category_id: f.category_id || null, file_path: path });
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    toast.success("Livro adicionado");
    setF({ title: "", author: "", category_id: f.category_id }); setFile(null);
    (e.target as HTMLFormElement).reset();
    qc.invalidateQueries();
  }

  async function remove(id: string, path: string) {
    if (!confirm("Excluir livro?")) return;
    await supabase.storage.from("books").remove([path]);
    await supabase.from("books").delete().eq("id", id);
    qc.invalidateQueries();
  }

  return (
    <div className="mt-4 space-y-4">
      <form onSubmit={upload} className={`${box} grid gap-3 md:grid-cols-5`}>
        <div><Label>Título</Label><Input required value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></div>
        <div><Label>Autor</Label><Input value={f.author} onChange={(e) => setF({ ...f, author: e.target.value })} /></div>
        <div><Label>Categoria</Label>
          <select className="h-9 w-full rounded-md border bg-background px-2 text-sm" value={f.category_id} onChange={(e) => setF({ ...f, category_id: e.target.value })}>
            <option value="">—</option>{cats.data?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </div>
        <div><Label>Arquivo PDF</Label><Input type="file" accept="application/pdf" required onChange={(e) => setFile(e.target.files?.[0] ?? null)} /></div>
        <Button className="self-end" disabled={busy}>{busy ? "Enviando..." : "Adicionar livro"}</Button>
      </form>
      <div className={box}>
        {books.data?.length === 0 && <p className="text-sm text-muted-foreground">Nenhum livro ainda.</p>}
        {books.data?.map((b) => (
          <div key={b.id} className="flex items-center justify-between border-b py-2 last:border-0">
            <span className="text-sm"><b>{b.title}</b> <span className="text-muted-foreground">{cats.data?.find((c) => c.id === b.category_id)?.name}</span></span>
            <Button size="sm" variant="ghost" onClick={() => remove(b.id, b.file_path)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
          </div>
        ))}
      </div>
    </div>
  );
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
