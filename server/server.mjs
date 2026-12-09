// Recipe Builder, run outside claude.ai: serves app/index.html and stands in for claude.ai's runtime
// (the db, sign-in, photo storage and Claude calls) so the same page works in any browser.
//   npm start                      -> http://localhost:8787 (AI through your Claude account, via the claude CLI)
//   ANTHROPIC_API_KEY=... npm start -> same, AI through the Claude API with that key
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import * as ai from './ai.mjs';
import { startImporter } from './importer.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const STATE = path.join(here, 'state');
const BLOBS = path.join(STATE, 'blobs');
const DB_FILE = path.join(STATE, 'db.json');
const PORT = Number(process.env.PORT || 8787);
// Only this Mac by default. HOST=0.0.0.0 opens it to phones on the same Wi-Fi (anyone on that network could use it).
const HOST = process.env.HOST || '127.0.0.1';
const OWNER = 'u_8kDDGYq6vX2h4m7nJulXfw';
const MAX_BODY = 25 * 1024 * 1024;
fs.mkdirSync(BLOBS, { recursive: true });

// ---------- database: one JSON file of { "path/to/doc": data } ----------
const store = new Map(Object.entries(JSON.parse(fs.readFileSync(fs.existsSync(DB_FILE) ? DB_FILE : path.join(here, 'seed.json'), 'utf8'))));
let saveTimer = null;
const persist = () => { clearTimeout(saveTimer); saveTimer = setTimeout(() => fs.writeFileSync(DB_FILE, JSON.stringify(Object.fromEntries(store))), 150); };
persist();

const clients = new Set(); // open event streams: { res, uid }
// Private docs live under data/users/<id>/…: only that person may read or write them.
const ownerOf = (p) => (p.startsWith('data/users/') ? p.split('/')[2] : null);
const canRead = (uid, p) => { const o = ownerOf(p); return !o || o === uid; };
// Shared docs: users/<id>/… and shares/<id> are written by that person; usernames by anyone signed in.
const canWrite = (uid, p) => {
  const s = p.split('/');
  if (s[0] === 'data') return s[1] === 'users' && s[2] === uid;
  if (s[0] === 'users' || s[0] === 'shares') return s[1] === uid || uid === OWNER;
  if (s[0] === 'usernames') return true;
  return uid === OWNER; // old top-level layout, only the owner's migration touches it
};
const validPath = (p) => typeof p === 'string' && /^[\w\-.]+(\/[\w\-.]+)*$/.test(p) && p.split('/').length % 2 === 0;

export const db = {
  get: (p) => store.get(p),
  set(p, data) { store.set(p, data); persist(); broadcast({ type: 'set', path: p, data }); },
  delete(p) { if (!store.delete(p)) return; persist(); broadcast({ type: 'delete', path: p }); },
  entries: () => [...store.entries()],
};
function broadcast(ev) {
  const line = 'data: ' + JSON.stringify(ev) + '\n\n';
  for (const c of clients) if (canRead(c.uid, ev.path)) c.res.write(line);
}

// ---------- sign-in ----------
// A published version would use real accounts. Locally you are the owner (your real claude.ai account id, so your
// recipes show up as yours). Visit /?as=<name> to try the app as a new person, e.g. a classmate; /?as=owner to switch back.
const cookies = (req) => Object.fromEntries((req.headers.cookie || '').split(/;\s*/).filter(Boolean).map((c) => { const i = c.indexOf('='); return [c.slice(0, i), decodeURIComponent(c.slice(i + 1))]; }));
const uidOf = (req) => { const v = cookies(req).rb_uid; return v && /^u_[\w-]{3,40}$/.test(v) ? v : OWNER; };

// ---------- helpers ----------
const send = (res, status, body, type = 'application/json') => {
  res.writeHead(status, { 'content-type': type, 'cache-control': 'no-store' });
  res.end(type === 'application/json' ? JSON.stringify(body) : body);
};
const readBody = (req) => new Promise((resolve, reject) => {
  const chunks = []; let n = 0;
  req.on('data', (c) => { n += c.length; if (n > MAX_BODY) { reject(Object.assign(new Error('too big'), { status: 413 })); req.destroy(); } else chunks.push(c); });
  req.on('end', () => resolve(Buffer.concat(chunks)));
  req.on('error', reject);
});
const readJson = async (req) => JSON.parse((await readBody(req)).toString('utf8') || '{}');

export const newBlobId = () => crypto.randomBytes(16).toString('hex');
export const blobPath = (id) => path.join(BLOBS, id + '.jpg');
const findBlob = (id) => [blobPath(id), path.join(root, 'data', 'photos', id + '.jpg')].find((f) => fs.existsSync(f));

// ---------- optional password (set SITE_PASSWORD when the site is on the internet) ----------
const PASSWORD = process.env.SITE_PASSWORD || '';
const passToken = PASSWORD ? crypto.createHash('sha256').update('rb:' + PASSWORD).digest('hex') : '';
const unlocked = (req) => !PASSWORD || cookies(req).rb_pass === passToken;
const lockPage = (wrong) => `<!DOCTYPE html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Recipe Builder</title>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Red+Hat+Display:wght@500;700;900&display=swap">
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#F8F6EA;color:#24492B;font-family:'Red Hat Display',system-ui,sans-serif}
form{background:#D3E8C6;border-radius:28px;padding:36px 32px;width:min(340px,86vw);display:grid;gap:14px}
h1{margin:0;font-size:40px;font-weight:900;letter-spacing:-.03em;line-height:1}h1 span{color:#3E7B45}
input,button{font:inherit;font-size:17px;border-radius:999px;padding:12px 18px;border:2px solid #3E7B45}
button{background:#3E7B45;color:#fff;font-weight:700;cursor:pointer}p{margin:0;font-weight:500}</style>
<form method="post" action="/unlock"><h1><span>Recipe</span> Builder</h1><p>${wrong ? "That password didn't match. Try again." : 'Enter the password to come in.'}</p>
<label><input type="password" name="password" autofocus required aria-label="Password" style="width:100%;box-sizing:border-box"></label><button>Come in</button></form>`;

function page() {
  const html = fs.readFileSync(path.join(root, 'app', 'index.html'), 'utf8');
  const head = '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">\n<script src="/runtime.js"></script>\n';
  return html.replace('<script type="module">', head + '<script type="module">');
}

// ---------- routes ----------
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  const uid = uidOf(req);
  try {
    if (PASSWORD && req.method === 'POST' && url.pathname === '/unlock') {
      const pw = new URLSearchParams((await readBody(req)).toString('utf8')).get('password') || '';
      const ok = pw.length === PASSWORD.length && crypto.timingSafeEqual(Buffer.from(pw), Buffer.from(PASSWORD));
      if (!ok) return send(res, 401, lockPage(true), 'text/html; charset=utf-8');
      res.writeHead(303, { 'set-cookie': `rb_pass=${passToken}; Path=/; HttpOnly; SameSite=Lax; Max-Age=2592000${req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : ''}`, location: '/' });
      return res.end();
    }
    if (!unlocked(req)) {
      if (req.method === 'GET' && url.pathname === '/') return send(res, 200, lockPage(false), 'text/html; charset=utf-8');
      return send(res, 401, { error: { code: 'locked' } });
    }
    if (req.method === 'GET' && url.pathname === '/') {
      const as = url.searchParams.get('as');
      if (as != null) {
        const id = as === 'owner' || as === '' ? OWNER : 'u_local_' + as.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 24);
        res.writeHead(302, { 'set-cookie': `rb_uid=${id}; Path=/; SameSite=Lax; Max-Age=31536000`, location: '/' + url.hash });
        return res.end();
      }
      return send(res, 200, page(), 'text/html; charset=utf-8');
    }
    if (req.method === 'GET' && url.pathname === '/runtime.js') return send(res, 200, fs.readFileSync(path.join(here, 'runtime.js')), 'text/javascript; charset=utf-8');
    if (req.method === 'GET' && url.pathname === '/restaurants.json') return send(res, 200, fs.readFileSync(path.join(root, 'app', 'restaurants.json')), 'application/json');
    if (req.method === 'GET' && url.pathname.startsWith('/_blob/')) {
      const id = url.pathname.slice(7);
      const f = /^[a-f0-9]{8,64}$/.test(id) && findBlob(id);
      if (!f) return send(res, 404, { error: 'not found' });
      res.writeHead(200, { 'content-type': 'image/jpeg', 'cache-control': 'public, max-age=31536000, immutable' });
      return fs.createReadStream(f).pipe(res);
    }

    if (url.pathname === '/api/me') return send(res, 200, { uid, isOwner: uid === OWNER, ai: ai.describe() });

    if (req.method === 'GET' && url.pathname === '/api/db') {
      const docs = {};
      for (const [p, d] of store) if (canRead(uid, p)) docs[p] = d;
      return send(res, 200, { docs });
    }
    if (req.method === 'GET' && url.pathname === '/api/events') {
      res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store', connection: 'keep-alive' });
      res.write(': hi\n\n');
      const c = { res, uid };
      clients.add(c);
      const ping = setInterval(() => res.write(': ping\n\n'), 20000);
      req.on('close', () => { clearInterval(ping); clients.delete(c); });
      return;
    }
    if (req.method === 'POST' && (url.pathname === '/api/db/set' || url.pathname === '/api/db/delete')) {
      const { path: p, data } = await readJson(req);
      if (!validPath(p)) return send(res, 400, { error: { code: 'invalid_path' } });
      if (!canWrite(uid, p)) return send(res, 403, { error: { code: 'permission_denied' } });
      if (url.pathname.endsWith('set')) {
        if (data == null || typeof data !== 'object') return send(res, 400, { error: { code: 'invalid_data' } });
        db.set(p, data);
      } else db.delete(p);
      return send(res, 200, { ok: true });
    }

    if (req.method === 'POST' && url.pathname === '/api/assets') {
      const buf = await readBody(req);
      if (!buf.length) return send(res, 400, { error: { code: 'empty' } });
      const id = newBlobId();
      fs.writeFileSync(blobPath(id), buf);
      return send(res, 200, { id });
    }

    if (req.method === 'POST' && url.pathname === '/api/sample') {
      const { prompt } = await readJson(req);
      if (!prompt || typeof prompt !== 'string') return send(res, 400, { error: { code: 'invalid_prompt' } });
      if (prompt.length > 200000) return send(res, 400, { error: { code: 'prompt_too_large' } });
      const ctl = new AbortController();
      res.on('close', () => { if (!res.writableEnded) ctl.abort(); });
      const t0 = Date.now();
      try {
        const out = await ai.askJson(prompt, { signal: ctl.signal });
        console.log(`[ai] ${ai.describe().label}: answered in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
        return send(res, 200, { result: out });
      } catch (e) {
        if (e.code === 'cancelled') return;
        console.log(`[ai] failed (${e.code}): ${e.message}`);
        return send(res, 200, { error: { code: e.code || 'server_error' } });
      }
    }
    send(res, 404, { error: 'not found' });
  } catch (e) {
    send(res, e.status || 500, { error: { code: 'server_error' } });
  }
});

server.listen(PORT, HOST, () => {
  const lan = Object.values(os.networkInterfaces()).flat().find((i) => i && i.family === 'IPv4' && !i.internal);
  const a = ai.describe();
  console.log(`\nRecipe Builder is running.\n  On this Mac:   http://localhost:${PORT}`);
  if (lan && HOST !== '127.0.0.1') console.log(`  On your phone: http://${lan.address}:${PORT}  (same Wi-Fi)`);
  else console.log('  Phones: start with `npm run share` to open it to your Wi-Fi');
  console.log(`  AI: ${a.label} (${a.model})${a.mode === 'account' ? ' - set ANTHROPIC_API_KEY to use the API instead' : ''}`);
  console.log(`  Try it as someone new: http://localhost:${PORT}/?as=guest   Back to you: /?as=owner\n`);
  if (PASSWORD) console.log('  Password required (SITE_PASSWORD is set)');
  if (a.mode === 'account' && process.env.HOST === '0.0.0.0' && !process.env.ANTHROPIC_API_KEY) console.log('  Note: no ANTHROPIC_API_KEY, so the AI only works if the claude command is installed and signed in here');
  startImporter({ db, owner: OWNER, root, newBlobId, blobPath });
});
