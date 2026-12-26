// The one action both this page and other agent sites can use. It needs no page state.

import { findClueWords } from "./core/clue-words.js";

export const findClueWordsAction = {
  name: "find_clue_words",
  description: "Check a commit title, message or test name against SpoilerCheck's published list of words that give a security fix away. No AI is used. Returns the words found and what the result does and does not show.",
  effect: "read",
  inputSchema: {
    type: "object",
    additionalProperties: false,
    required: ["text"],
    properties: { text: { type: "string", minLength: 1, maxLength: 4000, description: "The exact wording to check." } },
  },
  execute: ({ text }) => findClueWords(text),
};
