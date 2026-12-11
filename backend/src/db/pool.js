import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { env } from '../config/env.js';

const { Pool } = pg;
const __dirname = path.dirname(fileURLToPath(import.meta.url));

let pool = null;
let dbConnected = false;
let lastDbError = null;

if (env.databaseUrl) {
  pool = new Pool({
    connectionString: env.databaseUrl,
    ssl: env.pgSsl ? { rejectUnauthorized: false } : false,
    max: 10,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 5000,
  });

  pool.on('error', (err) => {
    dbConnected = false;
    lastDbError = err.message;
    console.error('[PostgreSQL] Unexpected pool error:', err.message);
  });
}

function formatDbError(err) {
  if (!err) return 'Lỗi kết nối PostgreSQL không xác định';
  return (
    err.message ||
    err.errors?.map((e) => e.message || e.code).filter(Boolean).join('; ') ||
    err.code ||
    'Không kết nối được PostgreSQL'
  );
}

export async function initDatabase() {
  if (!pool) {
    dbConnected = false;
    lastDbError = 'DATABASE_URL chưa được cấu hình';
    return { connected: false, error: lastDbError };
  }

  try {
    await pool.query('SELECT 1');
    const schemaPath = path.join(__dirname, 'schema.sql');
    const schemaSql = await fs.readFile(schemaPath, 'utf8');
    await pool.query(schemaSql);
    dbConnected = true;
    lastDbError = null;
    return { connected: true, error: null };
  } catch (err) {
    dbConnected = false;
    lastDbError = formatDbError(err);
    return { connected: false, error: lastDbError };
  }
}

export async function query(text, params = []) {
  if (!pool) {
    throw new Error('PostgreSQL chưa được cấu hình (DATABASE_URL rỗng).');
  }
  const result = await pool.query(text, params);
  dbConnected = true;
  lastDbError = null;
  return result;
}

export function getDbStatus() {
  return {
    configured: Boolean(pool),
    connected: dbConnected,
    error: lastDbError,
  };
}

export async function checkDbHealth() {
  if (!pool) {
    return { configured: false, connected: false, error: 'DATABASE_URL chưa được cấu hình' };
  }
  try {
    await pool.query('SELECT 1');
    dbConnected = true;
    lastDbError = null;
    return { configured: true, connected: true, error: null };
  } catch (err) {
    dbConnected = false;
    lastDbError = formatDbError(err);
    return { configured: true, connected: false, error: lastDbError };
  }
}

export async function closePool() {
  if (pool) {
    await pool.end();
  }
}
