// Usage: npm run admin -- you@example.com   (creates the admin, or resets the password)
import { createInterface } from 'node:readline/promises';
import { Writable } from 'node:stream';
import { openDb } from '../src/db.js';
import { saveAdmin } from '../src/auth.js';

const email = process.argv[2] || '';
let pw = process.env.ADMIN_PASSWORD;
if (!pw) {
  process.stdout.write('Password (hidden, 12 characters or more): ');
  const rl = createInterface({ input: process.stdin, output: new Writable({ write: (c, e, done) => done() }), terminal: process.stdin.isTTY });
  pw = await rl.question(''); rl.close(); console.log();
}
try { await saveAdmin(openDb(process.env.DATA_DIR || './data'), email, pw); console.log(`Admin ready: ${email}`); }
catch (e) { console.error(e.message); process.exitCode = 1; }
