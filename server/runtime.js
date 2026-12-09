// Gives app/index.html the same window.claude.use('db' | 'user' | 'assets' | 'sample') it gets on claude.ai,
// backed by server.mjs instead. The app's code doesn't change between the two.
(() => {
  const segs = (p) => p.split('/').length;
  const clone = (x) => (x == null ? null : JSON.parse(JSON.stringify(x)));
  const err = (code) => Object.assign(new Error(code), { code });
  const store = new Map();
  const listeners = new Set();
  const notify = () => listeners.forEach((l) => l());
  let pending = 0; // our own writes not yet echoed back

  const post = async (url, body, opts = {}) => {
    const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), ...opts });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || j.error) throw err(j.error?.code || 'server_error');
    return j;
  };

  // Load everything once, then follow live changes (other tabs, a phone, the reel importer)
  const ready = (async () => {
    const [me, snap] = await Promise.all([fetch('/api/me').then((r) => r.json()), fetch('/api/db').then((r) => r.json())]);
    Object.entries(snap.docs).forEach(([k, v]) => store.set(k, v));
    const es = new EventSource('/api/events');
    es.onmessage = (m) => {
      const ev = JSON.parse(m.data);
      if (ev.type === 'set') store.set(ev.path, ev.data); else store.delete(ev.path);
      notify();
    };
    es.onerror = () => {}; // EventSource reconnects by itself
    badge(me.ai);
    return me;
  })();

  const snapDoc = (p) => ({ id: p.split('/').pop(), exists: store.has(p), data: () => clone(store.get(p)) });
  const inCol = (col) => [...store.keys()].filter((k) => k.startsWith(col + '/') && segs(k) === segs(col) + 1).sort();
  const randomId = () => Array.from(crypto.getRandomValues(new Uint8Array(15)), (b) => 'abcdefghijklmnopqrstuvwxyz0123456789'[b % 36]).join('').slice(0, 20);
  const watch = (fn) => { listeners.add(fn); queueMicrotask(fn); return () => listeners.delete(fn); };

  function docRef(p) {
    if (segs(p) % 2) throw new Error('A document path needs an even number of parts: ' + p);
    return {
      id: p.split('/').pop(), path: p,
      async get() { return snapDoc(p); },
      async set(data) { const prev = store.get(p); store.set(p, clone(data)); notify(); try { await post('/api/db/set', { path: p, data }); } catch (e) { if (prev === undefined) store.delete(p); else store.set(p, prev); notify(); throw e; } },
      async update(data) { return this.set({ ...(store.get(p) || {}), ...data }); },
      async delete() { const prev = store.get(p); store.delete(p); notify(); try { await post('/api/db/delete', { path: p }); } catch (e) { if (prev !== undefined) store.set(p, prev); notify(); throw e; } },
      onSnapshot(cb) { let last; return watch(() => { const s = JSON.stringify(store.get(p) ?? null); if (s !== last) { last = s; cb(snapDoc(p)); } }); },
    };
  }
  const match = (d, [f, op, v]) => {
    const x = d[f];
    if (op === 'array-contains') return Array.isArray(x) && x.includes(v);
    if (op === '==') return x === v;
    if (op === '!=') return x !== v;
    if (op === 'in') return v.includes(x);
    return true;
  };
  function query(col, filters) {
    const docs = () => inCol(col).map(snapDoc).filter((d) => filters.every((f) => match(d.data() || {}, f)));
    return {
      where: (f, op, v) => query(col, [...filters, [f, op, v]]),
      async get() { const list = docs(); return { docs: list, empty: !list.length, size: list.length }; },
      onSnapshot(cb) { let last; return watch(() => { const list = docs(); const s = JSON.stringify(list.map((d) => [d.id, d.data()])); if (s !== last) { last = s; cb({ docs: list, empty: !list.length, size: list.length }); } }); },
    };
  }
  function colRef(p) {
    if (!(segs(p) % 2)) throw new Error('A collection path needs an odd number of parts: ' + p);
    return { ...query(p, []), path: p, doc: (id) => docRef(p + '/' + (id || randomId())) };
  }

  const caps = {
    db: { doc: docRef, collection: colRef },
    user: null, // filled in once /api/me answers
    assets: {
      async upload(blob) {
        const r = await fetch('/api/assets', { method: 'POST', headers: { 'content-type': blob.type || 'image/jpeg' }, body: blob });
        const j = await r.json().catch(() => ({}));
        if (!r.ok || !j.id) throw err(r.status === 413 ? 'too_large' : 'upload_failed');
        return { id: j.id, url: '/_blob/' + j.id };
      },
      async delete() {}, // photos are kept, since copied recipes share them
    },
    sample: {
      async json(prompt, opts = {}) {
        const j = await post('/api/sample', { prompt }, { signal: opts.signal }).catch((e) => { throw e.name === 'AbortError' ? err('cancelled') : e; });
        return j.result;
      },
    },
  };

  window.claude = {
    async use(name) {
      const me = await ready;
      if (name === 'user') return { id: async () => me.uid, isOwner: () => me.isOwner, canEdit: () => me.isOwner };
      return caps[name] ?? null;
    },
  };

  // A small label so the audience can see where the AI answers come from
  function badge(a) {
    const show = () => {
      const el = document.createElement('div');
      el.textContent = 'AI: ' + a.label;
      el.title = a.mode === 'api' ? 'Answers come from the Claude API (' + a.model + ') using an API key, like a published site' : 'Answers come from the Claude account signed in on this Mac (' + a.model + ')';
      el.style.cssText = 'position:fixed;top:10px;right:12px;z-index:50;font:600 12px/1 var(--font,system-ui);padding:7px 11px;border-radius:999px;background:var(--dark,#24492B);color:#fff;opacity:.85;pointer-events:auto';
      if (matchMedia('(max-width: 760px)').matches) el.style.display = 'none';
      document.body.appendChild(el);
    };
    document.body ? show() : addEventListener('DOMContentLoaded', show);
  }
})();
