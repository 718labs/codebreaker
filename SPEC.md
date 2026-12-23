# Codebreaker — Spec

718labs game. Client-only, zero-build vanilla HTML/CSS/ES modules, GitHub Pages
from `main` root at https://718labs.github.io/codebreaker/. No server
components, no accounts; all state in `localStorage`. Original name and
presentation; no third-party branding.

## Style
Modeled on the Five Dice / Five Letters / Solitaire / Sudoku style guide: deep
slate `#0F172A`, surface `#1E293B`, felt emerald `#10B981`, amber `#F59E0B`,
Space Grotesk display, Inter body, JetBrains Mono numbers. Mobile-first,
responsive, modern clean, a bit gamey. Light theme toggle included.
Shared tokens in `src/styles/tokens.css`. Pegs are glossy radial-gradient
circles, each color paired with a symbol so play doesn't rely on color alone.

## Gameplay
- Secret code of colored pegs (`src/engine.js`): Easy 4 pegs / 6 colors /
  12 guesses, Medium 4 / 8 / 10, Hard 5 / 8 / 10.
- **Duplicates allowed** by default and stated in the UI; a toggle turns
  duplicates off for new games (daily always allows duplicates).
- Feedback per guess: exact-position pegs (emerald) and right-color-wrong-spot
  pegs (amber), duplicate-correct scoring (exact matches removed before
  color matching, counts capped by unmatched secret pegs).
- Tap-to-place from an 8-color palette, tap a placed peg to remove, clear row,
  submit; keyboard 1–8 / Backspace / Enter. Guess history with feedback.
- **Possibility counter** (toggleable, on by default): codes still consistent
  with all feedback, computed client-side by enumerating the space
  (max 8^5 = 32,768).
- **Daily code**: date-seeded (mulberry32), same code for everyone, difficulty
  rotates by weekday; streak + solved dates in localStorage.
- Stats per difficulty (played / win rate / best / average guesses / best
  time), save/resume in-progress game, win/lose reveal, share result,
  Web Audio sounds with mute, rules and stats dialogs.

## Assets & caching
CSS/JS URLs in `index.html` carry `?v=YYYYMMDD-<short-sha>`. **Bump the
version on every CSS/JS change** so returning browsers don't serve stale
assets (lesson from Five Dice, Dec 22, 2026).
Favicons: `favicon.ico`, `favicon-32.png`, `apple-touch-icon.png`,
`icon-192.png` (PNG/ICO, not SVG-only).

## Tests
`npm test` — engine tests: feedback scoring incl. duplicates, code generation,
daily determinism, candidate counting.
`npm run check` — syntax check.

## PWA (installable)
- `manifest.webmanifest`: standalone display, theme/background from game
  tokens, 192/512 `any` icons + 512 `maskable` icon (safe-zone padded).
- `sw.js`: precaches the app shell (index, versioned CSS/JS, manifest,
  icons); cache-first static assets, network-first navigation with cache
  fallback; `skipWaiting`/`clients.claim`; old caches deleted on activate.
- Cache name is tied to the asset version (`?v=20261223-a8e6f41` in
  `index.html`): **bump the asset version and the `sw.js` CACHE name
  together** on every CSS/JS change, or installed PWAs keep stale assets.
- Install affordance:
- Rules/help includes permanent “Install on your phone” instructions
  (Android, iPhone/iPad Safari, desktop Chrome/Edge). `beforeinstallprompt` button where supported; iOS
  Share → Add to Home Screen hint. Dismissible, remembered in
  localStorage; hidden when already running standalone.
