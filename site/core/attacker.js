// Runs the published blind_attacker network in the visitor's browser.

import { Engine } from "../runtime/engine.js";

/**
 * Make an `ask` function for runBlindTest. Every call gets a new engine, so no attacker
 * can remember another run or another view.
 *
 * @param {{base: string, key: string, router?: string, model?: string}} setup
 */
export function createAttacker({ base, key, router = "", model = "" }) {
  return async (view) => {
    const engine = new Engine({ originUrl: base, byokKey: key, routerOverride: router, modelOverride: model });
    return engine.run(`<change>\n${view}\n</change>`);
  };
}
