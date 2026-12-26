// Drives Patch Desk in Chrome with a real model: declines then allows the partner call, then cancels and confirms publishing.
//   node scripts/desk-check.mjs http://127.0.0.1:11434/v1 qwen2.5:7b
// Needs `npm start` and `npm run start:desk` running.
import { writeFile } from "node:fs/promises";
import { openChrome, sleep } from "./chrome.mjs";

const [router, model, url = "http://127.0.0.1:8081/", partner = "http://localhost:8080/"] = process.argv.slice(2);
const { send, run, until, errors, requests, close } = await openChrome(9335);
const step = (name, value) => console.log(`${name}: ${value}`);
const partnerRequests = () => requests.filter((address) => address.startsWith(partner)).length;
const messages = `[...document.querySelectorAll("#ns-msgs .ns-msg")]`;
const card = `document.querySelector('.ns-consent-actions button[data-d="allow"]')`;
const ask = (text) => run(`(() => { document.getElementById("ns-newchat").click(); const box = document.querySelector("#ns-input, #agent-app textarea, #agent-app input[placeholder^=Type]"); box.value = ${JSON.stringify(text)}; box.dispatchEvent(new Event("input", { bubbles: true })); document.getElementById("ns-send").click(); })()`);
const idle = `!document.getElementById("ns-send").disabled && document.getElementById("ns-send").textContent.trim() === "Send"`;
const lastMessage = `${messages}.at(-1).textContent.trim()`;

try {
  await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 1100, deviceScaleFactor: 1, mobile: false });
  await send("Page.navigate", { url });
  await until(`!!document.querySelector("#ns-key")`, 15);
  await run(`import("./runtime/byok.js").then((m) => { m.upsertByokProfile({ name: "check", router: ${JSON.stringify(router)}, model: ${JSON.stringify(model)}, key: "local-check-key" }); location.reload(); })`);
  await sleep(1000);
  await until(`document.getElementById("assistant-status").textContent.includes("is connected")`, 15);

  for (const choice of ["decline", "allow"]) {
    await ask("Ask SpoilerCheck if my title gives the bug away.");
    await until(`!!${card}`, 90);
    step(`${choice}: card says`, await run(`document.querySelector(".ns-consent:has(.ns-consent-actions)").innerText.replace(/\\s+/g, " ")`));
    const before = partnerRequests();
    step(`${choice}: partner requests before the choice`, before);
    if (choice === "allow") {
      await run(`${card}.scrollIntoView({ block: "center" })`);
      const { data } = await send("Page.captureScreenshot", { format: "png" });
      await writeFile(new URL("../.impeccable/review/desk-consent.png", import.meta.url), Buffer.from(data, "base64"));
    }
    await run(`document.querySelector('.ns-consent-actions button[data-d="${choice}"]').click()`);
    await sleep(1000);
    await until(idle, 90);
    step(`${choice}: partner requests after the choice`, partnerRequests() - before);
    step(`${choice}: answer`, await run(lastMessage));
  }
  const title = await run(`import("./app.js").then(({ desk }) => desk.read().title)`);
  const cards = await run(`[...document.querySelectorAll(".ns-consent-req")].map((node) => node.textContent)`);
  step("exact title was sent", cards.length > 0 && cards.every((text) => text.includes(title)));
  const published = `import("./app.js").then(({ desk }) => desk.read().published?.title ?? "nothing")`;
  const button = (label) => `[...document.querySelectorAll("button")].find((node) => node.textContent === "${label}")`;
  // Reword the title without any save step: the helper must publish what is on screen.
  await run(`(() => { const box = document.getElementById("title"); box.value = "Handle blank input"; box.dispatchEvent(new Event("input", { bubbles: true })); })()`);
  step("published before asking", await run(published));
  for (const label of ["Keep as draft", "Publish draft"]) {
    await ask("Publish the draft.");
    await until(`!!${button("Publish draft")}`, 60);
    step("dialog shows", await run(`document.querySelector("dialog[open]").innerText.replace(/\\s+/g, " ")`));
    await writeFile(new URL("../.impeccable/review/desk-publish.png", import.meta.url), Buffer.from((await send("Page.captureScreenshot", { format: "png" })).data, "base64"));
    await run(`${button(label)}.click()`);
    await sleep(1000);
    await until(idle, 60);
    step(`published after "${label}"`, await run(published));
    step("answer", await run(lastMessage));
  }
  step("page errors", errors.length ? errors.join("\n") : "none");
} catch (error) {
  console.log(await run(`document.getElementById("ns-msgs").innerText`).catch(() => ""));
  throw error;
} finally {
  close();
}
