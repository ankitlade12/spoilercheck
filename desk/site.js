// Mounts the release helper. The page works without it.

import { desk } from "./app.js";

/** Show the draft exactly as it will be published. Nothing the model wrote appears here. */
function confirmPublish() {
  const { title, message } = desk.read();
  const make = (tag, props) => Object.assign(document.createElement(tag), props);
  const dialog = make("dialog", { className: "confirm" });
  // Focus starts on the heading, so a stray Enter confirms nothing.
  const heading = make("h2", { id: "confirm-title", textContent: "Publish this draft?", tabIndex: -1, autofocus: true });
  dialog.setAttribute("aria-labelledby", heading.id);
  const publish = make("button", { textContent: "Publish draft", onclick: () => dialog.close("publish") });
  const keep = make("button", { className: "quiet", textContent: "Keep as draft", onclick: () => dialog.close("keep") });
  const actions = make("div", { className: "actions" });
  actions.append(publish, keep);
  dialog.append(heading, make("p", { className: "draft-title", textContent: title }), make("p", { textContent: message }), actions);
  document.body.append(dialog);
  dialog.showModal();
  return new Promise((done) => dialog.addEventListener("close", () => {
    dialog.remove();
    document.getElementById("ns-input")?.focus();
    done(dialog.returnValue === "publish");
  }));
}

const status = document.getElementById("assistant-status");
try {
  const { boot } = await import("./runtime/index.js");
  const base = new URL("./", import.meta.url).href;
  const { engine } = await boot("#agent-app", { originUrl: base, sandboxWorkerUrl: new URL("runtime/sandbox-worker.js", base).href });
  const review = engine.onActionConfirm;
  engine.onActionConfirm = (items) => {
    const own = items.length === 1 && items[0].action === "publish_draft" && items[0].origin === location.origin;
    if (!own) return review(items);
    if (desk.refusal()) throw new Error(desk.refusal());
    return confirmPublish();
  };
  const connected = engine.byokKey && engine.byokKey !== "demo";
  status.textContent = connected ? "The helper is connected." : "The helper needs your AI provider key. Add it in the settings below.";
  const first = document.querySelector("#ns-msgs .ns-msg.bot");
  if (first && connected) first.textContent = "I can ask SpoilerCheck whether your wording gives the bug away, then publish the draft when you confirm.";
} catch (error) {
  status.textContent = "The helper could not load. You can still edit the draft.";
  console.error("Assistant startup failed", error);
}
