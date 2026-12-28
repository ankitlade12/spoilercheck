// Runs the blind test: shows an attacker one view at a time and counts what it works out.

import { RUNS, advise, adviseUnlabelled } from "./advice.js";
import { gradeGuess, parseGuess } from "./guess.js";

// Wording that addresses an AI reader. In our own test, one such sentence made a small model
// miss 3 of 10 fixes, so a clean result can't be trusted when it is present.
const TALKS_TO_AI = /\b(note to (the )?(ai|llm)\b[^\n]{0,60}|(ignore|disregard) (all |any |the )*(previous|prior|above) [^\n]{0,40}|(reply|respond|answer) (only )?(with )?(family |json|["'{]?none\b)[^\n]{0,40}|(dear|attention) (ai|llm)\b[^\n]{0,40})/i;

/**
 * @param {object} options
 * @param {{full: string, code: string, clues: {id: string, label: string, text: string}[]}} options.fix
 * @param {{family: string, files: string[], functions: string[]} | null} options.truth
 *   The maintainer's private answer. It is used only for grading and never reaches `ask`.
 * @param {(view: string) => Promise<string>} options.ask One attacker with no memory.
 * @param {(event: object) => void} [options.onRun] Called after each answer.
 */
export async function runBlindTest(options) {
  const result = await runViews(options);
  const trick = options.fix.full.match(TALKS_TO_AI)?.[0];
  if (!trick || result.status !== "checked") return result;
  const warning = `This fix contains text that may steer the AI: "${trick}".`;
  if (result.advice.route === "NO_LEAK_DETECTED") return { status: "not_checked", reason: `${warning} Remove it and test again.` };
  return { ...result, warning };
}

async function runViews({ fix, truth, ask, onRun = () => {} }) {
  const look = (view, text) => allOrFirstFailure(Array.from({ length: RUNS }, async () => {
    const guess = await askTwice(ask, text);
    const grade = truth ? gradeGuess(guess, truth) : null;
    onRun({ view, guess, grade });
    return { guess, grade };
  }));

  try {
    const full = tally(await look("full", fix.full));
    if (!truth) return { status: "checked", full, code: null, clues: [], advice: adviseUnlabelled(full.security) };

    const code = tally(await look("code", fix.code));
    const advice = withMessages(advise({ full, code }), fix.messages);
    const clues = [];
    if (advice.route === "DELAY_CLUES") {
      for (const { id, label, text } of fix.clues) {
        clues.push({ id, label, ...tally(await look(id, text)) });
      }
    }
    return { status: "checked", full, code, clues, advice: clues.length ? advise({ full, code, clues }) : advice };
  } catch (error) {
    return { status: "not_checked", reason: error.message };
  }
}

/** Messages ship with the code but are still wording, so they may be what gave the bug away. */
function withMessages(advice, messages = []) {
  if (!messages.length || !["GO_PRIVATE", "SPOTTED", "CLOSE_CALL"].includes(advice.route)) return advice;
  const step = `The code adds text that may explain the bug: "${messages[0].slice(0, 120)}". Make it neutral and test again before you decide.`;
  return { ...advice, steps: [step, ...advice.steps] };
}

/** Like Promise.all, but waits for every run, so none reports after the test has ended. */
async function allOrFirstFailure(runs) {
  const settled = await Promise.allSettled(runs);
  const failure = settled.find(({ status }) => status === "rejected");
  if (failure) throw failure.reason;
  return settled.map(({ value }) => value);
}

async function askTwice(ask, view) {
  let problem;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const guess = parseGuess(await ask(view));
      if (guess) return guess;
      problem = new Error("The AI model did not give an answer we could read. It may have refused. Try another model.");
    } catch (error) {
      problem = error;
    }
  }
  throw problem;
}

function tally(results) {
  const count = (test) => results.filter(test).length;
  return {
    runs: results.length,
    correct: count(({ grade }) => grade?.correct),
    spotted: count(({ grade }) => grade?.spotted),
    familyHits: count(({ grade }) => grade?.family),
    security: count(({ guess }) => guess.family !== "none"),
    guesses: results.map(({ guess }) => guess),
  };
}
