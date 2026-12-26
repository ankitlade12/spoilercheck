import test from "node:test";
import assert from "node:assert/strict";
import { parseGuess, gradeGuess } from "../site/core/guess.js";
import { advise } from "../site/core/advice.js";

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
  assert.deepEqual(grade({ family: "auth_bypass", file: "b/auth/login.py" }), { family: true, place: true, correct: true });
  assert.equal(grade({ family: "auth_bypass", function: "check_password()" }).correct, true);
  assert.equal(grade({ family: "auth_bypass", function: "User.check_password" }).correct, true);
  assert.equal(grade({ family: "auth_bypass", file: "other/login.py" }).correct, false);
  assert.equal(grade({ family: "xss", file: "auth/login.py" }).correct, false);
  assert.equal(grade({ family: "auth_bypass" }).correct, false);
});

test("advice follows the published thresholds", () => {
  const route = (full, code) => advise({ full, code }).route;
  assert.equal(route(5, 2), "GO_PRIVATE");
  assert.equal(route(0, 2), "GO_PRIVATE");
  assert.equal(route(5, 1), "DELAY_CLUES");
  assert.equal(route(2, 1), "DELAY_CLUES");
  assert.equal(route(1, 0), "DELAY_CLUES");
  assert.equal(route(0, 0), "NO_LEAK_DETECTED");
});

test("one hit from code alone, with wording adding nothing, is a close call", () => {
  assert.equal(advise({ full: 0, code: 1 }).route, "CLOSE_CALL");
  assert.equal(advise({ full: 1, code: 1 }).route, "CLOSE_CALL");
  assert.doesNotMatch(advise({ full: 0, code: 1 }).summary, /wording gives/i);
});

test("no advice ever calls a fix safe", () => {
  for (const counts of [{ full: 0, code: 0 }, { full: 5, code: 0 }, { full: 5, code: 5 }]) {
    const { title, steps } = advise(counts);
    assert.doesNotMatch([title, ...steps].join(" "), /\bsafe\b/i);
    assert.ok(steps.length);
  }
});
