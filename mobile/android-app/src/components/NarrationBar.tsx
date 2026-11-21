
import { useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Loader2,
  Pause,
  Settings2,
  Volume2,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { useNativeNarration, NarrationPrefs } from '../lib/use-native-narration';
import { voiceLabel } from '../lib/native-narration';

type Narration = ReturnType<typeof useNativeNarration>;

type NarrationBarProps = {
  narration: Narration;
  page: number;
  totalPages: number;
  onPageChange: (page: number) => void;
};

export function NarrationBar({
  narration,
  page,
  totalPages,
  onPageChange,
}: NarrationBarProps) {
  const [settingsOpen, setSettingsOpen] = useState(false);
  const { status, available, error, voices, prefs, rate } = narration;

  const listening = status === 'playing' || status === 'buffering';

  const selectClass =
    'mt-1 h-9 w-full rounded-md border bg-background px-2 text-sm text-foreground';

  const counts = new Map<string, number>();

  const labelled = voices.map(voice => {
    const ordinal = counts.get(voice.lang) ?? 0;
    counts.set(voice.lang, ordinal + 1);
    return { voice, label: voiceLabel(voice, ordinal) };
  });

  return (
    <div className="fixed inset-x-0 bottom-0 z-30 border-t bg-card/95 px-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2 text-card-foreground shadow-[0_-4px_16px_rgba(0,0,0,0.08)] backdrop-blur">
      {settingsOpen && (
        <div className="mx-auto mb-2 grid max-w-md gap-3 rounded-lg border bg-background p-3">
          <div className="flex items-center justify-between">
            <span className="font-serif text-base font-semibold">
              Preferências de narração
            </span>

            <Button
              variant="ghost"
              size="icon"
              aria-label="Fechar preferências"
              onClick={() => setSettingsOpen(false)}
            >
              <X className="size-5" />
            </Button>
          </div>

          <label className="text-sm">
            Voz do aparelho
            <select
              className={selectClass}
              value={voices.some(voice => voice.id === prefs.voice) ? prefs.voice : ''}
              onChange={event =>
                narration.setPrefs({ ...prefs, voice: event.target.value })
              }
            >
              <option value="">Automática (português)</option>
              {labelled.map(({ voice, label }) => (
                <option key={voice.id} value={voice.id}>
                  {label}
                </option>
              ))}
            </select>
          </label>

          <label className="text-sm">
            Ritmo
            <select
              className={selectClass}
              value={prefs.pace}
              onChange={event =>
                narration.setPrefs({
                  ...prefs,
                  pace: event.target.value as NarrationPrefs['pace'],
                })
              }
            >
              <option value="lento">Lento</option>
              <option value="normal">Normal</option>
              <option value="rapido">Rápido</option>
            </select>
          </label>

          {voices.length === 0 && available && (
            <p className="text-xs text-muted-foreground">
              Nenhuma voz instalada foi encontrada. Instale vozes em português
              em Configurações › Saída de texto para fala.
            </p>
          )}
        </div>
      )}

      {totalPages > 0 && (
        <p className="mb-1 text-center text-xs font-medium text-muted-foreground">
          Página {page} de {totalPages}
        </p>
      )}

      <div className="mx-auto flex max-w-md items-center justify-center gap-1.5">
        <Button
          variant="outline"
          size="icon"
          aria-label="Página anterior"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
          className="size-9 shrink-0 rounded-full"
        >
          <ChevronLeft className="size-5" />
        </Button>

        <Button
          onClick={narration.toggle}
          disabled={!available || status === 'loading'}
          className="h-10 min-w-0 shrink rounded-full px-3 text-sm"
          aria-label={
            listening
              ? 'Pausar narração'
              : status === 'paused'
                ? 'Continuar narração'
                : 'Ouvir o livro'
          }
        >
          {status === 'loading' || status === 'buffering' ? (
            <Loader2 className="size-4 animate-spin" />
          ) : listening ? (
            <Pause className="size-4" />
          ) : (
            <Volume2 className="size-4" />
          )}

          <span className="ml-1">
            {listening ? 'Pausar' : status === 'paused' ? 'Continuar' : 'Ouvir'}
          </span>
        </Button>

        <Button
          variant="outline"
          onClick={narration.cycleRate}
          disabled={!available}
          className="h-9 w-12 shrink-0 rounded-full px-1 text-xs"
          aria-label={`Velocidade ${rate}x`}
        >
          {rate}x
        </Button>

        <Button
          variant="secondary"
          onClick={() => setSettingsOpen(value => !value)}
          disabled={!available}
          aria-expanded={settingsOpen}
          className="h-9 shrink-0 rounded-full px-2 text-xs"
        >
          <Settings2 className="size-4" />
          <span className="ml-1">Voz</span>
        </Button>

        <Button
          variant="outline"
          size="icon"
          aria-label="Próxima página"
          disabled={totalPages === 0 || page >= totalPages}
          onClick={() => onPageChange(page + 1)}
          className="size-9 shrink-0 rounded-full"
        >
          <ChevronRight className="size-5" />
        </Button>
      </div>

      {!available && (
        <p className="mt-2 text-center text-xs text-muted-foreground">
          A narração funciona no aplicativo instalado no Android.
        </p>
      )}

      {status === 'buffering' && (
        <p role="status" className="mt-2 text-center text-xs text-muted-foreground">
          Preparando as próximas páginas…
        </p>
      )}

      {listening && !error && (
        <p className="mt-2 text-center text-xs text-muted-foreground">
          A leitura continua com a tela bloqueada. Toque numa palavra para ouvir dali.
        </p>
      )}

      {error && (
        <p role="alert" className="mt-2 text-center text-xs text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
