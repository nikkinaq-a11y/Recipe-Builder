// Reel imports, done by the server: when someone adds an Instagram link (an import doc with status "waiting"),
// download it with importer/fetch.sh (caption, transcript, frames), ask Claude for the recipe(s) and the frames
// that show the finished dish, then save them as recipes with those frames in the photo gallery.
// On claude.ai this step ran by hand in Claude Code; here it runs on its own.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import * as ai from './ai.mjs';

const AISLES = ['Produce', 'Meat & Seafood', 'Dairy & Eggs', 'Bakery', 'Pantry', 'Spices & Sauces', 'Frozen', 'Snacks & Drinks', 'Other'];
const MEAL_TYPES = ['Breakfast', 'Lunch', 'Dinner', 'Snack', 'Dessert', 'Side'];
const UNITS = ['', 'tsp', 'tbsp', 'cup', 'oz', 'lb', 'g', 'kg', 'ml', 'l', 'clove', 'can', 'jar', 'bag', 'bunch', 'head', 'package', 'slice', 'pinch'];
const DEFAULT_STORES = ["Trader Joe's", 'Vons', 'Whole Foods', "Gelson's", 'Harris Teeter'];
const IMPORT_DOC = /^data\/users\/([^/]+)\/imports\/items\/([^/]+)$/;

export function startImporter({ db, root, newBlobId, blobPath }) {
  const work = path.join(path.dirname(blobPath('x')), '..', 'imports');
  let busy = false;
  // Anything left "working" when the server stopped goes back in the queue
  for (const [p, d] of db.entries()) if (IMPORT_DOC.test(p) && d.status === 'working') db.set(p, { ...d, status: 'waiting' });

  const tick = async () => {
    if (busy) return;
    const next = db.entries().filter(([p, d]) => IMPORT_DOC.test(p) && d.status === 'waiting').sort((a, b) => String(a[1].createdAt).localeCompare(String(b[1].createdAt)))[0];
    if (!next) return;
    busy = true;
    const [p, d] = next;
    const [, uid, id] = p.match(IMPORT_DOC);
    db.set(p, { ...d, status: 'working' });
    console.log('[import] ' + d.url);
    try {
      const ids = await importOne({ db, root, uid, url: d.url, dir: path.join(work, id), newBlobId, blobPath });
      db.set(p, { ...db.get(p), status: 'done', recipeId: ids[0], recipeIds: ids, error: '' });
      console.log('[import] done: ' + ids.join(', '));
    } catch (e) {
      db.set(p, { ...db.get(p), status: 'failed', error: String(e.message || e).slice(0, 200) });
      console.log('[import] failed: ' + (e.message || e));
    } finally {
      fs.rmSync(path.join(work, id), { recursive: true, force: true });
      busy = false;
      setTimeout(tick, 100);
    }
  };
  setInterval(tick, 3000);
}

const run = (cmd, args, opts) => new Promise((resolve, reject) => {
  const c = spawn(cmd, args, opts);
  let err = '';
  c.stderr.on('data', (d) => { err += d; });
  c.on('error', reject);
  c.on('close', (code) => (code ? reject(new Error("Couldn't download that post. " + err.trim().split('\n').pop())) : resolve()));
});

async function importOne({ db, root, uid, url, dir, newBlobId, blobPath }) {
  if (!/^https:\/\/(www\.)?instagram\.com\/(p|reel|reels|tv)\/[\w-]+/.test(url)) throw new Error('Only Instagram post and reel links can be imported.');
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  await run('/bin/zsh', [path.join(root, 'importer', 'fetch.sh'), url, dir], { cwd: dir });

  const read = (f) => (fs.existsSync(path.join(dir, f)) ? fs.readFileSync(path.join(dir, f), 'utf8') : '');
  const caption = read('caption.txt').trim();
  const transcript = read('transcript.txt').trim();
  let handle = '';
  try { const info = JSON.parse(read('info.json') || '{}'); handle = info.channel || info.uploader_id || info.uploader || ''; } catch {}
  // Candidate photos: some opening frames (many reels open on the finished dish) and some from the end
  const pick = (sub, names) => names.map((n) => path.join(dir, sub, n)).filter((f) => fs.existsSync(f));
  const frames = [...pick('start', ['start-0.jpg', 'start-2.jpg', 'start-4.jpg']), ...pick('final', ['final-1.jpg', 'final-4.jpg', 'final-7.jpg'])];
  const settings = db.get('data/users/' + uid + '/settings') || {};
  const stores = settings.stores?.length ? settings.stores : DEFAULT_STORES;

  const prompt = `You turn saved Instagram recipe reels into structured recipes for a meal-prep app.

Stores I shop at: ${stores.join(', ')}.
Aisles: ${AISLES.join(', ')}.

Below are the post's caption and a transcript of its audio, plus frames from the video:
{{IMAGES}}

Reply with only one JSON object in this shape:
{"recipes": [{"title": string, "servings": number, "time": string like "25 min" or "", "mealType": one of ${MEAL_TYPES.join(' | ')}, "level": "easy" if it's quick with few steps and simple techniques, "aspirational" if it's long, has several components or tricky techniques, else "", "stores": [names from my store list this recipe is specific to, else []], "tags": [up to 4 short lowercase tags like "meal prep", "air fryer", "one pan"; never nutrition words], "creator": the creator's @handle if known else "", "ingredients": [{"qty": number or null, "unit": one of ${UNITS.filter(Boolean).join(' | ')} or "", "item": short ingredient name, "note": prep note like "diced" or "", "store": a store from my list if this is a store-specific product else null, "aisle": one of the aisles, "guess": true if the amount wasn't stated and you estimated it, "guessNote": short reason when guess is true else ""}], "steps": [string], "photos": [numbers of the 1 or 2 images that best show this finished dish, clearly and appetizingly; [] if none do]}]}

Rules: a post showing several different dishes becomes several recipes. Fractions become decimals (1/2 becomes 0.5). Use amounts from the caption or what's said; when you have to estimate from the video, set "guess": true with a guessNote. Don't add ingredients that aren't shown or mentioned. For store-brand products keep the product name in "item" and put the store in "store". Leave out calories, macros, protein counts and any nutrition numbers, even if the caption has them.

Post link: ${url}
${handle ? 'Posted by: @' + String(handle).replace(/^@/, '') + '\n' : ''}Caption:
"""
${caption.slice(0, 12000) || '(no caption)'}
"""
Audio transcript:
"""
${transcript.slice(0, 12000) || '(no speech)'}
"""`;

  const out = await ai.askJson(prompt, { images: frames });
  const list = (Array.isArray(out.recipes) ? out.recipes : [out]).filter((r) => r && r.title);
  if (!list.length) throw new Error("Couldn't find a recipe in that post.");
  const code = (url.match(/\/(?:p|reel|reels|tv)\/([\w-]+)/) || [])[1] || Date.now().toString(36);
  const now = new Date().toISOString();
  const day = now.slice(0, 10);
  const ids = [];
  list.forEach((x, n) => {
    let rid = 'ig-' + code + (list.length > 1 ? '-' + (n + 1) : '');
    // The same link imported again becomes a new recipe, never a replacement for the one already saved
    const base = rid;
    while (db.get('users/' + uid + '/recipes/' + rid)) rid = base + '-' + Math.random().toString(36).slice(2, 6);
    const photos = (Array.isArray(x.photos) ? x.photos : []).map(Number).filter((i) => frames[i - 1]).slice(0, 2).map((i, k) => {
      const id = newBlobId();
      fs.copyFileSync(frames[i - 1], blobPath(id));
      return { id: 'v' + (k + 1), asset: id, from: 'video', added: day };
    });
    db.set('users/' + uid + '/recipes/' + rid, { ...clean(x, stores, url), photos, createdAt: now, updatedAt: now });
    ids.push(rid);
  });
  return ids;
}

// Same shape and checks as cleanRecipe() in app/index.html
function clean(x, stores, url) {
  const num = (v) => (typeof v === 'number' && isFinite(v) ? v : isFinite(parseFloat(v)) ? parseFloat(v) : null);
  const ings = (Array.isArray(x.ingredients) ? x.ingredients : []).map((i) => ({
    qty: num(i.qty),
    unit: UNITS.includes(String(i.unit || '').toLowerCase()) ? String(i.unit || '').toLowerCase() : '',
    item: String(i.item || '').trim(),
    note: String(i.note || '').trim(),
    store: stores.includes(i.store) ? i.store : null,
    aisle: AISLES.includes(i.aisle) ? i.aisle : 'Other',
    guess: !!i.guess,
    guessNote: String(i.guessNote || ''),
  })).filter((i) => i.item);
  const rs = new Set((Array.isArray(x.stores) ? x.stores : []).filter((s) => stores.includes(s)));
  ings.forEach((i) => i.store && rs.add(i.store));
  return {
    title: String(x.title || 'Untitled recipe').trim(),
    servings: Math.max(1, Math.round(Number(x.servings) || 2)),
    time: String(x.time || ''),
    mealType: MEAL_TYPES.includes(x.mealType) ? x.mealType : 'Dinner',
    level: ['easy', 'aspirational'].includes(x.level) ? x.level : '',
    stores: [...rs],
    tags: (Array.isArray(x.tags) ? x.tags : []).map(String).slice(0, 6),
    creator: String(x.creator || ''),
    source: { url },
    ingredients: ings,
    steps: (Array.isArray(x.steps) ? x.steps : []).map(String).filter(Boolean),
    notes: [], loved: false, status: 'want',
  };
}
