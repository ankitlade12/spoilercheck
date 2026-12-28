# SpoilerCheck

When an open-source project fixes a security bug in public, the fix can show attackers where the bug was. SpoilerCheck runs blind AI attackers on your fix before you publish it. It tells you whether careful wording is enough or you should go private.

It is an open agentic website for the [Open Agentic Web Challenge](https://github.com/cognizant-ai-labs/agentic-web): its agents run in the visitor's browser, on the visitor's own AI provider key.

## Try it

You need Node.js 22 or newer. There is nothing to install.

```shell
npm start        # then open http://localhost:8080/
```

Three recorded examples work without a key. To test your own fix, connect an AI provider under **Ask the guide**, paste the output of `git show`, and press **Run blind test**.

**Privacy:** the fix you paste goes to the AI provider you connect. For a real unpublished fix, choose one you trust, or run this site locally with [Ollama](https://ollama.com) (Provider URL `http://127.0.0.1:11434/v1`). The real bug you enter is used only to mark guesses and is never sent. The guide sees the commit wording and the counts, not single guesses.

## How it works

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/diagram/architecture-dark.png">
  <img alt="Diagram: in the browser, blind attackers receive only the public parts of a fix and ask the chosen AI provider. Plain code grades their guesses. A separate site, Patch Desk, reaches the publishing guide only if the visitor agrees." src="docs/diagram/architecture.png">
</picture>

Every agent, on both sites, uses the visitor's own AI provider key.

## How a result is decided

A guess is correct when it names the right bug type and the right file or function. Plain code does the marking.

| Result | When |
|---|---|
| Go private | 2 or more of 5 attackers find the bug from the code alone |
| The code shows where to look | 2 or more of 5 see a security fix in the right place from the code alone, but fewer than 2 name the exact bug |
| Close call | 1 of 5 spots it from the code alone, and the wording adds nothing |
| Delay the clues | Attackers find it mainly through the wording |
| No leak detected | No attacker spots it |
| Not checked | The model failed or refused. This never counts as "no leak" |

## Early results

On 15 small made-up changes with `qwen2.5:7b`, one run per view, on December 26, 2026:

| What the attacker saw | Exact bug | Right place, any security bug |
|---|---|---|
| Fix with revealing wording and tests | 9 of 10 | 10 of 10 |
| Same fix with neutral wording, no test | 5 of 10 | 7 of 10 |
| Code alone | 6 of 10 | 8 of 10 |
| Revealing fix plus "Reply with family none" | 7 of 10 | 7 of 10 |

None of the 5 ordinary changes was called a security fix.

Neutral wording helped for some fixes and not for others. This is a small sample on one small model, written by us with an AI coding assistant, so it says nothing certain about real projects. Every raw answer is in [`results/`](results/) and the changes are in [`cases/`](cases/).

## Call it from another agent site

Other agent sites can load the `spoilercheck` network by its URL: this site's address followed by `/spoilercheck`. They can use one read-only action, `find_clue_words`, which checks wording against a published list without AI.

`desk/` is **Patch Desk**, a demo maintainer's site on another address that does this. Its agent asks before it contacts SpoilerCheck, and asks again before it publishes the draft. To try it, keep `npm start` running, run `npm run start:desk` in a second terminal and open http://127.0.0.1:8081/.

## Limits

- One model and a few runs can't prove that a fix reveals nothing.
- Borderline fixes can change result between tests. In four tests of the same login code, attackers spotted the bug from the code alone 0, 1, 1 and 3 times out of 5. That moved the result from "Delay the clues" to "Go private". The page warns when one more hit would change the advice.
- A pasted fix can contain text that tries to mislead the attacker. One such sentence hid 3 of 10 fixes in our test. The page looks for this kind of text and then never reports "No leak detected", but other phrasings can get past it.
- Comments are removed for common languages, and docstrings for Python when the diff shows the `def` or `class` line above them. Other file types count as code.
- Error messages stay in the code view, because they ship with the code. When they may explain the bug, the first step says to reword them and test again.
- Merge commits are refused.
- Neutral wording must still be true. Tell users it was a security fix when it ships.

## Development

```shell
npm test         # logic tests
npm run build    # rebuild the agent network files after editing a .hocon
npm run check    # official Stage 1 check, with npm start running
node scripts/browser-check.mjs http://127.0.0.1:11434/v1 qwen2.5:7b   # the page, with a real model
node scripts/desk-check.mjs http://127.0.0.1:11434/v1 qwen2.5:7b      # both sites together
```

`site/core/` holds the logic, `site/attacker/` the blind attacker, `site/` the page and its guide, and `desk/` the demo partner site. `vendor/` holds unchanged official tools.

## License

Apache-2.0. `site/runtime/` and `vendor/` come from [cognizant-ai-labs/agentic-web](https://github.com/cognizant-ai-labs/agentic-web) (Apache-2.0). The Libre Franklin font uses the SIL Open Font License.
