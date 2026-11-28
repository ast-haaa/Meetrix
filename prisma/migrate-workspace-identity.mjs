import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const [, , source, backup] = process.argv;
if (!source || !backup || existsSync(backup)) {
  throw new Error('Supply an existing SQLite database and a new backup path.');
}
const database = new DatabaseSync(realpathSync(source));
try {
  database.exec('PRAGMA busy_timeout = 10000; PRAGMA foreign_keys = ON;');
  const current = database.prepare("SELECT name FROM pragma_table_info('User') WHERE name = 'passwordHash'").get();
  if (current) throw new Error('Workspace identity migration is already present.');
  database.prepare('VACUUM INTO ?').run(resolve(backup));
  const snapshot = new DatabaseSync(resolve(backup), { readOnly: true });
  try {
    if (snapshot.prepare('PRAGMA quick_check').get().quick_check !== 'ok') throw new Error('Backup verification failed.');
  } finally {
    snapshot.close();
  }
  database.exec('BEGIN IMMEDIATE');
  try {
    database.exec(readFileSync(new URL('./migrations/202611280001_workspace_identity/migration.sql', import.meta.url), 'utf8'));
    database.exec('COMMIT');
  } catch (error) {
    database.exec('ROLLBACK');
    throw error;
  }
  console.log('Verified backup and applied the workspace identity migration.');
} finally {
  database.close();
}
