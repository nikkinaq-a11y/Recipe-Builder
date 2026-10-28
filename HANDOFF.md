# Recipe Builder: handoff for a new chat

Last updated 2026-10-28. Read this first, then `PLAN.md` for the full plan and history.

## What it is
A personal recipe app for the user only. It turns saved Instagram reels into recipes, plans the week's meals, and builds
grocery lists split by store. It must stay **free**, and it has **no tracking or numbers of any kind**: no calories,
protein or macros. Leave nutrition lines out of captions when importing.

Stores: Trader Joe's, Vons (main), Whole Foods, Gelson's, Harris Teeter.

## Where things live
- **Live app:** https://claude.ai/artifact/3tPgzVz6NxMZYtALHuBchd (a private claude.ai artifact, version 15)
- **Source:** `app/index.html`, a single file built with Preact + htm from jsDelivr.
  - Update the app by publishing this file to the URL above with the Artifact tool.
  - A new chat must pass `url`. Without it, the publish creates a new artifact instead of updating this one.
  - Capabilities: `db`, `sample`, `assets`. Omit `capabilities` on publish so the existing ones carry forward.
- **Git repo:** this folder, branch `main`. It's local only, with no GitHub remote yet. The user was offered a
  private GitHub repo and hasn't replied.
- **Backup:** `data/` holds a snapshot of the database plus the dish photos (`data/photos/<assetId>.jpg`). Re-export
  and commit when the user asks to "back up the recipes".
- **Style:** Red Hat Display, with bold two-tone one-line titles that are right-aligned. Default palette is "Garden"
  (green `#3E7B45` + yellow `#F2C94C`), and other palettes are in Settings. The vegetable line art is the user's own
  images, embedded as CSS masks.

## Database (the artifact's `db`, read and written with the ArtifactData tool)
- `settings/main`: stores, mainStore, palette, pantry staples, appName
- `recipes/<id>`. Fields:
  - basics: `title`, `servings`, `time`, `mealType` (Breakfast|Lunch|Dinner|Snack|Dessert|Side), `level`
    ('easy'|'aspirational'|''), `stores`, `tags`, `creator`, `source.url`
  - `ingredients`: a list of `{qty, unit, item, note, store, aisle, guess, guessNote}`
  - `steps`, `notes` (each `{id, kind, text, date}`), `loved` (= starred)
  - `photos`: a list of `{id, asset, from: 'video'|'mine', added}`
  - IDs: imports are `ig-<post code>`; the examples are `ex-*`, tagged "example", and can be removed in Settings.
- `plans/<Monday ISO date>`: `cells` keyed `"<dayIndex>|<breakfast|lunch|dinner|snacks>"`, each a list of
  `{id, rid, name, kind: cook|prep|snack}`
  - `days`: keyed by day index, `{pack, active, activity}` (packed-lunch / active-day notes)
  - `prep`: the last Claude prep suggestion, `{summary, sessions: [{when, tasks}], meals: [{id, day, meal, rid, name, kind, why}], at}`
- `grocery/<Monday ISO date>`: `{checked, extras, out}`
- `imports/<id>`: `{url, status: waiting|working|done|failed, recipeId, error, createdAt}`
- Every write to an existing doc needs `if_version`. Batch writes when there are several.

## Importing reels ("import recipes")
The page can't download from Instagram, so the Mac does imports, by hand in Claude Code for now. Steps:
1. Query `imports` for `status: waiting`. Batch-set each one to `working`.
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
5. Batch-write the recipes, and set each import to `done` with its `recipeId`.

Gotchas:
- In zsh, `set -- $x` doesn't split words, so pass URLs explicitly.
- `fetch.sh` handles videos with no audio track.
- yt-dlp has worked on Instagram without cookies so far.

## Features built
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
- **Automatic imports.** The user said "trigger here for now". Options offered:
  - a launchd timer on the Mac every 10–30 minutes running `claude -p` (recommended)
  - an Apple Shortcut, possibly opened from the Import button (untested; may be blocked inside claude.ai)
  The page can't contact the Mac directly.
- **Private GitHub repo:** waiting on the user.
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
