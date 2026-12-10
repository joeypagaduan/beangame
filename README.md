# Bean Game Tracker

*Where family gets cutthroat...* Coded by whathappened?

A phone-first web app for tracking who owes whom during a game of Bohnanza (3 to 7 players).
It's plain static files with no framework and no build step. Everything is stored in the browser's
localStorage under the key `beanGameTracker`. It installs to the home screen and works offline.

## Files

| File | What it is |
|---|---|
| `index.html` | The whole app: inline CSS, the owes math (`<script id="core">`), and the UI |
| `manifest.webmanifest` | Install metadata (relative paths, so it works under `/beangame/`) |
| `sw.js` | Service worker that caches the app so it runs offline |
| `icons/` | Home-screen icons (crowned bean); `icon-art.svg` is the source drawing |
| `images/title.jpg` | Title-screen artwork |
| `tests/owes-test.js` | Tests for the owes math (loads the core script straight out of `index.html`) |
| `tools/make-icons.js` | Renders `icons/icon-art.svg` into the PNG icons (needs `playwright-core`, see the file) |

## Run it locally

```sh
cd beangame
python3 -m http.server 8000
```

Open http://localhost:8000 on your computer. To try it on your phone, connect the phone to the same
Wi-Fi and open `http://<your-computer's-LAN-IP>:8000`. The service worker and installing only work over
`https://` or on `localhost`, so test those after publishing.

Run the math tests (Node 18+):

```sh
node tests/owes-test.js
node tests/qr-test.js   # QR generator; with `npm i jsqr` it also decodes each code
```

## Publish to GitHub Pages with `gh`

The repo name `beangame` gives the URL `https://<your-user>.github.io/beangame/`.

```sh
cd beangame
git init
git add .
git commit -m "Bean Game Tracker v1"
gh repo create beangame --public --source=. --push
gh api -X POST repos/{owner}/beangame/pages -f "source[branch]=main" -f "source[path]=/"
```

If your default branch is `master`, use that name in the last line. After a minute, check
`gh api repos/{owner}/beangame/pages --jq .html_url`, open that address on your phone, and use
**Add to Home Screen** (iOS Safari: Share menu; Android Chrome: menu or the install prompt).

### Publishing an update

1. Bump `APP_VERSION` and add a `CHANGELOG` entry near the top of the settings code in `index.html`
   (it shows in Settings → About).
2. Change the `VERSION` string at the top of `sw.js` to match (for example `beangame-v1.2`).
3. Commit and push.
Phones get the new version the next time the app opens with a connection, and show it on the launch after that.

## Your data

- Everything stays on the device, in that browser. Use **Settings → Export JSON** to back up, and
  **Import JSON** to restore or move to another phone. The app reminds you after every 5 saved games.
- The log is append-only. Undo, delete and edit never erase an entry, and the owes board is always
  rebuilt from the active entries.
