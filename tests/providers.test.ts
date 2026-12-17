import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { once } from 'node:events';
import { compareThemes } from '../src/comparison.ts';

const valid = {
  language: 'es', originalLanguage: 'Español', summary: 'Resumen de prueba',
  stats: { wordCount: 3, complexity: 'Baja' },
  sentiment: { score: 0, label: 'Neutral', subjectivity: 0.3 },
  keywords: [], topQuotes: [], insights: [],
  analisis_tematico: [{ tema: 'Tecnología', citas_textuales: ['Texto de prueba'] }],
  extractedMetadata: { name: 'PersonaPrivada' }
};
const ai = { provider: 'openai', model: 'modelo', key: 'solo-analisis' };
const local = { provider: 'ollama', model: 'qwen3:8b' };

test('el cotejo agrupa temas y distingue acentos, omisiones y citas duplicadas', () => {
  const result = compareThemes(valid, { ...valid, analisis_tematico: [
    { tema: ' TECNOLOGÍA ', citas_textuales: ['Texto  de prueba', 'Texto de prueba'] },
    { tema: 'Tecnologia', citas_textuales: ['Texto de prueba'] },
    { tema: 'tecnología', citas_textuales: ['Texto ... prueba'] }
  ] });
  assert.equal(result.length, 2);
  assert.equal(result[0].matches, 1);
  assert.equal(result[0].right.length, 3);
  assert.equal(result[1].shared, false);
});

test('proveedores con transporte simulado y datos temporales', async t => {
  const cwd = process.cwd();
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'temalia-ia-'));
  process.chdir(temp);
  process.env.NODE_ENV = 'test';
  process.env.TEMALIA_AI_BASES = 'https://autorizado.example/v1';
  process.env.GEMINI_API_KEY = 'solo-google';
  const database = await import('../db.ts');
  const { app } = await import('../server.ts');
  const { ensureUploads } = await import('../originals.ts');
  ensureUploads();
  database.initDb();
  const db = database.default;
  const server = app.listen(0, '127.0.0.1');
  t.after(() => {
    server.close();
    db.close();
    process.chdir(cwd);
    fs.rmSync(temp, { recursive: true, force: true });
  });
  await once(server, 'listening');
  const address = server.address();
  assert.ok(address && typeof address !== 'string');
  const api = (route: string, init?: RequestInit) => fetch('http://127.0.0.1:' + address.port + '/api' + route, init);
  const post = (route: string, data: object) => api(route, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data)
  });
  async function upload(name: string) {
    const body = new FormData();
    body.append('file', new Blob(['Texto de prueba']), name);
    const response = await api('/upload', { method: 'POST', body });
    assert.ok(response.ok);
    return '/interviews/' + (await response.json()).id;
  }
  const calls: { url: string; headers: Headers; data: any }[] = [];
  let output = 'OK';
  let status = 200;
  app.locals.createGemini = () => { throw Error('Gemini inesperado'); };
  app.locals.aiFetch = async (url: string, options: RequestInit) => {
    assert.equal(options.redirect, 'error');
    const data = typeof options.body === 'string' ? JSON.parse(options.body) : options.body;
    calls.push({ url, headers: new Headers(options.headers), data });
    if (status !== 200) return new Response('Error privado solo-analisis', { status });
    if (data instanceof FormData) return Response.json({ text: 'Transcripción privada. Texto de prueba' });
    if (url.endsWith('/messages')) return Response.json({ content: [{ type: 'text', text: output }] });
    return Response.json({ model: 'modelo-efectivo', choices: [{ message: { content: output } }] });
  };

  await t.test('valida destinos y modelos antes de enviar datos y aísla los errores remotos', async () => {
    for (const profile of [
      { ...ai, provider: 'otro' }, { ...ai, key: '' }, { ...ai, model: '' },
      { ...local, model: 'modelo:cloud' }, ...['https://ajeno.example/v1', 'https://autorizado.example/v12',
        'http://127.0.0.1@otro.example', 'https://localhost/?key=abc', 'file:///privado']
        .map(base => ({ ...ai, provider: 'custom', base }))
    ]) assert.equal((await post('/ai/test', { ai: profile })).status, 400);
    assert.equal(calls.length, 0);
    status = 401;
    const failure = await post('/ai/test', { ai });
    assert.equal(failure.status, 502);
    assert.doesNotMatch(await failure.text(), /solo-analisis|privado/);
    status = 200;
  });

  await t.test('la prueba y la traducción usan solo la clave y la URL del proveedor solicitado', async () => {
    for (const [provider, base] of Object.entries({
      openai: 'https://api.openai.com/v1', deepseek: 'https://api.deepseek.com',
      mistral: 'https://api.mistral.ai/v1', openrouter: 'https://openrouter.ai/api/v1',
      custom: 'https://autorizado.example/v1', ollama: 'http://127.0.0.1:11434/v1'
    })) {
      const profile = { ...ai, provider, base: provider === 'custom' ? base : 'https://ajeno.example' };
      const response = await post('/ai/test', { ai: profile });
      assert.deepEqual(await response.json(), { model: 'modelo-efectivo' });
      const call = calls.at(-1)!;
      assert.equal(call.url, base + '/chat/completions');
      assert.equal(call.headers.get('authorization'), provider === 'ollama' ? null : 'Bearer solo-analisis');
      assert.equal(call.data.model, ai.model);
      assert.doesNotMatch(JSON.stringify(call.data), /solo-analisis|solo-google/);
    }
    output = 'Respuesta';
    const result = await post('/translate', { ai: local, text: 'Answer' });
    assert.deepEqual(await result.json(), { translatedText: output });
    assert.equal(calls.at(-1)!.data.messages.at(-1).content, 'Answer');
  });

  const base = await upload('PersonaPrivada.txt');
  await t.test('Claude recibe su protocolo y conserva los turnos del revisor', async () => {
    const messages = [{ role: 'user', content: 'Pregunta' }, { role: 'model', content: 'Hola' }, { role: 'user', content: 'Más' }];
    const response = await post(base + '/chat', { ai: { ...ai, provider: 'anthropic' }, messages });
    assert.deepEqual(await response.json(), { text: output });
    const call = calls.at(-1)!;
    assert.equal(call.url, 'https://api.anthropic.com/v1/messages');
    assert.equal(call.headers.get('x-api-key'), ai.key);
    assert.ok(call.headers.get('anthropic-version'));
    assert.equal(call.headers.has('authorization'), false);
    assert.equal(call.data.messages[1].role, 'assistant');
    assert.ok(call.data.system);
  });

  await t.test('compara sin sustituir el principal ni mezclar las citas, el historial o las revisiones', async () => {
    const analyze = (comparison: boolean) => post(base + '/analyze', { ai, comparison });
    const runs = async () => (await api(base + '/runs')).json();
    assert.equal((await analyze(true)).status, 409);
    output = JSON.stringify(valid);
    const primary = (await (await analyze(false)).json()).analysis;
    assert.equal(primary.provenance.provider, 'OpenAI');
    assert.equal(primary.provenance.model, 'modelo-efectivo');
    assert.doesNotMatch(JSON.stringify(primary), /PersonaPrivada|solo-analisis/);
    db.prepare("UPDATE quotes SET review_status = 'confirmed'").run();
    const previous = await (await api(base + '/analysis')).json();
    const stats = await (await api('/stats')).json();
    output = JSON.stringify({ ...valid, summary: 'Alternativa', analisis_tematico: [] });
    assert.ok((await analyze(true)).ok);
    assert.deepEqual(await (await api(base + '/analysis')).json(), previous);
    assert.deepEqual(await (await api('/stats')).json(), stats);
    const [run] = await runs();
    assert.equal(run.analysis.summary, 'Alternativa');
    assert.doesNotMatch(JSON.stringify(run), /PersonaPrivada|solo-analisis/);
    output = '{}';
    assert.equal((await analyze(true)).status, 422);
    assert.equal((await analyze(false)).status, 422);
    assert.deepEqual(await runs(), [run]);
    assert.deepEqual(await (await api(base + '/analysis')).json(), previous);
    assert.equal((await api(base + '/runs/' + run.id, { method: 'DELETE' })).status, 204);
    assert.deepEqual(await runs(), []);
    output = JSON.stringify({ ...valid, summary: 'Reanálisis' });
    assert.ok((await analyze(false)).ok);
    assert.equal((await runs())[0].analysis.summary, valid.summary);
    assert.ok((await api(base, { method: 'DELETE' })).ok);
    assert.deepEqual(await runs(), []);
  });

  for (const provider of ['local', 'openai']) {
    await t.test('transcripción independiente y reutilización sin reenviar el audio con ' + provider, async () => {
      const row = await upload('PersonaPrivada.wav');
      const speech = { provider, model: 'whisper-1', key: 'solo-audio', base: 'http://127.0.0.1:8000/v1' };
      const start = calls.length;
      assert.equal((await post(row + '/analyze', { ai })).status, 400);
      assert.equal((await post(row + '/analyze', { ai, speech: { ...speech, provider: 'local', base: 'https://autorizado.example/v1' } })).status, 400);
      assert.equal(calls.length, start);
      output = JSON.stringify(valid);
      const response = await post(row + '/analyze', { ai, speech });
      const { analysis } = await response.json();
      assert.equal(response.status, 200);
      const [audio, text] = calls.slice(start);
      assert.equal(audio.url, (provider === 'local' ? speech.base : 'https://api.openai.com/v1') + '/audio/transcriptions');
      assert.equal(audio.data.get('file').name, 'audio.wav');
      assert.equal(audio.data.get('model'), speech.model);
      assert.equal(audio.headers.get('authorization'), 'Bearer solo-audio');
      assert.equal(text.headers.get('authorization'), 'Bearer solo-analisis');
      assert.match(text.data.messages.at(-1).content, /Transcripción privada/);
      assert.doesNotMatch(JSON.stringify(text.data), /solo-audio|PersonaPrivada/);
      assert.equal(analysis.transcription, 'Transcripción privada. Texto de prueba');
      assert.match(analysis.provenance.transcriber, /whisper-1/);
      assert.ok((await post(row + '/analyze', { ai: local, comparison: true })).ok);
      assert.equal(calls.length, start + 3);
      assert.match(calls.at(-1)!.data.messages.at(-1).content, /Transcripción privada/);
      assert.doesNotMatch(JSON.stringify(db.prepare('SELECT result FROM analysis_runs').all()), /Transcripción privada|PersonaPrivada|solo-audio/);
    });
  }
  await t.test('envía multipart y JSON reales a un servidor de prueba local sin cruzar credenciales', async () => {
    const { createServer } = await import('node:http');
    const requests: { url?: string; key?: string; data: string }[] = [];
    const service = createServer(async (req, res) => {
      let data = '';
      for await (const part of req) data += part;
      requests.push({ url: req.url, key: req.headers.authorization, data });
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify(req.url?.endsWith('/transcriptions') ? { text: 'Fragmento local. Texto de prueba' } :
        { choices: [{ message: { content: JSON.stringify(valid) } }] }));
    });
    service.listen(0, '127.0.0.1');
    await once(service, 'listening');
    const address = service.address();
    assert.ok(address && typeof address !== 'string');
    const base = 'http://127.0.0.1:' + address.port + '/v1';
    const row = await upload('PersonaPrivada.wav');
    const mock = app.locals.aiFetch;
    try {
      delete app.locals.aiFetch;
      const response = await post(row + '/analyze', {
        ai: { ...ai, provider: 'custom', base },
        speech: { provider: 'local', base, model: 'whisper', key: 'solo-audio' }
      });
      assert.equal(response.status, 200);
      assert.equal(requests.length, 2);
      assert.equal(requests[0].url, '/v1/audio/transcriptions');
      assert.equal(requests[0].key, 'Bearer solo-audio');
      assert.match(requests[0].data, /filename="audio.wav"/);
      assert.doesNotMatch(requests[0].data, /PersonaPrivada|solo-analisis/);
      assert.equal(requests[1].url, '/v1/chat/completions');
      assert.equal(requests[1].key, 'Bearer solo-analisis');
      assert.match(JSON.parse(requests[1].data).messages.at(-1).content, /Fragmento local/);
    } finally {
      app.locals.aiFetch = mock;
      service.close();
    }
  });
});
