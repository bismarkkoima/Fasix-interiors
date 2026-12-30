import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import { createApp } from '../src/app.js';
import { saveAdmin } from '../src/auth.js';

const dir = await mkdtemp(join(tmpdir(), 'fasix-'));
const { app, db } = await createApp({ dir, baseUrl: 'https://example.com' });
await saveAdmin(db, 'admin@example.com', 'correct horse battery');
const server = app.listen(0); await new Promise(r => server.once('listening', r));
const base = `http://localhost:${server.address().port}`;
let cookie = '';
const go = (path, body) => fetch(base + path, { redirect: 'manual', method: body ? 'POST' : 'GET', headers: { cookie }, body: body && !(body instanceof FormData) ? new URLSearchParams(body) : body });
const csrf = async () => /name="csrf" value="(\w+)"/.exec(await (await go('/admin')).text())[1];
test.after(async () => { server.close(); db.close(); await rm(dir, { recursive: true }); });

test('public pages load', async () => {
  for (const p of ['/', '/projects', '/projects?category=Kitchens', '/projects/garden-house', '/services', '/services/kitchens', '/contact?service=Kitchens', '/about', '/contact', '/sitemap.xml', '/robots.txt']) assert.equal((await go(p)).status, 200, p);
  assert.equal((await go('/projects/nope')).status, 404);
});
test('admin is closed to visitors', async () => {
  for (const p of ['/admin', '/admin/enquiries.csv', '/admin/projects/1']) assert.equal((await go(p)).headers.get('location'), '/admin/login', p);
  assert.equal((await go('/admin/projects/1/delete', { a: 1 })).headers.get('location'), '/admin/login');
  assert.ok(db.get('SELECT 1 FROM projects WHERE id=1'));
});
test('enquiries are validated, trapped and saved', async () => {
  assert.equal((await go('/contact', { name: 'A' })).status, 422);
  await go('/contact', { name: 'Bot', phone: '1', website: 'x' });
  assert.equal(db.get('SELECT count(*) n FROM enquiries').n, 0);
  assert.equal((await go('/contact', { name: '=<script>x</script>', phone: '0700000555' })).status, 303);
  assert.equal(db.get('SELECT count(*) n FROM enquiries').n, 1);
});
test('sign in, manage, sign out', async () => {
  assert.equal((await go('/admin/login', { email: 'admin@example.com', password: 'wrong' })).status, 401);
  const r = await go('/admin/login', { email: 'admin@example.com', password: 'correct horse battery' });
  assert.match(r.headers.get('set-cookie'), /HttpOnly/);
  cookie = r.headers.get('set-cookie').split(';')[0];
  const t = await csrf(), page = await (await go('/admin')).text();
  assert.ok(page.includes('&lt;script&gt;') && !page.includes('<script>x'));
  assert.ok((await (await go('/admin/enquiries.csv')).text()).includes(`"'=<script>`));
  for (const p of ['/admin/enquiries', '/admin/enquiries?q=script&status=new', '/admin/enquiries/1', '/admin/projects', '/admin/projects/1', '/admin/services', '/admin/questions', '/admin/settings']) assert.equal((await go(p)).status, 200, p);

  assert.equal((await go('/admin/projects', { title: 'No token' })).status, 403);
  await go('/admin/enquiries/1', { csrf: t, status: 'quoted', notes: 'Called' });
  assert.equal(db.get('SELECT status FROM enquiries').status, 'quoted');

  const at = (await go('/admin/projects', { csrf: t, title: 'Garden house' })).headers.get('location'), id = at.split('/').pop();
  assert.equal((await go('/projects/garden-house-2')).status, 404, 'hidden until published');
  await go(at, { csrf: t, title: 'Karen Villa', category: 'Homes', position: 3, published: 1 });
  assert.equal((await go('/projects/garden-house-2')).status, 200);

  const files = async () => (await readdir(join(dir, 'media'))).length, before = await files();
  const png = await sharp({ create: { width: 900, height: 600, channels: 3, background: '#176' } }).png().toBuffer();
  const up = (bytes, token) => { const f = new FormData(); f.set('csrf', token); f.set('photos', new Blob([bytes]), 'a.png'); return go(at + '/photos', f); };
  assert.equal((await up(png, 'bad')).status, 403);
  assert.equal((await up('not an image', t)).status, 422);
  assert.equal(await files(), before, 'failed upload leaves no files');
  assert.equal((await up(png, t)).status, 303);
  assert.equal((await up(png, t)).status, 303);
  const last = db.get('SELECT id FROM photos WHERE project_id=? ORDER BY position DESC', id).id;
  await go(`/admin/photos/${last}`, { csrf: t, cover: 1, ['alt-' + last]: 'Front' });
  assert.equal(db.get('SELECT id FROM photos WHERE project_id=? ORDER BY position', id).id, last);
  await go(at + '/delete', { csrf: t });
  assert.equal(await files(), before, 'deleting a project removes its photos');

  assert.equal((await go('/admin/settings', { csrf: t, instagram: 'javascript:alert(1)' })).status, 422);
  await go('/admin/settings', { csrf: t, name: 'Renamed Studio', headline: 'Hi', whatsapp: '+254 700 000 555' });
  assert.ok((await (await go('/')).text()).includes('https://wa.me/254700000555'));
  await go('/admin/services/new', { csrf: t, title: 'Offices', published: 1 });
  assert.ok((await (await go('/services/offices-2')).text()).includes('Offices'));
  await go('/admin/questions/0', { csrf: t, question: 'Do you travel?', answer: 'Yes' });
  assert.ok((await (await go('/services')).text()).includes('Do you travel?'));
  assert.ok((await (await go('/')).text()).includes('<title>Renamed Studio'));

  const old = cookie, r2 = await go('/admin/password', { csrf: t, current: 'correct horse battery', next: 'another long password' });
  assert.equal(r2.status, 303);
  assert.equal((await go('/admin')).status, 303, 'old session ends');
  cookie = r2.headers.get('set-cookie').split(';')[0]; assert.notEqual(cookie, old);
  await go('/admin/logout', { csrf: await csrf() });
  assert.equal((await go('/admin')).status, 303);
});
test('repeated wrong passwords are slowed', async () => {
  let s; for (let i = 0; i < 9; i++) s = (await go('/admin/login', { email: 'x@example.com', password: 'no' })).status;
  assert.equal(s, 429);
});
