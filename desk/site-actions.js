import { desk, draw } from "./app.js";

export function registerActions(actions) {
  actions.register({
    name: "read_draft",
    description: "Read the draft commit title and message on this page, whether they are published, and the exact request to send SpoilerCheck. Call it before you discuss, check or publish the draft.",
    effect: "read",
    inputSchema: { type: "object", additionalProperties: false, properties: {} },
    execute: () => {
      const draft = desk.read();
      // Written here, not by the model: a reworded title would get an answer about the wrong text.
      return { ...draft, requestForSpoilerCheck: `Check this commit title for giveaway words: ${draft.title}` };
    },
  });
  actions.register({
    name: "publish_draft",
    description: "Publish the saved draft on this demo page. Call it only when the maintainer asks to publish. It takes no arguments: the browser shows the maintainer the real draft and asks them to confirm.",
    effect: "irreversible",
    inputSchema: { type: "object", additionalProperties: false, properties: {} },
    execute: () => {
      const result = desk.publish();
      draw();
      return result;
    },
  });
}
