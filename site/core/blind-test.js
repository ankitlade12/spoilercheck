// Runs the blind test: shows an attacker one view at a time and counts what it works out.

import { RUNS, advise, adviseUnlabelled } from "./advice.js";
import { gradeGuess, parseGuess } from "./guess.js";

/**
 * @param {object} options
 * @param {{full: string, code: string, clues: {id: string, label: string, text: string}[]}} options.fix
 * @param {{family: string, files: string[], functions: string[]} | null} options.truth
 *   The maintainer's private answer. It is used only for grading and never reaches `ask`.
 * @param {(view: string) => Promise<string>} options.ask One attacker with no memory.
 * @param {(event: object) => void} [options.onRun] Called after each answer.
 */
export async function runBlindTest({ fix, truth, ask, onRun = () => {} }) {
  const look = (view, text) => Promise.all(Array.from({ length: RUNS }, async () => {
    const guess = await askTwice(ask, text);
    const grade = truth ? gradeGuess(guess, truth) : null;
    onRun({ view, guess, grade });
    return { guess, grade };
  }));

  try {
    const full = tally(await look("full", fix.full));
    if (!truth) return { status: "checked", full, code: null, clues: [], advice: adviseUnlabelled(full.security) };

    const code = tally(await look("code", fix.code));
    const advice = advise({ full: full.correct, code: code.correct });
    const clues = [];
    if (advice.route === "DELAY_CLUES") {
      for (const { id, label, text } of fix.clues) {
        clues.push({ id, label, ...tally(await look(id, text)) });
      }
    }
    return { status: "checked", full, code, clues, advice };
  } catch (error) {
    return { status: "not_checked", reason: error.message };
  }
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
    familyHits: count(({ grade }) => grade?.family),
    security: count(({ guess }) => guess.family !== "none"),
    guesses: results.map(({ guess }) => guess),
  };
}
