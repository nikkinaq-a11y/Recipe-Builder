# Recipe Builder

**Demo video:** [watch on YouTube](https://youtu.be/PnUZXshINJ0) (6 min, website walkthrough), or the file in this repo: [Recipe Builder Demo.mp4](Recipe%20Builder%20Demo.mp4)

Turn saved food reels into recipes, a weekly meal plan, and a grocery list split by store. No calorie counting.

Final project for *Fundamentals of Web-Based Multimedia Communications: The Internet of Care* (Duke, Fall 2026).

## The idea

I save dozens of recipe reels and rarely cook any of them. The recipe is scattered across a video, a caption and a
"recipe in bio" link, and the feed is built to keep me scrolling, not cooking. Recipe Builder takes the attention a
reel asks for and turns it toward a meal: share a reel, and it becomes a clean recipe you can plan, shop for and cook.

**Care, as a design choice.** The final project asks where attention should go. Here it goes to cooking for yourself
and the people around you, and away from the things food apps usually measure:

- **No numbers about bodies.** No calories, macros or tracking anywhere. Nutrition lines are dropped from imported
  captions, and the AI prompts forbid them.
- **Care for other people's bodies.** Every recipe lists the nine major allergens, flags clashes with your own diet,
  and suggests swaps scaled to the amount.
- **Less waste.** Meal pairs and "Plan my prep" favor recipes that share fresh ingredients, so produce gets used up.
- **Sharing.** Friends can browse each other's recipes, copy them, and send one another dishes.
- **Warmth.** Cozy palettes, hand-drawn vegetable line art, and friendly wording.

**Audience.** People who cook for themselves (students and young professionals especially) who save food videos but
rarely cook them, and who want planning to feel calm and cozy.

## What you can do

- **Save:** paste an Instagram reel or any recipe text. The reel's caption, spoken audio and video frames become a
  recipe, with estimated amounts highlighted and frames of the finished dish in a photo gallery.
- **Plan:** a 7-day meal grid, meals that share ingredients, packed-lunch and active-day notes, and "Plan my prep",
  which builds prep sessions for the week.
- **Shop:** one grocery list across recipes, converted and combined, split by store and aisle, skipping pantry staples.
- **Adjust:** scale servings, rewrite the method after editing ingredients, add your own notes and photos.
- **Eat out:** restaurant ideas nearby (Durham, Chapel Hill and Raleigh) based on the cuisines you cook most.
- **Phones:** a separate phone layout with bottom navigation.

## Run it

The app is one page, `app/index.html`. It runs in two places:

1. **On claude.ai** as a private artifact, where claude.ai provides sign-in, saved data and the AI.
2. **Locally in Chrome** with the small server in `server/`, which provides the same things: your Claude account or an
   API key for the AI, a local database and photo storage. This is what a published version would look like.

```bash
cd server && npm install && npm start      # open http://localhost:8787
ANTHROPIC_API_KEY=sk-ant-... npm start     # same, using the Claude API instead of your Claude account
```

See [server/README.md](server/README.md) for the details.

## Assignment checklist

| Requirement | Where it shows up |
| --- | --- |
| HTML, CSS and thoughtful interaction | One hand-written page (Preact + htm, no build step), custom CSS palettes, two-tone titles, CSS-mask line art |
| Care: a deliberate choice about attention | No tracking or numbers; allergens and swaps; less food waste; sharing with friends (see above) |
| Interactive design beyond a basic site | Several paths through it (save, plan, shop, friends, restaurants), not one fixed route; changes sync live between open tabs |
| Graduate: multimedia | Reel video, audio transcription (whisper), video frames, photo uploads, AI reading of text and images |
| Graduate: responsive beyond desktop | Phone layout with bottom navigation and safe-area insets |
| Graduate: unconventional input or outside media | Instagram reels as input; Claude for reading recipes and planning; OpenStreetMap restaurant data |

## Files

- `app/index.html`: the whole app. `app/restaurants.json`: restaurant data from OpenStreetMap.
- `server/`: runs the app locally in Chrome (data, sign-in, photos, AI, automatic reel imports).
- `importer/fetch.sh`: downloads a reel's caption, audio transcript and frames. `importer/restaurants.py`: refreshes
  the restaurant data.
- `tests/`: drives the app in headless Chrome against a mock runtime.
- `assets/`: vegetable line art. `Style References/`: the slides the look is based on.
- `data/`: a backup of saved recipes and dish photos.
- `HANDOFF.md` and `PLAN.md`: build notes and history.
