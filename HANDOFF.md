# Recipe Builder: handoff for a new chat

Last updated 2026-12-09. Read this first, then `PLAN.md` for the full plan and history.

## What it is
A recipe app, first built for the user only and now with accounts so classmates and friends can use it (for the
user's multimedia class). It turns saved Instagram reels into recipes, plans the week's meals, and builds
grocery lists split by store. It must stay **free**, and it has **no tracking or numbers of any kind**: no calories,
protein or macros. Leave nutrition lines out of captions when importing.

Stores: Trader Joe's, Vons (main), Whole Foods, Gelson's, Harris Teeter.

## Where things live
- **Live app:** https://claude.ai/artifact/3tPgzVz6NxMZYtALHuBchd (private claude.ai artifact, slug
  `175f3147-5ca7-4581-944d-c63408cbba30`, version 1796681870-79f4 as of 2026-12-07)
- **Source:** `app/index.html` (Preact + htm from jsDelivr) plus `app/restaurants.json`, served beside it.
  - Publish both with `publish_files` (slug + base_version). Capabilities are declared separately and carry forward:
    `assets`, `sample`, `user`, `db` with rules (below).
- **Who can use it:** anyone the user invites from the artifact's Share menu. Sign-in is their claude.ai account; the
  app asks new people for a username. Viewers need a claude.ai account and Contributor ("can use") access to save.
- **Hosting later:** the user plans to move to Dokploy after the class. Then sign-in, the db, photo storage and the
  Claude calls (`sample`) all need replacing; restaurants could then query OpenStreetMap live.
- **Folder:** moved on 2026-12-09 to `~/Documents/Duke/Current Classes/Multimedia Comms/Recipe Builder` (the final
  project for the multimedia class). It sits inside the Current-Classes repo's folder but is its own repo; the parent
  repo doesn't track it.
- **Local version (2026-12-09):** `server/` runs the same `app/index.html` in Chrome at http://localhost:8787
  (`cd server && npm start`). It stands in for claude.ai: a JSON db (`server/state/db.json`, seeded from
  `server/seed.json`, a copy of the live db from 2026-12-09), sign-in (owner by default, `/?as=<name>` for a new person),
  photo storage, and Claude (`claude -p` with the user's account, or the Claude API when `ANTHROPIC_API_KEY` is set).
  It also imports queued reel links on its own (`server/importer.mjs`). See `server/README.md`. The live claude.ai
  data and the local data are separate copies from 2026-12-09 on.
- **Dokploy (prepared 2026-12-09, not deployed yet):** `Dockerfile` + `./deploy-zip.sh` (→ `deploy/recipe-builder.zip`,
  git-ignored). Needs `ANTHROPIC_API_KEY` and `SITE_PASSWORD` env vars and a volume at `/app/server/state`. Steps in
  `server/README.md`. The VM (67.159.76.228) was off on 2026-12-09. The Docker build hasn't been tested (no Docker
  on the Mac).
- **Tests:** `tests/run.mjs` drives the app in headless Chrome against a mock db (see `tests/README.md`). Run it after
  app changes.
- **Git repo:** this folder, branch `main`, pushed to the private GitHub repo `nikkinaq-a11y/Recipe-Builder`.
  For the class turn-in, the repo has to be public (or the professor added) for the link to open.
- **Photos restored 2026-12-09:** 10 dish photos from the 2026-10-30 imports were missing from `data/photos` (their
  scratch files were gone). They were replaced with frames picked by the new importer from fresh downloads, saved
  under the same asset ids, so the local version shows them. The claude.ai copies are the originals.
- **Backup:** `data/` holds a snapshot of the database plus the dish photos (`data/photos/<assetId>.jpg`). Re-export
  and commit when the user asks to "back up the recipes".
- **Style:** Red Hat Display, with bold two-tone one-line titles that are right-aligned. Default palette is "Garden"
  (green `#3E7B45` + yellow `#F2C94C`), and other palettes are in Settings. The vegetable line art is the user's own
  images, embedded as CSS masks.

## Database (the artifact's `db`; db_get / db_query / db_write with the slug)
Every person has an opaque id (`u_…`). The user's is `u_8kDDGYq6vX2h4m7nJulXfw`. Private paths can also use
`data/users/me/…` in db tools.
- **Shared (any signed-in viewer can read):**
  - `users/<id>`: profile `{username, name, friends: [ids], createdAt}`. Friends are mutual when both list each other;
    one-sided is a request.
  - `users/<id>/recipes/<rid>`: recipes. Fields:
    - basics: `title`, `servings`, `time`, `mealType` (Breakfast|Lunch|Dinner|Snack|Dessert|Side), `level`
      ('easy'|'aspirational'|''), `stores`, `tags`, `creator`, `source.url`, `copiedFrom: {uid, id}` on copies
    - `ingredients`: a list of `{qty, unit, item, note, store, aisle, guess, guessNote}`
    - `steps`, `notes` (each `{id, kind, text, date}`), `loved` (= starred)
    - `photos`: a list of `{id, asset, from: 'video'|'mine', added}`. Photos are never deleted from storage, since
      copies share them.
    - IDs: imports are `ig-<post code>`; the examples are `ex-*`, tagged "example".
  - `usernames/<name>`: `{uid}` (keeps usernames unique)
  - `shares/<id>`: `{items: [{id, to, recipe, at}], toIds}`: recipes that person sent to friends (last 20)
- **Private (`data/users/<id>/…`, only that person):**
  - `settings`: stores, mainStore, palette, pantry, appName, `diet: {allergens, diets, avoid}`, placesArea, placesNear,
    dismissedShares, ignoredRequests
  - `plans/weeks/<Monday ISO date>`: `cells` keyed `"<dayIndex>|<breakfast|lunch|dinner|snacks>"`, each a list of
    `{id, rid, name, kind: cook|prep|snack}`; `days` `{pack, active, activity}`; `prep` (last Plan my prep result)
  - `grocery/weeks/<Monday ISO date>`: `{checked, extras, out}`
  - `imports/items/<id>`: `{url, status: waiting|working|done|failed, recipeId, error, createdAt}` (only the owner sees
    the reel import box)
- **Rules:** `users` and `shares` are read by viewers and written by the owner; `users/{self}` and `shares/{self}` are
  written by that person (Contributor level); `usernames` is written by Contributors. Tested 2026-12-07: writing into
  someone else's `users/<id>/…` is refused.
- **Old layout:** before accounts, everything sat at the top level (`recipes/`, `settings/main`, `plans/`, …). The app
  moves it into the owner's account when they make their account, deletes the old private docs, and leaves the old
  `recipes/` as a backup. Delete those once the user confirms everything moved.
- Every write to an existing doc needs `ifVersion`. Big multi-doc writes have timed out; write 2–4 docs per call.

## Importing reels ("import recipes")
The page can't download from Instagram, so the Mac does imports, by hand in Claude Code for now. Steps:
1. Query `data/users/me/imports/items` for `status: waiting`. Set each one to `working`.
2. Run `importer/fetch.sh "<url>" <scratch dir>` for each link. Running 4 at a time with xargs works.
   - The script writes `caption.txt`, `transcript.txt`, `frames/`, `start/` (opening frames) and `final/` (ending
     frames).
   - It needs yt-dlp, ffmpeg and whisper-cli, all installed. The whisper model is
     `importer/models/ggml-base.en.bin` (git-ignored; the download command is in `.gitignore`).
3. Read the caption and transcript, then look at contact sheets of the frames.
   - If the caption says "recipe in bio" or "comment RECIPE", look up the creator's website for real amounts, and
     add a Note naming the source.
   - A post showing several dishes becomes several recipes.
   - Flag estimated amounts with `guess: true` and a `guessNote`.
   - Set `level` (easy / aspirational / '').
4. Pick 1–3 clear frames of the **finished dish**. It's often the opening shot, not the end.
   - Upload them with the Artifact tool (`asset: true`, `file_paths`) to the app URL.
   - Put them in `photos` with `from: 'video'`. No cover photo: the user wants photos only in the gallery at the
     bottom.
5. Write the recipes to `users/u_8kDDGYq6vX2h4m7nJulXfw/recipes/<id>` (a few per call), and set each import to `done`
   with its `recipeId`. Photos: `upload_asset` with the slug (10 per call max).

Gotchas:
- In zsh, `set -- $x` doesn't split words, so pass URLs explicitly.
- `fetch.sh` handles videos with no audio track.
- yt-dlp has worked on Instagram without cookies so far.

## Features built
- **Accounts (2026-12-07):** sign-in through claude.ai, a username picked on first visit, and My account (username,
  name, allergies and diet). Recipes are visible to other users; plan, grocery list and diet are private.
- **Allergens and diet:** every recipe shows a "Contains:" line for the nine major US allergens (FDA label order) and
  the raw/undercooked consumer advisory when it applies. Your clashes are marked in the ingredient list, recipe lists
  and cards, with built-in swaps scaled to the amount, "Ask Claude for swaps", and "Make my version" (opens a copy
  with swaps in the editor, where Rewrite method fixes the steps). Plan my prep is told to avoid clashes. Matching is by
  ingredient name (`ALLERGENS`, `DIETS`, `SWAPS` in index.html), so the page says to check labels.
- **Friends:** find people by username, requests and accept, browse a friend's recipes read-only, copy them, and send a
  recipe to a friend (it shows under "Sent to you").
- **Restaurants:** "Your taste" from saved recipes (cuisine groups in `CUISINES`, starred count double), then nearby
  places per cuisine from `app/restaurants.json` (OpenStreetMap, Durham / Chapel Hill & Carrboro / Raleigh), sorted by
  distance from a chosen spot (`NEAR`), with Map / Website / OpenStreetMap links and a diet-tag filter. The page can't
  fetch outside APIs, so refresh the file with `python3 importer/restaurants.py` and republish. Add areas in `AREAS`
  there and `NEAR` in index.html.
- **Phones:** the bottom bar is Home, Plan, Recipes, Groceries, More (Add, Restaurants, Friends, My account, Settings).
- **Home:** Suggested (recipes that share ingredients with this week's plan) and New (latest recipes and import
  status).
- **All recipes:**
  - meal tabs (All / Breakfast / Lunch / Dinner / Snacks, where Desserts go under Snacks and Sides under both
    Lunch and Dinner)
  - store buttons
  - a Starred filter, with starred recipes listed first. Easy / Aspirational show as labels on recipes, not filters.
  - The side menu under Recipes links to the four meal tabs.
- **Recipe page:**
  - Star, level buttons, servings scaling, highlighted guesses, method, and notes (How I felt / Changes I made /
    Note)
  - Edit, delete, and add to meal plan
  - **Rewrite method** (on the edit page): sends the ingredients from before and after the edit, the current steps and
    an optional note to Claude, which rewrites the steps to match. Shows what changed, and Undo puts the old steps back.
  - **Photos gallery** at the bottom: video stills plus "Add my photos" (uploads shrink to 1600px JPEG), with a
    tap-to-view lightbox and remove.
- **Meal plan:**
  - a 7-day × 4-meal grid with week navigation
  - tap an item to switch between cook and prepped/leftover
  - a "My day" row: Pack lunch and Active toggles per day, with a short activity note
  - **Plan my prep:** sends the recipes, the week, the day notes and an optional note to Claude (`sample`), and gets back
    prep sessions with tasks plus meals per day, each addable on its own or all at once. Packed lunches are prepped
    and travel-friendly; active days get food before and after. The prompt bans nutrition numbers.
    Suggestions not yet added also show in the grid as light dashed "Suggested" items: tap to add, × to dismiss
    (which removes it from `prep.meals`).
  - **Meals that pair up:** recipe pairs that share 2 or more non-pantry ingredients, with fresh items weighted
    double and pairs involving already-planned meals ranked first. Names match loosely (`pairKey`/`pairMatch`:
    "plain Greek yogurt" pairs with "yogurt"). Meal tabs filter the pairs, and no recipe shows in more than 2
    pairs until the rest are shown. "Add both" puts different meals on the same day
    and the same meal on back-to-back days.
- **Grocery list:**
  - combines ingredients across recipes with unit conversion
  - splits by store, then by aisle
  - pantry staples are skipped unless marked out
  - synced checkboxes, plus extra items
- **Settings:** palettes, stores (rename / main store / add / remove), pantry staples, app name, remove example
  recipes.
- **Removed on purpose:** Loved / Want to try / Mark as tried (the star is enough), and cover photos on the hero and
  cards.

## Open items
- **Automatic imports.** Done in the local version (`server/importer.mjs`). On claude.ai they're still by hand
  (steps above).
- **Todoist** (send the grocery list / meal plan): planned, not built.
- **Moving hosting off claude.ai** (GitHub Pages + Firebase) to drop the claude.ai bar: the user said "later".
- **Food/medication journal:** a later phase. Written notes only, no scores.
- `assets/Ingredients1.webp` (a watermarked stock preview, git-ignored) is still on disk for the user to delete.
- The `PLAN.md` "Open questions" section is stale. Most of it is answered above.

## Working with the user
- After app changes:
  1. Syntax-check: pull the module script out of `app/index.html` into a scratch `.mjs` and run `node --check`.
  2. Publish.
  3. Commit with git.
- Keep replies short and plain.
