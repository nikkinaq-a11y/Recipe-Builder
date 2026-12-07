// In-browser stand-in for claude.ai's runtime: db (Firestore-like), user, assets, sample
(() => {
  const store = new Map(Object.entries(JSON.parse(localStorage.getItem('mockdb') || 'null') || window.MOCK_SEED || {}));
  const save = () => localStorage.setItem('mockdb', JSON.stringify(Object.fromEntries(store)));
  const listeners = new Set();
  const segs = (p) => p.split('/').length;
  const notify = () => queueMicrotask(() => listeners.forEach((l) => l()));
  const snapDoc = (path) => ({ id: path.split('/').pop(), exists: store.has(path), data: () => JSON.parse(JSON.stringify(store.get(path) ?? null)) });
  const inCol = (col) => [...store.keys()].filter((k) => k.startsWith(col + '/') && segs(k) === segs(col) + 1).sort();
  window.__writes = [];
  function docRef(path) {
    if (segs(path) % 2) throw new Error('doc path must have even segments: ' + path);
    return {
      id: path.split('/').pop(), path,
      set: async (d) => { window.__writes.push(['set', path]); store.set(path, JSON.parse(JSON.stringify(d))); save(); notify(); },
      update: async (d) => { store.set(path, { ...(store.get(path) || {}), ...d }); save(); notify(); },
      delete: async () => { window.__writes.push(['delete', path]); store.delete(path); save(); notify(); },
      onSnapshot: (cb, err) => { const l = () => cb(snapDoc(path)); listeners.add(l); queueMicrotask(l); return () => listeners.delete(l); },
    };
  }
  function query(col, filters) {
    return {
      where: (f, op, v) => query(col, [...filters, [f, op, v]]),
      onSnapshot: (cb) => {
        const l = () => cb({ docs: inCol(col).map(snapDoc).filter((d) => filters.every(([f, op, v]) => op === 'array-contains' ? (d.data()[f] || []).includes(v) : d.data()[f] === v)) });
        listeners.add(l); queueMicrotask(l); return () => listeners.delete(l);
      },
    };
  }
  function colRef(path) {
    if (!(segs(path) % 2)) throw new Error('collection path must have odd segments: ' + path);
    return { ...query(path, []), doc: (id) => docRef(path + '/' + (id || Math.random().toString(36).slice(2, 12))) };
  }
  const db = { doc: docRef, collection: colRef };
  const me = localStorage.getItem('mockme') || 'u1';
  const user = { id: async () => me, isOwner: () => me === 'u1', canEdit: () => me === 'u1' };
  const sample = { json: async (prompt) => {
    window.__prompts = [...(window.__prompts || []), prompt];
    await new Promise((r) => setTimeout(r, 200));
    if (prompt.includes('Suggest ingredient swaps')) return { swaps: [{ ingredient: 'cottage cheese', swap: 'dairy-free cream cheese', amount: '1 cup', note: 'Blend until smooth' }], tip: 'Works well.' };
    if (prompt.includes('meal prep')) return { summary: 'Test week.', sessions: [{ when: 'Sunday before', tasks: ['Bake things'] }], meals: [] };
    return {};
  } };
  const caps = { db, user, sample, assets: { upload: async () => ({ id: 'a' + Date.now() }), delete: async () => {} } };
  window.claude = { use: async (n) => { await new Promise((r) => setTimeout(r, 30)); return caps[n] ?? null; } };
  window.__store = store;
})();
