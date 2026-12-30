import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

export const STATUSES = ['new', 'contacted', 'quoted', 'won', 'lost'];

export function openDb(dir) {
  mkdirSync(join(dir, 'media'), { recursive: true });
  const db = new DatabaseSync(join(dir, 'fasix.db'));
  db.exec(`
    PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=3000;
    CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY, email TEXT UNIQUE NOT NULL, pass TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS sessions(hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users ON DELETE CASCADE, csrf TEXT NOT NULL, expires INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY, value TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS services(id INTEGER PRIMARY KEY, slug TEXT UNIQUE NOT NULL, grp TEXT NOT NULL DEFAULT '', includes TEXT NOT NULL DEFAULT '', body TEXT NOT NULL DEFAULT '', title TEXT NOT NULL, summary TEXT NOT NULL DEFAULT '', position INTEGER NOT NULL DEFAULT 0, published INTEGER NOT NULL DEFAULT 1);
    CREATE TABLE IF NOT EXISTS faqs(id INTEGER PRIMARY KEY, question TEXT NOT NULL, answer TEXT NOT NULL DEFAULT '', position INTEGER NOT NULL DEFAULT 0);
    CREATE TABLE IF NOT EXISTS projects(id INTEGER PRIMARY KEY, slug TEXT UNIQUE NOT NULL, title TEXT NOT NULL, category TEXT NOT NULL DEFAULT '', location TEXT NOT NULL DEFAULT '', summary TEXT NOT NULL DEFAULT '', body TEXT NOT NULL DEFAULT '', position INTEGER NOT NULL DEFAULT 0, published INTEGER NOT NULL DEFAULT 0);
    CREATE TABLE IF NOT EXISTS photos(id INTEGER PRIMARY KEY, project_id INTEGER NOT NULL REFERENCES projects ON DELETE CASCADE, file TEXT NOT NULL, w INTEGER NOT NULL, h INTEGER NOT NULL, alt TEXT NOT NULL DEFAULT '', position INTEGER NOT NULL DEFAULT 0);
    CREATE TABLE IF NOT EXISTS enquiries(id INTEGER PRIMARY KEY, created INTEGER NOT NULL, name TEXT NOT NULL, phone TEXT NOT NULL DEFAULT '', email TEXT NOT NULL DEFAULT '', service TEXT NOT NULL DEFAULT '', area TEXT NOT NULL DEFAULT '', timing TEXT NOT NULL DEFAULT '', message TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'new', notes TEXT NOT NULL DEFAULT '');
    CREATE INDEX IF NOT EXISTS photo_project ON photos(project_id, position);
    CREATE INDEX IF NOT EXISTS enquiry_status ON enquiries(status, created);
  `);
  const all = (sql, ...a) => db.prepare(sql).all(...a);
  const get = (sql, ...a) => db.prepare(sql).get(...a);
  const run = (sql, ...a) => db.prepare(sql).run(...a);
  const settings = () => Object.fromEntries(all('SELECT key, value FROM settings').map(r => [r.key, r.value]));
  const setSetting = (k, v) => run('INSERT INTO settings VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', k, v);
  const slug = (table, title) => {
    const base = title.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'item';
    let s = base, i = 2;
    while (get(`SELECT 1 FROM ${table} WHERE slug=?`, s)) s = `${base}-${i++}`;
    return s;
  };
  return { all, get, run, slug, settings, setSetting, close: () => db.close() };
}
