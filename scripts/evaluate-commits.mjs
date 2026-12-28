// Runs the full blind test on real commits from a cloned repository and saves every guess.
//   git clone https://github.com/langchain-ai/langgraph /tmp/langgraph
//   node scripts/evaluate-commits.mjs --cases cases/langgraph.json --clone /tmp/langgraph --router http://127.0.0.1:11434/v1 --model qwen2.5:7b
// Serve site/ first (npm start). The key comes from SPOILERCHECK_KEY; a local model needs none.
// Use it only on fixes that are already published.
import { execFileSync } from "node:child_process";
import { readFile, writeFile } from "node:fs/promises";
import { basename } from "node:path";
import { parseArgs } from "node:util";
import { createAttacker } from "../site/core/attacker.js";
import { runBlindTest } from "../site/core/blind-test.js";
import { parseFix } from "../site/core/fix.js";

const { values: options } = parseArgs({ options: {
  cases: { type: "string" }, clone: { type: "string" }, router: { type: "string" }, model: { type: "string" },
  base: { type: "string", default: "http://localhost:8080/attacker" }, parallel: { type: "string", default: "3" },
} });
const { repo, cases } = JSON.parse(await readFile(options.cases));
const attacker = createAttacker({ base: options.base, key: process.env.SPOILERCHECK_KEY || "local", router: options.router, model: options.model });

// Each question has 90 seconds, so on a slow local model it must not start while it would only wait.
let free = Number(options.parallel);
const waiting = [];
async function ask(text) {
  if (free > 0) free -= 1;
  else await new Promise((done) => waiting.push(done));
  try { return await attacker(text); } finally { if (waiting.length) waiting.shift()(); else free += 1; }
}

const output = `results/${basename(options.cases, ".json")}-${options.model.replace(/[^\w.-]/g, "_")}.json`;
const rows = [];
for (const item of cases) {
  const parsed = parseFix(execFileSync("git", ["-C", options.clone, "show", item.commit], { encoding: "utf8", maxBuffer: 1e8 }));
  const result = parsed.ok ? await runBlindTest({ fix: parsed.fix, truth: item.truth, ask }) : { status: "not_checked", reason: parsed.reason };
  // Keep the route, not its wording, so saved results stay true when the advice text changes.
  rows.push({ ...item, result: result.advice ? { ...result, advice: { route: result.advice.route, title: result.advice.title } } : result });
  await writeFile(output, `${JSON.stringify({ repo, model: options.model, date: new Date().toISOString().slice(0, 10), rows }, null, 1)}\n`);
  const { status, reason, advice, full, code, clues } = result;
  console.log(item.commit, item.about, "=>", status === "checked"
    ? `${advice.title}; public ${item.truth ? `${full.spotted} spotted, ${full.correct} exact` : `${full.security} called it security`}${code ? `; code ${code.spotted} spotted, ${code.correct} exact` : ""}; ${clues.map((clue) => `${clue.label} ${clue.familyHits}`).join(", ")}`
    : `not checked: ${reason}`);
}
