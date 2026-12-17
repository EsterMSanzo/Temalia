import type { Interview } from '../types';
import { describe, providers, providerIds, transcribers, type Profile, type Provider, type SpeechProfile, type Transcriber } from '../providers';

const storage = 'temalia.ai.v1';
export interface Preferences {
  active: Provider;
  profiles: Record<Provider, Profile>;
  speech: Transcriber | 'auto';
  whisper: string;
  localModel: string;
  localKey: string;
  openaiModel: string;
}

export function preferences(): Preferences {
  let values: Partial<Preferences> = {};
  try { values = JSON.parse(localStorage.getItem(storage) || '{}') ?? {}; }
  catch { /* Ignore damaged preferences without overwriting the original. */ }
  if (!values.active || !providerIds.includes(values.active)) values.active = 'gemini';
  const profiles = Object.fromEntries(providerIds.map(provider => [provider, {
    model: providers[provider].models[0],
    key: provider === 'gemini' ? localStorage.getItem('gemini_api_key') || '' : '',
    base: provider === 'custom' ? 'http://127.0.0.1:1234/v1' : undefined,
    ...values.profiles?.[provider], provider
  }])) as Record<Provider, Profile>;
  return { active: 'gemini', speech: 'auto', whisper: 'http://127.0.0.1:8000/v1',
    localModel: 'whisper-1', localKey: '', openaiModel: 'whisper-1', ...values, profiles };
}

export function savePreferences(settings: Preferences) {
  localStorage.setItem(storage, JSON.stringify(settings));
  localStorage.removeItem('gemini_api_key');
  window.dispatchEvent(new Event('temalia-ai'));
}

export function activeProfile() {
  const settings = preferences();
  return settings.profiles[settings.active];
}

export function speechConfig(s: Preferences): SpeechProfile | undefined {
  const service = s.speech === 'auto' ? (s.active === 'gemini' || s.active === 'openai' ? s.active :
    s.active === 'ollama' ? 'local' : undefined) : s.speech;
  if (service === 'local') return { provider: service, base: s.whisper, key: s.localKey, model: s.localModel };
  if (service === 'gemini') return { provider: service, key: s.profiles.gemini.key, model: s.profiles.gemini.model };
  if (service === 'openai') return { provider: service, key: s.profiles.openai.key, model: s.openaiModel };
}

export async function postAI(url: string, data: object) {
  const response = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data) });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || 'No se pudo completar la solicitud.');
  return result;
}

export async function analyzeInterview(interview: Interview, alternative?: Profile): Promise<boolean> {
  const s = preferences();
  const ai = alternative || s.profiles[s.active];
  const speech = interview.isAudio && !alternative ? speechConfig(s) : undefined;
  if (interview.isAudio && !alternative && !speech) throw new Error('Elige un transcriptor en Configuración antes de analizar audio.');
  const source = interview.isAudio ? 'la transcripción completa, que puede contener nombres,' : 'el texto completo';
  const notice = speech ? 'El audio se enviará a ' + transcribers[speech.provider] + ' · ' + speech.model +
    (speech.base ? ' · ' + speech.base : '') + '.\n' : '';
  const destination = speech?.provider === 'gemini' && ai.provider === 'gemini'
    ? 'El mismo modelo analizará la grabación.'
    : 'Se enviará ' + source + ' a ' + describe(ai) + '.';
  if (!window.confirm(notice + destination + '\nSe incluyen metadatos. El contenido puede identificar a personas y generar costes. ¿Continuar?')) return false;
  await postAI('/api/interviews/' + interview.id + '/analyze', { ai, speech, comparison: !!alternative });
  return true;
}

export async function chatAboutInterview(interview: Interview, ai: Profile, messages: {role: 'user' | 'model'; content: string}[]) {
  const result = await postAI('/api/interviews/' + interview.id + '/chat', { ai, messages });
  return result.text as string;
}
