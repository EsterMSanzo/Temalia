import Database from 'better-sqlite3';
import path from 'path';
import fs from 'fs';

import { fingerprint, hasOriginal } from './originals.ts';
import { countryName } from './research.ts';
import { randomUUID } from 'node:crypto';

const dbPath = path.resolve('temalia.db');
const legacyDbPath = path.resolve('ester.db');
const schemaVersion = 5;
let db: Database.Database;
export { db as default };

function copyDatabase(source: Database.Database, target: string) {
  const temp = target + '.' + randomUUID() + '.tmp';
  source.prepare('VACUUM INTO ?').run(temp);
  fs.renameSync(temp, target);
}

export function initDb() {
  const legacy = !fs.existsSync(dbPath) && fs.existsSync(legacyDbPath);
  if (legacy) {
    const source = new Database(legacyDbPath, { readonly: true });
    try { copyDatabase(source, dbPath); } finally { source.close(); }
  }
  const existing = fs.existsSync(dbPath);
  db = new Database(dbPath);
  try {
    const version = db.pragma('user_version', { simple: true }) as number;
    if (version > schemaVersion) throw new Error('Esta base requiere una versión más reciente de Temalia.');
    db.pragma('foreign_keys = ON');
    db.function('country_name', { deterministic: true }, countryName);
    if (version === schemaVersion) return;
    if (existing && !legacy) copyDatabase(db, dbPath + '.before-' + Date.now());
    db.transaction(() => {
      db.pragma('defer_foreign_keys = ON');
      if (version < 1) {
        createSchema();
        migrateInterviews();
      }
      if (version < 2) {
        db.exec('ALTER TABLE interviews ADD COLUMN original_sha256 TEXT');
        const setHash = db.prepare('UPDATE interviews SET original_sha256 = ? WHERE id = ?');
        const files = db.prepare('SELECT id, file_path FROM interviews').all() as { id: string; file_path: string }[];
        for (const row of files) {
          if (hasOriginal(row.file_path)) setHash.run(fingerprint(row.file_path), row.id);
        }
      }
      if (version < 3) db.exec(`
        ALTER TABLE quotes ADD COLUMN review_key TEXT;
        ALTER TABLE quotes ADD COLUMN review_status TEXT NOT NULL DEFAULT 'pending'
          CHECK (review_status IN ('pending', 'confirmed', 'flagged'));
        ALTER TABLE quotes ADD COLUMN reviewed_at TEXT;
        ALTER TABLE quotes ADD COLUMN source_match TEXT NOT NULL DEFAULT 'unchecked';
        UPDATE quotes SET review_key = lower(hex(randomblob(16)));
        CREATE UNIQUE INDEX quotes_review_key ON quotes(review_key);
      `);
      if (version < 4) db.exec(`
        ALTER TABLE quotes ADD COLUMN source_count INTEGER;
        ALTER TABLE quotes ADD COLUMN audio_range TEXT;
        ALTER TABLE quotes ADD COLUMN review_log TEXT NOT NULL DEFAULT '[]';
        UPDATE quotes SET review_log = json_array(json_object('at', reviewed_at, 'status', review_status))
          WHERE reviewed_at IS NOT NULL;
      `);
      db.exec(`
        CREATE TABLE analysis_runs (
          id TEXT PRIMARY KEY,
          interview_id TEXT NOT NULL REFERENCES interviews(id) ON DELETE CASCADE,
          result TEXT NOT NULL
        );
        CREATE INDEX analysis_runs_interview ON analysis_runs(interview_id);
      `);
      if ((db.pragma('foreign_key_check') as unknown[]).length) throw new Error('Hay citas sin entrevista.');
      db.pragma('user_version = ' + schemaVersion);
    }).immediate();
  } catch (error) {
    db.close();
    throw error;
  }
}

function createSchema() {
  // Tabla de Usuarios (preparada para el futuro)
  db.prepare(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT UNIQUE,
      name TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    )
  `).run();

  // Tabla de Proyectos
  db.prepare(`
    CREATE TABLE IF NOT EXISTS projects (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      description TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    )
  `).run();

  // Tabla de Entrevistas
  db.prepare(`
    CREATE TABLE IF NOT EXISTS interviews (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      source TEXT,
      country TEXT,
      date TEXT,
      original_name TEXT,
      file_path TEXT,
      mimetype TEXT,
      is_audio INTEGER DEFAULT 0,
      text_preview TEXT,
      status TEXT DEFAULT 'pending',
      analysis TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      cargo TEXT,
      medio TEXT,
      linea_editorial TEXT,
      idioma_original TEXT,
      pais TEXT,
      tipo_medio TEXT,
      sexo TEXT,
      project_id TEXT
    )
  `).run();

  // Tabla de Citas y Temas
  db.prepare(`
    CREATE TABLE IF NOT EXISTS quotes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      interview_id TEXT NOT NULL,
      tema TEXT NOT NULL,
      cita TEXT NOT NULL,
      FOREIGN KEY(interview_id) REFERENCES interviews(id) ON DELETE CASCADE
    )
  `).run();

  const columns = db.pragma('table_info(interviews)') as { name: string }[];
  for (const column of ['cargo', 'medio', 'linea_editorial', 'idioma_original', 'pais', 'tipo_medio', 'sexo', 'project_id', 'real_name']) {
    if (!columns.some(c => c.name === column)) db.exec('ALTER TABLE interviews ADD COLUMN ' + column + ' TEXT');
  }
  db.exec(`
    ALTER TABLE projects ADD COLUMN last_alias INTEGER NOT NULL DEFAULT 0;
    INSERT OR IGNORE INTO projects (id, name, description)
      VALUES ('default', 'Proyecto de Investigación Principal', 'Espacio de trabajo principal para las entrevistas cualitativas.');
    UPDATE interviews SET project_id = 'default' WHERE project_id IS NULL OR project_id = '';
    CREATE INDEX IF NOT EXISTS interviews_project_name ON interviews(project_id, name);
    CREATE INDEX IF NOT EXISTS quotes_interview ON quotes(interview_id);
  `);
}

function migrateInterviews() {
  const rows = db.prepare('SELECT id, project_id, name, file_path FROM interviews').all() as {
    id: string; project_id: string; name: string; file_path: string | null;
  }[];
  const update = db.prepare('UPDATE interviews SET id = ?, file_path = ? WHERE id = ?');
  const moveQuotes = db.prepare('UPDATE quotes SET interview_id = ? WHERE interview_id = ?');
  const seed = db.prepare('UPDATE projects SET last_alias = max(last_alias, ?) WHERE id = ?');
  const files = new Set<string>();
  for (const row of rows) {
    const id = randomUUID();
    const file = row.file_path ? path.win32.basename(row.file_path) : null;
    if (file) {
      const key = file.toLowerCase();
      if (files.has(key)) throw new Error('Hay referencias de archivo ambiguas. Revisa la copia antes de migrar.');
      files.add(key);
    }
    update.run(id, file, row.id);
    moveQuotes.run(id, row.id);
    const match = /^Entrevistado (\d+)$/.exec(row.name);
    if (match) seed.run(Number(match[1]), row.project_id);
  }
  // Existing duplicate aliases are kept for manual review. Prevent new collisions.
  db.exec(`
    CREATE TRIGGER unique_alias_insert BEFORE INSERT ON interviews
    WHEN EXISTS (SELECT 1 FROM interviews WHERE project_id = NEW.project_id AND name = NEW.name)
    BEGIN SELECT RAISE(ABORT, 'alias duplicado'); END;
    CREATE TRIGGER unique_alias_update BEFORE UPDATE OF name, project_id ON interviews
    WHEN (NEW.name <> OLD.name OR NEW.project_id <> OLD.project_id)
      AND EXISTS (SELECT 1 FROM interviews WHERE project_id = NEW.project_id AND name = NEW.name AND id <> OLD.id)
    BEGIN SELECT RAISE(ABORT, 'alias duplicado'); END;
  `);

  // Older analyses kept the real name inside the analysis JSON, which is sent to the browser: move it to real_name.
  const withAnalysis = db.prepare("SELECT id, analysis, real_name FROM interviews WHERE analysis LIKE '%\"extractedMetadata\"%'").all() as any[];
  const moveName = db.prepare('UPDATE interviews SET analysis = ?, real_name = ? WHERE id = ?');
  for (const row of withAnalysis) {
    try {
      const analysis = JSON.parse(row.analysis);
      const name = analysis?.extractedMetadata?.name;
      if (name === undefined) continue;
      delete analysis.extractedMetadata.name;
      moveName.run(JSON.stringify(analysis), row.real_name || name || null, row.id);
    } catch (e) {
      throw new Error('No se pudo migrar un análisis. Comprueba el JSON almacenado.');
    }
  }

}

export function nextAlias(projectId: string) {
  if (!db.inTransaction) throw new Error('Se requiere una transacción para asignar el alias.');
  const advance = db.prepare('UPDATE projects SET last_alias = last_alias + 1 WHERE id = ? RETURNING last_alias');
  const taken = db.prepare('SELECT 1 FROM interviews WHERE project_id = ? AND name = ?');
  let alias: string;
  do {
    const row = advance.get(projectId) as { last_alias: number } | undefined;
    if (!row) throw new Error('Proyecto no disponible.');
    alias = 'Entrevistado ' + row.last_alias;
  } while (taken.get(projectId, alias));
  return alias;
}
