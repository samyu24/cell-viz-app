import { Pool } from 'pg';
import dotenv from 'dotenv';
dotenv.config();

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error('DATABASE_URL environment variable is required. Configure it in your .env file (see .env.example).');
}

const pool = new Pool({
  connectionString,
});

let isInitialized = false;

// Converts SQLite ? parameters to PostgreSQL $1, $2, etc.
function convertQuery(sql: string) {
  let idx = 1;
  return sql.replace(/\?/g, () => `$${idx++}`);
}

export async function getDb(): Promise<any> {
  if (isInitialized) return pool;

  // Initialize schema
  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT CHECK(role IN ('admin', 'researcher', 'viewer')) NOT NULL DEFAULT 'researcher',
      name TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS experiments (
      id TEXT PRIMARY KEY,
      owner_id TEXT NOT NULL,
      title TEXT NOT NULL,
      description TEXT,
      type TEXT CHECK(type IN ('mtt', 'fluorescence')) NOT NULL,
      status TEXT,
      cell_line TEXT,
      compound TEXT,
      principal_investigator TEXT,
      num_concentrations INTEGER,
      num_replicates INTEGER,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY(owner_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS analyses (
      id TEXT PRIMARY KEY,
      experiment_id TEXT NOT NULL,
      owner_id TEXT NOT NULL,
      version INTEGER NOT NULL DEFAULT 1,
      data_json TEXT NOT NULL,
      viability REAL,
      ic50 REAL,
      status TEXT CHECK(status IN ('draft', 'completed', 'archived')) DEFAULT 'completed',
      ai_summary TEXT,
      created_at TEXT NOT NULL,
      FOREIGN KEY(experiment_id) REFERENCES experiments(id),
      FOREIGN KEY(owner_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS wells (
      id TEXT PRIMARY KEY,
      analysis_id TEXT NOT NULL,
      row INTEGER NOT NULL,
      col INTEGER NOT NULL,
      value REAL NOT NULL,
      flag INTEGER DEFAULT 0,
      flag_reason TEXT,
      FOREIGN KEY(analysis_id) REFERENCES analyses(id)
    );

    CREATE TABLE IF NOT EXISTS collaborators (
      experiment_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      permission TEXT CHECK(permission IN ('view', 'edit')) NOT NULL,
      PRIMARY KEY (experiment_id, user_id),
      FOREIGN KEY(experiment_id) REFERENCES experiments(id),
      FOREIGN KEY(user_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS audit_log (
      id TEXT PRIMARY KEY,
      user_id TEXT,
      action TEXT NOT NULL,
      entity TEXT NOT NULL,
      entity_id TEXT NOT NULL,
      details TEXT,
      timestamp TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS comments (
      id TEXT PRIMARY KEY,
      experiment_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      user_email TEXT NOT NULL,
      content TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY(experiment_id) REFERENCES experiments(id)
    );

    CREATE TABLE IF NOT EXISTS plate_templates (
      id TEXT PRIMARY KEY,
      owner_id TEXT NOT NULL,
      name TEXT NOT NULL,
      description TEXT,
      format INTEGER NOT NULL DEFAULT 96,
      layout_json TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
  `);

  // Try to run migrations
  try {
    await pool.query("SELECT status FROM experiments LIMIT 1");
  } catch (e) {
    try { await pool.query("ALTER TABLE experiments ADD COLUMN status TEXT DEFAULT 'In Progress'"); } catch (err) {}
    try { await pool.query("ALTER TABLE experiments ADD COLUMN cell_line TEXT"); } catch (err) {}
    try { await pool.query("ALTER TABLE experiments ADD COLUMN compound TEXT"); } catch (err) {}
    try { await pool.query("ALTER TABLE experiments ADD COLUMN principal_investigator TEXT"); } catch (err) {}
    try { await pool.query("ALTER TABLE experiments ADD COLUMN num_concentrations INTEGER DEFAULT 8"); } catch (err) {}
    try { await pool.query("ALTER TABLE experiments ADD COLUMN num_replicates INTEGER DEFAULT 3"); } catch (err) {}
  }

  isInitialized = true;
  return pool;
}

export function saveDb(): void {
  // No-op for Postgres
}

export async function dbRun(sql: string, params: any[] = []): Promise<void> {
  const p = await getDb();
  await p.query(convertQuery(sql), params);
}

export async function dbQuery<T = any>(sql: string, params: any[] = []): Promise<T[]> {
  const p = await getDb();
  const res = await p.query(convertQuery(sql), params);
  return res.rows as T[];
}

export async function dbGet<T = any>(sql: string, params: any[] = []): Promise<T | null> {
  const p = await getDb();
  const res = await p.query(convertQuery(sql), params);
  return res.rows.length > 0 ? (res.rows[0] as T) : null;
}
