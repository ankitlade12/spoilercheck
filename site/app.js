// The SpoilerCheck page: holds the pasted fix and its result, and draws them.

import { RUNS } from "./core/advice.js";
import { createAttacker } from "./core/attacker.js";
import { runBlindTest } from "./core/blind-test.js";
import { locateBug, parseFix } from "./core/fix.js";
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
  shown = null; // {source, name, model, date, wording, result}, or null before any test
  stale = false; // true when the form no longer holds the fix the result is about
  before = null; // the visitor's previous own result, for comparison
  running = false;

  async start() {
    for (const [id, label] of Object.entries(FAMILIES)) {
      if (id !== "none") $("family").append(el("option", { value: id, textContent: label }));
    }
    $("fix-form").addEventListener("submit", (event) => { event.preventDefault(); this.run(); });
    $("fix-form").addEventListener("input", () => { this.saveDraft(); this.markStale(); });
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
    if (this.restoreDraft()) this.showEmpty();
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
    const truth = parsed.ok ? this.readTruth(parsed.fix) : null;
    const problem = parsed.reason ?? truth?.reason;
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
    const live = this.startProgress(parsed.fix, Boolean(truth));
    const result = await runBlindTest({ fix: parsed.fix, truth, ask, onRun: ({ view, grade, guess }) => {
      const hit = !grade ? guess.family !== "none" : ["full", "code"].includes(view) ? grade.spotted : grade.family;
      live(view, hit);
    } });
    this.setRunning(false);
    this.before = last?.result.status === "checked" ? last.result : null;
    this.show({ source: "your test", name: "", model: `${model} at ${host}`, date: new Date().toISOString().slice(0, 10), wording: wordingOf(parsed.fix), result });
    $("result").focus({ preventScroll: false });
  }

  readTruth(fix) {
    const family = $("family").value;
    return family ? { family, ...locateBug(fix, { file: $("file").value, function: $("function").value }) } : null;
  }

  /**
   * What the assistant may read. Single guesses are left out: next to the counts, they would
   * reveal the private answer.
   */
  describe() {
    if (this.running) return { status: "running", note: "A blind test is running now. Ask again when it ends." };
    if (!this.shown) return { status: "no result yet", note: "The visitor has not tested the fix in the form." };
    const { source, name, model, date, wording, result } = this.shown;
    const count = ({ label, runs, spotted, correct, familyHits }) => ({ part: label, runs, spottedThePlace: spotted, namedItExactly: correct, bugTypeRight: familyHits });
    if (result.status !== "checked") return { source, status: result.status, reason: result.reason, wording };
    const outdated = this.stale ? { outdated: "The visitor changed the fix after this result." } : {};
    return {
      source, name, model, date, wording, status: "checked", ...outdated,
      advice: result.advice,
      parts: [{ label: "Everything public", ...result.full }, ...(result.code ? [{ label: "Code alone", ...result.code }] : []), ...result.clues].map(count),
      limits: "Results come from one model and a small number of runs.",
    };
  }

  show(shown) {
    this.shown = shown;
    this.stale = false;
    const { source, name, model, date, result } = shown;
    const example = source === "recorded example";
    $("source").textContent = example ? `Recorded example: ${name}. Not your own fix.` : result.status === "checked" ? "Your fix, tested just now." : "Your fix. The test did not finish.";
    this.markKey(result.advice?.route);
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
    const rows = [row("Everything public", full, code ? "spotted" : "security", this.before?.full)];
    if (code) rows.push(row("Code alone", code, "spotted", this.before?.code));
    $("board").replaceChildren(...board(code ? "Attackers who spotted the bug" : "Attackers who named a security bug", rows));
    if (clues.length) $("board").append(...board("Bug type guessed from one part alone", clues.map((clue) => row(clue.label, clue, "familyHits")), 3));
    $("next").replaceChildren(el("h3", { textContent: "What to do" }), el("ul", {}, ...advice.steps.map((step) => el("li", { textContent: step }))));
    $("limits").textContent = `${example ? "A real run, recorded" : "Tested"} ${date} with ${model}, ${RUNS} attackers per part. Another model may find more.${result.warning ? ` ${result.warning}` : ""}`;
  }

  /** Draw the running test. Returns a function that fills one square when an answer lands. */
  startProgress(fix, graded) {
    const labels = { full: "Everything public", ...(graded ? { code: "Code alone" } : {}), ...Object.fromEntries(fix.clues.map((c) => [c.id, c.label])) };
    this.markKey();
    $("result-title").textContent = "Attackers are reading";
    $("summary").textContent = `${graded ? "Up to 35" : "Five"} short questions go to your AI provider. Keep this page open.`;
    $("source").textContent = "Your fix, being tested now.";
    $("next").replaceChildren();
    $("limits").textContent = "";
    const list = el("ol", { className: "clues" });
    $("board").replaceChildren(el("h3", { textContent: "Answers so far" }), list);
    const rows = new Map();
    const rowFor = (view) => {
      if (!rows.has(view)) {
        const item = clueItem(labels[view], [], "0 of 5 answered");
        rows.set(view, { item, answers: [] });
        list.append(item);
      }
      return rows.get(view);
    };
    rowFor("full");
    $("result").focus();
    return (view, hit) => {
      const { item, answers } = rowFor(view);
      item.querySelectorAll(".cell")[answers.length].className = hit ? "cell hit" : "cell miss";
      answers.push(hit);
      item.querySelector(".count").textContent = `${answers.length} of ${RUNS} answered, ${answers.filter(Boolean).length} spotted it`;
    };
  }

  showEmpty() {
    this.shown = null;
    this.before = null;
    this.stale = false;
    this.markKey();
    $("result-title").textContent = "Not tested yet";
    $("summary").textContent = "Run the blind test to see what this fix gives away.";
    for (const id of ["source", "limits"]) $(id).textContent = "";
    for (const id of ["board", "next"]) $(id).replaceChildren();
  }

  /** The form changed, so the result on show is about an earlier text. */
  markStale() {
    if (!this.shown || this.stale || this.running) return;
    this.stale = true;
    this.markKey();
    $("source").textContent = this.shown.source === "recorded example"
      ? "This result is for the recorded example, not for your changes. Run the test to check them."
      : "This result is for your earlier text. Run the test again to check your changes.";
  }

  markKey(route) {
    for (const item of $("key").children) {
      if (item.dataset.route === route) item.setAttribute("aria-current", "true");
      else item.removeAttribute("aria-current");
    }
  }

  setRunning(running) {
    this.running = running;
    $("run").disabled = running;
    // Locked while testing, so the result always matches the text beside it.
    for (const id of ["clear", "fix-text", "family", "file", "function"]) $(id).disabled = running;
    $("run").textContent = running ? "Testing" : "Run blind test";
    for (const button of $("example-buttons").children) button.disabled = running;
    $("result").setAttribute("aria-busy", String(running));
  }

  showPrivacy() {
    $("privacy").textContent = this.connected
      ? `Running the test sends this fix to ${this.connection.host}. It usually takes 10 to 35 requests on your key, and up to 70 if answers must be retried.`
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
    this.showEmpty();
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
    if (!draft) return false;
    this.fill(draft);
    for (const button of $("example-buttons").children) button.setAttribute("aria-pressed", "false");
    return true;
  }
}

function wordingOf(fix) {
  const text = (id) => fix.clues.find((clue) => clue.id === id)?.text.slice(0, 2000) ?? "";
  return { title: text("title"), message: text("message") };
}

function board(title, items, start = 1) {
  return [el("h3", { textContent: title }), el("ol", { className: "clues", start }, ...items)];
}

function row(label, tally, key, before) {
  const hits = tally[key];
  const squares = Array.from({ length: tally.runs }, (_, i) => i < hits);
  const change = before && before[key] !== hits ? `, was ${before[key]}` : "";
  const exact = key === "spotted" && tally.correct < hits ? `, ${tally.correct} exactly` : "";
  return clueItem(label, squares, `${hits} of ${tally.runs}${exact}${change}`, commonGuess(tally.guesses));
}

function clueItem(label, squares, count, guess = "") {
  const strip = el("span", { className: "strip" }, ...Array.from({ length: RUNS }, (_, i) =>
    el("span", { className: squares[i] === undefined ? "cell waiting" : squares[i] ? "cell hit" : "cell miss" })));
  strip.setAttribute("aria-hidden", "true");
  return el("li", {},
    el("div", { className: "clue-text" }, el("strong", { textContent: label }), ...(guess ? [el("small", { textContent: guess })] : [])),
    el("div", { className: "clue-score" }, strip, el("span", { className: "count", textContent: count })));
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
