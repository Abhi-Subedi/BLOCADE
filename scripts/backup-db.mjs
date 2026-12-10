#!/usr/bin/env node
// Creates a consistent online SQLite backup using `VACUUM INTO`.
// Usage: npm run backup  (or: node scripts/backup-db.mjs)
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

function resolveDatabasePath() {
  const raw = process.env.DATABASE_PATH?.trim();
  if (!raw) {
    return path.resolve(process.cwd(), '.data', 'blocera.sqlite');
  }
  return path.isAbsolute(raw) ? raw : path.resolve(process.cwd(), raw);
}

function quoteSqlString(value) {
  return `'${value.replace(/'/g, "''")}'`;
}

const databasePath = resolveDatabasePath();

if (databasePath === ':memory:') {
  console.error('[backup] DATABASE_PATH points at :memory:; there is no file to back up.');
  process.exit(1);
}

if (!fs.existsSync(databasePath)) {
  console.error(`[backup] Database not found at ${databasePath}. Set DATABASE_PATH or create the database first.`);
  process.exit(1);
}

const backupsDir = path.resolve(process.cwd(), 'backups');
fs.mkdirSync(backupsDir, { recursive: true });

const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
const baseName = path.basename(databasePath, path.extname(databasePath));
const backupPath = path.join(backupsDir, `${baseName}.backup-${timestamp}.sqlite`);

const db = new DatabaseSync(databasePath);
try {
  db.exec(`VACUUM INTO ${quoteSqlString(backupPath)}`);
} catch (error) {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`[backup] Failed to back up ${databasePath}: ${message}`);
  process.exitCode = 1;
} finally {
  db.close();
}

if (!process.exitCode) {
  console.log(`[backup] Created ${backupPath}`);
}
