// Drives the app in headless Chrome against mock.js. Usage: node run.mjs <index.html> <restaurants.json>
import fs from 'fs';
import path from 'path';
import http from 'http';
import puppeteer from 'puppeteer-core';

const [, , indexPath, placesPath] = process.argv;
const dir = path.dirname(new URL(import.meta.url).pathname);
const shots = path.join(dir, 'shots');
fs.mkdirSync(shots, { recursive: true });
const ing = (item, qty, unit, aisle = 'Produce') => ({ item, qty, unit, note: '', store: null, aisle, guess: false, guessNote: '' });
const R = (title, mealType, ings, extra = {}) => ({ title, mealType, servings: 2, time: '20 min', level: '', stores: [], tags: [], creator: '', source: { url: '' }, ingredients: ings, steps: ['Mix', 'Cook'], notes: [], loved: false, photos: [], createdAt: '2026-10-01', ...extra });
const seed = {
  'settings/main': { appName: 'Recipe Builder', stores: ['Vons', "Trader Joe's"], mainStore: 'Vons', palette: 'terracotta', pantry: ['Olive oil', 'Salt'] },
  'recipes/r1': R('Chili-lime shrimp tacos', 'Dinner', [ing('shrimp', 1, 'lb', 'Meat & Seafood'), ing('corn tortillas', 8, ''), ing('cilantro', 1, 'bunch'), ing('limes', 2, '')], { loved: true }),
  'recipes/r2': R('Pumpkin cottage cheese cinnamon rolls', 'Breakfast', [ing('cottage cheese', 1, 'cup', 'Dairy & Eggs'), ing('flour', 2, 'cup', 'Pantry'), ing('eggs', 2, '', 'Dairy & Eggs'), ing('cinnamon', 1, 'tbsp', 'Spices & Sauces')]),
  'recipes/r3': R('Miso edamame cucumber salad', 'Side', [ing('white miso', 1, 'tbsp'), ing('shelled edamame', 1, 'cup', 'Frozen'), ing('toasted sesame oil', 1, 'tbsp'), ing('Persian cucumbers', 3, '')]),
  'plans/2026-12-07': { cells: { '0|dinner': [{ id: 'x', rid: 'r1', name: 'Chili-lime shrimp tacos', kind: 'cook' }] } },
  'imports/i1': { url: 'https://www.instagram.com/p/abc/', status: 'done', recipeId: 'r1' },
  'users/u2': { username: 'mia', name: 'Mia', friends: ['u1'], createdAt: '2026-12-01' },
  'usernames/mia': { uid: 'u2' },
  'users/u2/recipes/m1': R('Turkey taco lettuce wraps', 'Dinner', [ing('ground turkey', 1, 'lb', 'Meat & Seafood'), ing('butter lettuce', 1, 'head'), ing('soy sauce', 2, 'tbsp')]),
  'shares/u2': { items: [{ id: 's1', to: 'u1', recipe: R('Sesame noodles', 'Dinner', [ing('spaghetti', 8, 'oz', 'Pantry'), ing('tahini', 3, 'tbsp')]), at: '2026-12-06T10:00:00Z' }], toIds: ['u1'] },
  'users/u3': { username: 'sam', name: 'Sam', friends: [], createdAt: '2026-12-02' },
};
const page0 = '<meta name="viewport" content="width=device-width, initial-scale=1">' + fs.readFileSync(indexPath, 'utf8').replace('<script type="module">',
  `<script>window.MOCK_SEED=${JSON.stringify(seed)};</script><script>${fs.readFileSync(path.join(dir, 'mock.js'), 'utf8')}</script><script type="module">`);
const server = http.createServer((req, res) => {
  if (req.url.startsWith('/restaurants.json')) { res.setHeader('content-type', 'application/json'); return res.end(fs.readFileSync(placesPath)); }
  res.setHeader('content-type', 'text/html; charset=utf-8'); res.end(page0);
}).listen(0);
const url = 'http://localhost:' + server.address().port + '/';

const browser = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new' });
const errors = [];
const page = await browser.newPage();
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
await page.setViewport({ width: 1280, height: 900 });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const shot = async (n, full = true) => page.screenshot({ path: path.join(shots, n + '.png'), fullPage: full });
const clickText = async (sel, text) => {
  const ok = await page.evaluate((sel, text) => { const el = [...document.querySelectorAll(sel)].find((e) => e.textContent.trim().includes(text)); if (el) { el.click(); return true; } return false; }, sel, text);
  if (!ok) throw new Error('no ' + sel + ' with text ' + text);
  await wait(400);
};
const text = () => page.evaluate(() => document.body.innerText);
const check = (cond, msg) => { console.log((cond ? 'PASS ' : 'FAIL ') + msg); if (!cond) process.exitCode = 1; };

await page.goto(url); await page.evaluate(() => localStorage.clear()); await page.goto(url);
await wait(1500);
check((await text()).includes('Make your account'), 'new person sees the account form');
await shot('01-onboarding');
await page.type('#obu', 'mia');
await clickText('button', 'Milk');
await clickText('button', 'Start cooking');
await wait(800);
check((await text()).includes('@mia is taken'), 'taken username is refused');
await page.click('#obu', { clickCount: 3 }); await page.type('#obu', 'nikki');
await page.type('#obn', 'Nikki');
await clickText('button', 'Start cooking');
await wait(2500);
let t = await text();
check(t.includes('Suggested') && !t.includes('Make your account'), 'account made, home shows');
const keys = await page.evaluate(() => [...window.__store.keys()].sort());
check(keys.includes('users/u1/recipes/r1') && keys.includes('data/users/u1/plans/weeks/2026-12-07') && keys.includes('data/users/u1/imports/items/i1'), 'legacy data moved into the account');
check(keys.includes('recipes/r1') && !keys.includes('settings/main') && !keys.includes('plans/2026-12-07'), 'old private copies removed, old recipes kept as backup');
const st = await page.evaluate(() => window.__store.get('data/users/u1/settings'));
check(st.palette === 'terracotta' && st.diet.allergens.includes('milk'), 'old settings kept, diet saved');
await shot('02-home');

await clickText('nav.side button', 'Recipes');
t = await text();
check(t.toLowerCase().includes('has milk'), 'recipe list flags the milk recipe');
await shot('03-recipes');
await clickText('button.rowbtn', 'cinnamon rolls');
await wait(400);
t = await text();
check(t.includes('Contains: Milk, Eggs, Wheat.'), 'recipe shows Contains line in label order');
check(t.includes('blended silken tofu'), 'built-in swap shown with amount');
await clickText('button', 'Ask Claude for swaps');
await wait(800);
check((await text()).includes('dairy-free cream cheese'), "Claude's swaps shown");
await shot('04-recipe-diet');
await clickText('button', 'Make my version');
await wait(500);
check(await page.evaluate(() => document.querySelector('#et')?.value === 'Pumpkin cottage cheese cinnamon rolls (my version)'), 'my version opens in the editor');
const ingVals = await page.evaluate(() => [...document.querySelectorAll('.ed-ing input[aria-label^="Item"]')].map((i) => i.value));
check(ingVals.includes('dairy-free cream cheese'), 'version has the swap applied: ' + ingVals.join(', '));
await clickText('button', 'Save recipe');
await wait(500);

await clickText('nav.side button', 'Friends');
t = await text();
check(t.includes('Friend requests') && t.includes('@mia'), 'incoming request from mia shows');
await shot('05-friends-before');
await clickText('button', 'Accept');
await wait(500);
t = await text();
check(t.includes('Sent to you') && t.includes('Sesame noodles'), 'once friends, the recipe mia sent shows');
await clickText('button', 'Add to my recipes');
await wait(400);
check(await page.evaluate(() => [...window.__store.entries()].some(([k, v]) => k.startsWith('users/u1/recipes/') && v.title === 'Sesame noodles' && v.copiedFrom?.uid === 'u2')), 'sent recipe copied into my recipes');
await page.type('#fpq', 'sa');
await wait(300);
await clickText('button', 'Add friend');
check((await page.evaluate(() => window.__store.get('users/u1').friends)).includes('u3'), 'friend request to sam saved');
await shot('06-friends-after');
await clickText('button.rowbtn', '@mia');
await wait(500);
t = await text();
check(t.includes('Turkey taco lettuce wraps'), "friend's recipes listed");
await clickText('button.rowbtn', 'Turkey taco');
await wait(400);
t = await text();
check(t.includes('Copy to my recipes') && !t.includes('Edit recipe') && !t.includes('My notes'), 'friend recipe is read-only');
check(t.includes('Contains: Wheat, Soy.'), 'soy sauce flagged as wheat and soy');
await shot('07-friend-recipe');
await clickText('button', 'Copy to my recipes');

await clickText('nav.side button', 'Recipes');
await clickText('button.rowbtn', 'shrimp tacos');
await page.select('#sndto', 'u2');
await clickText('button', 'Send');
check((await page.evaluate(() => window.__store.get('shares/u1'))).toIds.includes('u2'), 'sending a recipe writes my outbox');

await clickText('nav.side button', 'Restaurants');
await wait(1200);
t = await text();
check(t.includes('Your taste') && t.includes('Mexican & Latin'), 'taste profile from recipes');
check(/\d\.\d mi/.test(t), 'places listed with distance');
await shot('08-restaurants');

await clickText('nav.side button', 'My account');
t = await text();
check(t.includes('@nikki') && t.includes('Allergies and diet'), 'account page');
await clickText('button', 'Vegetarian');
await wait(300);
check((await page.evaluate(() => window.__store.get('data/users/u1/settings').diet.diets)).includes('vegetarian'), 'diet change saved');
await shot('09-account');

await clickText('nav.side button', 'Meal Plan');
await clickText('button', 'Suggest my prep');
await wait(800);
check((await page.evaluate(() => window.__prompts.at(-1))).includes('My allergies and diet: allergic to milk; vegetarian'), 'prep prompt includes diet');

await page.setViewport({ width: 390, height: 844, isMobile: true });
await page.evaluate(() => { location.hash = '#home'; });
await page.reload(); await wait(1500);
await clickText('nav.bottomnav button', 'More');
t = await text();
check(t.includes('Restaurants') && t.includes('My account'), 'More page on phones');
await shot('10-phone-more');
await clickText('button.rowbtn', 'Restaurants');
await wait(1000);
await shot('11-phone-restaurants', false);
const wide = await page.evaluate(() => document.documentElement.scrollWidth);
check(wide <= 392, 'no sideways scroll on phone (' + wide + ')');

// A different person on the same app: sees mia, not nikki's private data
await page.setViewport({ width: 1280, height: 900 });
await page.evaluate(() => localStorage.setItem('mockme', 'u3'));
await page.reload(); await wait(1500);
check((await text()).includes('@nikki') === false && (await text()).includes('Make your account') === false, 'sam has a profile and skips onboarding');
await page.evaluate(() => { location.hash = '#friends'; }); await page.reload(); await wait(1500);
t = await text();
check(t.includes('Friend requests') && t.includes('@nikki'), "sam sees nikki's request");

console.log(errors.length ? 'ERRORS:\n' + errors.join('\n') : 'no page errors');
await browser.close(); server.close();
