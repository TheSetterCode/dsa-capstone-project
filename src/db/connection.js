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
  return database;
}

let sharedDatabase;
export function getDatabase() {
  if (!sharedDatabase) sharedDatabase = openDatabase();
  return sharedDatabase;
}
