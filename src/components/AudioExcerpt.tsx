import { useEffect, useRef, useState } from 'react';
import { clockTime, timingLabels } from '../reviewLabels';
import type { AudioRange } from '../types';

interface Props {
  url: string;
  timing: AudioRange | null;
  busy: boolean;
  onSave: (value: { start: number; end: number; duration: number } | { clear: true }) => Promise<boolean>;
}

export default function AudioExcerpt({ url, timing, busy, onSave }: Props) {
  const player = useRef<HTMLAudioElement>(null);
  const frame = useRef(0);
  const [duration, setDuration] = useState(0);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(false);
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const usable = timing && duration > 0 && timing.end <= duration;
  const valid = start !== '' && end !== '' && +start >= 0 && +end > +start && +end <= duration;

  function stopTracking() {
    cancelAnimationFrame(frame.current);
  }
  useEffect(() => stopTracking, []);

  async function playClip() {
    const audio = player.current;
    if (!audio || !timing || !usable) return;
    stopTracking();
    audio.currentTime = timing.start;
    try {
      await audio.play();
      function tick() {
        if (!audio || !timing || audio.paused) return;
        if (audio.currentTime >= timing.end) audio.pause();
        else frame.current = requestAnimationFrame(tick);
      }
      tick();
    } catch { setError('No se pudo reproducir el fragmento. Comprueba el formato de audio.'); }
  }

  function edit() {
    stopTracking();
    player.current?.pause();
    setStart(usable ? String(timing.start) : '');
    setEnd(usable ? String(timing.end) : '');
    setEditing(true);
  }

  const button = 'rounded border border-indigo-200 px-2.5 py-1.5 font-medium text-indigo-700 hover:bg-indigo-50 disabled:opacity-50';
  return (
    <div className="my-4 space-y-3 rounded-lg bg-slate-50 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        {timing ? <span className="font-semibold tabular-nums">
          {clockTime(timing.start)} – {clockTime(timing.end)} · {timingLabels[timing.origin]}
        </span> : <span>Sin marca de tiempo</span>}
        {usable && !editing && <button className={button} onClick={playClip}>Escuchar fragmento</button>}
      </div>
      <audio ref={player} className="w-full" controls preload="metadata" src={url}
        onPause={stopTracking}
        onLoadedMetadata={e => {
          const audio = e.currentTarget;
          if (!Number.isFinite(audio.duration)) return;
          setDuration(audio.duration);
          if (timing && timing.end <= audio.duration) audio.currentTime = timing.start;
        }}
        onError={() => setError('El navegador no ha podido abrir esta grabación.')} />
      {error && <p role="alert" className="text-red-700">{error}</p>}
      {timing && duration > 0 && !usable && <p className="text-amber-800">La marca supera la duración de la grabación. Corrígela antes de usarla.</p>}
      {editing ? (
        <fieldset disabled={busy} className="space-y-3">
          {(['Inicio', 'Fin'] as const).map(label => {
            const update = label === 'Inicio' ? setStart : setEnd;
            return (
              <div key={label} className="flex flex-wrap items-center gap-2">
                <label className="flex items-center gap-2">
                  <span className="w-14">{label} (s)</span>
                  <input type="number" min="0" max={duration} step="any" className="w-24 rounded border border-slate-300 bg-white p-2"
                    value={label === 'Inicio' ? start : end} onChange={e => update(e.target.value)} />
                </label>
                <button className={button} onClick={() => update(String(player.current?.currentTime ?? 0))}
                  aria-label={label + ' en la posición actual'}>Usar posición actual</button>
              </div>
            );
          })}
          {!valid && <p>Indica un inicio anterior al fin dentro de los {duration.toFixed(2)} segundos de audio.</p>}
          <div className="flex flex-wrap gap-2">
            <button disabled={!valid} className={button} onClick={async () => {
              if (await onSave({ start: +start, end: +end, duration })) setEditing(false);
            }}>Guardar marca</button>
            <button className={button} onClick={() => setEditing(false)}>Cancelar</button>
            {timing && <button className={button} onClick={async () => {
              if (await onSave({ clear: true })) setEditing(false);
            }}>Quitar marca</button>}
          </div>
        </fieldset>
      ) : <button disabled={busy || !duration} className={button} onClick={edit}>{timing ? 'Ajustar marca' : 'Añadir marca'}</button>}
    </div>
  );
}
