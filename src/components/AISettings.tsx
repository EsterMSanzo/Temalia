import { useId, useState } from 'react';
import { AudioLines, Cpu, Loader2 } from 'lucide-react';
import { providers, providerIds, transcribers, type Profile, type Provider } from '../providers';
import { postAI, preferences, savePreferences, speechConfig, type Preferences } from '../services/aiService';

export const field = 'mt-1 w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm font-normal text-slate-800 focus:outline-indigo-600';
const panel = 'space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm text-sm font-medium text-slate-700';

export function ModelFields({ profile, change, select }: {
  profile: Profile; change: (value: Partial<Profile>) => void; select: (id: Provider) => void;
}) {
  const list = useId();
  return <div className="grid gap-3 md:grid-cols-2">
    <label>Proveedor de IA
      <select className={field} value={profile.provider} onChange={e => select(e.target.value as Provider)}>
        {providerIds.map(id => <option key={id} value={id}>{providers[id].name}</option>)}
      </select>
    </label>
    <label>Modelo
      <input className={field} list={list} required value={profile.model} placeholder="Identificador del modelo"
        onChange={e => change({ model: e.target.value })} />
      <datalist id={list}>{providers[profile.provider].models.filter(Boolean).map(model => <option key={model} value={model} />)}</datalist>
    </label>
  </div>;
}

export default function AISettings() {
  const [settings, setSettings] = useState(preferences);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const { active, profiles } = settings;
  const profile = profiles[active];
  const speech = speechConfig(settings);
  function update(patch: Partial<Preferences>) {
    setSettings({ ...settings, ...patch });
    setMessage('');
  }
  function change(patch: Partial<Profile>) {
    update({ profiles: { ...profiles, [active]: { ...profile, ...patch } } });
  }
  async function test() {
    setBusy(true);
    setMessage('');
    try {
      const result = await postAI('/api/ai/test', { ai: profile });
      setMessage('Conexión verificada con ' + result.model + '. Guarda los cambios para usarlo.');
    } catch (e) { setMessage((e as Error).message); }
    finally { setBusy(false); }
  }
  return <fieldset disabled={busy} className={panel}>
    <h3 className="flex items-center gap-2 font-semibold text-slate-900"><Cpu size={18} className="text-indigo-600" />Inteligencia artificial</h3>
    <ModelFields profile={profile} change={change} select={id => update({ active: id })} />
    <p className="text-xs font-normal text-slate-500">Elige una sugerencia o escribe el modelo exacto. Se usará para análisis, consultas y traducciones.</p>
    {active === 'custom' && <>
      <label className="block">URL base de la API
        <input className={field} type="url" value={profile.base} onChange={e => change({ base: e.target.value, key: '' })} />
      </label>
      <p className="text-xs">Usa localhost o una dirección HTTPS autorizada en TEMALIA_AI_BASES. Al cambiar la URL se borra la clave de este perfil.</p>
    </>}
    {active === 'ollama'
      ? <p className="text-xs">Conexión a 127.0.0.1:11434. Usa un modelo instalado y desactiva la nube en Ollama si trabajas sin conexión.</p>
      : <label className="block">Clave API de {providers[active].name}
          <input type="password" autoComplete="off" className={field} value={profile.key} onChange={e => change({ key: e.target.value.trim() })}
            placeholder={active === 'gemini' ? 'Vacía para usar la clave del servidor, si existe' : 'Clave de este proveedor'} />
        </label>}
    <div className="space-y-3 border-t border-slate-100 pt-4">
      <h4 className="flex items-center gap-2 font-semibold text-slate-900"><AudioLines size={18} className="text-indigo-600" />Transcripción de audio</h4>
      <label className="block">Servicio de transcripción
        <select className={field} value={settings.speech} onChange={e => update({ speech: e.target.value as Preferences['speech'] })}>
          <option value="auto">Automático según el proveedor de análisis</option>
          {Object.entries(transcribers).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
        </select>
      </label>
      {speech?.provider === 'local' && <>
        <label className="block">URL local de Whisper
          <input className={field} type="url" value={settings.whisper} onChange={e => update({ whisper: e.target.value, localKey: '' })} />
        </label>
        <div className="grid gap-3 md:grid-cols-2">
          <label>Modelo de transcripción<input className={field} value={settings.localModel} onChange={e => update({localModel: e.target.value})} /></label>
          <label>Clave local opcional<input className={field} type="password" autoComplete="off" value={settings.localKey} onChange={e => update({localKey: e.target.value.trim()})} /></label>
        </div>
      </>}
      {speech?.provider === 'openai' && <label className="block">Modelo de transcripción de OpenAI
        <input className={field} value={settings.openaiModel} onChange={e => update({ openaiModel: e.target.value })} />
      </label>}
      {speech && speech.provider !== 'local' && speech.provider !== active && <label className="block">Clave compartida con el perfil {transcribers[speech.provider]}
        <input type="password" autoComplete="off" className={field} value={profiles[speech.provider].key}
          onChange={e => update({ profiles: { ...profiles, [speech.provider]: { ...profiles[speech.provider as Provider], key: e.target.value.trim() } } })} />
      </label>}
      <p className="rounded-lg bg-indigo-50 p-3 text-xs leading-5 text-indigo-900">{speech
        ? 'Audio → ' + transcribers[speech.provider] + ' (' + speech.model + ') · Análisis → ' + providers[active].name
        : 'Puedes analizar documentos. Para audio, elige un transcriptor.'}</p>
    </div>
    <p className="text-xs font-normal leading-5 text-slate-600">Las claves se guardan en este navegador sin cifrado adicional. La prueba envía un mensaje breve al modelo de análisis y puede tener coste.</p>
    <div className="flex flex-wrap gap-2">
      <button className="rounded-lg bg-indigo-600 px-4 py-2 text-white hover:bg-indigo-700" onClick={() => {
        if (!profile.model.trim()) return setMessage('Indica el modelo.');
        savePreferences(settings);
        setMessage('Configuración guardada. Proveedor activo · ' + providers[active].name);
      }}>Guardar configuración</button>
      <button className="flex items-center gap-2 rounded-lg border border-slate-300 px-4 py-2 hover:bg-slate-50" onClick={test}>
        {busy && <Loader2 className="animate-spin" size={16} />}Probar conexión
      </button>
    </div>
    {message && <p role="status" className="text-sm">{message}</p>}
  </fieldset>;
}
