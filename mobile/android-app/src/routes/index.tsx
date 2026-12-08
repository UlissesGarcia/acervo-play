import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { KeyRound } from 'lucide-react';
import { Brand } from '@/components/Brand';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { readerCloud, verifiedAccess } from '../lib/cloud';

export const Route = createFileRoute('/')({
  head: () => ({ meta: [
    { title: 'Entrar no Android — Acervo Play' },
    { name: 'description', content: 'Acesse sua biblioteca do Acervo Play.' },
    { property: 'og:title', content: 'Entrar no Android — Acervo Play' },
    { property: 'og:description', content: 'Acesse sua biblioteca do Acervo Play.' },
    { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary' },
  ] }),
  component: Login,
});

function Login() {
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [forgot, setForgot] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    let active = true;
    void verifiedAccess().then(access => {
      if (active && access.allowed) void navigate({ to: '/biblioteca', replace: true });
    }).catch(() => {});
    return () => { active = false; };
  }, [navigate]);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError('');
    setNotice('');
    try {
      if (forgot) {
        const { error: recoveryError } = await readerCloud().auth.resetPasswordForEmail(email, {
          // Recovery must open the web reset page: Android auth intentionally does not consume URL tokens.
          redirectTo: 'https://acervoplay.app/reset-password',
        });
        if (recoveryError) throw recoveryError;
        setNotice('Se o e-mail estiver cadastrado, você receberá um link para redefinir a senha.');
        setForgot(false);
        return;
      }

      const result = await readerCloud().auth.signInWithPassword({ email, password });
      setPassword('');
      if (result.error) throw new Error('E-mail ou senha inválidos.');
      const access = await verifiedAccess();
      if (!access.allowed) {
        await readerCloud().auth.signOut({ scope: 'local' });
        throw new Error('Acesso indisponível.');
      }
      await navigate({ to: '/biblioteca', replace: true });
    } catch (e) {
      setError(e instanceof Error && !forgot ? e.message : 'Não foi possível concluir a solicitação. Verifique o e-mail e tente novamente.');
    } finally {
      setLoading(false);
    }
  }

  return <main className="flex min-h-dvh flex-col items-center justify-center gap-8 px-5 py-12">
    <Brand stacked /><p className="font-serif text-lg">Leia. Ouça. Aprenda.</p>
    <form onSubmit={submit} className="w-full max-w-sm space-y-5 rounded-lg border bg-card p-7 shadow-sm">
      <div className="text-center">
        <h1 className="text-2xl font-bold">{forgot ? 'Recuperar senha' : 'Entrar'}</h1>
      </div>
      <div className="space-y-1"><Label htmlFor="email">E-mail</Label><Input id="email" type="email" autoComplete="username" required value={email} onChange={e => setEmail(e.target.value)} /></div>
      {!forgot && <div className="space-y-1"><Label htmlFor="password">Senha</Label><Input id="password" type="password" autoComplete="current-password" required value={password} onChange={e => setPassword(e.target.value)} /></div>}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {notice && <p role="status" className="text-sm text-muted-foreground">{notice}</p>}
      <Button className="w-full" disabled={loading}>{loading ? 'Aguarde...' : forgot ? 'Enviar link' : 'Entrar'}</Button>
      <Button type="button" variant="ghost" onClick={() => { setForgot(value => !value); setError(''); setNotice(''); }} className="w-full text-sm text-muted-foreground hover:text-primary">
        {forgot ? 'Voltar ao login' : <><KeyRound className="mr-2 h-4 w-4" />Esqueci minha senha</>}
      </Button>
    </form>
  </main>;
}