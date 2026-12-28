import { Database } from 'bun:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
export class Store {
  db: Database;
  constructor(path: string) {
    if(path!==':memory:') mkdirSync(dirname(path), {recursive:true});
    this.db = new Database(path, {create:true});
    this.db.exec('PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA busy_timeout=3000;');
    this.db.exec(`CREATE TABLE IF NOT EXISTS kv (key TEXT PRIMARY KEY, value TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS runs (id TEXT PRIMARY KEY, result TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS orders (id TEXT PRIMARY KEY, signal TEXT NOT NULL UNIQUE, payload TEXT NOT NULL, status TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS events (id INTEGER PRIMARY KEY, at TEXT NOT NULL, kind TEXT NOT NULL, body TEXT NOT NULL);`);
  }
  get<T>(key: string): T | null { const row = this.db.query('SELECT value FROM kv WHERE key=?').get(key) as any; return row ? JSON.parse(row.value) : null; }
  put(key: string, value: unknown) { this.db.query('INSERT INTO kv VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').run(key, JSON.stringify(value)); }
  atomic<T>(fn: () => T): T { return this.db.transaction(fn).immediate(); }
  event(kind: string, value: unknown) { this.db.query('INSERT INTO events(at,kind,body) VALUES (?,?,?)').run(new Date().toISOString(),kind,JSON.stringify(value)); }
  close() { this.db.close(); }
}
