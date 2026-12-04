import express from 'express';
import { fileURLToPath } from 'node:url';

const dist = fileURLToPath(new URL('../dist', import.meta.url));
const app = express();

// Baseline security headers (Foundation security standard, adapted for a static-file server).
// No Content-Security-Policy here: this app uses WebGL/Workers/blob URLs (Three.js, the PWA
// service worker) whose exact CSP needs real-browser verification before being locked down —
// see AI/RULES.md.
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

app.get('/health', (req, res) => res.json({ status: 'ok' }));
app.use(express.static(dist, {
  setHeaders(res, path) {
    // Hashed files never change; everything else is revalidated so updates are seen.
    res.setHeader('Cache-Control', /[\\/]assets[\\/]/.test(path)
      ? 'public, max-age=31536000, immutable' : 'no-cache');
  },
}));

const port = process.env.PORT || 3000;
const server = app.listen(port, () => console.log(`Listening on port ${port}`));
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => server.close(() => process.exit(0)));
}
