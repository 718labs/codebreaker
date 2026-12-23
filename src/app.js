import './pwa.js?v=20261223-a8e6f41';
import {
  COLORS, DIFFICULTIES, generateCode, scoreGuess,
  totalCodes, countCandidates, dailyPuzzle, dateKey,
} from './engine.js';

const $ = (id) => document.getElementById(id);
const store = {
  get(key, fallback) {
    try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : fallback; }
    catch { return fallback; }
  },
  set(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch {} },
};

const prefs = store.get('codebreaker-prefs', { theme: 'dark', sound: true, counter: true, duplicates: true });
const stats = store.get('codebreaker-stats', {});
const daily = store.get('codebreaker-daily', { solved: {}, streak: 0, lastSolved: null });

let mode = 'daily';
let game = null; // {difficulty, pegs, colors, maxGuesses, duplicates, secret, history, current, status, startedAt, elapsed, dailyKey}
let timerId = null;

// ---------- sound ----------
let audioCtx = null;
function beep(freq, dur = 0.09, type = 'sine', gain = 0.06) {
  if (!prefs.sound) return;
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    const o = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(gain, audioCtx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + dur);
    o.connect(g).connect(audioCtx.destination);
    o.start(); o.stop(audioCtx.currentTime + dur);
  } catch {}
}
const sndPlace = () => beep(520, 0.07, 'triangle');
const sndRemove = () => beep(300, 0.07, 'triangle');
const sndSubmit = () => beep(440, 0.1, 'sine');
const sndWin = () => [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => beep(f, 0.16, 'triangle', 0.08), i * 110));
const sndLose = () => [392, 330, 262].forEach((f, i) => setTimeout(() => beep(f, 0.18, 'sine', 0.07), i * 140));

// ---------- game setup ----------
function newGame(nextMode) {
  mode = nextMode;
  let cfg, secret, dailyKey = null, duplicates = prefs.duplicates;
  if (mode === 'daily') {
    dailyKey = dateKey();
    const p = dailyPuzzle(dailyKey);
    cfg = DIFFICULTIES[p.difficulty];
    secret = p.secret;
    duplicates = true;
    game = baseGame(p.difficulty, cfg, secret, duplicates, dailyKey);
  } else {
    cfg = DIFFICULTIES[mode];
    secret = generateCode({ ...cfg, duplicates });
    game = baseGame(mode, cfg, secret, duplicates, null);
  }
  saveGame();
  render();
}

function baseGame(difficulty, cfg, secret, duplicates, dailyKey) {
  return {
    difficulty, pegs: cfg.pegs, colors: cfg.colors, maxGuesses: cfg.guesses,
    duplicates, secret, dailyKey,
    history: [], current: Array(cfg.pegs).fill(null),
    status: 'playing', elapsed: 0, startedAt: Date.now(),
  };
}

function saveGame() { store.set('codebreaker-game', { mode, game }); }

function restoreGame() {
  const saved = store.get('codebreaker-game', null);
  if (saved && saved.game && saved.game.status === 'playing') {
    // A stale daily from a previous day starts fresh.
    if (saved.game.dailyKey && saved.game.dailyKey !== dateKey()) return false;
    mode = saved.mode;
    game = saved.game;
    game.startedAt = Date.now();
    return true;
  }
  return false;
}

// ---------- stats ----------
function recordResult(won) {
  const key = game.dailyKey ? 'daily' : game.difficulty;
  const s = stats[key] || { played: 0, won: 0, bestGuesses: null, totalGuesses: 0, bestTime: null };
  s.played++;
  if (won) {
    s.won++;
    s.totalGuesses += game.history.length;
    if (s.bestGuesses === null || game.history.length < s.bestGuesses) s.bestGuesses = game.history.length;
    if (s.bestTime === null || game.elapsed < s.bestTime) s.bestTime = game.elapsed;
  }
  stats[key] = s;
  store.set('codebreaker-stats', stats);

  if (game.dailyKey && won && !daily.solved[game.dailyKey]) {
    const yesterday = dateKey(new Date(Date.now() - 86400000));
    daily.streak = daily.lastSolved === yesterday ? daily.streak + 1 : 1;
    daily.lastSolved = game.dailyKey;
    daily.solved[game.dailyKey] = game.history.length;
    store.set('codebreaker-daily', daily);
  }
}

// ---------- play ----------
function placePeg(colorId) {
  if (!game || game.status !== 'playing') return;
  const slot = game.current.indexOf(null);
  if (slot === -1) return;
  if (!game.duplicates && game.current.includes(colorId)) {
    toast('Duplicates are off for this game');
    return;
  }
  game.current[slot] = colorId;
  sndPlace();
  saveGame();
  render();
}

function removePeg(slot) {
  if (!game || game.status !== 'playing' || game.current[slot] === null) return;
  game.current[slot] = null;
  sndRemove();
  saveGame();
  render();
}

function submitGuess() {
  if (!game || game.status !== 'playing' || game.current.includes(null)) return;
  const guess = [...game.current];
  const { exact, color } = scoreGuess(game.secret, guess);
  game.history.push({ guess, exact, color });
  game.current = Array(game.pegs).fill(null);
  sndSubmit();

  if (exact === game.pegs) {
    game.status = 'won';
    recordResult(true);
    sndWin();
  } else if (game.history.length >= game.maxGuesses) {
    game.status = 'lost';
    recordResult(false);
    sndLose();
  }
  saveGame();
  render();
}

function candidates() {
  return countCandidates(
    { pegs: game.pegs, colors: game.colors, duplicates: game.duplicates },
    game.history,
  );
}

// ---------- rendering ----------
function pegEl(colorId, { hidden = false, pop = false } = {}) {
  const el = document.createElement('span');
  el.className = 'peg';
  if (hidden) {
    el.classList.add('secret-hidden');
    el.textContent = '?';
  } else if (colorId !== null && colorId !== undefined) {
    const c = COLORS[colorId];
    el.classList.add('filled');
    if (pop) el.classList.add('pop');
    el.style.background = `radial-gradient(circle at 35% 30%, ${c.hex}, ${c.dark})`;
    el.textContent = c.symbol;
    el.title = c.name;
    el.setAttribute('aria-label', c.name);
  }
  return el;
}

function feedbackEl(exact, color, pegs) {
  const wrap = document.createElement('div');
  wrap.className = 'feedback' + (pegs > 4 ? ' wide' : '');
  wrap.setAttribute('aria-label', `${exact} exact, ${color} right color wrong spot`);
  for (let i = 0; i < pegs; i++) {
    const fb = document.createElement('span');
    fb.className = 'fb' + (i < exact ? ' exact' : i < exact + color ? ' color' : '');
    wrap.appendChild(fb);
  }
  return wrap;
}

function fmtTime(sec) {
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
}

function render() {
  document.documentElement.dataset.theme = prefs.theme;
  $('sound-btn').textContent = prefs.sound ? '♪' : '∅';
  document.querySelectorAll('.mode-tab').forEach(t =>
    t.classList.toggle('active', t.dataset.mode === mode));
  const badge = $('streak-badge');
  badge.hidden = !(daily.streak > 0);
  badge.textContent = daily.streak > 0 ? `🔥${daily.streak}` : '';

  const label = mode === 'daily'
    ? `Daily code · ${DIFFICULTIES[game.difficulty].label}`
    : `${DIFFICULTIES[game.difficulty].label} · ${game.pegs} pegs · ${game.colors} colors`;
  $('mode-label').textContent = label + (game.duplicates ? ' · duplicates allowed' : ' · no duplicates');

  $('hud-guesses').textContent = `${game.history.length}/${game.maxGuesses}`;
  $('hud-time').textContent = fmtTime(game.elapsed);
  $('hud-possible-wrap').style.display = prefs.counter ? '' : 'none';
  if (prefs.counter) {
    $('hud-possible').textContent = candidates().toLocaleString();
  }

  // Secret row
  const secretPegs = $('secret-pegs');
  secretPegs.innerHTML = '';
  const revealed = game.status !== 'playing';
  game.secret.forEach(c => secretPegs.appendChild(pegEl(c, { hidden: !revealed, pop: revealed })));
  $('secret-note').textContent = revealed
    ? (game.status === 'won' ? 'You cracked it' : 'The code was…')
    : 'Secret code';

  // History (oldest first, newest at bottom near current row)
  const hist = $('history');
  hist.innerHTML = '';
  game.history.forEach((h, i) => {
    const row = document.createElement('div');
    row.className = 'guess-row';
    const num = document.createElement('span');
    num.className = 'row-num';
    num.textContent = i + 1;
    row.appendChild(num);
    const pegs = document.createElement('div');
    pegs.className = 'pegs';
    h.guess.forEach(c => pegs.appendChild(pegEl(c)));
    row.appendChild(pegs);
    row.appendChild(feedbackEl(h.exact, h.color, game.pegs));
    hist.appendChild(row);
  });
  if (game.status === 'playing') {
    const left = game.maxGuesses - game.history.length;
    const note = document.createElement('div');
    note.className = 'remaining';
    note.textContent = `${left} guess${left === 1 ? '' : 'es'} left`;
    hist.appendChild(note);
  }

  // Current row
  const cur = $('current-row');
  cur.innerHTML = '';
  cur.style.display = game.status === 'playing' ? '' : 'none';
  const num = document.createElement('span');
  num.className = 'row-num';
  num.textContent = game.history.length + 1;
  cur.appendChild(num);
  const pegs = document.createElement('div');
  pegs.className = 'pegs';
  const nextSlot = game.current.indexOf(null);
  game.current.forEach((c, i) => {
    const el = pegEl(c);
    el.setAttribute('role', 'button');
    if (i === nextSlot) el.classList.add('next');
    el.addEventListener('click', () => removePeg(i));
    pegs.appendChild(el);
  });
  cur.appendChild(pegs);

  // Palette
  const palette = $('palette');
  palette.innerHTML = '';
  COLORS.forEach((c, i) => {
    const el = pegEl(c.id);
    el.setAttribute('role', 'button');
    el.setAttribute('aria-label', `Place ${c.name}`);
    if (i >= game.colors || game.status !== 'playing') {
      el.style.visibility = i >= game.colors ? 'hidden' : '';
      el.disabled = true;
    }
    el.addEventListener('click', () => placePeg(c.id));
    palette.appendChild(el);
  });

  $('submit-btn').disabled = game.status !== 'playing' || game.current.includes(null);
  $('clear-btn').disabled = game.status !== 'playing';
  $('dup-toggle').checked = prefs.duplicates;
  $('dup-toggle').disabled = mode === 'daily';
  $('counter-toggle').checked = prefs.counter;
  $('hint-line').textContent = mode === 'daily'
    ? 'Daily code: duplicates allowed. Same code for everyone today.'
    : 'Tap a color to place a peg. Tap a placed peg to remove it.';

  // End overlay
  const overlay = $('end-overlay');
  if (game.status !== 'playing') {
    overlay.hidden = false;
    $('end-title').textContent = game.status === 'won' ? 'Cracked it! 🎉' : 'Out of guesses';
    $('end-detail').textContent = game.status === 'won'
      ? `${game.history.length} guess${game.history.length === 1 ? '' : 'es'} · ${fmtTime(game.elapsed)}${game.dailyKey ? ` · streak 🔥${daily.streak}` : ''}`
      : 'The code is revealed at the top. Run it back?';
    $('again-btn').textContent = mode === 'daily' ? 'Play Medium' : 'Play again';
  } else {
    overlay.hidden = true;
  }
}

let toastTimer = null;
function toast(msg) {
  const el = $('toast');
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, 2200);
}

// ---------- share ----------
async function shareResult() {
  const title = game.dailyKey ? `Codebreaker Daily ${game.dailyKey}` : `Codebreaker ${DIFFICULTIES[game.difficulty].label}`;
  const lines = game.history.map(h =>
    '🟢'.repeat(h.exact) + '🟡'.repeat(h.color) + '⚪'.repeat(game.pegs - h.exact - h.color));
  const text = `${title} — ${game.status === 'won' ? `cracked in ${game.history.length}/${game.maxGuesses}` : `not cracked (${game.maxGuesses} guesses)`}\n${lines.join('\n')}\nhttps://718labs.github.io/codebreaker/`;
  try {
    if (navigator.share) { await navigator.share({ text }); return; }
    throw new Error('no share');
  } catch {
    try { await navigator.clipboard.writeText(text); toast('Result copied'); }
    catch { toast('Copy not available'); }
  }
}

// ---------- stats dialog ----------
function renderStats() {
  const rows = ['daily', 'easy', 'medium', 'hard'].map(key => {
    const s = stats[key];
    const name = key === 'daily' ? 'Daily' : DIFFICULTIES[key].label;
    if (!s || !s.played) return `<tr><td>${name}</td><td colspan="5">No games yet</td></tr>`;
    const winPct = Math.round((s.won / s.played) * 100);
    const avg = s.won ? (s.totalGuesses / s.won).toFixed(1) : '—';
    return `<tr><td>${name}</td><td>${s.played}</td><td>${winPct}%</td>` +
      `<td>${s.bestGuesses ?? '—'}</td><td>${avg}</td>` +
      `<td>${s.bestTime !== null ? fmtTime(s.bestTime) : '—'}</td></tr>`;
  }).join('');
  $('stats-body').innerHTML =
    `<p>Daily streak: 🔥 ${daily.streak}</p>` +
    `<table class="stats-table"><thead><tr><th>Mode</th><th>Played</th><th>Won</th>` +
    `<th>Best</th><th>Avg guesses</th><th>Best time</th></tr></thead><tbody>${rows}</tbody></table>`;
}

// ---------- wiring ----------
document.querySelectorAll('.mode-tab').forEach(t =>
  t.addEventListener('click', () => newGame(t.dataset.mode)));
$('new-btn').addEventListener('click', () => newGame(mode));
$('again-btn').addEventListener('click', () => newGame(mode === 'daily' ? 'medium' : mode));
$('clear-btn').addEventListener('click', () => {
  if (game.status !== 'playing') return;
  game.current = Array(game.pegs).fill(null);
  sndRemove(); saveGame(); render();
});
$('submit-btn').addEventListener('click', submitGuess);
$('share-btn').addEventListener('click', shareResult);
$('theme-btn').addEventListener('click', () => {
  prefs.theme = prefs.theme === 'dark' ? 'light' : 'dark';
  store.set('codebreaker-prefs', prefs); render();
});
$('sound-btn').addEventListener('click', () => {
  prefs.sound = !prefs.sound;
  store.set('codebreaker-prefs', prefs); render();
});
$('counter-toggle').addEventListener('change', (e) => {
  prefs.counter = e.target.checked;
  store.set('codebreaker-prefs', prefs); render();
});
$('dup-toggle').addEventListener('change', (e) => {
  prefs.duplicates = e.target.checked;
  store.set('codebreaker-prefs', prefs);
  toast(prefs.duplicates ? 'Duplicates on — applies to new games' : 'Duplicates off — applies to new games');
  render();
});
$('rules-btn').addEventListener('click', () => $('rules-dialog').showModal());
$('stats-btn').addEventListener('click', () => { renderStats(); $('stats-dialog').showModal(); });
document.querySelectorAll('[data-close]').forEach(b =>
  b.addEventListener('click', () => b.closest('dialog').close()));

document.addEventListener('keydown', (e) => {
  if (document.querySelector('dialog[open]')) return;
  if (e.key >= '1' && e.key <= '8') {
    const id = Number(e.key) - 1;
    if (id < game.colors) placePeg(id);
  } else if (e.key === 'Backspace') {
    e.preventDefault();
    const filled = game.current.map((c, i) => c !== null ? i : -1).filter(i => i >= 0);
    if (filled.length) removePeg(filled[filled.length - 1]);
  } else if (e.key === 'Enter') {
    submitGuess();
  }
});

// Timer
timerId = setInterval(() => {
  if (game && game.status === 'playing') {
    game.elapsed = Math.floor((Date.now() - game.startedAt) / 1000) +
      (game.elapsedBase || 0);
    $('hud-time').textContent = fmtTime(game.elapsed);
  }
}, 500);

// Resume keeps elapsed time: fold saved elapsed into base on restore.
if (restoreGame()) {
  game.elapsedBase = game.elapsed || 0;
  game.startedAt = Date.now();
  render();
} else {
  newGame('daily');
}
