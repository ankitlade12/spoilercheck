// What this page lets its own assistant read.

import { page } from "./app.js";
import { findClueWordsAction } from "./clue-words-action.js";

export function registerActions(actions) {
  actions.register({
    name: "get_result",
    description: "Read the fix wording and the blind test result shown on this page: advice, correct guesses per part, the attacker's guesses, model and number of runs. Says whether it is a recorded example or the visitor's own test. Call it before answering about the result.",
    effect: "read",
    inputSchema: { type: "object", additionalProperties: false, properties: {} },
    execute: () => page.describe(),
  });
  actions.register(findClueWordsAction);
}
