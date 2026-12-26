// Mounts the assistant. The page's examples keep working when this fails.

import { page } from "./app.js";

const status = document.getElementById("assistant-status");
const GREETING = "I can explain the result on this page, check your wording for giveaway words, or suggest a neutral title.";

try {
  await page.ready;
  const { boot } = await import("./runtime/index.js");
  const base = new URL("./", import.meta.url).href;
  const { engine } = await boot("#agent-app", { originUrl: base, sandboxWorkerUrl: new URL("runtime/sandbox-worker.js", base).href });
  page.connect(engine);
  status.textContent = page.connected ? "The guide is connected." : "The guide and the blind test need your AI provider key. Add it in the settings below.";
  const first = document.querySelector("#ns-msgs .ns-msg.bot");
  if (first && page.connected) first.textContent = GREETING;
} catch (error) {
  status.textContent = "The guide could not load, so new tests can't run. The recorded examples still work. Reload to try again.";
  console.error("Assistant startup failed", error);
}
