# Browser test

Runs the app in headless Chrome against `mock.js`, a stand-in for claude.ai's db, user, assets and sample.
It covers sign-up, the move of the owner's old data, diet flags and swaps, friends, sharing, restaurants and the phone layout.

    cd tests && npm install puppeteer-core@23.11.1
    node run.mjs ../app/index.html ../app/restaurants.json

Screenshots land in `tests/shots/`.
