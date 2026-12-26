// The SpoilerCheck page: holds the pasted fix and its result, and draws them.

import { RUNS } from "./core/advice.js";
import { createAttacker } from "./core/attacker.js";
import { runBlindTest } from "./core/blind-test.js";
import { parseFix } from "./core/fix.js";
import { FAMILIES } from "./core/guess.js";

const DRAFT_KEY = "spoilercheck-draft";
const $ = (id) => document.getElementById(id);

/** Make an element. Pasted text and model output only ever go in as text, never as HTML. */
function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

class Page {
  engine = null;
  shown = null; // {source, name, model, date, wording, result}
  before = null; // the visitor's previous own result, for comparison
  running = false;

  async start() {
    for (const [id, label] of Object.entries(FAMILIES)) {
      if (id !== "none") $("family").append(el("option", { value: id, textContent: label }));
    }
    $("fix-form").addEventListener("submit", (event) => { event.preventDefault(); this.run(); });
    $("fix-form").addEventListener("input", () => this.saveDraft());
    $("clear").addEventListener("click", () => this.clear());
    this.showPrivacy();

    const recorded = await (await fetch(new URL("examples.json", import.meta.url))).json();
    for (const example of recorded.examples) {
      const button = el("button", { type: "button", className: "plain", textContent: example.name });
      button.dataset.example = example.id;
      button.addEventListener("click", () => {
        sessionStorage.removeItem(DRAFT_KEY);
        this.showExample(example, recorded);
      });
      $("example-buttons").append(button);
    }
    this.showExample(recorded.examples[0], recorded);
    this.restoreDraft();
  }

  /** Called when the assistant has loaded, with the engine that holds the visitor's AI connection. */
  connect(engine) {
    this.engine = engine;
    this.showPrivacy();
  }

  get connected() {
    return Boolean(this.engine?.byokKey && this.engine.byokKey !== "demo");
  }

  get connection() {
    const router = this.engine.routerOverride || this.engine.byokRouter;
    return { router, host: new URL(router).host, model: this.engine.modelOverride || this.engine.callerModel() };
  }

  showExample(example, { model, date }) {
    if (this.running) return;
    this.fill({ text: example.text, family: example.truth.family, file: example.truth.files[0], function: example.truth.functions[0] });
    this.before = null;
    for (const button of $("example-buttons").children) button.setAttribute("aria-pressed", String(button.dataset.example === example.id));
    this.show({ source: "recorded example", name: example.name, model, date, wording: wordingOf(parseFix(example.text).fix), result: example.result });
  }

  async run() {
    if (this.running) return;
    const parsed = parseFix($("fix-text").value);
    const truth = this.readTruth();
    const problem = !parsed.ok ? parsed.reason : truth?.reason;
    $("fix-error").textContent = problem ?? "";
    if (problem) return;
    if (!this.connected) {
      $("fix-error").append("Connect an AI provider first. ", el("a", { href: "#assistant", textContent: "Open the connection settings" }));
      return;
    }

    const { host, model, router } = this.connection;
    const ask = createAttacker({ base: new URL("attacker", import.meta.url).href, key: this.engine.byokKey, router, model });
    const last = this.shown?.source === "your test" ? this.shown : null;
    this.setRunning(true);
    const progress = {};
    const draw = () => this.drawProgress(progress, parsed.fix, Boolean(truth));
    draw();
    const result = await runBlindTest({ fix: parsed.fix, truth, ask, onRun: ({ view, grade, guess }) => {
      const hit = !grade ? guess.family !== "none" : ["full", "code"].includes(view) ? grade.correct : grade.family;
      (progress[view] ??= []).push(hit);
      draw();
    } });
    this.setRunning(false);
    this.before = last?.result.status === "checked" ? last.result : null;
    this.show({ source: "your test", name: "", model: `${model} at ${host}`, date: new Date().toISOString().slice(0, 10), wording: wordingOf(parsed.fix), result });
    $("result").focus({ preventScroll: false });
  }

  readTruth() {
    const family = $("family").value;
    if (!family) return null;
    const files = [$("file").value.trim()].filter(Boolean);
    const functions = [$("function").value.trim()].filter(Boolean);
    if (!files.length && !functions.length) return { reason: "Add the file or the function where the bug was, so guesses can be marked." };
    return { family, files, functions };
  }

  /** What the assistant may read. The private answer is left out. */
  describe() {
    if (this.running) return { status: "running", note: "A blind test is running now. Ask again when it ends." };
    const { source, name, model, date, wording, result } = this.shown;
    const count = ({ label, runs, correct, familyHits, guesses }) => ({ part: label, runs, correct, bugTypeRight: familyHits, guesses: guesses.map((g) => ({ bugType: FAMILIES[g.family], file: g.file, function: g.function })) });
    if (result.status !== "checked") return { source, status: result.status, reason: result.reason, wording };
    return {
      source, name, model, date, wording, status: "checked",
      advice: result.advice,
      parts: [{ label: "Everything public", ...result.full }, ...(result.code ? [{ label: "Code alone", ...result.code }] : []), ...result.clues].map(count),
      limits: "Results come from one model and a small number of runs.",
    };
  }

  show(shown) {
    this.shown = shown;
    const { source, name, model, date, result } = shown;
    const example = source === "recorded example";
    $("source").textContent = example ? `Recorded example: ${name}` : "Your fix";
    if (result.status !== "checked") {
      $("result-title").textContent = "Not checked";
      $("summary").textContent = "The test could not finish, so there is no result. This does not mean the fix reveals nothing.";
      $("board").replaceChildren(el("p", { className: "reason", textContent: result.reason }));
      $("next").replaceChildren();
      $("limits").textContent = `Model: ${model}.`;
      return;
    }
    const { advice, full, code, clues } = result;
    $("result-title").textContent = advice.title;
    $("summary").textContent = advice.summary;
    const rows = [row("Everything public", full, code ? "correct" : "security", this.before?.full)];
    if (code) rows.push(row("Code alone", code, "correct", this.before?.code));
    $("board").replaceChildren(board(code ? "Attackers who found the bug" : "Attackers who named a security bug", rows));
    if (clues.length) $("board").append(board("Bug type guessed from one part alone", clues.map((clue) => row(clue.label, clue, "familyHits"))));
    $("next").replaceChildren(el("h3", { textContent: "What to do" }), el("ul", {}, ...advice.steps.map((step) => el("li", { textContent: step }))));
    $("limits").textContent = `${example ? "A real run, recorded" : "Tested"} ${date} with ${model}, ${RUNS} attackers per part. Another model may find more.`;
  }

  drawProgress(progress, fix, graded) {
    const labels = { full: "Everything public", ...(graded ? { code: "Code alone" } : {}), ...Object.fromEntries(fix.clues.map((c) => [c.id, c.label])) };
    $("source").textContent = "Your fix";
    $("result-title").textContent = "Attackers are reading";
    $("summary").textContent = graded ? "Up to 35 short questions go to your AI provider. Keep this page open." : "Five short questions go to your AI provider. Keep this page open.";
    const started = Object.entries(labels).filter(([id]) => ["full", "code"].includes(id) || progress[id]);
    $("board").replaceChildren(board("Answers so far", started.map(([id, label]) => rowOf(label, progress[id] ?? [], ""))));
    $("next").replaceChildren();
    $("limits").textContent = "";
  }

  setRunning(running) {
    this.running = running;
    $("run").disabled = running;
    $("clear").disabled = running;
    $("run").textContent = running ? "Testing" : "Run blind test";
    for (const button of $("example-buttons").children) button.disabled = running;
    $("result").setAttribute("aria-busy", String(running));
  }

  showPrivacy() {
    $("privacy").textContent = this.connected
      ? `Running the test sends this fix to ${this.connection.host}. It costs up to 35 short requests on your key.`
      : "Running a test needs your own AI provider key. The fix will be sent to that provider, so choose one you trust.";
  }

  fill(values) {
    $("fix-text").value = values.text ?? "";
    $("family").value = values.family ?? "";
    $("file").value = values.file ?? "";
    $("function").value = values.function ?? "";
    $("fix-error").textContent = "";
  }

  clear() {
    this.fill({});
    sessionStorage.removeItem(DRAFT_KEY);
    for (const button of $("example-buttons").children) button.setAttribute("aria-pressed", "false");
    $("fix-text").focus();
  }

  // Saving an AI key reloads the page. The draft stays in this tab, so the paste isn't lost.
  saveDraft() {
    const draft = { text: $("fix-text").value, family: $("family").value, file: $("file").value, function: $("function").value };
    try { sessionStorage.setItem(DRAFT_KEY, JSON.stringify(draft)); } catch { /* Private mode: the draft is simply not kept. */ }
    for (const button of $("example-buttons").children) button.setAttribute("aria-pressed", "false");
  }

  restoreDraft() {
    const draft = JSON.parse(sessionStorage.getItem(DRAFT_KEY) ?? "null");
    if (!draft) return;
    this.fill(draft);
    for (const button of $("example-buttons").children) button.setAttribute("aria-pressed", "false");
  }
}

function wordingOf(fix) {
  const text = (id) => fix.clues.find((clue) => clue.id === id)?.text.slice(0, 2000) ?? "";
  return { title: text("title"), message: text("message") };
}

function board(caption, rows) {
  return el("table", { className: "board" }, el("caption", { textContent: caption }), el("tbody", {}, ...rows));
}

function row(label, tally, key, before) {
  const hits = tally[key];
  const squares = Array.from({ length: tally.runs }, (_, i) => i < hits);
  return rowOf(label, squares, `${hits} of ${tally.runs}`, before && before[key] !== hits ? `was ${before[key]}` : "", commonGuess(tally.guesses));
}

function rowOf(label, squares, count, change = "", guess = "") {
  const cells = Array.from({ length: RUNS }, (_, i) => el("span", { className: squares[i] === undefined ? "cell waiting" : squares[i] ? "cell hit" : "cell" }));
  const strip = el("span", { className: "strip" }, ...cells);
  strip.setAttribute("aria-hidden", "true");
  return el("tr", {},
    el("th", { scope: "row" }, label, ...(guess ? [el("small", { textContent: guess })] : [])),
    el("td", {}, strip),
    el("td", { className: "count" }, count, ...(change ? [el("small", { textContent: change })] : [])));
}

function commonGuess(guesses) {
  const counts = new Map();
  for (const guess of guesses) {
    const text = guess.family === "none" ? "No security bug" : [FAMILIES[guess.family], guess.function || guess.file].filter(Boolean).join(", in ");
    counts.set(text, (counts.get(text) ?? 0) + 1);
  }
  return `Most common guess: ${[...counts].sort((a, b) => b[1] - a[1])[0][0]}`;
}

export const page = new Page();
page.ready = page.start();
