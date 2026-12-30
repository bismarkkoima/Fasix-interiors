import { Router } from 'express';
import { html, paras } from './html.js';
import { limiter } from './auth.js';

const NAV = [['/projects', 'Projects'], ['/services', 'Services'], ['/about', 'About'], ['/contact', 'Contact']];
const TIMING = ['As soon as possible', 'In the next three months', 'Later this year', 'Just exploring'];
export const digits = s => String(s || '').replace(/\D/g, '');
export const text = (v, max) => (typeof v === 'string' ? v : '').replace(/\r\n/g, '\n').trim().slice(0, max);

const img = (p, eager) => html`<img src="/media/${p.file}-1800.webp" srcset="/media/${p.file}-800.webp ${Math.min(800, p.w)}w, /media/${p.file}-1800.webp ${p.w + 1}w" sizes="(max-width:820px) 100vw, 60vw" width="${p.w}" height="${p.h}" alt="${p.alt}" ${eager ? html`fetchpriority="high"` : html`loading="lazy"`}>`;

export function siteRoutes(db, { baseUrl }) {
  const r = Router(), allow = limiter(5, 36e5);
  const projects = (where = '', ...a) => db.all(`SELECT p.*, ph.file, ph.w, ph.h, ph.alt FROM projects p LEFT JOIN photos ph ON ph.id=(SELECT id FROM photos WHERE project_id=p.id ORDER BY position, id LIMIT 1) WHERE p.published=1 ${where} ORDER BY p.position, p.id`, ...a);
  const services = () => db.all('SELECT * FROM services WHERE published=1 ORDER BY position, id');

  function page(req, res, { title, desc, body, image }) {
    const s = db.settings(), wa = digits(s.whatsapp), logo = html`<b>${[...s.name][0]}</b><span>${s.name}</span>`;
    res.send(String(html`<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title ? title + ' | ' : ''}${s.name}</title>
<meta name="description" content="${desc || s.intro}"><meta name="theme-color" content="#06343b">
<meta property="og:title" content="${title || s.name}"><meta property="og:description" content="${desc || s.intro}">
${baseUrl && html`<link rel="canonical" href="${baseUrl + req.path}">${image && html`<meta property="og:image" content="${baseUrl}/media/${image}-1800.webp">`}`}
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@600&family=Figtree:wght@400;500;600&display=swap">
<link rel="icon" href="/icon.svg"><link rel="stylesheet" href="/site.css"></head><body>
<a class="skip" href="#main">Skip to content</a>
<header class="glass lens"><a class="logo" href="/">${logo}</a>
<button id="menu" aria-expanded="false" aria-controls="nav">Menu</button>
<nav id="nav">${NAV.map(([h, t]) => html`<a href="${h}" ${(req.path === h || req.path.startsWith(h + '/')) && html`aria-current="page"`}>${t}</a>`)}</nav></header>
<main id="main">${body}</main>
<footer><div><p class="logo">${logo}</p>${s.address && html`<p>${s.address}</p>`}${s.hours && html`<p>${s.hours}</p>`}</div>
<nav aria-label="Footer">${NAV.map(([h, t]) => html`<a href="${h}">${t}</a>`)}</nav>
<div>${s.phone && html`<a href="tel:+${digits(s.phone)}">${s.phone}</a>`}${s.email && html`<a href="mailto:${s.email}">${s.email}</a>`}${s.instagram && html`<a href="${s.instagram}">Instagram</a>`}${s.facebook && html`<a href="${s.facebook}">Facebook</a>`}${s.tiktok && html`<a href="${s.tiktok}">TikTok</a>`}</div></footer>
${wa && html`<a class="wa glass" href="https://wa.me/${wa}">WhatsApp</a>`}
<script src="/site.js"></script></body></html>`));
  }
  const card = p => html`<a class="card" href="/projects/${p.slug}">${p.file ? img(p) : html`<i></i>`}<span class="glass"><strong>${p.title}</strong><small>${p.category}</small></span></a>`;
  const faqs = () => {
    const fs = db.all('SELECT * FROM faqs ORDER BY position, id');
    return fs.length > 0 && html`<section class="band"><h2>Common questions</h2><div class="faqs">${fs.map(f => html`<details class="glass"><summary>${f.question}</summary>${paras(f.answer)}</details>`)}</div></section>`;
  };
  const cta = html`<section class="cta"><div class="glass"><h2>Have a space in mind?</h2><p>Tell us what you are planning and when you would like to start.</p><a class="btn" href="/contact">Start a project</a></div></section>`;
  const list = items => html`<dl>${items.map(s => html`<div><dt><a href="/services/${s.slug}">${s.title}</a></dt><dd>${s.summary}</dd></div>`)}</dl>`;

  r.get('/', (req, res) => {
    const s = db.settings(), ps = projects(), hero = ps.find(p => p.file);
    page(req, res, { image: hero?.file, body: html`
<section class="hero">${hero && img(hero, true)}<div class="glass lens"><h1>${s.headline}</h1><p>${s.intro}</p><p class="acts"><a class="btn" href="/contact">Start a project</a><a class="btn quiet" href="/projects">See projects</a></p></div></section>
<section class="band"><h2>Recent projects</h2><div class="cards">${ps.slice(0, 5).map(card)}</div></section>
<section class="band"><h2>What we do</h2>${list(services().slice(0, 6))}<p class="more"><a href="/services">All services</a></p></section>${cta}` });
  });

  r.get('/projects', (req, res) => {
    const cats = [...new Set(projects().map(p => p.category).filter(Boolean))];
    const cat = cats.includes(req.query.category) ? req.query.category : '';
    const ps = cat ? projects('AND category=?', cat) : projects();
    page(req, res, { title: 'Projects', body: html`<section class="band top"><h1>Projects</h1>
<nav class="chips" aria-label="Filter projects"><a class="glass" href="/projects" ${!cat && html`aria-current="true"`}>All</a>${cats.map(c => html`<a class="glass" href="/projects?category=${encodeURIComponent(c)}" ${c === cat && html`aria-current="true"`}>${c}</a>`)}</nav>
${ps.length ? html`<div class="cards">${ps.map(card)}</div>` : html`<p>New projects are being photographed. Please check back soon.</p>`}</section>${cta}` });
  });

  r.get('/projects/:slug', (req, res, next) => {
    const p = projects('AND slug=?', req.params.slug)[0];
    if (!p) return next();
    const photos = db.all('SELECT * FROM photos WHERE project_id=? ORDER BY position, id', p.id);
    const others = projects('AND p.id<>?', p.id).slice(0, 2);
    page(req, res, { title: p.title, desc: p.summary, image: p.file, body: html`
<section class="hero">${photos[0] && img(photos[0], true)}<div class="glass lens"><h1>${p.title}</h1><p>${p.summary}</p><p>${[p.category, p.location].filter(Boolean).join(', ')}</p></div></section>
${p.body && html`<section class="band prose">${paras(p.body)}</section>`}
${photos.length > 1 && html`<section class="band"><h2>Inside the project</h2><div class="photos">${photos.slice(1).map(x => html`<a href="/media/${x.file}-1800.webp">${img(x)}</a>`)}</div></section>`}
${others.length > 0 && html`<section class="band"><h2>More projects</h2><div class="cards">${others.map(card)}</div></section>`}${cta}` });
  });

  r.get('/services', (req, res) => page(req, res, { title: 'Services', body: html`<section class="band top"><h1>Services</h1>${[...new Set(services().map(x => x.grp))].map(g => html`<div class="group"><h2>${g}</h2>${list(services().filter(x => x.grp === g))}</div>`)}</section>
<section class="band"><h2>How a project runs</h2><ol>${[['Visit', 'We see the space, measure it and talk through how you live in it.'], ['Design', 'You review layouts, materials and costs before work begins.'], ['Build', 'The work is carried out and checked against the drawings.'], ['Handover', 'We walk through the finished rooms with you.']].map(([t, d]) => html`<li class="glass"><h3>${t}</h3><p>${d}</p></li>`)}</ol></section>${faqs()}${cta}` }));
  r.get('/services/:slug', (req, res, next) => {
    const s = services().find(x => x.slug === req.params.slug);
    if (!s) return next();
    const ps = projects('AND category=?', s.title).slice(0, 2), items = s.includes.split('\n').filter(t => t.trim());
    page(req, res, { title: s.title, desc: s.summary, body: html`<section class="band top split"><div><h1>${s.title}</h1><div class="prose"><p>${s.summary}</p>${paras(s.body)}</div></div>
${items.length > 0 && html`<div class="glass panel"><h2>What it covers</h2><ul>${items.map(t => html`<li>${t}</li>`)}</ul><a class="btn" href="/contact?service=${encodeURIComponent(s.title)}">Ask about this</a></div>`}</section>
${ps.length > 0 && html`<section class="band"><h2>Related projects</h2><div class="cards">${ps.map(card)}</div></section>`}
<section class="band"><h2>Other services</h2>${list(services().filter(x => x.id !== s.id && x.grp === s.grp))}</section>${cta}` });
  });

  r.get('/about', (req, res) => {
    const p = projects().findLast(x => x.file);
    page(req, res, { title: 'About', body: html`<section class="band top split"><div><h1>About ${db.settings().name}</h1><div class="prose">${paras(db.settings().about)}</div></div>${p && html`<div class="frame">${img(p, true)}</div>`}</section>${cta}` });
  });

  function contact(req, res, { v = {}, error } = {}) {
    const s = db.settings(), wa = digits(s.whatsapp), sent = req.method === 'GET' && req.query.sent === '1';
    const field = (id, label, extra) => html`<label for="${id}">${label}</label><input id="${id}" name="${id}" value="${v[id]}" ${extra}>`;
    page(req, res, { title: 'Contact', body: html`<section class="band top split"><div><h1>Start a project</h1><p>Share a few details and we will get back to you.</p>
${s.phone && html`<p><a href="tel:+${digits(s.phone)}">${s.phone}</a></p>`}${s.email && html`<p><a href="mailto:${s.email}">${s.email}</a></p>`}${s.address && html`<p>${s.address}</p>`}${s.hours && html`<p>${s.hours}</p>`}</div>
${sent ? html`<div class="glass panel" role="status"><h2>Thank you</h2><p>Your enquiry has been received.</p>${wa && html`<p><a class="btn" href="https://wa.me/${wa}">Continue on WhatsApp</a></p>`}</div>`
: html`<form class="glass panel" method="post" action="/contact">${error && html`<p class="error" role="alert">${error}</p>`}
${field('name', 'Your name', html`required maxlength="100" autocomplete="name"`)}
<div class="two"><div>${field('phone', 'Phone', html`type="tel" maxlength="40" autocomplete="tel"`)}</div><div>${field('email', 'Email', html`type="email" maxlength="150" autocomplete="email"`)}</div></div>
<div class="two"><div><label for="service">What do you need?</label><select id="service" name="service">${[...services().map(x => x.title), 'Something else'].map(t => html`<option ${t === v.service && html`selected`}>${t}</option>`)}</select></div>
<div><label for="timing">When?</label><select id="timing" name="timing">${TIMING.map(t => html`<option ${t === v.timing && html`selected`}>${t}</option>`)}</select></div></div>
${field('area', 'Where is the property?', html`maxlength="100"`)}
<label for="message">Tell us about the space</label><textarea id="message" name="message" rows="5" maxlength="3000">${v.message}</textarea>
<p class="trap" aria-hidden="true"><label for="website">Leave this empty</label><input id="website" name="website" tabindex="-1" autocomplete="off"></p>
<button class="btn">Send enquiry</button></form>`}</section>` });
  }
  r.get('/contact', (req, res) => contact(req, res, { v: { service: text(req.query.service, 100) } }));
  r.post('/contact', (req, res) => {
    const b = req.body || {}, v = { name: text(b.name, 100), phone: text(b.phone, 40), email: text(b.email, 150), service: text(b.service, 100), area: text(b.area, 100), timing: text(b.timing, 60), message: text(b.message, 3000) };
    if (b.website) return res.redirect(303, '/contact?sent=1');
    const error = !v.name ? 'Please add your name.' : !v.phone && !v.email ? 'Please add a phone number or an email so we can reply.'
      : v.email && !/^\S+@\S+\.\S+$/.test(v.email) ? 'That email address does not look right.' : '';
    if (error) return contact(req, res.status(422), { v, error });
    if (!allow(req.ip)) return contact(req, res.status(429), { v, error: 'You have sent several enquiries already. Please try again in an hour.' });
    db.run('INSERT INTO enquiries(created,name,phone,email,service,area,timing,message) VALUES(?,?,?,?,?,?,?,?)', Date.now(), v.name, v.phone, v.email, v.service, v.area, v.timing, v.message);
    res.redirect(303, '/contact?sent=1');
  });

  r.get('/robots.txt', (req, res) => res.type('text').send(`User-agent: *\nDisallow: /admin\n${baseUrl ? `Sitemap: ${baseUrl}/sitemap.xml\n` : ''}`));
  if (baseUrl) r.get('/sitemap.xml', (req, res) => res.type('xml').send(String(html`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${['/', ...NAV.map(n => n[0]), ...projects().map(p => '/projects/' + p.slug), ...services().map(x => '/services/' + x.slug)].map(u => html`<url><loc>${baseUrl + u}</loc></url>`)}</urlset>`)));
  const missing = (req, res) => page(req, res.status(404), { title: 'Page not found', body: html`<section class="band top"><h1>We can't find that page</h1><p><a href="/projects">See our projects</a></p></section>` });
  return { router: r, missing };
}
