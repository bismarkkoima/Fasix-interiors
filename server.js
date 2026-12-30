import { createApp } from './src/app.js';
const { PORT = 3000, DATA_DIR = './data', BASE_URL = '', TRUST_PROXY = 0, NODE_ENV } = process.env;
const { app, db } = await createApp({ dir: DATA_DIR, secure: NODE_ENV === 'production', baseUrl: BASE_URL.replace(/\/$/, ''), trustProxy: Number(TRUST_PROXY) });
const server = app.listen(PORT, () => {
  console.log(`Fasix Interiors on http://localhost:${PORT}`);
  if (!db.get('SELECT 1 FROM users')) console.log('No admin yet. Run: npm run admin -- you@example.com');
});
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => server.close(() => { db.close(); process.exit(0); }));
