// Drives the real page in Chrome the way a visitor would, with a real model.
//   node scripts/browser-check.mjs http://127.0.0.1:11434/v1 qwen2.5:7b
// Needs `npm start` running. Uses Chrome's DevTools protocol, so there is nothing to install.
import { spawn } from "node:child_process";
import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const [router, model, url = "http://localhost:8080/"] = process.argv.slice(2);
const chrome = spawn(process.env.CHROME ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  ["--headless=new", "--remote-debugging-port=9333", "--no-first-run", `--user-data-dir=${await mkdtemp(join(tmpdir(), "sc-"))}`, "about:blank"], { stdio: "ignore" });
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
try {
  let target;
  for (let i = 0; i < 40 && !target; i += 1) {
    await sleep(250);
    target = await fetch("http://127.0.0.1:9333/json").then((r) => r.json()).then((list) => list.find((t) => t.type === "page")).catch(() => null);
  }
  const socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((done) => { socket.onopen = done; });
  let id = 0;
  const waiting = new Map();
  const errors = [];
  socket.onmessage = ({ data }) => {
    const message = JSON.parse(data);
    if (message.id) waiting.get(message.id)?.(message.result);
    if (message.method === "Runtime.exceptionThrown") errors.push(message.params.exceptionDetails.exception?.description);
  };
  const send = (method, params = {}) => new Promise((done) => { waiting.set(++id, done); socket.send(JSON.stringify({ id, method, params })); });
  const run = async (expression) => {
    const { result, exceptionDetails } = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? "page error");
    return result.value;
  };
  const until = async (expression, seconds) => {
    for (let i = 0; i < seconds * 4; i += 1) { if (await run(expression).catch(() => false)) return; await sleep(250); }
    throw new Error(`Timed out: ${expression}`);
  };
  const title = "document.getElementById('result-title').textContent";
  const step = (name, value) => console.log(`${name}: ${value}`);

  await send("Runtime.enable");
  await send("Page.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 1100, deviceScaleFactor: 1, mobile: false });
  await send("Page.navigate", { url });
  await until(`document.querySelector("#example-buttons button") && !!document.querySelector("#ns-key")`, 15);
  for (const name of ["orders", "profile", "login"]) {
    await run(`document.querySelector('[data-example=${name}]').click()`);
    step(`example ${name}`, await run(title));
  }
  await run(`document.getElementById("run").click()`);
  step("without a key", await run(`document.getElementById("fix-error").textContent`));

  // The visitor rewords the example, then connects a provider. The page reloads and keeps the draft.
  await run(`(() => { const box = document.getElementById("fix-text"); box.value = box.value.replace("Fix login bypass with empty password", "Handle blank input"); box.dispatchEvent(new Event("input", { bubbles: true })); })()`);
  await run(`import("./runtime/byok.js").then((m) => { m.upsertByokProfile({ name: "check", router: ${JSON.stringify(router)}, model: ${JSON.stringify(model)}, key: "local-check-key" }); location.reload(); })`);
  await sleep(1000);
  await until(`document.getElementById("assistant-status").textContent.includes("is connected")`, 15);
  step("draft kept after reload", await run(`document.getElementById("fix-text").value.startsWith("Handle blank input")`));
  step("privacy line", await run(`document.getElementById("privacy").textContent`));
  const started = Date.now();
  await run(`document.getElementById("run").click()`);
  step("while running", await run(title));
  await until(`!document.getElementById("run").disabled`, 100);
  step("result", `${await run(title)} in ${Math.round((Date.now() - started) / 1000)}s`);
  step("board", await run(`[...document.querySelectorAll(".board tr")].map((r) => r.cells[0].firstChild.textContent + " " + r.querySelector(".count").textContent).join("; ")`));
  step("answer hidden from assistant", !(await run(`import("./app.js").then(({ page }) => JSON.stringify(Object.keys(page.describe())))`)).includes("truth"));
  step("sideways scroll", await run(`document.documentElement.scrollWidth > innerWidth`));
  const shot = await send("Page.captureScreenshot", { format: "png" });
  await writeFile(new URL("../.impeccable/review/after-run.png", import.meta.url), Buffer.from(shot.data, "base64"));
  step("page errors", errors.length ? errors.join("\n") : "none");
  socket.close();
} finally {
  chrome.kill();
}
