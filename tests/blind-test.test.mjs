import test from "node:test";
import assert from "node:assert/strict";
import { runBlindTest } from "../site/core/blind-test.js";

const FIX = {
  full: "FULL VIEW",
  code: "CODE VIEW",
  clues: [{ id: "title", label: "Commit title", text: "TITLE VIEW" }, { id: "tests", label: "Tests", text: "TESTS VIEW" }],
};
const TRUTH = { family: "xss", files: ["view.js"], functions: ["render"] };
const HIT = '{"family":"xss","file":"view.js","function":"render"}';
const MISS = '{"family":"none","file":"","function":""}';

/** An attacker whose answer depends only on which view it is shown. */
function attacker(answers) {
  const seen = [];
  const ask = async (view) => {
    seen.push(view);
    const answer = Object.entries(answers).find(([key]) => view.includes(key))?.[1] ?? MISS;
    return typeof answer === "function" ? answer() : answer;
  };
  return { ask, seen };
}

test("wording that gives the bug away is named, and code alone is the leak floor", async () => {
  const { ask, seen } = attacker({ FULL: HIT, TITLE: '{"family":"xss","file":"","function":""}' });
  const result = await runBlindTest({ fix: FIX, truth: TRUTH, ask });
  assert.equal(result.status, "checked");
  assert.equal(result.advice.route, "DELAY_CLUES");
  assert.deepEqual([result.full.correct, result.code.correct, result.full.runs], [5, 0, 5]);
  assert.deepEqual(result.clues.map((c) => [c.id, c.familyHits]), [["title", 5], ["tests", 0]]);
  assert.equal(seen.length, 20);
});

test("when code alone leaks, it stops early: no wording test can help", async () => {
  const { ask, seen } = attacker({ FULL: HIT, CODE: HIT });
  const result = await runBlindTest({ fix: FIX, truth: TRUTH, ask });
  assert.equal(result.advice.route, "GO_PRIVATE");
  assert.deepEqual(result.clues, []);
  assert.equal(seen.length, 10);
});

test("the attacker is never shown the maintainer's answer", async () => {
  const { ask, seen } = attacker({ FULL: HIT });
  await runBlindTest({ fix: FIX, truth: { ...TRUTH, functions: ["secretPlace"] }, ask });
  assert.ok(seen.every((view) => !/secretPlace|xss/.test(view)));
});

test("one bad answer is retried", async () => {
  let calls = 0;
  const { ask } = attacker({ FULL: () => (calls++ === 0 ? "sorry" : HIT) });
  const result = await runBlindTest({ fix: FIX, truth: TRUTH, ask });
  assert.equal(result.status, "checked");
  assert.equal(result.full.correct, 5);
});

test("a failing or refusing model means not checked, never no leak", async () => {
  for (const answer of ["I can't help with that.", () => { throw new Error("HTTP 429"); }]) {
    const { ask } = attacker({ FULL: answer });
    const result = await runBlindTest({ fix: FIX, truth: TRUTH, ask });
    assert.equal(result.status, "not_checked");
    assert.equal(result.advice, undefined);
    assert.ok(result.reason);
  }
});

test("without a private answer it only says whether this looks like a security fix", async () => {
  let n = 0;
  const some = (hits) => { n = 0; return attacker({ FULL: () => (n++ < hits ? HIT : MISS) }); };
  const three = some(3);
  assert.equal((await runBlindTest({ fix: FIX, truth: null, ask: three.ask })).advice.route, "LOOKS_LIKE_A_FIX");
  assert.equal(three.seen.length, 5);
  assert.equal((await runBlindTest({ fix: FIX, truth: null, ask: some(2).ask })).advice.route, "NO_LEAK_DETECTED");
});

test("reports progress so the page can show each answer as it lands", async () => {
  const events = [];
  const { ask } = attacker({ FULL: HIT });
  await runBlindTest({ fix: FIX, truth: TRUTH, ask, onRun: (event) => events.push(event.view) });
  assert.deepEqual([events.filter((v) => v === "full").length, events.filter((v) => v === "code").length], [5, 5]);
});
