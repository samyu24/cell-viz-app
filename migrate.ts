import fs from 'fs';
import initSqlJs from 'sql.js';
import { Pool } from 'pg';

const connectionString = 'postgresql://neondb_owner:npg_C2Ouj6PpDJyz@ep-purple-poetry-b458o6c8-pooler.c-6.us-east-2.aws.neon.tech/neondb?sslmode=require&channel_binding=require';

async function migrate() {
  console.log('Starting migration from SQLite to Neon PostgreSQL...');
  
  // 1. Connect to PostgreSQL
  const pool = new Pool({ connectionString });
  
  // 2. Load SQLite DB
  const SQL = await initSqlJs();
  const filebuffer = fs.readFileSync('cellviz.sqlite');
  const db = new SQL.Database(filebuffer);
  
  // Helper to get all rows from SQLite
  const getRows = (tableName: string) => {
    try {
      const res = db.exec(`SELECT * FROM ${tableName}`);
      if (res.length === 0) return [];
      const columns = res[0].columns;
      return res[0].values.map(row => {
        const obj: any = {};
        columns.forEach((col, idx) => {
          obj[col] = row[idx];
        });
        return obj;
      });
    } catch (e) {
      return [];
    }
  };

  const users = getRows('users');
  const experiments = getRows('experiments');
  const analyses = getRows('analyses');
  const wells = getRows('wells');
  const collaborators = getRows('collaborators');
  const audit_log = getRows('audit_log');
  const comments = getRows('comments');
  const plate_templates = getRows('plate_templates');

  console.log(`Found: ${users.length} users, ${experiments.length} experiments, ${analyses.length} analyses`);

  // Map old user IDs to new user IDs based on email
  const userIdMap: Record<string, string> = {};

  // Helper to run query safely
  const safeRun = async (query: string, params: any[]) => {
    try {
      await pool.query(query, params);
    } catch (e: any) {
      if (e.code !== '23505') { // Ignore unique constraint violations
        console.error('Error:', e.message, 'Query:', query);
      }
    }
  };

  // 1. Migrate and Map Users
  for (const user of users) {
    try {
      await pool.query(
        `INSERT INTO users (id, email, password_hash, role, name, created_at) VALUES ($1, $2, $3, $4, $5, $6)`,
        [user.id, user.email, user.password_hash, user.role, user.name, user.created_at]
      );
      userIdMap[user.id] = user.id; // Inserted successfully
    } catch (e: any) {
      if (e.code === '23505') {
        // Email already exists! Let's get the Postgres ID for this email.
        const res = await pool.query('SELECT id FROM users WHERE email = $1', [user.email]);
        if (res.rows.length > 0) {
          userIdMap[user.id] = res.rows[0].id;
        }
      } else {
        console.error('User migration error:', e.message);
      }
    }
  }

  // Helper to map ID
  const mapId = (oldId: string) => userIdMap[oldId] || oldId;

  // Migrate experiments
  for (const exp of experiments) {
    await safeRun(
      `INSERT INTO experiments (id, owner_id, title, description, type, status, cell_line, compound, principal_investigator, num_concentrations, num_replicates, created_at, updated_at) 
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13) ON CONFLICT (id) DO NOTHING`,
      [exp.id, mapId(exp.owner_id), exp.title, exp.description, exp.type, exp.status, exp.cell_line, exp.compound, exp.principal_investigator, exp.num_concentrations, exp.num_replicates, exp.created_at, exp.updated_at]
    );
  }

  // Migrate analyses
  for (const anl of analyses) {
    await safeRun(
      `INSERT INTO analyses (id, experiment_id, owner_id, version, data_json, viability, ic50, status, ai_summary, created_at) 
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) ON CONFLICT (id) DO NOTHING`,
      [anl.id, anl.experiment_id, mapId(anl.owner_id), anl.version, anl.data_json, anl.viability, anl.ic50, anl.status, anl.ai_summary, anl.created_at]
    );
  }

  // Migrate wells
  for (const well of wells) {
    await safeRun(
      `INSERT INTO wells (id, analysis_id, row, col, value, flag, flag_reason) 
       VALUES ($1, $2, $3, $4, $5, $6, $7) ON CONFLICT (id) DO NOTHING`,
      [well.id, well.analysis_id, well.row, well.col, well.value, well.flag, well.flag_reason]
    );
  }

  // Migrate collaborators
  for (const col of collaborators) {
    await safeRun(
      `INSERT INTO collaborators (experiment_id, user_id, permission) 
       VALUES ($1, $2, $3) ON CONFLICT (experiment_id, user_id) DO NOTHING`,
      [col.experiment_id, mapId(col.user_id), col.permission]
    );
  }

  // Migrate audit_log
  for (const log of audit_log) {
    await safeRun(
      `INSERT INTO audit_log (id, user_id, action, entity, entity_id, details, timestamp) 
       VALUES ($1, $2, $3, $4, $5, $6, $7) ON CONFLICT (id) DO NOTHING`,
      [log.id, mapId(log.user_id), log.action, log.entity, log.entity_id, log.details, log.timestamp]
    );
  }

  // Migrate comments
  for (const comment of comments) {
    await safeRun(
      `INSERT INTO comments (id, experiment_id, user_id, user_email, content, created_at) 
       VALUES ($1, $2, $3, $4, $5, $6) ON CONFLICT (id) DO NOTHING`,
      [comment.id, comment.experiment_id, mapId(comment.user_id), comment.user_email, comment.content, comment.created_at]
    );
  }

  // Migrate plate_templates
  for (const tpl of plate_templates) {
    await safeRun(
      `INSERT INTO plate_templates (id, owner_id, name, description, format, layout_json, created_at) 
       VALUES ($1, $2, $3, $4, $5, $6, $7) ON CONFLICT (id) DO NOTHING`,
      [tpl.id, mapId(tpl.owner_id), tpl.name, tpl.description, tpl.format, tpl.layout_json, tpl.created_at]
    );
  }

  console.log('Migration complete!');
  process.exit(0);
}

migrate().catch(e => {
  console.error(e);
  process.exit(1);
});
