import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { once } from 'node:events';
import Database from 'better-sqlite3';
import { jsPDF } from 'jspdf';

test('Temalia 1.3 en una instalación temporal', async t => {
  const cwd = process.cwd();
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'temalia-test-'));
  const old = path.join(temp, 'A', 'uploads');
  const current = path.join(temp, 'B');
  fs.mkdirSync(old, { recursive: true });
  fs.mkdirSync(current);
  process.chdir(current);
  process.env.NODE_ENV = 'test';
  const database = await import('../db.ts');
  t.after(() => {
    if (database.default?.open) database.default.close();
    process.chdir(cwd);
    fs.rmSync(temp, { recursive: true, force: true });
  });
  const { app } = await import('../server.ts');
  const { originalPath, ensureUploads } = await import('../originals.ts');
  ensureUploads();

  await t.test('no arranca con una ruta de SQLite inválida', () => {
    fs.mkdirSync('temalia.db');
    assert.throws(() => database.initDb());
    fs.rmdirSync('temalia.db');
  });

  await t.test('migra desde ester.db sin cambiar el original y conserva las citas al reiniciar', () => {
    const source = new Database('ester.db');
    source.exec(`
      CREATE TABLE interviews (id TEXT PRIMARY KEY, name TEXT, source TEXT, country TEXT, date TEXT,
        original_name TEXT, file_path TEXT, mimetype TEXT, is_audio INTEGER, text_preview TEXT,
        status TEXT, analysis TEXT, created_at TEXT);
      CREATE TABLE quotes (id INTEGER PRIMARY KEY, interview_id TEXT REFERENCES interviews(id) ON DELETE CASCADE,
        tema TEXT, cita TEXT);
    `);
    const filename = 'PersonaPrivada.txt';
    fs.writeFileSync(path.join(old, filename), 'original A');
    fs.writeFileSync(path.join('uploads', filename), 'original B');
    source.prepare(`INSERT INTO interviews (id, name, file_path, mimetype, status, analysis)
      VALUES (?, 'Entrevistado 3', ?, 'text/plain', 'analyzed', ?)`)
      .run(filename, path.join(old, filename), JSON.stringify({ summary: 'Resumen', extractedMetadata: { name: 'PersonaPrivada' } }));
    source.prepare("INSERT INTO quotes VALUES (1, ?, 'Tema', 'Cita')").run(filename);
    source.close();
    const before = fs.readFileSync('ester.db');
    database.initDb();
    assert.deepEqual(fs.readFileSync('ester.db'), before);
    const id = database.default.prepare('SELECT id FROM interviews').pluck().get();
    assert.notEqual(id, filename);
    database.default.close();
    database.initDb();
    assert.equal(database.default.prepare('SELECT interview_id FROM quotes').pluck().get(), id);
    assert.equal(database.default.prepare('SELECT real_name FROM interviews').pluck().get(), 'PersonaPrivada');
    assert.throws(() => originalPath(path.join(old, filename)));
    assert.throws(() => originalPath('../ester.db'));
  });

  const db = database.default;
  const server = app.listen(0, '127.0.0.1');
  t.after(() => { server.close(); });
  await once(server, 'listening');
  const address = server.address();
  assert.ok(address && typeof address !== 'string');
  const url = 'http://127.0.0.1:' + address.port + '/api';
  const api = (route: string, options?: RequestInit) => fetch(url + route, options);
  const upload = (file: Blob, name: string) => {
    const body = new FormData();
    body.append('file', file, name);
    return api('/upload', { method: 'POST', body });
  };
  await t.test('rechaza orígenes ajenos y evita caché de entrevistas', async () => {
    assert.equal((await api('/interviews', { headers: { Origin: 'https://otro.example' } })).status, 403);
    assert.equal((await api('/interviews')).headers.get('cache-control'), 'no-store');
  });
  await t.test('la copia lee y borra solo sus originales y separa el detalle del listado', async () => {
    const list = await (await api('/interviews')).json();
    assert.equal(list.length, 1);
    assert.doesNotMatch(JSON.stringify(list), /PersonaPrivada|original_name|file_path|Resumen|original B/);
    const base = '/interviews/' + list[0].id;
    const analysis = await (await api(base + '/analysis')).json();
    assert.equal(analysis.summary, 'Resumen');
    assert.doesNotMatch(JSON.stringify(analysis), /PersonaPrivada/);
    assert.equal((await (await api(base + '/text')).json()).text, 'original B');
    assert.equal((await api(base, { method: 'DELETE' })).status, 200);
    assert.equal(fs.existsSync('uploads/PersonaPrivada.txt'), false);
    assert.equal(fs.readFileSync(path.join(old, 'PersonaPrivada.txt'), 'utf8'), 'original A');
    assert.equal(db.prepare('SELECT count(*) FROM quotes').pluck().get(), 0);
  });
  await t.test('asigna alias únicos en paralelo y no los reutiliza tras borrar', async () => {
    const add = async () => {
      const response = await upload(new Blob(['PersonaPrivada'], { type: 'text/plain' }), 'PersonaPrivada.txt');
      assert.equal(response.status, 200);
      const row = await response.json();
      assert.doesNotMatch(JSON.stringify(row), /PersonaPrivada|filePath|originalName|textPreview/);
      return row;
    };
    const rows = await Promise.all([add(), add(), add()]);
    assert.deepEqual(rows.map(r => r.name).sort(), ['Entrevistado 4', 'Entrevistado 5', 'Entrevistado 6']);
    await api('/interviews/' + rows[1].id, { method: 'DELETE' });
    const extra = await add();
    assert.equal(extra.name, 'Entrevistado 7');
    const conflict = await api('/interviews/' + extra.id + '/metadata', {
      method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: rows[0].name })
    });
    assert.equal(conflict.status, 409);
  });
  await t.test('lee PDF sin marcas de página y descarta documentos vacíos o dañados', async () => {
    const doc = new jsPDF();
    const count = fs.readdirSync('uploads').length;
    const blank = await upload(doc.output('blob'), 'vacio.pdf');
    assert.equal(blank.status, 422);
    assert.match((await blank.json()).error, /OCR/);
    assert.equal((await upload(new Blob(['error']), 'roto.pdf')).status, 422);
    assert.equal(fs.readdirSync('uploads').length, count);
    doc.text('Entrevista de prueba', 15, 15);
    const response = await upload(doc.output('blob'), 'prueba.pdf');
    assert.equal(response.status, 200);
    const row = await response.json();
    const result = await (await api('/interviews/' + row.id + '/text')).json();
    assert.equal(result.text.trim(), 'Entrevista de prueba');
  });

  await t.test('distingue un PDF con contraseña y no conserva la subida', async () => {
    const doc = new jsPDF({ encryption: { userPassword: 'prueba', ownerPassword: 'temporal' } });
    doc.text('Contenido', 15, 15);
    const count = fs.readdirSync('uploads').length;
    const response = await upload(doc.output('blob'), 'protegido.pdf');
    assert.equal(response.status, 422);
    assert.match((await response.json()).error, /contraseña/);
    assert.equal(fs.readdirSync('uploads').length, count);
  });

  await t.test('respalda temalia.db y señala ausencias y duplicados históricos sin renombrarlos', async () => {
    db.close();
    fs.renameSync('temalia.db', 'test-finished.db');
    fs.copyFileSync('ester.db', 'temalia.db');
    const previous = new Database('temalia.db');
    previous.prepare("INSERT INTO interviews (id, name, file_path) VALUES (?, ?, ?)")
      .run('otro', 'Entrevistado 3', path.join(old, 'otro.txt'));
    previous.close();
    database.initDb();
    const backup = fs.readdirSync('.').find(f => f.startsWith('temalia.db.before-'));
    assert.ok(backup);
    const copy = new Database(backup, { readonly: true });
    assert.equal(copy.prepare('SELECT count(*) FROM interviews').pluck().get(), 2);
    assert.equal(copy.pragma('user_version', { simple: true }), 0);
    copy.close();
    const rows = await (await api('/interviews')).json();
    assert.equal(rows.length, 2);
    for (const row of rows) {
      assert.equal(row.name, 'Entrevistado 3');
      assert.equal(row.duplicateAlias, true);
      assert.equal(row.missingOriginal, true);
    }
    assert.equal((await api('/interviews/' + rows[0].id + '/text')).ok, false);
    const candidate = rows[0];
    const restore = (confirmed: boolean) => {
      const body = new FormData();
      body.append('file', new Blob(['Texto de prueba'], { type: 'text/plain' }), 'copia.txt');
      body.append('project_id', 'default');
      if (confirmed) body.append('confirm', 'true');
      return api('/interviews/' + candidate.id + '/original', {method: 'POST', body});
    };
    assert.equal(candidate.canVerifyOriginal, false);
    assert.equal((await restore(false)).status, 422);
    assert.equal((await restore(true)).status, 200);
    database.default.close();
    database.initDb();
    assert.equal(fs.readdirSync('.').filter(f => f.startsWith('temalia.db.before-')).length, 1);
  });

  await t.test('crea una instalación nueva y conserva los alias por proyecto al borrar otro', async () => {
    database.default.close();
    fs.renameSync('temalia.db', 'test-second.db');
    fs.renameSync('ester.db', 'test-legacy.db');
    fs.renameSync('uploads', 'previous-uploads');
    ensureUploads();
    database.initDb();
    const project = await (await api('/projects', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({name: 'Prueba'})
    })).json();
    assert.ok(project.id);
    for (const id of ['default', project.id]) {
      const body = new FormData();
      body.append('project_id', id);
      body.append('file', new Blob(['Texto de prueba']), 'archivo.txt');
      const response = await api('/upload', { method: 'POST', body });
      assert.equal((await response.json()).name, 'Entrevistado 1');
    }
    assert.equal((await api('/projects/' + project.id, { method: 'DELETE' })).status, 200);
    assert.equal(fs.readdirSync('uploads').length, 1);
    const [remaining] = await (await api('/interviews')).json();
    assert.equal(remaining.missingOriginal, false);
  });

  const valid = {
    language: 'es', originalLanguage: 'español', summary: 'Resumen elegido',
    stats: { wordCount: 3, complexity: 'Baja' }, sentiment: { score: 0, label: 'Neutral', subjectivity: 0.3 },
    keywords: [], topQuotes: [], insights: [], analisis_tematico: [{ tema: 'Trabajo', citas_textuales: ['Cita elegida'] }]
  };
  await t.test('vincula solo la copia exacta sin sobrescribir ni cambiar análisis o citas', async () => {
    const db = database.default;
    const [row] = await (await api('/interviews')).json();
    const id = row.id;
    const save = await api('/interviews/' + id + '/analysis', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ analysis: { ...valid,
        extractedMetadata: { name: 'PersonaPrivada' } } })
    });
    assert.equal(save.status, 200);
    const relink = (text: string) => {
      const body = new FormData();
      body.append('file', new Blob([text]), 'recuperado.txt');
      body.append('project_id', 'default');
      return api('/interviews/' + id + '/original', { method: 'POST', body });
    };
    assert.equal((await relink('Texto de prueba')).status, 409);
    fs.renameSync(path.join('uploads', fs.readdirSync('uploads')[0]), 'reserva.txt');
    assert.equal((await relink('Otro texto')).status, 422);
    assert.equal(fs.readdirSync('uploads').length, 0);
    assert.equal((await relink('Texto de prueba')).status, 200);
    assert.equal(fs.readdirSync('uploads').length, 1);
    assert.equal(db.prepare('SELECT cita FROM quotes WHERE interview_id = ?').pluck().get(id), 'Cita elegida');
    assert.equal((await (await api('/interviews/' + id + '/analysis')).json()).summary, 'Resumen elegido');
  });

  await t.test('Word y Excel aplican el mismo filtro a citas, fichas y resúmenes', async () => {
    const db = database.default;
    db.exec("UPDATE interviews SET country = 'España', pais = NULL");
    const other = await (await upload(new Blob(['Otro']), 'otro.txt')).json();
    db.prepare("UPDATE interviews SET country = 'Italia', status = 'analyzed', analysis = ? WHERE id = ?")
      .run(JSON.stringify({summary:'Resumen excluido'}), other.id);
    db.prepare("INSERT INTO quotes (interview_id, tema, cita) VALUES (?, 'Trabajo', 'Cita excluida')").run(other.id);
    const bytes = async (format: string) => {
      const response = await api('/export/' + format + '?pais=Espa%C3%B1a');
      assert.equal(response.status, 200);
      return Buffer.from(await response.arrayBuffer());
    };
    const mammoth = await import('mammoth');
    const word = (await mammoth.extractRawText({ buffer: await bytes('word') })).value;
    assert.match(word, /Resumen elegido/);
    assert.match(word, /Cita elegida/);
    assert.doesNotMatch(word, /excluid|PersonaPrivada|Entrevistado 2/);
    const { default: excel } = await import('exceljs');
    const book = new excel.Workbook();
    await book.xlsx.load(await bytes('excel'));
    assert.equal(book.worksheets.length, 3);
    for (const sheet of book.worksheets) assert.equal(sheet.rowCount, 2);
    assert.equal(book.worksheets[0].getCell('B2').value, 'Cita elegida');
    assert.equal(book.worksheets[1].getCell('B2').value, 1);
    assert.equal(book.worksheets[2].getCell('A2').value, 'Entrevistado 1');
  });

  await t.test('Google Docs con cliente simulado, sesión aislada y estado de un solo uso', async t => {
    const { google } = await import('googleapis');
    const id = database.default.prepare("SELECT id FROM interviews WHERE name = 'Entrevistado 1'").pluck().get();
    const send = (cookie: string, interviewId?: unknown) => api('/export/google-docs', {
      method: 'POST', headers: { cookie, 'Content-Type': 'application/json' }, body: JSON.stringify({ interviewId })
    });
    assert.equal((await send('', id)).status, 401);
    const login = await api('/auth/google/url', { headers: {
      'X-Google-Client-Id': 'demo', 'X-Google-Client-Secret': 'demo'
    } });
    const cookie = login.headers.get('set-cookie')!.split(';')[0];
    const state = new URL((await login.json()).url).searchParams.get('state');
    assert.ok(state);
    const callback = (value: string) => api('/../auth/google/callback?code=demo&state=' + value, { headers: { cookie } });
    assert.equal((await callback('incorrecto')).status, 400);
    t.mock.method(google.auth.OAuth2.prototype, 'getToken', async () => ({ tokens: { access_token: 'demo' } }));
    let report = '';
    t.mock.method(google as { docs: (version: 'v1') => unknown }, 'docs', () => ({ documents: {
      create: async () => ({ data: { documentId: 'demo' } }),
      batchUpdate: async (request: unknown) => { report = JSON.stringify(request); }
    } }));
    assert.equal((await callback(state)).status, 200);
    assert.equal((await callback(state)).status, 400);
    assert.equal((await send(cookie)).status, 400);
    assert.equal((await send(cookie, id)).status, 200);
    assert.match(report, /Resumen elegido/);
    assert.doesNotMatch(report, /PersonaPrivada|excluido/);
    assert.equal((await send('', id)).status, 401);
  });

  await t.test('Gemini simulado conserva el análisis ante fallos y registra el modelo efectivo', async t => {
    const db = database.default;
    const id = db.prepare("SELECT id FROM interviews WHERE name = 'Entrevistado 1'").pluck().get();
    const base = '/interviews/' + id;
    const read = async () => (await api(base + '/analysis')).json();
    const original = await read();
    const generate = () => api(base + '/analyze', { method: 'POST', headers: { 'X-Gemini-API-Key': 'demo' } });
    let text = 'no es JSON';
    let fallback = false;
    t.mock.method(app.locals, 'createGemini', () => ({ models: {
      generateContent: async ({ model }: { model: string }) => {
        if (fallback && model === 'gemini-3.6-flash') throw new Error('Modelo simulado no disponible');
        return { text, modelVersion: model + '-demo' };
      }
    } }));
    for (const invalid of ['incompleto', {}, { ...valid, analisis_tematico: null },
      { ...valid, sentiment: { ...valid.sentiment, score: 2 } },
      { ...valid, analisis_tematico: [{ tema: 'Trabajo', citas_textuales: [42] }] }]) {
      text = typeof invalid === 'string' ? invalid : JSON.stringify(invalid);
      assert.equal((await generate()).status, 422);
      assert.deepEqual(await read(), original);
    }
    const save = (analysis: unknown) => api(base + '/analysis', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ analysis })
    });
    assert.equal((await save({ summary: 'Sin temas' })).status, 422);
    assert.deepEqual(await read(), original);
    fallback = true;
    text = JSON.stringify({ ...valid, analisis_tematico: [] });
    assert.equal((await generate()).status, 200);
    const empty = await read();
    assert.deepEqual(empty.analisis_tematico, []);
    assert.equal(empty.provenance.model, 'gemini-flash-latest-demo');
    assert.equal(empty.provenance.promptVersion, '1.3.2');
    assert.ok(Date.parse(empty.provenance.savedAt));
    assert.equal((await save({ ...valid, analisis_tematico: [
      { tema: 'Trabajo', citas_textuales: ['Texto  de prueba', 'Fragmento inventado'] }
    ] })).status, 200);
  });

  await t.test('coteja la cita con el original, conserva la revisión y cuenta participantes distintos', async () => {
    const db = database.default;
    db.exec("UPDATE interviews SET pais = '  ES ' WHERE name = 'Entrevistado 1'");
    db.exec("UPDATE interviews SET pais = 'Desconocido', country = 'it' WHERE name = 'Entrevistado 2'");
    const [theme] = await (await api('/analysis/compare')).json();
    assert.deepEqual(theme, { tema: 'Trabajo', frecuencia: 3, participantes: 2, frecuencia_espana: 2, frecuencia_italia: 1 });
    const stats = await (await api('/stats')).json();
    assert.deepEqual(stats.topThemes, [{ tema: 'Trabajo', count: 3, participants: 2 }]);
    assert.equal(stats.countries, 2);
    const [group] = await (await api('/analysis/theme/Trabajo?pais=Spain')).json();
    assert.equal(group.pais, 'España');
    assert.equal(group.reviews[0].match, 'exact');
    assert.equal(group.reviews[1].match, 'missing');
    const target = '/quotes/' + group.reviews[0].key;
    const context = await (await api(target + '/context')).json();
    assert.equal(context.literal, 'Texto de prueba');
    assert.equal(context.source, 'document');
    const review = (status: string) => api(target + '/review', {
      method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status })
    });
    assert.equal((await review('inventado')).status, 400);
    assert.equal((await review('confirmed')).status, 200);
    const detail = await (await api('/interviews/' + group.id + '/analysis')).json();
    assert.equal(detail.analisis_tematico[0].reviews[0].status, 'confirmed');
    const { default: excel } = await import('exceljs');
    const book = new excel.Workbook();
    await book.xlsx.load(Buffer.from(await (await api('/export/excel?pais=España')).arrayBuffer()));
    assert.equal(book.worksheets[0].getCell('J2').value, 'Confirmada');
    assert.equal(book.worksheets[1].getCell('B2').value, 2);
    assert.equal(book.worksheets[1].getCell('C2').value, 1);
  });

  await t.test('audio requiere transcripción y permite reproducir un tramo del archivo', async () => {
    const row = await (await upload(new Blob(['audio de prueba']), 'demo.mp3')).json();
    const save = (analysis: unknown) => api('/interviews/' + row.id + '/analysis', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ analysis })
    });
    assert.equal((await save(valid)).status, 422);
    assert.equal((await save({ ...valid, transcription: 'Antes. Cita elegida. Después. Cita elegida.' })).status, 200);
    const detail = await (await api('/interviews/' + row.id + '/analysis')).json();
    const key = detail.analisis_tematico[0].reviews[0].key;
    const ctx = await (await api('/quotes/' + key + '/context')).json();
    assert.equal(ctx.match, 'multiple');
    assert.equal(ctx.before, 'Antes. ');
    assert.equal(ctx.count, 2);
    const second = await (await api('/quotes/' + key + '/context?occurrence=2')).json();
    assert.equal(second.before, 'Antes. Cita elegida. Después. ');
    assert.equal((await api('/quotes/' + key + '/context?occurrence=3')).status, 404);
    assert.equal(ctx.timing, null);
    const choose = (occurrence: number) => api('/quotes/' + key + '/review', {
      method: 'PUT', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'confirmed', occurrence })
    });
    assert.equal((await choose(3)).status, 400);
    assert.equal((await choose(2)).status, 200);
    const reopened = await (await api('/quotes/' + key + '/context')).json();
    assert.equal(reopened.occurrence, 2);
    assert.equal(reopened.before, second.before);
    assert.equal(ctx.source, 'transcript');
    const audio = await api(ctx.audio.replace('/api', ''), { headers: { Range: 'bytes=0-4' } });
    assert.equal(audio.status, 206);
    assert.equal(await audio.text(), 'audio');
  });

  await t.test('mantiene la revisión de citas idénticas y deja pendientes las modificadas', async () => {
    const id = database.default.prepare("SELECT id FROM interviews WHERE name = 'Entrevistado 1'").pluck().get();
    const base = '/interviews/' + id + '/analysis';
    const result = await api(base, { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ analysis: { ...valid, analisis_tematico: [
        { tema: 'Trabajo', citas_textuales: ['Texto  de prueba', 'Nueva cita'] }
      ] } })
    });
    assert.equal(result.status, 200);
    const group = (await (await api(base)).json()).analisis_tematico[0];
    assert.equal(group.reviews[0].status, 'confirmed');
    assert.equal(group.reviews[1].status, 'pending');
  });

  await t.test('estima el intervalo por cita, conserva los ajustes y registra el historial', async t => {
    const row = await (await upload(new Blob(['demo']), 'ejemplo.wav')).json();
    const base = '/interviews/' + row.id;
    const analysis = { ...valid, transcription: 'Primera frase. Segunda frase.',
      analisis_tematico: [{ tema: 'Voces', citas_textuales: ['Primera frase.', 'Segunda frase.'],
        marcas_segundos: [{ inicio: 0, fin: 4.5 }, { inicio: 8, fin: 3 }] }] };
    let removed = false;
    t.mock.method(app.locals, 'createGemini', () => ({
      files: {
        upload: async () => ({ name: 'prueba', uri: 'https://example.invalid/demo', mimeType: 'audio/wav', state: 'ACTIVE' }),
        delete: async () => { removed = true; }
      },
      models: { generateContent: async () => ({ text: JSON.stringify(analysis), modelVersion: 'modelo-demo' }) }
    }));
    const generate = async () => {
      const result = await api(base + '/analyze', { method: 'POST', headers: { 'X-Gemini-API-Key': 'demo' } });
      assert.equal(result.status, 200);
      const detail = await (await api(base + '/analysis')).json();
      return detail.analisis_tematico[0].reviews.map((q: {key: string}) => '/quotes/' + q.key);
    };
    const [one, two] = await generate();
    assert.ok(removed);
    const context = async (path: string) => (await api(path + '/context')).json();
    assert.deepEqual((await context(one)).timing, { start: 0, end: 4.5, origin: 'estimated' });
    assert.equal((await context(two)).timing, null);
    const put = (path: string, value: unknown) => api(path, { method: 'PUT',
      headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(value) });
    for (const range of [{start:-1,end:3}, {start:2,end:2}, {start:0,end:7}, { start:'1',end:4 }]) {
      assert.equal((await put(one + '/timing', { ...range, duration: 6 })).status, 422);
    }
    assert.equal((await put(one + '/timing', { start: 1.5, end: 3, duration: 6 })).status, 200);
    for (const status of ['flagged', 'confirmed', 'pending']) {
      assert.equal((await put(one + '/review', {status})).status, 200);
    }
    const [renewed] = await generate();
    const ctx = await context(renewed);
    assert.deepEqual(ctx.timing, {start:1.5, end:3, origin:'manual'});
    assert.equal(ctx.history.length, 4);
    assert.deepEqual(ctx.history.slice(1).map((e: {status:string}) => e.status), ['flagged', 'confirmed', 'pending']);
    assert.equal((await api(one + '/context')).status, 404);
    const { default: excel } = await import('exceljs');
    const book = new excel.Workbook();
    await book.xlsx.load(Buffer.from(await (await api('/export/excel')).arrayBuffer()));
    const record = book.worksheets[0].getRows(2, book.worksheets[0].rowCount - 1)!.find(r => r.getCell(2).value === 'Primera frase.')!;
    assert.equal(record.getCell(12).value, 1.5);
    assert.equal(record.getCell(13).value, 3);
    assert.equal(record.getCell(14).value, 'Marca manual');
    const mammoth = await import('mammoth');
    const word = await mammoth.extractRawText({ buffer: Buffer.from(await (await api('/export/word')).arrayBuffer()) });
    assert.match(word.value, /Marca manual 00:01\.5 – 00:03\.0/);
    assert.match(word.value, /modelo-demo/);
    assert.match(word.value, /Transcripción · Google Gemini · modelo-demo/);
    const participants = book.getWorksheet('Entrevistados')!;
    const recorded = participants.getRows(2, participants.rowCount - 1)!.find(r => r.getCell(7).value === 'modelo-demo')!;
    assert.equal(recorded.getCell(10).value, 'Google Gemini');
    assert.equal(recorded.getCell(11).value, 'Google Gemini · modelo-demo');
    assert.equal((await put(renewed + '/timing', {clear:true})).status, 200);
    assert.equal((await context(renewed)).timing, null);
    analysis.analisis_tematico[0].marcas_segundos.pop();
    const [misaligned] = await generate();
    assert.equal((await context(misaligned)).timing, null);
  });

  await t.test('actualiza el esquema de Temalia 1.1 sin regenerar las entrevistas ni perder citas', () => {
    database.default.close();
    fs.renameSync('temalia.db', 'test-1.2.db');
    const old = new Database('temalia.db');
    old.exec(`
      CREATE TABLE interviews (id TEXT PRIMARY KEY, original_sha256 TEXT);
      CREATE TABLE quotes (id INTEGER PRIMARY KEY, interview_id TEXT REFERENCES interviews(id), tema TEXT, cita TEXT);
      INSERT INTO interviews VALUES ('id-anterior', 'huella');
      INSERT INTO quotes VALUES (1, 'id-anterior', 'Trabajo', 'Cita antigua');
      PRAGMA user_version=2;
    `);
    old.close();
    database.initDb();
    const db = database.default;
    assert.equal(db.pragma('user_version', {simple: true}), 5);
    const row = db.prepare('SELECT * FROM quotes').get() as Record<string, string>;
    assert.equal(row.interview_id, 'id-anterior');
    assert.equal(row.cita, 'Cita antigua');
    assert.equal(row.review_status, 'pending');
    assert.equal(row.source_match, 'unchecked');
    assert.ok(row.review_key);
    assert.equal(db.prepare('SELECT original_sha256 FROM interviews').pluck().get(), 'huella');
  });

  await t.test('migra el esquema 3 y conserva la decisión registrada sin duplicarla', () => {
    database.default.close();
    fs.renameSync('temalia.db', 'test-legacy-v2.db');
    const old = new Database('temalia.db');
    old.exec(`
      CREATE TABLE interviews (id TEXT PRIMARY KEY);
      CREATE TABLE quotes (review_key TEXT UNIQUE, review_status TEXT, reviewed_at TEXT, source_match TEXT);
      INSERT INTO quotes VALUES ('clave', 'confirmed', '2026-01-02T03:04:05Z', 'exact');
      PRAGMA user_version=3;
    `);
    old.close();
    for (let i = 0; i < 2; i++) {
      database.initDb();
      const quote = database.default.prepare('SELECT * FROM quotes').get() as Record<string, string>;
      assert.equal(quote.review_key, 'clave');
      assert.deepEqual(JSON.parse(quote.review_log), [{ status: 'confirmed', at: '2026-01-02T03:04:05Z' }]);
      assert.equal(quote.audio_range, null);
      database.default.close();
    }
  });
  await t.test('el esquema 4 conserva el análisis y las revisiones al añadir las comparaciones', () => {
    fs.renameSync('temalia.db', 'test-legacy-v3.db');
    const old = new Database('temalia.db');
    old.exec(`
      CREATE TABLE interviews (id TEXT PRIMARY KEY, analysis TEXT);
      CREATE TABLE quotes (interview_id TEXT, review_log TEXT);
      INSERT INTO interviews VALUES ('anterior', '{"summary":"Resumen previo"}');
      INSERT INTO quotes VALUES ('anterior','[{"status":"confirmed"}]');
      PRAGMA user_version=4;
    `);
    old.close();
    database.initDb();
    const upgraded = database.default;
    assert.equal(upgraded.pragma('user_version', { simple: true }), 5);
    assert.equal(upgraded.prepare('SELECT analysis FROM interviews').pluck().get(), '{"summary":"Resumen previo"}');
    assert.equal(upgraded.prepare('SELECT review_log FROM quotes').pluck().get(), '[{"status":"confirmed"}]');
    assert.equal(upgraded.prepare('SELECT COUNT(*) FROM analysis_runs').pluck().get(), 0);
  });
});
