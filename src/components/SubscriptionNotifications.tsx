import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Bell, BellRing, Check, ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { getSubscriptionNotice } from "@/lib/notifications.functions";
import { expiryNotice } from "@/lib/subscription-notices";
import { NewBookNotifications, useNewBookNotifications } from "@/components/NewBookNotifications";

type PermissionState = "idle" | "enabled" | "denied" | "unsupported" | "new-tab" | "error";

export function SubscriptionNotifications() {
  const getNotice = useServerFn(getSubscriptionNotice);
  const { data, isError, isPending } = useQuery({ queryKey: ["subscription-notice"], queryFn: () => getNotice(), refetchInterval: 60_000 });
  const [now, setNow] = useState(0);
  const [permission, setPermission] = useState<PermissionState>("idle");
  const [busy, setBusy] = useState(false);
  const [readId, setReadId] = useState<string | null>(null);
  const notice = now && data ? expiryNotice(data.expiresAt, data.active, now) : null;
  const key = data ? `estante-notifications:${data.userId}` : null;
  const books = useNewBookNotifications(data?.userId);
  const unread = !!books.data?.some((book) => !book.read_at) || !!(notice && readId !== notice.id);

  useEffect(() => {
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!key) return;
    try { setReadId(localStorage.getItem(`${key}:read`)); } catch { setReadId(null); }
    if (!("Notification" in window) || !("serviceWorker" in navigator)) { setPermission("unsupported"); return; }
    if (Notification.permission === "denied") setPermission("denied");
    else {
      try { setPermission(Notification.permission === "granted" && localStorage.getItem(`${key}:enabled`) === "yes" ? "enabled" : "idle"); }
      catch { setPermission("idle"); }
    }
  }, [key]);

  useEffect(() => {
    if (!notice || !key || permission !== "enabled") return;
    let cancelled = false;
    async function deliver() {
      if (!notice || !key) return;
      try {
        if (localStorage.getItem(`${key}:delivered`) === notice.id) return;
        if (Notification.permission !== "granted") return;
        const worker = await navigator.serviceWorker.getRegistration("/notification-worker/");
        if (!worker || cancelled) return;
        await worker.showNotification(notice.title, { body: notice.body, icon: "/icon-512.png", tag: `expiry-${data?.userId}` });
        if (!cancelled) localStorage.setItem(`${key}:delivered`, notice.id);
      } catch { if (!cancelled) setPermission("error"); }
    }
    void deliver();
    return () => { cancelled = true; };
  }, [notice?.id, permission, key]);

  async function enable() {
    if (!("Notification" in window) || !("serviceWorker" in navigator)) { setPermission("unsupported"); return; }
    if (window.top !== window.self) { setPermission("new-tab"); return; }
    setBusy(true);
    try {
      const result = Notification.permission === "granted" ? "granted" : await Notification.requestPermission();
      if (result !== "granted") { setPermission("denied"); return; }
      const worker = await navigator.serviceWorker.register("/notification-worker.js", { scope: "/notification-worker/" });
      const candidate = worker.installing ?? worker.waiting;
      if (!worker.active && candidate) {
        await new Promise<void>((resolve, reject) => {
          const timeout = setTimeout(() => reject(new Error("timeout")), 10_000);
          const check = () => {
            if (candidate.state === "activated") { clearTimeout(timeout); resolve(); }
            if (candidate.state === "redundant") { clearTimeout(timeout); reject(new Error("worker")); }
          };
          candidate.addEventListener("statechange", check); check();
        });
      }
      if (key) localStorage.setItem(`${key}:enabled`, "yes");
      setPermission("enabled");
    } catch { setPermission("error"); }
    finally { setBusy(false); }
  }

  function markRead() {
    if (!notice || !key) return;
    setReadId(notice.id);
    try { localStorage.setItem(`${key}:read`, notice.id); } catch { /* optional preference */ }
  }

  return (
    <>
    <NewBookNotifications userId={data?.userId} notices={books.data} enabled={permission === "enabled"} deliveryOnly />
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="sm" className="relative shrink-0" aria-label="Notificações" title="Notificações">
          {unread ? <BellRing className="h-4 w-4" /> : <Bell className="h-4 w-4" />}
          {unread && <span className="absolute right-1 top-1 h-2 w-2 rounded-full bg-primary" />}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 max-w-[calc(100vw-2rem)] space-y-4">
        <h2 className="font-semibold">Notificações</h2>
        {books.isError && <p role="alert" className="text-sm text-destructive">Não foi possível consultar os novos livros.</p>}
        <NewBookNotifications userId={data?.userId} notices={books.data} enabled={false} />
        {isPending ? <p className="text-sm text-muted-foreground">Consultando vencimento…</p> : isError ? <p className="text-sm text-destructive">Não foi possível consultar o vencimento. Tente novamente.</p> : notice ? (
          <div className="space-y-2 border-b pb-4">
            <p className="text-sm font-medium">{notice.title}</p>
            <p className="text-sm text-muted-foreground">{notice.body}</p>
            {readId !== notice.id && <Button variant="ghost" size="sm" onClick={markRead}><Check className="h-4 w-4" /> Marcar como lida</Button>}
          </div>
        ) : <p className="text-sm text-muted-foreground">Nenhum aviso de vencimento no momento.</p>}
        <div className="space-y-2">
          {permission === "enabled" ? <Button variant="outline" size="sm" onClick={() => { if (key) localStorage.removeItem(`${key}:enabled`); setPermission("idle"); }}>Desativar avisos neste aparelho</Button> : <Button size="sm" onClick={enable} disabled={busy || !data || permission === "unsupported"}><Bell className="h-4 w-4" /> {busy ? "Ativando…" : "Ativar no aparelho"}</Button>}
          {permission === "new-tab" && <><p className="text-sm text-muted-foreground">Abra o app em uma nova aba para permitir notificações.</p><Button asChild variant="outline" size="sm"><a href="/biblioteca" target="_blank" rel="noopener noreferrer"><ExternalLink className="h-4 w-4" /> Abrir em nova aba</a></Button></>}
          {permission === "denied" && <p className="text-sm text-muted-foreground">Permita notificações nas configurações deste site no navegador e tente novamente.</p>}
          {permission === "unsupported" && <p className="text-sm text-muted-foreground">Este navegador não oferece notificações. No iPhone ou iPad, use iOS 16.4 ou posterior e abra o app adicionado à Tela de Início.</p>}
          {permission === "error" && <p className="text-sm text-destructive">Não foi possível ativar os avisos. Tente novamente no app aberto em sua própria aba.</p>}
          <p className="text-xs text-muted-foreground">Avisos no aparelho estão disponíveis enquanto o app estiver aberto. Avisos com o app fechado ainda não estão habilitados.</p>
        </div>
      </PopoverContent>
    </Popover>
    </>
  );
}