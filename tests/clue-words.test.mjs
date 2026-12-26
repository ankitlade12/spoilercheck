import test from "node:test";
import assert from "node:assert/strict";
import { findClueWords } from "../site/core/clue-words.js";

const words = (text) => findClueWords(text).matches.map((m) => m.word);

test("finds the words that name a bug, once each, in reading order", () => {
  assert.deepEqual(words("Fix XSS bypass. The bypass let users run scripts."), ["xss", "bypass"]);
  assert.deepEqual(words("def test_sql_injection_in_search():"), ["sql injection"]);
  assert.deepEqual(words("See CVE-2026-12345"), ["cve-2026-12345"]);
});

test("does not flag ordinary words that only contain a clue word", () => {
  assert.deepEqual(words("Refactor the leaky-bucket docs and unsafely named helper"), []);
  assert.deepEqual(words("Simplify cart total"), []);
});

test("says what an empty result means, without calling the text safe", () => {
  const { note } = findClueWords("Simplify cart total");
  assert.match(note, /word list/);
  assert.doesNotMatch(note, /\bsafe\b/i);
});
