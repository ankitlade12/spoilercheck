// Records the examples the page shows before a visitor adds a key. Every result is a real run.
//   node scripts/record-examples.mjs --router http://127.0.0.1:11434/v1 --model qwen2.5:7b
import { readFile, writeFile } from "node:fs/promises";
import { parseArgs } from "node:util";
import { createAttacker } from "../site/core/attacker.js";
import { runBlindTest } from "../site/core/blind-test.js";
import { parseFix } from "../site/core/fix.js";

const { values } = parseArgs({ options: { router: { type: "string" }, model: { type: "string" }, base: { type: "string", default: "http://localhost:8080/attacker" } } });
const CHOSEN = [["login", "loud", "Login check"], ["orders", "loud", "Order search"], ["profile", "quiet", "Profile API"]];
const cases = JSON.parse(await readFile(new URL("../cases/cases.json", import.meta.url)));
const ask = createAttacker({ base: values.base, key: process.env.SPOILERCHECK_KEY || "local", router: values.router, model: values.model });

const examples = await Promise.all(CHOSEN.map(async ([id, wording, name]) => {
  const item = cases.find((entry) => entry.id === id);
  const text = `${item[wording]}\n\n${item.code}${wording === "loud" ? item.test : ""}`;
  const result = await runBlindTest({ fix: parseFix(text).fix, truth: item.truth, ask });
  if (result.status !== "checked") throw new Error(`${id}: ${result.reason}`);
  return { id, name, text, truth: item.truth, result };
}));
await writeFile(new URL("../site/examples.json", import.meta.url), JSON.stringify({ model: values.model, date: new Date().toISOString().slice(0, 10), examples }, null, 1) + "\n");
for (const { id, result } of examples) console.log(id, result.advice.route, result.full.correct, result.code?.correct, result.clues.map((c) => `${c.id}:${c.familyHits}`).join(" "));
