import { Router } from 'express';
import multer from 'multer';
import { html } from './html.js';
import { STATUSES } from './db.js';
import { addPhoto, removeFiles } from './photos.js';
import { checkPassword, endSession, limiter, readSession, sameToken, saveAdmin, startSession } from './auth.js';
import { digits, text } from './site.js';

const label = s => s[0].toUpperCase() + s.slice(1);
const when = t => new Date(t).toLocaleString('en-GB', { timeZone: 'Africa/Nairobi', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const int = v => Math.trunc(Number(v)) || 0;
const SETTINGS = [['name', 'Business name', 60], ['headline', 'Home page headline', 120], ['intro', 'Home page introduction', 300, 3], ['about', 'About page text', 5000, 8], ['phone', 'Phone, with country code', 40], ['whatsapp', 'WhatsApp number, with country code', 40], ['email', 'Public email', 150], ['address', 'Address', 200], ['hours', 'Opening hours', 150], ['instagram', 'Instagram link', 200], ['facebook', 'Facebook link', 200], ['tiktok', 'TikTok link', 200]];

export function adminRoutes(db, { dir, secure }) {
  const r = Router(), byIp = limiter(20, 9e5), byEmail = limiter(8, 9e5);
  const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 15e6, files: 10, fields: 20 } }).array('photos', 10);

  const shell = (title, body, req) => String(html`<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${title} | Fasix admin</title>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@600&family=Figtree:wght@400;500;600&display=swap"><link rel="icon" href="/icon.svg"><link rel="stylesheet" href="/admin.css"></head><body class="${req.user ? '' : 'out'}">
${req.user && html`<aside><a class="logo" href="/admin"><b>F</b><span>Fasix admin</span></a><nav>${[['/admin', 'Overview'], ['/admin/enquiries', 'Enquiries'], ['/admin/projects', 'Projects'], ['/admin/services', 'Services'], ['/admin/questions', 'Questions'], ['/admin/settings', 'Settings']].map(([h, t]) => html`<a href="${h}" ${(h === '/admin' ? req.path === '/' : ('/admin' + req.path).startsWith(h)) && html`aria-current="page"`}>${t}</a>`)}</nav>
<div><a href="/">View website</a>${form(req, '/admin/logout', html`<button class="link">Sign out</button>`)}</div></aside>`}
<main>${req.query.saved === '1' && html`<p class="ok" role="status">Saved.</p>`}${body}</main><script src="/admin.js"></script></body></html>`);
  const form = (req, action, inner, extra) => html`<form method="post" action="${action}" ${extra}><input type="hidden" name="csrf" value="${req.user?.csrf}">${inner}</form>`;
  const input = (id, name, value, extra) => html`<label for="${id}">${name}</label><input id="${id}" name="${id}" value="${value}" ${extra}>`;
  const area = (id, name, value, rows, max) => html`<label for="${id}">${name}</label><textarea id="${id}" name="${id}" rows="${rows}" maxlength="${max}">${value}</textarea>`;
  const live = on => html`<label class="check"><input type="checkbox" name="published" value="1" ${on && html`checked`}>Show on the website</label>`;
  const sure = q => html`data-confirm="${q}"`;

  const login = (req, res, error, email) => res.send(shell('Sign in', html`<form class="card" method="post" action="/admin/login"><h1>Fasix admin</h1>${error && html`<p class="error" role="alert">${error}</p>`}${input('email', 'Email', email, html`type="email" required autocomplete="username"`)}${input('password', 'Password', '', html`type="password" required autocomplete="current-password"`)}<button class="btn">Sign in</button></form>`, req));

  r.use((req, res, next) => { res.set('Cache-Control', 'no-store'); req.user = readSession(db, req); next(); });
  r.get('/login', (req, res) => req.user ? res.redirect('/admin') : login(req, res));
  r.post('/login', async (req, res) => {
    const email = text(req.body?.email, 150).toLowerCase(), pw = typeof req.body?.password === 'string' ? req.body.password.slice(0, 200) : '';
    if (!byIp(req.ip) || !byEmail(email)) return login(req, res.status(429), 'Too many attempts. Wait 15 minutes and try again.', email);
    const u = db.get('SELECT * FROM users WHERE email=?', email);
    if (!await checkPassword(pw, u?.pass)) return login(req, res.status(401), 'Email or password is incorrect.', email);
    startSession(db, res, u.id, secure);
    res.redirect(303, '/admin');
  });

  // Everything below needs a signed-in admin; every POST also needs the session's CSRF token.
  r.use((req, res, next) => req.user ? next() : res.redirect(303, '/admin/login'));
  r.use((req, res, next) => req.is('multipart/form-data') ? upload(req, res, next) : next());
  r.use((req, res, next) => req.method === 'GET' || req.method === 'HEAD' || sameToken(req.body?.csrf, req.user.csrf) ? next() : res.status(403).send(shell('Session expired', html`<h1>Please try again</h1><p>This form has expired. Go back, reload the page and resend it.</p>`, req)));
  r.param('id', (req, res, next, id) => /^\d{1,15}$/.test(id) ? next() : next('route'));

  r.post('/logout', (req, res) => { endSession(db, req, res); res.redirect(303, '/admin/login'); });

  const row = e => html`<a class="row" href="/admin/enquiries/${e.id}"><strong>${e.name}</strong><span>${[e.service, e.area].filter(Boolean).join(', ')}</span><span>${when(e.created)}</span><em class="${e.status}">${label(e.status)}</em></a>`;

  r.get('/', (req, res) => {
    const n = Object.fromEntries(db.all('SELECT status, count(*) n FROM enquiries GROUP BY status').map(x => [x.status, x.n]));
    const recent = db.all("SELECT * FROM enquiries WHERE status='new' ORDER BY created DESC LIMIT 6"), s = db.settings();
    const todo = [!digits(s.whatsapp) && ['/admin/settings', 'Add your WhatsApp number'], !s.phone && ['/admin/settings', 'Add your phone number'], !s.email && ['/admin/settings', 'Add your public email'],
      ...db.all('SELECT id,title FROM projects WHERE published=0').map(p => [`/admin/projects/${p.id}`, `Publish ${p.title}`]),
      ...db.all('SELECT id,title FROM projects WHERE id NOT IN (SELECT project_id FROM photos)').map(p => [`/admin/projects/${p.id}`, `Add photos to ${p.title}`])].filter(Boolean);
    res.send(shell('Overview', html`<h1>Overview</h1><div class="stats">${STATUSES.map(k => html`<a href="/admin/enquiries?status=${k}"><b>${n[k] || 0}</b>${label(k)}</a>`)}</div>
<div class="cols"><section><h2>Waiting for a reply</h2>${recent.length ? recent.map(row) : html`<p>No new enquiries. They appear here when someone uses the contact form.</p>`}</section>
<section><h2>To finish</h2>${todo.length ? html`<ul>${todo.map(([h, t]) => html`<li><a href="${h}">${t}</a></li>`)}</ul>` : html`<p>Everything is filled in.</p>`}</section></div>`, req));
  });

  r.get('/enquiries', (req, res) => {
    const st = STATUSES.includes(req.query.status) ? req.query.status : '', q = text(req.query.q, 80), like = `%${q.replace(/[\\%_]/g, '\\$&')}%`;
    const size = 50, page = Math.max(1, int(req.query.page));
    const es = db.all(`SELECT * FROM enquiries WHERE (?='' OR status=?) AND (name||' '||phone||' '||email||' '||area||' '||message) LIKE ? ESCAPE '\\' ORDER BY created DESC LIMIT ? OFFSET ?`, st, st, like, size + 1, (page - 1) * size);
    const link = p => '/admin/enquiries?' + new URLSearchParams({ status: st, q, page: p });
    res.send(shell('Enquiries', html`<div class="head"><h1>Enquiries</h1><a class="btn quiet" href="/admin/enquiries.csv">Download CSV</a></div>
<form class="filter"><input id="q" name="q" value="${q}" placeholder="Search name, phone, area" aria-label="Search enquiries"><select id="status" name="status" aria-label="Status"><option value="">All statuses</option>${STATUSES.map(k => html`<option value="${k}" ${k === st && html`selected`}>${label(k)}</option>`)}</select><button class="btn quiet">Search</button></form>
<section>${es.length ? es.slice(0, size).map(row) : html`<p>No enquiries match.</p>`}</section><p>${page > 1 && html`<a href="${link(page - 1)}">Newer</a> `}${es.length > size && html`<a href="${link(page + 1)}">Older</a>`}</p>`, req));
  });
  r.get('/enquiries.csv', (req, res) => {
    // A leading quote stops spreadsheets running a visitor's text as a formula.
    const cell = v => { const s = String(v); return `"${(/^[=+\-@\t\r]/.test(s) ? "'" + s : s).replace(/"/g, '""')}"`; };
    const cols = ['name', 'phone', 'email', 'service', 'area', 'timing', 'message', 'status', 'notes'];
    res.attachment('enquiries.csv').send('\ufeff' + [['received', ...cols], ...db.all('SELECT * FROM enquiries ORDER BY created DESC').map(e => [new Date(e.created).toISOString(), ...cols.map(c => e[c])])].map(x => x.map(cell).join(',')).join('\r\n'));
  });
  r.get('/enquiries/:id', (req, res, next) => {
    const e = db.get('SELECT * FROM enquiries WHERE id=?', int(req.params.id));
    if (!e) return next();
    res.send(shell(e.name, html`<h1>${e.name}</h1><div class="cols"><section><p>${when(e.created)}</p><p>${[e.service, e.area, e.timing].filter(Boolean).join(', ')}</p><p class="pre">${e.message || 'No message.'}</p>
<p class="acts">${digits(e.phone) && html`<a class="btn quiet" href="tel:${e.phone.replace(/[^\d+]/g, '')}">Call ${e.phone}</a><a class="btn quiet" href="https://wa.me/${digits(e.phone).replace(/^0/, '254')}">WhatsApp</a>`}${e.email && html`<a class="btn quiet" href="mailto:${e.email}">Email ${e.email}</a>`}</p></section>
<section>${form(req, `/admin/enquiries/${e.id}`, html`<label for="status">Status</label><select id="status" name="status">${STATUSES.map(k => html`<option value="${k}" ${k === e.status && html`selected`}>${label(k)}</option>`)}</select>${area('notes', 'Private notes', e.notes, 6, 5000)}<button class="btn">Save</button>`)}
${form(req, `/admin/enquiries/${e.id}/delete`, html`<button class="link danger">Delete enquiry</button>`, sure('Delete this enquiry for good?'))}</section></div>`, req));
  });
  r.post('/enquiries/:id', (req, res) => {
    if (STATUSES.includes(req.body.status)) db.run('UPDATE enquiries SET status=?, notes=? WHERE id=?', req.body.status, text(req.body.notes, 5000), int(req.params.id));
    res.redirect(303, `/admin/enquiries/${req.params.id}?saved=1`);
  });
  r.post('/enquiries/:id/delete', (req, res) => { db.run('DELETE FROM enquiries WHERE id=?', int(req.params.id)); res.redirect(303, '/admin/enquiries'); });

  r.get('/projects', (req, res) => {
    const ps = db.all('SELECT p.*, (SELECT file FROM photos WHERE project_id=p.id ORDER BY position,id LIMIT 1) file, (SELECT count(*) FROM photos WHERE project_id=p.id) n FROM projects p ORDER BY position, id');
    res.send(shell('Projects', html`<h1>Projects</h1>${form(req, '/admin/projects', html`<input id="title" name="title" required maxlength="120" placeholder="New project name" aria-label="New project name"><button class="btn">Add project</button>`, html`class="filter"`)}
<div class="tiles">${ps.map(p => html`<a href="/admin/projects/${p.id}">${p.file ? html`<img src="/media/${p.file}-800.webp" alt="" loading="lazy">` : html`<i>No photo yet</i>`}<strong>${p.title}</strong><span>${p.published ? 'Live' : 'Hidden'}, ${p.n} ${p.n === 1 ? 'photo' : 'photos'}</span></a>`)}</div>`, req));
  });
  r.post('/projects', (req, res) => {
    const title = text(req.body.title, 120) || 'Untitled project', slug = db.slug('projects', title);
    const { n } = db.get('SELECT coalesce(max(position),0)+1 n FROM projects');
    res.redirect(303, `/admin/projects/${db.run('INSERT INTO projects(slug,title,position) VALUES(?,?,?)', slug, title, n).lastInsertRowid}`);
  });
  r.get('/projects/:id', (req, res, next) => {
    const p = db.get('SELECT * FROM projects WHERE id=?', int(req.params.id));
    if (!p) return next();
    const base = `/admin/projects/${p.id}`, photos = db.all('SELECT * FROM photos WHERE project_id=? ORDER BY position, id', p.id);
    res.send(shell(p.title, html`<div class="head"><h1>${p.title}</h1>${p.published === 1 && html`<a class="btn quiet" href="/projects/${p.slug}">View page</a>`}</div>
<div class="cols"><section>${form(req, base, html`${input('title', 'Name', p.title, html`required maxlength="120"`)}${input('category', 'Category', p.category, html`maxlength="60" list="cats"`)}<datalist id="cats">${db.all("SELECT DISTINCT category c FROM projects WHERE category<>''").map(c => html`<option value="${c.c}">`)}</datalist>${input('location', 'Location', p.location, html`maxlength="100"`)}${area('summary', 'Short description', p.summary, 2, 300)}${area('body', 'Full story', p.body, 7, 10000)}${input('position', 'Order on the site', p.position, html`type="number"`)}${live(p.published)}<button class="btn">Save project</button>`)}</section>
<section><h2>Photos</h2>${form(req, base + '/photos', html`<label for="photos">Add up to 10 photos, 15 MB each</label><input id="photos" type="file" name="photos" accept="image/jpeg,image/png,image/webp" multiple required><button class="btn">Upload</button>`, html`enctype="multipart/form-data"`)}
${photos.map((x, i) => html`<div class="photo"><img src="/media/${x.file}-800.webp" alt=""><div>${form(req, `/admin/photos/${x.id}`, html`${input('alt-' + x.id, 'Describe the photo', x.alt, html`maxlength="200"`)}<p class="acts"><button class="btn quiet">Save</button>${i > 0 && html`<button class="link" name="cover" value="1">Make cover</button>`}<button class="link danger" name="remove" value="1" ${sure('Delete this photo?')}>Delete</button></p>`)}</div></div>`)}</section></div>
${form(req, base + '/delete', html`<button class="link danger">Delete project</button>`, sure('Delete this project and its photos for good?'))}`, req));
  });
  r.post('/projects/:id', (req, res) => {
    const b = req.body;
    db.run('UPDATE projects SET title=?, category=?, location=?, summary=?, body=?, position=?, published=? WHERE id=?', text(b.title, 120) || 'Untitled project', text(b.category, 60), text(b.location, 100), text(b.summary, 300), text(b.body, 10000), int(b.position), b.published ? 1 : 0, int(req.params.id));
    res.redirect(303, `/admin/projects/${req.params.id}?saved=1`);
  });
  r.post('/projects/:id/photos', async (req, res, next) => {
    const p = db.get('SELECT id,title FROM projects WHERE id=?', int(req.params.id));
    if (!p) return next();
    const bad = [];
    for (const f of req.files || []) try { await addPhoto(db, dir, p.id, f.buffer, p.title); } catch { bad.push(f.originalname); }
    if (bad.length) return res.status(422).send(shell('Upload problem', html`<h1>Some photos were not added</h1><p>These files could not be read as images: ${bad.join(', ')}.</p><p><a href="/admin/projects/${p.id}">Back to ${p.title}</a></p>`, req));
    res.redirect(303, `/admin/projects/${p.id}?saved=1`);
  });
  r.post('/photos/:id', async (req, res, next) => {
    const x = db.get('SELECT * FROM photos WHERE id=?', int(req.params.id));
    if (!x) return next();
    if (req.body.remove) { db.run('DELETE FROM photos WHERE id=?', x.id); await removeFiles(dir, [x]); }
    else db.run('UPDATE photos SET alt=?, position=CASE WHEN ? THEN (SELECT min(position)-1 FROM photos WHERE project_id=?) ELSE position END WHERE id=?', text(req.body['alt-' + x.id], 200), req.body.cover ? 1 : 0, x.project_id, x.id);
    res.redirect(303, `/admin/projects/${x.project_id}?saved=1`);
  });
  r.post('/projects/:id/delete', async (req, res) => {
    const id = int(req.params.id), photos = db.all('SELECT file FROM photos WHERE project_id=?', id);
    db.run('DELETE FROM projects WHERE id=?', id);
    await removeFiles(dir, photos);
    res.redirect(303, '/admin/projects');
  });

  r.get('/services', (req, res) => res.send(shell('Services', html`<h1>Services</h1><div class="cols">${[...db.all('SELECT * FROM services ORDER BY position, id'), { id: 'new', title: '', summary: '', grp: '', body: '', includes: '', position: 99, published: 1 }].map(s => html`<section>${s.id === 'new' && html`<h2>Add a service</h2>`}${form(req, `/admin/services/${s.id}`, html`<label>Name<input name="title" value="${s.title}" required maxlength="80"></label><label>Description<textarea name="summary" rows="2" maxlength="300">${s.summary}</textarea></label><label>Group<input name="grp" value="${s.grp}" maxlength="60"></label><label>Page text<textarea name="body" rows="4" maxlength="5000">${s.body}</textarea></label><label>What it covers, one per line<textarea name="includes" rows="4" maxlength="2000">${s.includes}</textarea></label><label>Order<input type="number" name="position" value="${s.position}"></label>${live(s.published)}<p class="acts"><button class="btn">Save</button>${s.id !== 'new' && html`<button class="link danger" name="remove" value="1" ${sure('Delete this service?')}>Delete</button>`}</p>`)}</section>`)}</div>`, req)));
  const vals = b => [text(b.title, 80) || 'Untitled service', text(b.summary, 300), int(b.position), b.published ? 1 : 0, text(b.grp, 60) || 'Other', text(b.body, 5000), text(b.includes, 2000)];
  r.post('/services/new', (req, res) => { db.run('INSERT INTO services(title,summary,position,published,grp,body,includes,slug) VALUES(?,?,?,?,?,?,?,?)', ...vals(req.body), db.slug('services', text(req.body.title, 80))); res.redirect(303, '/admin/services?saved=1'); });
  r.post('/services/:id', (req, res) => {
    if (req.body.remove) db.run('DELETE FROM services WHERE id=?', int(req.params.id));
    else db.run('UPDATE services SET title=?, summary=?, position=?, published=?, grp=?, body=?, includes=? WHERE id=?', ...vals(req.body), int(req.params.id));
    res.redirect(303, '/admin/services?saved=1');
  });

  r.get('/questions', (req, res) => res.send(shell('Questions', html`<h1>Common questions</h1><div class="cols">${[...db.all('SELECT * FROM faqs ORDER BY position, id'), { id: 0, question: '', answer: '', position: 99 }].map(f => html`<section>${!f.id && html`<h2>Add a question</h2>`}${form(req, `/admin/questions/${f.id}`, html`<label>Question<input name="question" value="${f.question}" required maxlength="200"></label><label>Answer<textarea name="answer" rows="3" maxlength="2000">${f.answer}</textarea></label><label>Order<input type="number" name="position" value="${f.position}"></label><p class="acts"><button class="btn">Save</button>${f.id > 0 && html`<button class="link danger" name="remove" value="1" ${sure('Delete this question?')}>Delete</button>`}</p>`)}</section>`)}</div>`, req)));
  r.post('/questions/:id', (req, res) => {
    const id = int(req.params.id), v = [text(req.body.question, 200) || 'Untitled question', text(req.body.answer, 2000), int(req.body.position)];
    if (req.body.remove) db.run('DELETE FROM faqs WHERE id=?', id);
    else if (id) db.run('UPDATE faqs SET question=?, answer=?, position=? WHERE id=?', ...v, id);
    else db.run('INSERT INTO faqs(question,answer,position) VALUES(?,?,?)', ...v);
    res.redirect(303, '/admin/questions?saved=1');
  });

  const settings = (req, res, error, s = db.settings()) => res.send(shell('Settings', html`<h1>Settings</h1>${error && html`<p class="error" role="alert">${error}</p>`}<div class="cols"><section>${form(req, '/admin/settings', html`${SETTINGS.map(([k, t, max, rows]) => rows ? area(k, t, s[k], rows, max) : input(k, t, s[k], html`maxlength="${max}"`))}<button class="btn">Save settings</button>`)}</section>
<section><h2>Change password</h2>${form(req, '/admin/password', html`${input('current', 'Current password', '', html`type="password" required autocomplete="current-password"`)}${input('next', 'New password, 12 characters or more', '', html`type="password" required minlength="12" autocomplete="new-password"`)}<button class="btn">Change password</button>`)}</section></div>`, req));
  r.get('/settings', (req, res) => settings(req, res));
  r.post('/settings', (req, res) => {
    const v = Object.fromEntries(SETTINGS.map(([k, , max]) => [k, text(req.body[k], max)]));
    if ([v.instagram, v.facebook, v.tiktok].some(u => u && !/^https:\/\/[^\s]+$/.test(u))) return settings(req, res.status(422), 'Social links must start with https://', v);
    if (!v.name) return settings(req, res.status(422), 'Add the business name.', v);
    for (const [k, x] of Object.entries(v)) db.setSetting(k, x);
    res.redirect(303, '/admin/settings?saved=1');
  });
  r.post('/password', async (req, res) => {
    const { current, next } = req.body;
    if (typeof current !== 'string' || typeof next !== 'string' || !byEmail(req.user.email) || !await checkPassword(current, req.user.pass)) return settings(req, res.status(422), 'Current password is incorrect.');
    try { await saveAdmin(db, req.user.email, next); } catch (e) { return settings(req, res.status(422), e.message); }
    startSession(db, res, req.user.id, secure); // other devices are signed out
    res.redirect(303, '/admin/settings?saved=1');
  });

  r.use((req, res) => res.status(404).send(shell('Not found', html`<h1>Nothing here</h1><p>It may have been deleted. <a href="/admin">Back to overview</a></p>`, req)));
  r.use((err, req, res, next) => err instanceof multer.MulterError ? res.status(413).send(shell('Upload problem', html`<h1>Upload too large</h1><p>Send up to 10 photos, 15 MB each.</p>`, req)) : next(err));
  return r;
}
