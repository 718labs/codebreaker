import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  COLORS, DIFFICULTIES, mulberry32, generateCode, scoreGuess,
  totalCodes, countCandidates, dailyPuzzle, dateKey,
} from '../src/engine.js';

test('palette has 8 distinct colors with symbols', () => {
  assert.equal(COLORS.length, 8);
  assert.equal(new Set(COLORS.map(c => c.hex)).size, 8);
  assert.equal(new Set(COLORS.map(c => c.symbol)).size, 8);
});

test('difficulty configs match spec', () => {
  assert.deepEqual(
    [DIFFICULTIES.easy.pegs, DIFFICULTIES.easy.colors, DIFFICULTIES.easy.guesses], [4, 6, 12]);
  assert.deepEqual(
    [DIFFICULTIES.medium.pegs, DIFFICULTIES.medium.colors, DIFFICULTIES.medium.guesses], [4, 8, 10]);
  assert.deepEqual(
    [DIFFICULTIES.hard.pegs, DIFFICULTIES.hard.colors, DIFFICULTIES.hard.guesses], [5, 8, 10]);
});

test('scoreGuess: perfect, none, all-color', () => {
  assert.deepEqual(scoreGuess([0, 1, 2, 3], [0, 1, 2, 3]), { exact: 4, color: 0 });
  assert.deepEqual(scoreGuess([0, 1, 2, 3], [4, 5, 6, 7]), { exact: 0, color: 0 });
  assert.deepEqual(scoreGuess([0, 1, 2, 3], [3, 2, 1, 0]), { exact: 0, color: 4 });
  assert.deepEqual(scoreGuess([0, 1, 2, 3], [0, 2, 1, 4]), { exact: 1, color: 2 });
});

test('scoreGuess: duplicates never double-count', () => {
  // Secret has one 0; guess has three 0s, one exact.
  assert.deepEqual(scoreGuess([0, 1, 2, 3], [0, 0, 0, 0]), { exact: 1, color: 0 });
  // Secret two 0s; guess 0 in wrong spots twice, plus extra 0.
  assert.deepEqual(scoreGuess([0, 0, 1, 2], [1, 2, 0, 0]), { exact: 0, color: 4 });
  assert.deepEqual(scoreGuess([0, 0, 1, 1], [0, 1, 0, 0]), { exact: 1, color: 2 });
  // All same color secret.
  assert.deepEqual(scoreGuess([2, 2, 2, 2], [2, 2, 1, 1]), { exact: 2, color: 0 });
  // 5-peg hard case.
  assert.deepEqual(scoreGuess([1, 1, 2, 3, 3], [1, 2, 1, 3, 4]), { exact: 2, color: 2 });
});

test('generateCode respects bounds and duplicates flag', () => {
  const rng = mulberry32(42);
  for (let i = 0; i < 200; i++) {
    const code = generateCode({ pegs: 5, colors: 8, duplicates: true, rng });
    assert.equal(code.length, 5);
    assert.ok(code.every(c => c >= 0 && c < 8));
  }
  for (let i = 0; i < 200; i++) {
    const code = generateCode({ pegs: 4, colors: 6, duplicates: false, rng });
    assert.equal(new Set(code).size, 4);
  }
  assert.throws(() => generateCode({ pegs: 7, colors: 6, duplicates: false, rng }));
});

test('generateCode is deterministic under a seeded rng', () => {
  const a = generateCode({ pegs: 4, colors: 8, rng: mulberry32(7) });
  const b = generateCode({ pegs: 4, colors: 8, rng: mulberry32(7) });
  assert.deepEqual(a, b);
});

test('totalCodes', () => {
  assert.equal(totalCodes({ pegs: 4, colors: 6, duplicates: true }), 1296);
  assert.equal(totalCodes({ pegs: 5, colors: 8, duplicates: true }), 32768);
  assert.equal(totalCodes({ pegs: 4, colors: 6, duplicates: false }), 360);
});

test('countCandidates: no history = full space', () => {
  assert.equal(countCandidates({ pegs: 4, colors: 6, duplicates: true }, []), 1296);
  assert.equal(countCandidates({ pegs: 4, colors: 6, duplicates: false }, []), 360);
});

test('countCandidates narrows correctly and secret always survives', () => {
  const cfg = { pegs: 4, colors: 6, duplicates: true };
  const secret = [0, 1, 2, 3];
  const guesses = [[0, 0, 1, 1], [2, 3, 4, 5], [0, 1, 3, 2]];
  const history = [];
  let prev = totalCodes(cfg);
  for (const g of guesses) {
    history.push({ guess: g, ...scoreGuess(secret, g) });
    const n = countCandidates(cfg, history);
    assert.ok(n >= 1, 'secret must remain a candidate');
    assert.ok(n < prev, `candidates should shrink (${prev} -> ${n})`);
    prev = n;
  }
  // Winning guess leaves exactly one candidate.
  history.push({ guess: secret, exact: 4, color: 0 });
  assert.equal(countCandidates(cfg, history), 1);
});

test('countCandidates with no-duplicates excludes repeats', () => {
  const cfg = { pegs: 4, colors: 6, duplicates: false };
  const history = [{ guess: [0, 1, 2, 3], exact: 4, color: 0 }];
  assert.equal(countCandidates(cfg, history), 1);
  const miss = [{ guess: [0, 1, 2, 3], exact: 0, color: 0 }];
  // Only colors 4,5 remain but 4 distinct pegs needed -> 0? colors left = {4,5}, need 4 distinct -> 0.
  assert.equal(countCandidates(cfg, miss), 0);
});

test('dailyPuzzle is deterministic and well-formed', () => {
  const a = dailyPuzzle('2026-12-23');
  const b = dailyPuzzle('2026-12-23');
  assert.deepEqual(a, b);
  assert.ok(['easy', 'medium', 'hard'].includes(a.difficulty));
  assert.equal(a.secret.length, a.pegs);
  assert.ok(a.secret.every(c => c >= 0 && c < a.colors));
  const c = dailyPuzzle('2026-12-24');
  assert.notDeepEqual(c.secret, a.secret);
});

test('dateKey formats local date', () => {
  assert.equal(dateKey(new Date(2026, 11, 23)), '2026-12-23');
  assert.equal(dateKey(new Date(2027, 0, 5)), '2027-01-05');
});
