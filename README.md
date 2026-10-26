# Recipe Builder

A personal recipe box: Instagram reels → recipes, weekly meal plan, and grocery lists split by store.
Start with [PLAN.md](PLAN.md) for the full plan, data layout and build status.

- **App:** https://claude.ai/artifact/3tPgzVz6NxMZYtALHuBchd (private claude.ai page)
- `app/index.html` — the whole app. Publish this file to the URL above to update it.
- `importer/fetch.sh` — downloads a reel and prepares its caption, transcript and frames for import.
- `assets/` — vegetable line art (already embedded in the app).
- `Style References/` — the slides the look is based on.
- `data/` — a backup copy of the app's saved data (recipes, settings, meal plans, import queue) and the dish
  photos, named by their photo ID. The live data lives in the app; this is a snapshot from the date of the commit.
