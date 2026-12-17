import Database from 'better-sqlite3';
import path from 'path';
import fs from 'fs';

const dbPath = path.join(process.cwd(), 'temalia.db');
// Earlier versions called the database ester.db: keep the researcher's data when upgrading.
const legacyDbPath = path.join(process.cwd(), 'ester.db');
if (!fs.existsSync(dbPath) && fs.existsSync(legacyDbPath)) {
  fs.renameSync(legacyDbPath, dbPath);
  console.log('Renamed legacy database ester.db to temalia.db');
}
let db: any;
try {
  console.log('Attempting to open database at', dbPath);
  db = new Database(dbPath);
} catch (error) {
  console.error('CRITICAL: Failed to open database at', dbPath, error);
  // Fallback to in-memory if disk fails (just to let the app start)
  console.log('Falling back to in-memory database');
  db = new Database(':memory:');
}

// Habilitar claves foráneas
db.pragma('foreign_keys = ON');

// Inicializar tablas
export function initDb() {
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

  // Migrations: Add new columns if they don't exist
  try { db.prepare('ALTER TABLE interviews ADD COLUMN cargo TEXT').run(); } catch(e) { /* Column might exist */ }
  try { db.prepare('ALTER TABLE interviews ADD COLUMN medio TEXT').run(); } catch(e) { /* Column might exist */ }
  try { db.prepare('ALTER TABLE interviews ADD COLUMN linea_editorial TEXT').run(); } catch(e) { /* Column might exist */ }
  try { db.prepare('ALTER TABLE interviews ADD COLUMN idioma_original TEXT').run(); } catch(e) { /* Column might exist */ }
  try { db.prepare('ALTER TABLE interviews ADD COLUMN pais TEXT').run(); } catch(e) { /* Column might exist */ }
  try { db.prepare('ALTER TABLE interviews ADD COLUMN tipo_medio TEXT').run(); } catch(e) { /* Column might exist */ }
  try { db.prepare('ALTER TABLE interviews ADD COLUMN sexo TEXT').run(); } catch(e) { /* Column might exist */ }
  try { db.prepare('ALTER TABLE interviews ADD COLUMN project_id TEXT').run(); } catch(e) { /* Column might exist */ }
  try { db.prepare('ALTER TABLE interviews ADD COLUMN real_name TEXT').run(); } catch(e) { /* Column might exist */ }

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
      console.error("Could not migrate real name for interview", row.id, e);
    }
  }

  // Asegurar la existencia de al menos un proyecto predeterminado
  try {
    const row = db.prepare('SELECT COUNT(*) as count FROM projects').get();
    if (row.count === 0) {
      db.prepare("INSERT INTO projects (id, name, description) VALUES ('default', 'Proyecto de Investigación Principal', 'Espacio de trabajo principal para las entrevistas cualitativas.')").run();
    }
    // Asignar entrevistas sin proyecto al proyecto predeterminado
    db.prepare("UPDATE interviews SET project_id = 'default' WHERE project_id IS NULL OR project_id = ''").run();
  } catch(e) {
    console.error("Error al migrar proyectos:", e);
  }

  console.log('Database initialized successfully at', dbPath);
}

export default db;
