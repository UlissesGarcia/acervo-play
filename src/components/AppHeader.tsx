import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { BookMarked, BookPlus, Heart, KeyRound, LogOut, Menu, Shield, UserX } from "lucide-react";
import { Brand } from "@/components/Brand";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { getMe, signOut } from "@/lib/session";
import { SubscriptionNotifications } from "@/components/SubscriptionNotifications";

function firstName(raw?: string | null): string | null {
  if (!raw) return null;
  const base = raw.includes("@") ? raw.split("@")[0] : raw.trim().split(/\s+/)[0];
  return base || null;
}

function ChangePassword() {
  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (password.length < 6) { toast.error("A nova senha deve ter ao menos 6 caracteres"); return; }
    if (password !== confirm) { toast.error("As senhas não coincidem"); return; }
    setLoading(true);
    const { data: u } = await supabase.auth.getUser();
    const email = u.user?.email ?? "";
    const check = await supabase.auth.signInWithPassword({ email, password: current });
    if (check.error) { setLoading(false); { toast.error("Senha atual incorreta"); return; } }
    const { error } = await supabase.auth.updateUser({ password, current_password: current } as never);
    setLoading(false);
    if (error) { toast.error("Não foi possível trocar a senha"); return; }
    toast.success("Senha alterada!");
    setOpen(false); setCurrent(""); setPassword(""); setConfirm("");
  }

  return (
    <>
      <Button variant="ghost" size="sm" onClick={() => setOpen(true)} title="Trocar senha"><KeyRound className="h-4 w-4" /></Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Trocar senha</DialogTitle></DialogHeader>
          <form onSubmit={submit} className="space-y-3">
            <div className="space-y-1"><Label>Senha atual</Label><Input type="password" required value={current} onChange={(e) => setCurrent(e.target.value)} /></div>
            <div className="space-y-1"><Label>Nova senha</Label><Input type="password" required value={password} onChange={(e) => setPassword(e.target.value)} /></div>
            <div className="space-y-1"><Label>Confirmar nova senha</Label><Input type="password" required value={confirm} onChange={(e) => setConfirm(e.target.value)} /></div>
            <Button className="w-full" disabled={loading}>{loading ? "Salvando..." : "Salvar"}</Button>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}

const SUPPORT_WHATSAPP = "5511992372652";

function SuggestBook() {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [author, setAuthor] = useState("");

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const parts = [`Olá! Gostaria de sugerir um livro para o Acervo Play:`, `Título: ${title}`];
    if (author.trim()) parts.push(`Autor: ${author}`);
    window.open(`https://wa.me/${SUPPORT_WHATSAPP}?text=${encodeURIComponent(parts.join("\n"))}`, "_blank");
    setOpen(false);
    setTitle("");
    setAuthor("");
  }

  return (
    <>
      <DropdownMenuItem onSelect={(e) => { e.preventDefault(); setOpen(true); }}>
        <BookPlus className="h-4 w-4" /> Sugira um livro
      </DropdownMenuItem>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Sugira um livro</DialogTitle></DialogHeader>
          <form onSubmit={submit} className="space-y-3">
            <div className="space-y-1"><Label>Título</Label><Input required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Nome do livro" /></div>
            <div className="space-y-1"><Label>Autor</Label><Input value={author} onChange={(e) => setAuthor(e.target.value)} placeholder="Nome do autor" /></div>
            <Button className="w-full">Enviar pelo WhatsApp</Button>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}

export function AppHeader({ isAdmin, name }: { isAdmin?: boolean | undefined; name?: string | null | undefined }) {
  const me = useQuery({ queryKey: ["me"], queryFn: getMe, enabled: name == null, staleTime: 5 * 60_000 });
  const display = firstName(name ?? me.data?.profile?.name);
  return (
    <header className="sticky top-0 z-10 border-b bg-card/90 backdrop-blur">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-y-3 px-4 py-3">
        <Link to="/biblioteca" aria-label="Acervo Play — Biblioteca" className="shrink-0">
          <Brand />
        </Link>
        <div className="ml-auto flex items-center gap-0.5 sm:gap-2">
          {display && <span className="hidden text-sm text-muted-foreground sm:inline">{display}</span>}
          <SubscriptionNotifications />
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="sm" title="Menu"><Menu className="h-4 w-4" /></Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem asChild>
                <Link to="/favoritos"><Heart className="h-4 w-4" /> Favoritos</Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link to="/meus-livros"><BookMarked className="h-4 w-4" /> Meus livros</Link>
              </DropdownMenuItem>
              <SuggestBook />
              <DropdownMenuItem asChild>
                <a href="https://acervoplay.app/exclusao-de-conta" target="_blank" rel="noopener noreferrer">
                  <UserX className="h-4 w-4" /> Solicitar exclusão da conta
                </a>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          {isAdmin && (
            <Button asChild variant="outline" size="sm">
              <Link to="/admin" aria-label="Admin"><Shield className="h-4 w-4" /><span className="hidden sm:inline">Admin</span></Link>
            </Button>
          )}
          <ChangePassword />
          <Button variant="ghost" size="sm" onClick={signOut}><LogOut className="h-4 w-4" /></Button>
        </div>
      </div>
    </header>
  );
}
