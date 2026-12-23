# Codebreaker

Crack the secret color code. A 718labs game — client-only, zero-build vanilla
HTML/CSS/ES modules, no account, plays in your browser.

**Play:** https://718labs.github.io/codebreaker/

- Daily code (same for everyone, streaks) plus Easy / Medium / Hard
- Duplicates allowed by default, toggleable
- Exact / right-color feedback pegs, duplicate-correct scoring
- Possibility counter showing codes still consistent with your feedback
- Stats, save/resume, share result, sounds with mute, light/dark themes

## Develop

Static site — serve the repo root with any static server. GitHub Pages deploys
from `main` root. Bump the `?v=` asset version in `index.html` on every
CSS/JS change (see SPEC.md).

```sh
npm test        # engine tests
npm run check   # syntax check
```
