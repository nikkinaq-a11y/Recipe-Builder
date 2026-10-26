# Recipe Builder — Plan (APPROVED 2026-10-26)

Status: v1 built and live (2026-10-26). App: https://claude.ai/artifact/3tPgzVz6NxMZYtALHuBchd
Source: `app/index.html` (single page, Preact + htm from jsDelivr; data in the artifact's database:
`settings/main`, `recipes/*`, `plans/<monday ISO>`, `grocery/<monday ISO>`). Republish by publishing
`app/index.html` to that URL. Example recipes have tag "example" (Settings can remove them).
Mockups: https://claude.ai/artifact/8ErmXae1uxvRNwZDck73Zw

## Goal
A personal recipe box for **yummy eating and easy meal prep**. It turns saved Instagram reels (mostly),
other videos, and recipe articles into clean recipes (ingredients, quantities, method), then helps plan
the week with grocery lists that reuse ingredients across recipes and are split by store.

Just for me. Free to run. **No tracking of any kind**: no calories, protein, macros, or numbers about
food or body.

## Stores
Trader Joe's · Vons · Whole Foods · Gelson's · Harris Teeter

## Free setup (no Supabase, no hosting bills, no API bills)
**1. The app is a private claude.ai Artifact page**
- Opens from a link on phone or laptop; can be added to the iPhone home screen.
- Recipes, notes, favorites, and the weekly plan are saved in the page's built-in database,
  so they stay in sync between phone and laptop.
- In-app import: paste a caption, article link/text, or a typed-out recipe, and Claude (through the
  page, covered by my existing Claude plan) turns it into a structured recipe.

**2. Saving reels from Instagram: share to Todoist**
- Instagram → Share → Todoist → "Recipe Inbox" project. Todoist's normal share sheet, no Shortcut
  to build. (Fallback: an iOS Shortcut that adds the link to a file in iCloud Drive.)

**3. Importing reels: "import recipes" in Claude Code on my Mac**
- Reads the Recipe Inbox links.
- Downloads each reel (yt-dlp), transcribes the audio locally (Whisper, runs free on the Mac), and
  pulls a few frames for on-screen text.
- Claude reads caption + transcript + frames, writes the recipe into the app, and checks off the
  Todoist task.
- Anything it had to guess is flagged for review in the app.
- Caveat: Instagram sometimes blocks downloads. Fallback is caption-only, or I screen-record and drop the file in.

## Style (from `Style References/`, a presentation template, recolored)
- **Look:** bold editorial poster style. Huge, heavy, tightly spaced headlines, often two lines
  in two colors (one white, one light). Thin rule lines across the top and bottom with small
  labels at each corner. Rounded pill/card shapes. Big solid color blocks, sometimes split
  half-and-half with a photo.
- **Fonts (free Google Fonts):** Red Hat Display Black for headlines (tight letter spacing),
  Red Hat Display Medium/Bold for body text, and small bold uppercase labels.
- **Color:** green with yellow as the contrast color, between bold and muted (2026-10-26): green
  `#3E7B45` (main blocks), dark green `#24492B` (text, nav), sage `#D3E8C6` (light panels/cards),
  mid sage `#9CC58C` (photo placeholders), yellow `#F2C94C` (accent: second headline line, active nav,
  flags, buttons), pale yellow `#FBEBB5` (snacks), warm off-white `#F8F6EA` (laptop background) + white.
- **Mockups:** https://claude.ai/artifact/8ErmXae1uxvRNwZDck73Zw (5 phone screens + the user's home
  layout for laptop/iPad). The user especially liked the Recipe page.
- **User's home layout (laptop/iPad):** expandable menu panel on the left, title at top right,
  "Suggested" panel above a "New" panel on the right.
- Signature moves to reuse: two-color stacked titles, a giant vertical word on a side panel (index
  slide), outline pill button with an arrow, cards with a round photo overlapping the top edge
  (good for recipe thumbnails).

## Features (v1)
- **Recipe library:** search; filter by store, meal type (breakfast/lunch/dinner/snack/dessert),
  cuisine, prep time, meal-prep friendly, tags.
- **Favorites / highlights:** star recipes; "want to try" vs "tried & loved."
- **Store flags:** auto-detected from the reel/caption (e.g. TJ's-specific products), at both recipe and
  ingredient level; editable.
- **Notes on each recipe:** changes I made, how it turned out, how I felt after eating it.
- **Scaling:** double or triple a recipe for meal prep and quantities update.
- **Works on phone and computer:** one website, same data on both. Changes on one show on the other.
- **Weekly planner (calendar):** Mon–Sun columns × Breakfast / Lunch / Dinner / Snacks rows. Pick a
  recipe, tap + on a day. Prepped-ahead meals and leftovers look different from cook-that-day meals;
  prep day is marked.
- **Smart grocery list:**
  - combines the same ingredient across recipes and converts units (2 tbsp + ¼ cup soy sauce → 6 tbsp)
  - split by store (store-specific items go to their store; everything else to my "main" store of the week)
  - grouped by aisle/section inside each store
  - check items off while shopping; checks are saved and sync between phone and computer
  - "already have it" for pantry staples
- **Overlap suggestions (the main draw):** while planning, ranks saved recipes by how many ingredients
  they share with what's already planned, and flags waste: "You're buying a bunch of cilantro for one
  recipe. These 3 saved recipes also use it."

## Settings page (built)
Colors (6 palettes, default Garden), grocery stores (add / rename / remove / pick main store),
pantry staples, app name.

## Todoist link
The app page can call my connected claude.ai Todoist directly (asks permission once):
- **Send grocery list to Todoist:** a "Groceries" project with one section per store; check off there or in the app.
- **Send meal plan to Todoist:** prep-day and cooking tasks on the right days (e.g. "Prep gnocchi + oats" Sunday,
  "Thaw salmon" the night before).
- **Recipe Inbox:** reels shared to Todoist show up in the app as "waiting to import."

## Later
- **Food + medication journal:** after-meal notes on how I felt and medication interactions, with past
  entries shown on each recipe. Written notes only, no numbers or scores.
- **Nice-to-haves:** pantry list, "what can I make with what I have," send grocery list to Todoist/Reminders.

## Build order
1. ✅ App shell + recipe library + manual entry + paste-to-import (Claude reads pasted text)
2. ✅ Recipe page: notes, favorites, store flags, scaling
3. ✅ Weekly planner (calendar) + combined grocery list by store with synced checkboxes
4. ✅ Overlap suggestions (Home "Suggested")
5. ✅ Settings page
6. ✅ (app side) Reel link import queue: Add page writes `imports/<id>` {url, status: waiting|working|done|failed,
   recipeId, error}. Home shows "N reels waiting". Mac side still to build: yt-dlp download → whisper-cpp
   transcript + ffmpeg frames → Claude Code reads caption/transcript/frames → writes `recipes/<id>` and marks the
   import done. Installed 2026-10-26: yt-dlp, whisper-cpp, model at `importer/models/ggml-base.en.bin`.
   `importer/fetch.sh <url> <dir>` downloads + transcribes + grabs frames (works on Instagram). First reel imported by
   hand in Claude Code. Photos (2026-10-26): `fetch.sh` also saves `start/start-*.jpg` + `final/final-*.jpg`; pick 1–3 clear shots of the
   finished dish, upload them with the Artifact tool (`asset: true`), and add `photos: [{id, asset, from: 'video', added}]`
   to the recipe (gallery only; user doesn't want a cover photo on the hero or cards). The recipe page has a Photos section where I can add my own (`from: 'mine'`).
   Still to do: automatic schedule (launchd + `claude -p`); user hasn't picked how often.
7. Todoist: send grocery list / meal plan
8. Hosting move (GitHub Pages + Firebase) to drop the claude.ai bar: user chose "later"
9. Food/medication journal

Import tips (2026-10-26): when the caption says "recipe in bio" / "comment RECIPE", look up the creator's website for
real amounts and add a Note naming the source. A post showing several recipes becomes several recipes. Never copy
calorie/macro lines from captions.

Difficulty flag (2026-10-26): recipes have `level: 'easy' | 'aspirational' | ''` (aspirational = hard). Set on the recipe
page or editor, filter tabs on Recipes; Claude guesses it on import.

## Open questions (user sending more tomorrow)
- Style references
- App name
- OK with the app living in claude.ai (vs a standalone website)?
- Any foods to avoid or always flag?
- Usual "main" store vs. stores for specialty trips?
- Rough count of saved reels to backfill?
