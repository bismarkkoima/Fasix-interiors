import express from 'express';
import helmet from 'helmet';
import { join } from 'node:path';
import { openDb } from './db.js';
import { seed } from './seed.js';
import { siteRoutes } from './site.js';
import { adminRoutes } from './admin.js';

export async function createApp({ dir, secure = false, baseUrl = '', trustProxy = 0 }) {
  const db = openDb(dir);
  await seed(db, dir);
  const app = express();
  app.set('trust proxy', trustProxy);
  app.use(helmet({
    strictTransportSecurity: secure,
    contentSecurityPolicy: { useDefaults: false, directives: {
      defaultSrc: ["'self'"], styleSrc: ["'self'", 'https://fonts.googleapis.com'], fontSrc: ['https://fonts.gstatic.com'],
      imgSrc: ["'self'", 'data:'], objectSrc: ["'none'"], baseUri: ["'none'"], formAction: ["'self'"], frameAncestors: ["'none'"],
    } },
  }));
  app.use(express.static(new URL('../public', import.meta.url).pathname));
  app.use('/media', express.static(join(dir, 'media'), { immutable: true, maxAge: '1y' }));
  app.use(express.urlencoded({ extended: false, limit: '60kb' }));
  const site = siteRoutes(db, { baseUrl });
  app.use('/admin', adminRoutes(db, { dir, secure }));
  app.use(site.router);
  app.use(site.missing);
  app.use((err, req, res, next) => {
    const code = err.status >= 400 && err.status < 500 ? err.status : 500;
    if (code === 500) console.error(err);
    if (res.headersSent) return next(err);
    res.status(code).type('text').send(code === 500 ? 'Something went wrong. Please try again.' : 'That request could not be read.');
  });
  return { app, db };
}
