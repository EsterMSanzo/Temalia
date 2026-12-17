import type { Request, Response } from 'express';
import fs from 'node:fs';
import { createPartFromUri } from '@google/genai';
import { providers, transcribers, type Profile, type SpeechProfile } from './src/providers.ts';
import { InvalidAnalysis } from './research.ts';

const endpoints = {
  openai: 'https://api.openai.com/v1',
  anthropic: 'https://api.anthropic.com/v1',
  deepseek: 'https://api.deepseek.com',
  mistral: 'https://api.mistral.ai/v1',
  openrouter: 'https://openrouter.ai/api/v1',
  ollama: 'http://127.0.0.1:11434/v1'
};
class ConfigurationError extends Error {}
export function aiError(res: Response, error: unknown) {
  if (error instanceof InvalidAnalysis) return res.status(422).json({ error: error.message });
  if (error instanceof ConfigurationError) return res.status(400).json({ error: error.message });
  const code = Number((error as {status?: number})?.status);
  const reason = code === 401 || code === 403 ? 'Comprueba la clave y los permisos.'
    : code === 429 || code === 402 ? 'Comprueba el saldo o la cuota.'
    : code === 413 ? 'El archivo supera el límite del servicio.'
    : 'Comprueba la conexión, el modelo y el formato de los datos.';
  return res.status(502).json({ error: 'El servicio de IA no pudo completar la solicitud. ' + reason });
}

function baseUrl(value: unknown, localOnly = false) {
  try {
    const url = new URL(String(value));
    const base = url.href.replace(/\/+$/, '');
    const loopback = ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname);
    const approved = process.env.TEMALIA_AI_BASES?.split(',').map(s => s.trim().replace(/\/+$/, '')).includes(base);
    if (!url.username && !url.password && !url.search && !url.hash &&
        ((loopback && ['http:', 'https:'].includes(url.protocol)) ||
        (!localOnly && url.protocol === 'https:' && approved))) return base;
  } catch { /* Invalid URL */ }
  throw new ConfigurationError(localOnly ? 'Whisper requiere una URL local.' :
    'Usa una URL local o autoriza la URL HTTPS exacta en TEMALIA_AI_BASES y reinicia Temalia.');
}

function validate(p: Profile | SpeechProfile) {
  const name = p.provider === 'local' ? 'Whisper local' : providers[p.provider].name;
  if (typeof p.model !== 'string' || !/^[a-zA-Z0-9][a-zA-Z0-9._:/@+-]{0,199}$/.test(p.model))
    throw new ConfigurationError('Indica un modelo válido para ' + name + '.');
  if (p.key != null && typeof p.key !== 'string') throw new ConfigurationError('Clave no válida.');
  if (p.provider === 'custom' || p.provider === 'local') p.base = baseUrl(p.base, p.provider === 'local');
  if (p.provider === 'ollama') {
    p.key = '';
    if (/cloud/i.test(p.model)) throw new ConfigurationError('Elige un modelo local de Ollama.');
  }
  if (p.provider === 'gemini' && !p.key) p.key = process.env.GEMINI_API_KEY?.trim();
  if (!p.key && !['custom', 'local', 'ollama'].includes(p.provider)) throw new ConfigurationError('Falta la clave de ' + name + ' en Configuración.');
}

export function profile(req: Request): Profile {
  const raw = req.body?.ai;
  const p: Profile = raw === undefined ?
    { provider: 'gemini', key: req.get('X-Gemini-API-Key'), model: providers.gemini.models[0] } : { ...raw };
  if (typeof p.provider !== 'string' || !Object.hasOwn(providers, p.provider)) throw new ConfigurationError('Proveedor desconocido.');
  validate(p);
  return p;
}

export function speechProfile(req: Request, main: Profile): SpeechProfile {
  const raw = req.body?.speech;
  const p: SpeechProfile = raw === undefined && main.provider === 'gemini' ? { ...main, provider: 'gemini' } : { ...raw };
  if (typeof p.provider !== 'string' || !Object.hasOwn(transcribers, p.provider)) throw new ConfigurationError('Configura el servicio de transcripción.');
  validate(p);
  return p;
}

async function post(req: Request, url: string, key: string | undefined, data: object, claude = false) {
  const headers: Record<string, string> = {};
  if (claude) {
    headers['x-api-key'] = key!;
    headers['anthropic-version'] = '2023-06-01';
  } else if (key) headers.Authorization = 'Bearer ' + key;
  if (!(data instanceof FormData)) headers['Content-Type'] = 'application/json';
  const send: typeof fetch = req.app.locals.aiFetch || fetch;
  const result = await send(url, { method: 'POST', headers, redirect: 'error',
    body: data instanceof FormData ? data : JSON.stringify(data), signal: AbortSignal.timeout(300000) });
  if (!result.ok) throw Object.assign(new Error('Provider request failed'), { status: result.status });
  return result.json();
}

type Message = { role: 'user' | 'model'; content: string };
export async function generate(req: Request, p: Profile, instruction: string, messages: Message[], json = false) {
  if (p.provider === 'gemini') {
    const ai = req.app.locals.createGemini(p.key);
    return geminiGenerate(ai, p.model, {
      config: { systemInstruction: instruction, ...(json && { responseMimeType: 'application/json', temperature: 0 }) },
      contents: messages.map(m => ({ role: m.role, parts: [{ text: m.content }] }))
    }, req.body?.ai === undefined);
  }
  const base = p.provider === 'custom' ? p.base : endpoints[p.provider];
  const conversation = messages.map(m => ({ role: m.role === 'model' ? 'assistant' : 'user', content: m.content }));
  const claude = p.provider === 'anthropic';
  const result = claude
    ? await post(req, base + '/messages', p.key, { model: p.model, system: instruction, messages: conversation, max_tokens: 16384 }, true)
    : await post(req, base + '/chat/completions', p.key, {
        model: p.model, messages: [{ role: 'system', content: instruction }, ...conversation],
        ...(json && p.provider !== 'custom' && p.provider !== 'openrouter' && { response_format: { type: 'json_object' } })
      });
  const text = claude ? result.content?.filter((part: any) => part.type === 'text').map((part: any) => part.text).join('')
    : result.choices?.[0]?.message?.content;
  if (typeof text !== 'string' || !text.trim() || result.stop_reason === 'max_tokens' ||
      result.choices?.[0]?.finish_reason === 'length') throw new Error('Empty or truncated output');
  return { text, model: typeof result.model === 'string' && result.model ? result.model : p.model };
}

export async function geminiGenerate(ai: any, selected: string, params: object, legacy = false): Promise<{text: string; model: string}> {
  const models = legacy ? providers.gemini.models : [selected];
  for (const model of models) {
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        const response = await ai.models.generateContent({ model, ...params });
        if (!response.text) throw new Error('Empty output');
        return { text: response.text, model: response.modelVersion || model };
      } catch (error: any) {
        if ([429, 503].includes(Number(error.status || error.code)) && attempt < 3) {
          await new Promise(resolve => setTimeout(resolve, 1500 * attempt));
        } else if (model === models.at(-1)) throw error;
        else break;
      }
    }
  }
  throw new Error('No response');
}

export async function geminiAudio(req: Request, p: SpeechProfile, file: string, mimeType: string, instruction: string) {
  const ai = req.app.locals.createGemini(p.key);
  let uploaded = await ai.files.upload({ file, config: { mimeType } });
  const name = uploaded.name;
  try {
    for (let i = 0; i < 30 && uploaded.state === 'PROCESSING'; i++) {
      await new Promise(resolve => setTimeout(resolve, 2000));
      uploaded = await ai.files.get({ name });
    }
    if (uploaded.state !== 'ACTIVE') throw new Error('Audio unavailable');
    return await geminiGenerate(ai, p.model, {
      config: { responseMimeType: 'application/json', temperature: 0 },
      contents: [{ text: instruction }, createPartFromUri(uploaded.uri, uploaded.mimeType)]
    }, req.body?.ai === undefined);
  } finally {
    if (name) await ai.files.delete({ name }).catch(() => console.warn('No se pudo eliminar el audio temporal de Gemini.'));
  }
}

export function parseJSON(text: string) {
  try { return JSON.parse(text.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '')); }
  catch { throw new InvalidAnalysis(); }
}

export async function transcribe(req: Request, p: SpeechProfile, file: string, mime: string) {
  if (p.provider === 'gemini') {
    const result = await geminiAudio(req, p, file, mime,
      'Transcribe el audio completo en su idioma original. Sustituye nombres privados por [nombre]. Devuelve solo JSON {"text":"transcripción completa"}.');
    return { text: parseJSON(result.text)?.text, model: result.model };
  }
  const form = new FormData();
  form.set('model', p.model);
  form.set('file', new Blob([await fs.promises.readFile(file)], { type: mime }), 'audio' + file.slice(file.lastIndexOf('.')));
  const base = p.provider === 'local' ? p.base : endpoints.openai;
  const result = await post(req, base + '/audio/transcriptions', p.key, form);
  return { text: result.text, model: p.model };
}
