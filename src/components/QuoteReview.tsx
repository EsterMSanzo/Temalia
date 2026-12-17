import { useEffect, useState } from 'react';
import AudioExcerpt from './AudioExcerpt';
import { clockTime, matchLabels, reviewLabels } from '../reviewLabels';
import type { AudioRange, CitationReview, ReviewEvent } from '../types';

interface Context {
  source: 'document' | 'transcript';
  audio: string | null;
  timing: AudioRange | null;
  history: ReviewEvent[];
  count: number;
  occurrence?: number;
  savedOccurrence?: number;
  before?: string;
  literal?: string;
  after?: string;
}

export default function QuoteReview({ review, visible = true }: { review: CitationReview; visible?: boolean }) {
  const [context, setContext] = useState<Context | null>(null);
  const [status, setStatus] = useState(review.status);
  const [match, setMatch] = useState(review.match);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const endpoint = '/api/quotes/' + review.key;

  useEffect(() => {
    if (!visible) setContext(null);
  }, [visible]);

  async function toggle(occurrence?: number) {
    setError('');
    if (context && !occurrence) return setContext(null);
    setBusy(true);
    try {
      const response = await fetch(endpoint + '/context' + (occurrence ? '?occurrence=' + occurrence : ''));
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      setStatus(data.status);
      setMatch(data.match);
      setContext(data);
    } catch (e) {
      setError(e instanceof Error && !(e instanceof SyntaxError) ? e.message : 'Vuelve a abrir la entrevista para actualizar las citas.');
    } finally { setBusy(false); }
  }

  async function save(next: CitationReview['status']) {
    setBusy(true);
    setError('');
    try {
      const response = await fetch(endpoint + '/review', {
        method: 'PUT', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: next, occurrence: context?.occurrence })
      });
      if (!response.ok) throw new Error();
      const { history } = await response.json();
      setStatus(next);
      setContext(prev => prev && { ...prev, history, savedOccurrence: history.at(-1)?.occurrence });
    } catch { setError('No se guardó la revisión. Actualiza la entrevista e inténtalo de nuevo.'); }
    finally { setBusy(false); }
  }

  async function saveTiming(value: { start: number; end: number; duration: number } | { clear: true }) {
    setBusy(true);
    setError('');
    try {
      const response = await fetch(endpoint + '/timing', {
        method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...value, occurrence: context?.occurrence })
      });
      if (!response.ok) throw new Error();
      const { timing, history } = await response.json();
      setContext(prev => prev && { ...prev, timing, history, savedOccurrence: history.at(-1)?.occurrence });
      return true;
    } catch {
      setError('No se pudo guardar la marca de audio. Comprueba el intervalo y vuelve a intentarlo.');
      return false;
    } finally { setBusy(false); }
  }

  return (
    <div className="mt-2 text-xs not-italic">
      <div className="flex flex-wrap items-center gap-3">
        <span className={match === 'exact' ? 'text-slate-600' : 'font-medium text-amber-800'}>{matchLabels[match]}</span>
        <span aria-live="polite" className={status === 'confirmed' ? 'font-semibold text-emerald-700' : 'font-medium text-slate-600'}>{reviewLabels[status]}</span>
        <button data-html2canvas-ignore="true" className="no-export font-semibold text-indigo-700 hover:underline"
          disabled={busy} aria-expanded={!!context} onClick={() => toggle()}>
          {context ? 'Ocultar fuente' : 'Revisar fuente'}
        </button>
      </div>
      {error && <p role="alert" className="mt-2 text-red-700">{error}</p>}
      {context && (
        <div data-html2canvas-ignore="true" className="no-export mt-3 rounded-lg border border-slate-200 bg-white p-4 text-slate-700">
          <p className="font-semibold">{context.source === 'transcript' ? 'Transcripción generada por IA' : 'Documento original'} · Solo visible en esta vista</p>
          {context.literal ? (
            <p className="my-3 text-sm leading-relaxed break-words">
              {context.count > 1 && context.occurrence !== undefined && <span className="mb-2 flex flex-wrap items-center gap-3 text-xs">
                Aparición {context.occurrence} de {context.count}
                <button className="text-indigo-700 disabled:opacity-40" disabled={busy || context.occurrence === 1}
                  onClick={() => toggle(context.occurrence! - 1)}>Anterior</button>
                <button className="text-indigo-700 disabled:opacity-40" disabled={busy || context.occurrence === context.count}
                  onClick={() => toggle(context.occurrence! + 1)}>Siguiente</button>
                {context.savedOccurrence && <span className="text-slate-500">Guardada · {context.savedOccurrence}</span>}
              </span>}
              {context.before}<mark className="bg-amber-100">{context.literal}</mark>{context.after}
            </p>
          ) : <p className="my-3">No se encontró el texto literal. Comprueba si hay traducciones, omisiones o nombres sustituidos.</p>}
          {context.source === 'transcript' && (context.audio
            ? <AudioExcerpt url={context.audio} timing={context.timing} busy={busy} onSave={saveTiming} />
            : <p>Falta la grabación. Puedes vincularla desde Entrevistas.</p>)}
          <div className="flex flex-wrap gap-2">
            {(['confirmed', 'flagged', 'pending'] as const).map((value, i) => (
              <button key={value} aria-pressed={status === value} disabled={busy || (status === value && (context.count < 2 || context.occurrence === context.savedOccurrence))}
                className="rounded border border-indigo-200 px-3 py-1.5 font-medium text-indigo-700 aria-pressed:bg-indigo-50 hover:bg-indigo-50"
                onClick={() => save(value)}>{['Confirmar cita', 'Marcar en duda', 'Dejar pendiente'][i]}</button>
            ))}
          </div>
          {context.history.length > 0 && (
            <details className="mt-3 border-t border-slate-100 pt-3">
              <summary className="cursor-pointer font-medium">Historial de la cita ({context.history.length})</summary>
              <ol className="mt-2 space-y-1">
                {[...context.history].reverse().map((entry, index) => (
                  <li key={index}><time dateTime={entry.at}>{new Date(entry.at).toLocaleString('es-ES')}</time> · {'status' in entry
                    ? reviewLabels[entry.status] : entry.timing
                      ? 'Marca manual ' + clockTime(entry.timing.start) + ' – ' + clockTime(entry.timing.end)
                      : 'Marca retirada'}{entry.occurrence && ' · Aparición ' + entry.occurrence}</li>
                ))}
              </ol>
            </details>
          )}
        </div>
      )}
    </div>
  );
}
