// What other agent sites may use. It runs on this site's origin, in the caller's browser.

import { findClueWordsAction } from "../clue-words-action.js";

export function registerActions(actions) {
  actions.register({ ...findClueWordsAction, availability: "bridge", callerOrigins: ["*"] });
}
