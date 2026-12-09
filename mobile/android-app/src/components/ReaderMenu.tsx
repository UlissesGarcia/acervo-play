
import { useState } from 'react';
import { useNavigate } from '@tanstack/react-router';
import {
  BookOpen,
  BookMarked,
  Heart,
  KeyRound,
  LogOut,
  Menu,
  MessageCircle,
  UserX,
  X,
} from 'lucide-react';
import { Brand } from '@/components/Brand';
import { Button } from '@/components/ui/button';
import { readerCloud } from '../lib/cloud';
import { NotificationBell } from './NotificationBell';

type ReaderMenuProps = {
  onLogout: () => void;
  userId: string;
};

export function ReaderMenu({ onLogout, userId }: ReaderMenuProps) {
  const navigate = useNavigate();

  const [menuOpen, setMenuOpen] = useState(false);
  const [dialog, setDialog] = useState<'password' | 'suggest' | null>(null);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [bookTitle, setBookTitle] = useState('');
  const [bookAuthor, setBookAuthor] = useState('');

  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  function closeMenu() {
    setMenuOpen(false);
    setMessage('');
  }

  function goTo(path: '/biblioteca' | '/meus-livros' | '/favoritos') {
    closeMenu();
    void navigate({ to: path });
  }

  async function changePassword(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage('');

    if (newPassword.length < 6) {
      setMessage('A nova senha precisa ter pelo menos 6 caracteres.');
      return;
    }

    if (newPassword !== confirmPassword) {
      setMessage('As senhas não coincidem.');
      return;
    }

    setBusy(true);

    try {
      const cloud = readerCloud();
      const { data, error: userError } = await cloud.auth.getUser();

      if (userError || !data.user?.email) {
        throw new Error('Não foi possível identificar sua conta.');
      }

      const { error: loginError } = await cloud.auth.signInWithPassword({
        email: data.user.email,
        password: currentPassword,
      });

      if (loginError) {
        throw new Error('A senha atual está incorreta.');
      }

      const { error: updateError } = await cloud.auth.updateUser({
        password: newPassword,
      });

      if (updateError) throw updateError;

      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setMessage('Senha alterada com sucesso!');
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : 'Não foi possível alterar a senha.',
      );
    } finally {
      setBusy(false);
    }
  }

  function suggestBook(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const text = [
      'Olá! Gostaria de sugerir um livro para o Acervo Play.',
      `Título: ${bookTitle}`,
      bookAuthor ? `Autor: ${bookAuthor}` : '',
    ]
      .filter(Boolean)
      .join('\n');

    const url = `https://wa.me/5511992372652?text=${encodeURIComponent(text)}`;

    window.open(url, '_blank');

    setBookTitle('');
    setBookAuthor('');
    setDialog(null);
    closeMenu();
  }

  return (
    <>
      <header className="sticky top-0 z-30 flex items-center justify-between gap-3 border-b bg-card/95 px-4 py-3 backdrop-blur">
        <Brand />

        <div className="flex items-center gap-1">
          <NotificationBell userId={userId} />
          <Button
            variant="outline"
            size="icon"
            aria-label={menuOpen ? 'Fechar menu' : 'Abrir menu'}
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((value) => !value)}
          >
            {menuOpen ? <X className="size-5" /> : <Menu className="size-5" />}
          </Button>
        </div>
      </header>

      {menuOpen && (
        <div className="fixed inset-0 z-40 bg-black/40">
          <div className="absolute right-0 top-0 flex h-full w-[min(85%,340px)] flex-col overflow-y-auto bg-card p-5 shadow-xl">
            <div className="mb-6 flex items-center justify-between">
              <span className="font-serif text-lg font-semibold">
                Menu do leitor
              </span>

              <Button
                variant="ghost"
                size="icon"
                aria-label="Fechar menu"
                onClick={closeMenu}
              >
                <X className="size-5" />
              </Button>
            </div>

            <nav className="flex flex-col gap-2">
              <Button
                variant="ghost"
                className="justify-start"
                onClick={() => goTo('/biblioteca')}
              >
                <BookOpen className="mr-3 size-5" />
                Biblioteca
              </Button>

              <Button
                variant="ghost"
                className="justify-start"
                onClick={() => goTo('/meus-livros')}
              >
                <BookMarked className="mr-3 size-5" />
                Meus livros
              </Button>

              <Button
                variant="ghost"
                className="justify-start"
                onClick={() => goTo('/favoritos')}
              >
                <Heart className="mr-3 size-5" />
                Favoritos
              </Button>

              <div className="my-3 border-t" />

              <Button
                variant="ghost"
                className="justify-start"
                onClick={() => {
                  closeMenu();
                  setDialog('password');
                }}
              >
                <KeyRound className="mr-3 size-5" />
                Alterar senha
              </Button>

              <Button
                variant="ghost"
                className="justify-start"
                onClick={() => {
                  closeMenu();
                  setDialog('suggest');
                }}
              >
                <MessageCircle className="mr-3 size-5" />
                Sugerir um livro
              </Button>

              <Button
                variant="ghost"
                className="justify-start"
                onClick={() => {
                  closeMenu();
                  window.open('https://acervoplay.app/exclusao-de-conta', '_blank', 'noopener,noreferrer');
                }}
              >
                <UserX className="mr-3 size-5" />
                Solicitar exclusão da conta
              </Button>

              <div className="my-3 border-t" />

              <Button
                variant="ghost"
                className="justify-start text-destructive"
                onClick={() => {
                  closeMenu();
                  onLogout();
                }}
              >
                <LogOut className="mr-3 size-5" />
                Sair da conta
              </Button>
            </nav>

            <div className="mt-auto border-t pt-5 text-center text-xs text-muted-foreground">
              Acervo Play
              <br />
              Leia. Ouça. Aprenda.
            </div>
          </div>
        </div>
      )}

      {dialog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-xl border bg-card p-5 shadow-xl">
            <div className="mb-5 flex items-center justify-between">
              <h2 className="font-serif text-xl font-semibold">
                {dialog === 'password' ? 'Alterar senha' : 'Sugerir um livro'}
              </h2>

              <Button
                variant="ghost"
                size="icon"
                aria-label="Fechar"
                onClick={() => {
                  setDialog(null);
                  setMessage('');
                }}
              >
                <X className="size-5" />
              </Button>
            </div>

            {dialog === 'password' ? (
              <form onSubmit={changePassword} className="space-y-4">
                <div>
                  <label className="mb-1 block text-sm font-medium">
                    Senha atual
                  </label>
                  <input
                    type="password"
                    autoComplete="current-password"
                    required
                    value={currentPassword}
                    onChange={(event) => setCurrentPassword(event.target.value)}
                    className="h-10 w-full rounded-md border bg-background px-3 text-sm"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-sm font-medium">
                    Nova senha
                  </label>
                  <input
                    type="password"
                    autoComplete="new-password"
                    required
                    value={newPassword}
                    onChange={(event) => setNewPassword(event.target.value)}
                    className="h-10 w-full rounded-md border bg-background px-3 text-sm"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-sm font-medium">
                    Confirmar nova senha
                  </label>
                  <input
                    type="password"
                    autoComplete="new-password"
                    required
                    value={confirmPassword}
                    onChange={(event) => setConfirmPassword(event.target.value)}
                    className="h-10 w-full rounded-md border bg-background px-3 text-sm"
                  />
                </div>

                {message && (
                  <p role="status" className="text-sm text-muted-foreground">
                    {message}
                  </p>
                )}

                <Button type="submit" className="w-full" disabled={busy}>
                  {busy ? 'Salvando...' : 'Salvar nova senha'}
                </Button>
              </form>
            ) : (
              <form onSubmit={suggestBook} className="space-y-4">
                <p className="text-sm text-muted-foreground">
                  Conte qual livro você gostaria de encontrar no Acervo Play.
                </p>

                <div>
                  <label className="mb-1 block text-sm font-medium">
                    Título do livro
                  </label>
                  <input
                    required
                    value={bookTitle}
                    onChange={(event) => setBookTitle(event.target.value)}
                    className="h-10 w-full rounded-md border bg-background px-3 text-sm"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-sm font-medium">
                    Autor (opcional)
                  </label>
                  <input
                    value={bookAuthor}
                    onChange={(event) => setBookAuthor(event.target.value)}
                    className="h-10 w-full rounded-md border bg-background px-3 text-sm"
                  />
                </div>

                <Button type="submit" className="w-full">
                  Enviar sugestão pelo WhatsApp
                </Button>
              </form>
            )}
          </div>
        </div>
      )}
    </>
  );
        }
