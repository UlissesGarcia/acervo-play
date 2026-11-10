
import { createFileRoute, redirect, useNavigate } from '@tanstack/react-router';
import {
  queryOptions,
  useQueryClient,
  useSuspenseQuery,
} from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { loadReader, readerCloud, requireReader } from '../lib/cloud';
import { PdfReader } from '../components/PdfReader';
import { ReaderMenu } from '../components/ReaderMenu';

const readerOptions = (userId: string, id: string) =>
  queryOptions({
    queryKey: ['android-reader', userId, id],
    queryFn: () => loadReader(id),
    staleTime: Infinity,
    gcTime: 0,
  });

export const Route = createFileRoute('/livro/$id')({
  ssr: false,

  beforeLoad: async () => {
    try {
      return { access: await requireReader() };
    } catch {
      throw redirect({ to: '/' });
    }
  },

  loader: ({ context, params }) =>
    context.queryClient.ensureQueryData(
      readerOptions(context.access.userId, params.id),
    ),

  head: () => ({
    meta: [
      { title: 'Leitor Android — Acervo Play' },
      {
        name: 'description',
        content: 'Leitura privada no Acervo Play.',
      },
      { property: 'og:title', content: 'Leitor Android — Acervo Play' },
      {
        property: 'og:description',
        content: 'Leitura privada no Acervo Play.',
      },
      { property: 'og:type', content: 'website' },
      { name: 'twitter:card', content: 'summary' },
    ],
  }),

  errorComponent: () => (
    <main className="p-6">
      <p role="alert">
        Não foi possível abrir o livro. Verifique sua conexão e acesso.
      </p>
      <Button
        className="mt-4"
        onClick={() => {
          window.location.href = '/biblioteca';
        }}
      >
        Voltar à biblioteca
      </Button>
    </main>
  ),

  component: Reader,
});

function Reader() {
  const { access } = Route.useRouteContext();
  const { id } = Route.useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const { data } = useSuspenseQuery(
    readerOptions(access.userId, id),
  );

  async function logout() {
    try {
      await queryClient.cancelQueries();
      queryClient.clear();

      await readerCloud().auth.signOut({ scope: 'local' });

      await navigate({ to: '/', replace: true });
    } catch (error) {
      console.error('Erro ao sair da conta:', error);
    }
  }

  return (
    <>
      <ReaderMenu onLogout={logout} />

      <PdfReader
        key={id}
        data={data}
        back={() => {
          void navigate({ to: '/biblioteca', replace: true });
        }}
      />
    </>
  );
}
