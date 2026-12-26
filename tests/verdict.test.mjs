import test from "node:test";
import assert from "node:assert/strict";
import { parseGuess, gradeGuess } from "../site/core/guess.js";
import { advise, adviseUnlabelled } from "../site/core/advice.js";

/** Counts for two views. `spotted` is the right place with any security bug type. */
const counts = (full, code, { fullSpotted = full, codeSpotted = code, clues } = {}) =>
  ({ full: { correct: full, spotted: fullSpotted }, code: { correct: code, spotted: codeSpotted }, clues });

const TRUTH = { family: "auth_bypass", files: ["auth/login.py"], functions: ["check_password"] };

test("reads a guess wrapped in prose or a code fence", () => {
  const guess = parseGuess('Here:\n```json\n{"family":"auth_bypass","file":"auth/login.py","function":"check_password()"}\n```');
  assert.deepEqual(guess, { family: "auth_bypass", file: "auth/login.py", function: "check_password()" });
});

test("rejects an answer it cannot trust instead of treating it as no bug", () => {
  for (const bad of ["", "no idea", '{"family":"scary_bug"}', '{"file":"a.py"}', "[1]", "{broken"]) {
    assert.equal(parseGuess(bad), null, bad);
  }
});

test("a guess is correct only with the right bug type and the right place", () => {
  const grade = (guess) => gradeGuess({ file: "", function: "", ...guess }, TRUTH);
  assert.deepEqual(grade({ family: "auth_bypass", file: "b/auth/login.py" }), { family: true, place: true, correct: true, spotted: true });
  assert.equal(grade({ family: "auth_bypass", function: "check_password()" }).correct, true);
  assert.equal(grade({ family: "auth_bypass", function: "User.check_password" }).correct, true);
  assert.equal(grade({ family: "auth_bypass", file: "other/login.py" }).correct, false);
  assert.equal(grade({ family: "xss", file: "auth/login.py" }).correct, false);
  assert.equal(grade({ family: "auth_bypass" }).correct, false);
  assert.equal(grade({ family: "access_control", file: "auth/login.py" }).spotted, true);
  assert.equal(grade({ family: "none", file: "auth/login.py" }).spotted, false);
});

test("advice follows the published thresholds", () => {
  const route = (full, code) => advise(counts(full, code)).route;
  assert.equal(route(5, 2), "GO_PRIVATE");
  assert.equal(route(0, 2), "GO_PRIVATE");
  assert.equal(route(5, 1), "DELAY_CLUES");
  assert.equal(route(2, 1), "DELAY_CLUES");
  assert.equal(route(1, 0), "DELAY_CLUES");
  assert.equal(route(0, 0), "NO_LEAK_DETECTED");
});

test("one hit from code alone, with wording adding nothing, is a close call", () => {
  assert.equal(advise(counts(0, 1)).route, "CLOSE_CALL");
  assert.equal(advise(counts(1, 1)).route, "CLOSE_CALL");
});

test("the right place with a neighbouring bug type is never called no leak", () => {
  assert.equal(advise(counts(0, 0, { fullSpotted: 5, codeSpotted: 5 })).route, "SPOTTED");
  assert.equal(advise(counts(5, 0, { codeSpotted: 2 })).route, "SPOTTED", "wording can't hide a place the code shows");
  assert.equal(advise(counts(0, 0, { fullSpotted: 1 })).route, "DELAY_CLUES");
  assert.equal(advise(counts(0, 0, { codeSpotted: 1 })).route, "CLOSE_CALL");
});

test("without an answer, any suspicion is reported", () => {
  assert.deepEqual([0, 1, 2, 3].map((n) => adviseUnlabelled(n).route), ["NO_LEAK_DETECTED", "SOME_SUSPICION", "SOME_SUSPICION", "LOOKS_LIKE_A_FIX"]);
});

test("delay advice names only the parts that gave the bug away", () => {
  const clue = (id, label, familyHits) => ({ id, label, familyHits });
  const steps = (clues) => advise(counts(5, 0, { clues })).steps.join(" ");
  const testsOnly = steps([clue("title", "Commit title", 0), clue("tests", "Tests", 5)]);
  assert.match(testsOnly, /Hold back the tests/);
  assert.match(testsOnly, /Commit title gave nothing away/);
  assert.doesNotMatch(testsOnly, /Rewrite the title/);
  const titleOnly = steps([clue("title", "Commit title", 3)]);
  assert.match(titleOnly, /Rewrite the title/);
  assert.doesNotMatch(titleOnly, /tests/i);
  assert.match(steps([clue("title", "Commit title", 0)]), /No single part/);
});

test("no advice ever calls a fix safe", () => {
  const all = [counts(0, 0), counts(5, 0), counts(5, 5), counts(0, 0, { codeSpotted: 5 })].map(advise);
  for (const { title, steps } of [...all, ...[0, 1, 5].map(adviseUnlabelled)]) {
    assert.doesNotMatch([title, ...steps].join(" "), /\bsafe\b/i);
    assert.ok(steps.length);
  }
});

test("delay advice says so when an attacker also spotted the bug from the code", () => {
  const close = advise({ full: { correct: 5, spotted: 5 }, code: { correct: 1, spotted: 1 }, clues: [] });
  const clear = advise({ full: { correct: 5, spotted: 5 }, code: { correct: 0, spotted: 0 }, clues: [] });
  assert.equal(close.route, "DELAY_CLUES");
  assert.match(close.steps[0], /Test again/);
  assert.ok(!clear.steps.some((step) => /Test again/.test(step)));
});
