import { createRootRouteWithContext, HeadContent, Outlet, Scripts, useRouter } from '@tanstack/react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useEffect, useState, type ReactNode } from 'react';
import { readerCloud, requireReader } from '../lib/cloud';
import { Capacitor } from '@capacitor/core';
import { androidBackAction } from '../lib/navigation';
import { registerPushToken } from '../lib/push-notifications';
import { Button } from '@/components/ui/button';
import css from '../styles.css?url';

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({ meta: [{ charSet: 'utf-8' }, { name: 'viewport', content: 'width=device-width, initial-scale=1' }], links: [
    { rel: 'stylesheet', href: css },
    { rel: 'stylesheet', href: 'https://fonts.googleapis.com/css2?family=Playfair+Display:wght@400;500;600;700&family=Montserrat:wght@400;500;600;700&display=swap' },
  ] }),
  shellComponent: ({ children }: { children: ReactNode }) => <html lang="pt-BR"><head><HeadContent /></head><body>{children}<Scripts /></body></html>,
  component: ReaderRoot,
  notFoundComponent: () => <main className="p-8"><h1 className="text-xl">Página indisponível</h1></main>,
});

function ReaderRoot() {
  const { queryClient } = Route.useRouteContext();
  const router = useRouter();
  const [denied, setDenied] = useState(false);
  useEffect(() => {
    if (Capacitor.isNativePlatform()) {
      void readerCloud().auth.getSession().then(({ data }) => { if (data.session) void registerPushToken().catch(() => {}); });
    }
    const { data } = readerCloud().auth.onAuthStateChange((event) => {
      if (!['SIGNED_IN', 'SIGNED_OUT', 'USER_UPDATED'].includes(event)) return;
      setDenied(false);
      if (event === 'SIGNED_OUT') queryClient.clear();
      void router.invalidate();
      if (event !== 'SIGNED_OUT') {
        void queryClient.invalidateQueries();
        if (Capacitor.isNativePlatform()) void registerPushToken().catch(() => {});
      }
    });
    return () => data.subscription.unsubscribe();
  }, [router, queryClient]);
  useEffect(() => {
    let disposed = false;
    async function validate() {
      if (router.state.location.pathname === '/' || document.visibilityState !== 'visible') return;
      try { await requireReader(); } catch { if (!disposed) { setDenied(true); queryClient.clear(); } }
    }
    document.addEventListener('visibilitychange', validate); window.addEventListener('online', validate);
    const timer = setInterval(validate, 60000);
    return () => { disposed = true; clearInterval(timer); document.removeEventListener('visibilitychange', validate); window.removeEventListener('online', validate); };
  }, [router, queryClient]);
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    let disposed = false;
    let cleanup: (() => void) | undefined;
    void import('@capacitor/app').then(async ({ App }) => {
      const listener = await App.addListener('backButton', async () => {
        const action = androidBackAction(router.state.location.pathname, Boolean(document.fullscreenElement));
        if (action === 'close-overlay') await document.exitFullscreen();
        else if (action === 'library') await router.navigate({ to: '/biblioteca', replace: true });
        else await App.exitApp();
      });
      if (disposed) await listener.remove(); else cleanup = () => { void listener.remove(); };
    });
    return () => { disposed = true; cleanup?.(); };
  }, [router]);
  return <QueryClientProvider client={queryClient}>{denied ? <main className="p-6"><p role="alert">Conecte-se para verificar seu acesso.</p><Button className="mt-5" onClick={async () => { await readerCloud().auth.signOut({ scope: 'local' }); setDenied(false); await router.navigate({ to: '/', replace: true }); }}>Voltar ao login</Button></main> : <Outlet />}</QueryClientProvider>;
}