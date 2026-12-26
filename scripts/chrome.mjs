// Opens a throwaway Chrome and returns small helpers to drive it over the DevTools protocol.
import { spawn } from "node:child_process";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

export const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

export async function openChrome(port) {
  const chrome = spawn(process.env.CHROME ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    ["--headless=new", `--remote-debugging-port=${port}`, "--no-first-run", `--user-data-dir=${await mkdtemp(join(tmpdir(), "sc-"))}`, "about:blank"], { stdio: "ignore" });
  try {
    let target;
    for (let i = 0; i < 40 && !target; i += 1) {
      await sleep(250);
      target = await fetch(`http://127.0.0.1:${port}/json`).then((r) => r.json()).then((list) => list.find((t) => t.type === "page")).catch(() => null);
    }
    if (!target) throw new Error("Chrome did not start.");
    const socket = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((done) => { socket.onopen = done; });
    let id = 0;
    const waiting = new Map();
    const errors = [];
    const requests = [];
    socket.onmessage = ({ data }) => {
      const message = JSON.parse(data);
      if (message.id) waiting.get(message.id)?.(message.result);
      if (message.method === "Runtime.exceptionThrown") errors.push(message.params.exceptionDetails.exception?.description);
      if (message.method === "Network.requestWillBeSent") requests.push(message.params.request.url);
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
    for (const domain of ["Runtime", "Page", "Network"]) await send(`${domain}.enable`);
    return { send, run, until, errors, requests, close: () => { socket.close(); chrome.kill(); } };
  } catch (error) {
    chrome.kill();
    throw error;
  }
}
