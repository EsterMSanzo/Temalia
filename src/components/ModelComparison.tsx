import { useState } from 'react';
import { GitCompare, Loader2, Trash2 } from 'lucide-react';
import type { Analysis, Interview } from '../types';
import { activeProfile, analyzeInterview, preferences } from '../services/aiService';
import { compareThemes } from '../comparison';
import { field, ModelFields } from './AISettings';

interface Run { id: string; analysis: Analysis }

function reportEntry(run: Run) {
  const { provenance, summary, sentiment, insights } = run.analysis;
  return { label: label(run), provenance, summary, sentiment, insights };
}

function label(run: Run) {
  const info = run.analysis.provenance;
  return [run.id === 'main' && 'Principal', info?.provider, info?.model || (info ? 'Importación manual' : 'Análisis anterior'),
    info?.savedAt && new Date(info.savedAt).toLocaleString('es-ES')].filter(Boolean).join(' · ');
}

export default function ModelComparison({ interview }: { interview: Interview }) {
  const [open, setOpen] = useState(false);
  const [ai, setAI] = useState(activeProfile);
  const [runs, setRuns] = useState<Run[]>([]);
  const [leftId, setLeft] = useState('main');
  const [rightId, setRight] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const url = '/api/interviews/' + interview.id + '/runs';
  const options = [{ id: 'main', analysis: interview.analysis! }, ...runs];
  const a = options.find(r => r.id === leftId) || options[0];
  const b = options.find(r => r.id === rightId) || options.find(r => r.id !== a.id);
  const comparison = b ? compareThemes(a.analysis, b.analysis) : [];

  async function load(action: 'load' | 'new' | 'delete') {
    setBusy(true);
    setError('');
    try {
      if (action === 'new') {
        if (!await analyzeInterview(interview, ai)) return;
      }
      if (action === 'delete' && b && b.id !== 'main') {
        if (!window.confirm('¿Eliminar esta versión secundaria de la comparación?')) return;
        const response = await fetch(url + '/' + b.id, { method: 'DELETE' });
        if (!response.ok) throw new Error('No se pudo eliminar la versión.');
      }
      const result = await fetch(url);
      if (!result.ok) throw new Error('No se pudieron abrir los análisis.');
      const data: Run[] = await result.json();
      setRuns(data);
      setLeft('main');
      setRight(data[0]?.id || '');
    } catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  }

  return <section className="no-export rounded-xl border border-slate-200 bg-white p-5 text-sm" data-html2canvas-ignore="true">
    <button className="flex items-center gap-2 font-semibold text-indigo-700" aria-expanded={open} onClick={() => {
      if (!open && !busy) void load('load');
      setOpen(!open);
    }}><GitCompare size={18}/>{open ? 'Cerrar comparación' : 'Comparar modelos'}</button>
    {open && <fieldset disabled={busy} className="mt-4 space-y-4">
      <p className="text-slate-600">Crea una versión con otro modelo usando {interview.isAudio ? 'la transcripción guardada' : 'el documento original'}. Las citas, revisiones y estadísticas principales se conservan. Se usan las claves de Configuración.</p>
      <ModelFields profile={ai} select={id => setAI(preferences().profiles[id])} change={patch => setAI({ ...ai, ...patch })}/>
      <button className="flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 font-medium text-white disabled:opacity-60" onClick={() => load('new')}>
        {busy && <Loader2 className="animate-spin" size={16}/>}Generar versión adicional
      </button>
      {error && <p role="alert" className="text-red-700">{error}</p>}
      {b && <>
        <div className="grid gap-3 border-t border-slate-200 pt-4 md:grid-cols-2">
          {[a,b].map((run,i) => <div key={i} className="min-w-0 space-y-3">
            <label className="font-semibold">Análisis {i ? 'B' : 'A'}
              <select className={field} value={run.id} onChange={e => (i ? setRight : setLeft)(e.target.value)}>
                {options.map(opt => <option key={opt.id} value={opt.id} disabled={opt.id === (i ? a : b).id}>{label(opt)}</option>)}
              </select>
            </label>
            <p className="break-words text-xs text-slate-500">{run.analysis.provenance?.transcriber && 'Transcripción · ' + run.analysis.provenance.transcriber + ' · '}Instrucciones {run.analysis.provenance?.promptVersion || 'sin registro'}</p>
            <p className="leading-relaxed text-slate-700">{run.analysis.summary}</p>
            {run.analysis.sentiment && <p>Tono · {run.analysis.sentiment.label} ({run.analysis.sentiment.score})</p>}
          </div>)}
        </div>
        {interview.isAudio && <p className="text-xs text-slate-600">Las versiones adicionales usan la transcripción del análisis principal vigente al crearlas. Si se volvió a transcribir el audio, las versiones históricas pueden partir de textos distintos.</p>}
        <h4 className="font-semibold">Temas compartidos · {comparison.filter(c => c.shared).length} de {comparison.length}</h4>
        <p className="text-xs text-slate-500">Se comparan nombres de tema sin distinguir mayúsculas y citas literales sin diferencias de espaciado. Abre un tema para revisar los fragmentos.</p>
        <div className="divide-y divide-slate-200">
          {comparison.map(c => <details className="py-3" key={c.theme}>
            <summary className="cursor-pointer font-medium">{c.theme} · {c.shared ? 'Ambos' : c.left.length ? 'Solo A' : 'Solo B'} · {c.matches === 1 ? '1 cita idéntica' : c.matches + ' citas idénticas'}</summary>
            <div className="mt-2 grid gap-3 md:grid-cols-2">
              {[c.left,c.right].map((quotes,i) => <div key={i} className="space-y-2 rounded-lg bg-slate-50 p-3">
                <strong>{i ? 'B' : 'A'} · {quotes.length === 1 ? '1 cita' : quotes.length + ' citas'}</strong>
                {quotes.map((q,j) => <blockquote key={j} className="leading-relaxed">«{q}»</blockquote>)}
              </div>)}
            </div>
          </details>)}
        </div>
        <div className="flex flex-wrap justify-between gap-3">
          <button className="font-medium text-indigo-700" onClick={() => {
            if (!confirm('El archivo incluirá resúmenes, interpretaciones y citas. ¿Has revisado los datos identificativos?')) return;
            const report = { alias: interview.name, A: reportEntry(a), B: reportEntry(b), themes: comparison };
            const link = document.createElement('a');
            link.href = URL.createObjectURL(new Blob([JSON.stringify(report, null, 2)], {type:'application/json'}));
            link.download = 'comparacion-temalia.json';
            link.click();
            setTimeout(() => URL.revokeObjectURL(link.href), 1000);
          }}>Descargar comparación (JSON)</button>
          {b.id !== 'main' && <button className="flex items-center gap-1 text-red-700" onClick={() => load('delete')}><Trash2 size={14}/>Eliminar versión B</button>}
        </div>
      </>}
    </fieldset>}
  </section>;
}
