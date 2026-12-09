# Running Recipe Builder outside claude.ai

`server.mjs` serves the same `app/index.html` that runs on claude.ai and stands in for what claude.ai gives the page:
saved data, sign-in, photo storage and Claude. The app's code is the same in both places.

## Start it

```bash
cd server
npm install        # first time only
npm start          # then open http://localhost:8787 in Chrome
```

Your recipes, meal plan and settings start from `seed.json` (a copy of the live claude.ai data from 2026-12-09).
Changes are saved in `state/db.json`. Delete the `state/` folder to start fresh from the seed.

## Where the AI answers come from

The small label in the top right corner shows which mode is on.

| Mode | How to start | What it uses |
| --- | --- | --- |
| **Claude account** (default) | `npm start` | The `claude` command-line tool, signed in to your Claude account on this Mac. Nothing to set up. |
| **Claude API** (how a published site would work) | `ANTHROPIC_API_KEY=sk-ant-... npm start` | The Claude API with that key (model `claude-opus-5-5`; change it with `RB_MODEL`). |

Both modes power every Claude feature: reading a pasted recipe, "Ask Claude for swaps", "Rewrite method",
"Plan my prep" and reel imports.

## Reel imports run on their own

Paste an Instagram link under **Add a recipe** and the server imports it. It downloads the reel with
`importer/fetch.sh` (needs `yt-dlp`, `ffmpeg` and `whisper-cli`), reads the caption and the spoken audio, asks Claude
for the recipe, and picks frames of the finished dish for the photo gallery. A reel usually takes 1 to 2 minutes.
On claude.ai this step was done by hand in Claude Code.

## Other options

- **Try it as someone new** (for example, to show sign-up or friends): open `http://localhost:8787/?as=guest`. Any
  name works (`?as=mia`). Go back to your own account with `?as=owner`.
- **Open it on a phone:** `npm run share` lets phones on the same Wi-Fi open the address it prints. Anyone on that
  network could open it too, so use plain `npm start` on shared Wi-Fi.
- `PORT=9000 npm start` uses another port.

## Put it online with Dokploy

1. Turn the Duke VM on (vcm.duke.edu), then open the Dokploy dashboard at http://67.159.76.228:3000.
2. Run `./deploy-zip.sh` in the project folder. It makes `deploy/recipe-builder.zip`.
3. In Dokploy, create a new Application (for example `recipe-builder`). Under **General**, choose **Drop**, upload
   the zip, and set **Build Type** to **Dockerfile**.
4. Under **Environment**, add:
   - `ANTHROPIC_API_KEY=sk-ant-...` (an API key from console.anthropic.com; the server has no Claude login)
   - `SITE_PASSWORD=...` (visitors type this once; without it anyone with the link could edit your recipes and use
     your API credits)
5. Under **Advanced → Mounts**, add a volume mounted at `/app/server/state`, so saved data and photos survive
   redeploys.
6. **Deploy**, then under **Domains** add a domain on port **8787** with HTTPS (Let's Encrypt), like the earlier
   sslip.io links.

The online copy starts from `seed.json`, like the local one. Reel imports work there without spoken audio (no
whisper on the server), and Instagram sometimes blocks downloads from servers.

## How it works

- `runtime.js` gives the page the same `window.claude.use('db' | 'user' | 'assets' | 'sample')` it gets on claude.ai.
  The db is a small Firestore-style store kept in sync by server-sent events, so a change in one tab (or the importer)
  shows up everywhere at once.
- `server.mjs` stores data in one JSON file, keeps each person's private data (`data/users/<id>/…`) to that person,
  and saves uploaded photos in `state/blobs/`. Older photos are read from `../data/photos/`.
- `ai.mjs` sends prompts to the Claude API or the `claude` command-line tool.
- `importer.mjs` handles queued reel links.

A real published version would swap the stand-ins for hosted ones: real accounts, a hosted database and photo
storage, and the API key kept on the server (never in the page).
