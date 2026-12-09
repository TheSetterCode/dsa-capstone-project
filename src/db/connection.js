import { DatabaseSync } from 'node:sqlite';
import { mkdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { config } from '../config.js';

const schemaPath = fileURLToPath(new URL('./schema.sql', import.meta.url));
const schema = readFileSync(schemaPath, 'utf8');

export function openDatabase(databasePath = config.databasePath) {
  if (databasePath !== ':memory:') mkdirSync(path.dirname(path.resolve(databasePath)), { recursive: true });
  const database = new DatabaseSync(databasePath);
  database.exec(schema);
  const userColumns = new Set(database.prepare('PRAGMA table_info(users)').all().map((column) => column.name));
  if (!userColumns.has('password_hash')) database.exec('ALTER TABLE users ADD COLUMN password_hash TEXT');
  if (!userColumns.has('role')) database.exec("ALTER TABLE users ADD COLUMN role TEXT NOT NULL DEFAULT 'attendee'");
  const bookingColumns = new Set(database.prepare('PRAGMA table_info(bookings)').all().map((column) => column.name));
  if (!bookingColumns.has('refund_cents')) database.exec('ALTER TABLE bookings ADD COLUMN refund_cents INTEGER NOT NULL DEFAULT 0 CHECK (refund_cents >= 0)');
  if (!bookingColumns.has('checked_in_at')) database.exec('ALTER TABLE bookings ADD COLUMN checked_in_at TEXT');
  return database;
}

let sharedDatabase;
export function getDatabase() {
  if (!sharedDatabase) sharedDatabase = openDatabase();
  return sharedDatabase;
}
