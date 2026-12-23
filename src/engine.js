// Codebreaker engine — pure logic, no DOM. Client-only.

export const COLORS = [
  { id: 0, name: 'Emerald', hex: '#10B981', dark: '#047857', symbol: '●' },
  { id: 1, name: 'Amber',   hex: '#F59E0B', dark: '#B45309', symbol: '▲' },
  { id: 2, name: 'Crimson', hex: '#EF4444', dark: '#B91C1C', symbol: '■' },
  { id: 3, name: 'Sky',     hex: '#38BDF8', dark: '#0369A1', symbol: '◆' },
  { id: 4, name: 'Violet',  hex: '#A78BFA', dark: '#6D28D9', symbol: '★' },
  { id: 5, name: 'Ivory',   hex: '#F8FAFC', dark: '#94A3B8', symbol: '✚' },
  { id: 6, name: 'Pink',    hex: '#F472B6', dark: '#BE185D', symbol: '♥' },
  { id: 7, name: 'Teal',    hex: '#2DD4BF', dark: '#0F766E', symbol: '⬟' },
];

export const DIFFICULTIES = {
  easy:   { label: 'Easy',   pegs: 4, colors: 6, guesses: 12 },
  medium: { label: 'Medium', pegs: 4, colors: 8, guesses: 10 },
  hard:   { label: 'Hard',   pegs: 5, colors: 8, guesses: 10 },
};

// Daily rotates difficulty by weekday (Sun..Sat).
export const DAILY_ROTATION = ['medium', 'easy', 'medium', 'hard', 'medium', 'easy', 'hard'];

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashString(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function dateKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Generate a secret code: array of color ids.
 * opts: { pegs, colors, duplicates=true, rng=Math.random }
 */
export function generateCode({ pegs, colors, duplicates = true, rng = Math.random }) {
  if (!duplicates && pegs > colors) throw new Error('pegs exceed colors without duplicates');
  if (duplicates) {
    return Array.from({ length: pegs }, () => Math.floor(rng() * colors));
  }
  const pool = Array.from({ length: colors }, (_, i) => i);
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, pegs);
}

/**
 * Score a guess against the secret.
 * Returns { exact, color } — exact = right color, right spot;
 * color = right color, wrong spot. Duplicates handled by counting
 * only unmatched secret pegs after exact matches are removed.
 */
export function scoreGuess(secret, guess) {
  let exact = 0;
  const secretLeft = new Map();
  const guessLeft = new Map();
  for (let i = 0; i < secret.length; i++) {
    if (guess[i] === secret[i]) {
      exact++;
    } else {
      secretLeft.set(secret[i], (secretLeft.get(secret[i]) || 0) + 1);
      guessLeft.set(guess[i], (guessLeft.get(guess[i]) || 0) + 1);
    }
  }
  let color = 0;
  for (const [c, n] of guessLeft) {
    color += Math.min(n, secretLeft.get(c) || 0);
  }
  return { exact, color };
}

export function totalCodes({ pegs, colors, duplicates = true }) {
  if (duplicates) return colors ** pegs;
  let total = 1;
  for (let i = 0; i < pegs; i++) total *= colors - i;
  return total;
}

/**
 * Count codes still consistent with all feedback so far.
 * history: [{ guess, exact, color }]
 * Enumerates the full space (max 8^5 = 32768 — trivial client-side).
 */
export function countCandidates({ pegs, colors, duplicates = true }, history) {
  let count = 0;
  const code = new Array(pegs);
  const used = new Array(colors).fill(false);

  function consistent() {
    for (const h of history) {
      const s = scoreGuess(code, h.guess);
      if (s.exact !== h.exact || s.color !== h.color) return false;
    }
    return true;
  }

  function walk(pos) {
    if (pos === pegs) {
      if (consistent()) count++;
      return;
    }
    for (let c = 0; c < colors; c++) {
      if (!duplicates && used[c]) continue;
      code[pos] = c;
      used[c] = true;
      walk(pos + 1);
      used[c] = false;
    }
  }
  walk(0);
  return count;
}

/** Daily puzzle for a date key: deterministic for everyone. */
export function dailyPuzzle(key) {
  const [y, m, d] = key.split('-').map(Number);
  const weekday = new Date(y, m - 1, d).getDay();
  const difficulty = DAILY_ROTATION[weekday];
  const cfg = DIFFICULTIES[difficulty];
  const rng = mulberry32(hashString(`codebreaker-daily-${key}`));
  const secret = generateCode({ ...cfg, duplicates: true, rng });
  return { difficulty, secret, ...cfg, duplicates: true };
}
