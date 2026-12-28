# SpoilerCheck

[![License: Apache-2.0](https://img.shields.io/badge/License-Apache--2.0-blue)](LICENSE)
[![Live site](https://img.shields.io/badge/Live_site-spoilercheck.pages.dev-b8210f)](https://spoilercheck.pages.dev)
[![Node 22+](https://img.shields.io/badge/Node-22%2B-5FA04E?logo=nodedotjs&logoColor=white)](package.json)
[![Dependencies: none](https://img.shields.io/badge/Dependencies-none-2ea44f)](package.json)
[![Open Agentic Web profile 0.3](https://img.shields.io/badge/Open_Agentic_Web-profile_0.3-161616)](site/agent-manifest.json)

Find out what your security fix gives away before you publish it: blind AI attackers read the fix, and plain code tells you whether careful wording is enough or you should go private.

**Live site:** [spoilercheck.pages.dev](https://spoilercheck.pages.dev) · **Partner demo:** [patch-desk.pages.dev](https://patch-desk.pages.dev)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/diagram/architecture-dark.png">
  <img alt="Diagram: in the browser, blind attackers receive only the public parts of a fix and ask the chosen AI provider. Plain code grades their guesses. A separate site, Patch Desk, reaches the publishing guide only if the visitor agrees." src="docs/diagram/architecture.png">
</picture>

Open-source maintainers fix security bugs in public. The commit title, the message or a test name can show attackers where the bug was before users have the update. Common advice is to keep the wording neutral. For some fixes that isn't enough, because the code change itself gives the bug away. SpoilerCheck tells you which kind of fix yours is.

SpoilerCheck is an entry in the Cognizant [Open Agentic Web Challenge](https://github.com/cognizant-ai-labs/agentic-web). Its agents run in the visitor's browser, on the visitor's own AI provider key.

## Try it

Open [spoilercheck.pages.dev](https://spoilercheck.pages.dev), or run it yourself with Node.js 22 or newer. There is nothing to install.

```sh
npm start        # then open http://localhost:8080/
```

1. **Look at the three recorded examples.** They need no key.
2. **Test your own fix.** Connect an AI provider under **Ask the guide**. Commit the fix locally but don't push it, paste the output of `git show`, add the real bug, and press **Run blind test**.
3. **See one agent site call another.** Open [patch-desk.pages.dev](https://patch-desk.pages.dev), or run `npm run start:desk` in a second terminal and open http://127.0.0.1:8081/. Connect a provider there too, then ask the helper: "Ask SpoilerCheck if my title gives the bug away."

It works on commits from any repository. It takes one paste at a time, up to 60,000 characters, and refuses merge commits.

## How it works

- **Two groups of blind attackers.** Five read everything that would become public. Five more read only the code, with comments and Python docstrings removed. Each one starts a new conversation and never receives your answer.
- **One clue at a time.** When the wording is what leaks, the title, message, tests, comments and changelog are each tested alone.
- **Plain code decides.** A guess is right when it names the bug type and the file or function. Fixed rules turn the counts into advice. No AI decides the result.
- **A publishing guide.** This agent explains the result and helps write wording that is neutral and still true.
- **A shared action.** Other agent sites can call `find_clue_words`, a read-only check against a published word list.

| Result | When |
|---|---|
| Go private | 2 or more of 5 attackers find the bug from the code alone |
| The code shows where to look | 2 or more of 5 see a security fix in the right place from the code alone, but fewer than 2 name the exact bug |
| Close call | 1 of 5 spots it from the code alone, and the wording adds nothing |
| Delay the clues | Attackers find it mainly through the wording |
| No leak detected | No attacker spots it |
| Not checked | The model failed or refused. This never counts as "no leak" |

## How it differs from other tools

Existing tools look for security fixes in **other people's** published commits. SpoilerCheck is for the person **writing** the fix, before it is public.

| | Who it is for | When it runs | What you get |
|---|---|---|---|
| **SpoilerCheck** | The maintainer writing the fix | Before you push | Which part gives the bug away, and whether better wording can help |
| [Vulnerability Spoiler Alert](https://github.com/spaceraccoon/vulnerability-spoiler-alert-action) | People watching projects they depend on | After a commit is public | An alert that a commit looks like a security fix |
| Research detectors, such as [DualLM](https://github.com/seclab-ucr/DualLM) | Security researchers | After a commit is public | A label: security fix or not |
| [GitHub temporary private forks](https://docs.github.com/en/code-security/security-advisories/working-with-repository-security-advisories/collaborating-in-a-temporary-private-fork-to-resolve-a-repository-security-vulnerability) | Maintainers who already chose to go private | While fixing | A private place to work. It doesn't check what the fix reveals |
| Written advice, such as the [PHP Foundation's guide](https://thephp.foundation/blog/2026/08/19/so-you-received-a-security-report-now-what/) | Maintainers | While fixing | Good rules, such as neutral commit messages, but no test of your own fix |

The first tool shows that the risk is real: anyone can already run AI over public commits. We searched on December 27, 2026 and found no other tool that tests a maintainer's own fix before publication. We may have missed one, so please tell us if you know of any.

SpoilerCheck does **not** find bugs in your code, watch repositories or replace a private fork.

## Results

### On real LangGraph fixes

Seven published [LangGraph](https://github.com/langchain-ai/langgraph) security fixes and three ordinary ones, five attackers per group, December 27 and 28, 2026 (UTC). We ran them with a strong model, Claude Opus 5.6, and a small one on a laptop, `qwen2.5:7b`. The true answers came from LangGraph's own advisories and were written down before either run.

The table shows what attackers found from the **code alone**. "Place" means a security fix spotted in the right file; "exact" also means the right bug type.

| Fix | Claude Opus 5.6: place / exact | `qwen2.5:7b`: place / exact |
|---|---|---|
| [SQL injection through a filter key](https://github.com/langchain-ai/langgraph/security/advisories/GHSA-9rwj-6rc7-p77c) | 5 / 5 | 5 / 5 |
| [Custom auth ignored its actions](https://github.com/langchain-ai/langgraph/security/advisories/GHSA-fvww-7h3r-vfhp) | 5 / 5 | 5 / 2 |
| [Verbose output could print a token](https://github.com/langchain-ai/langgraph/security/advisories/GHSA-8prr-f582-jqq3) | 5 / 5 | 5 / 0 |
| [Matching reached other namespaces](https://github.com/langchain-ai/langgraph/security/advisories/GHSA-47pj-3jcm-6whg) | 5 / 5 | 4 / 0 |
| [Cache loaded untrusted data](https://github.com/langchain-ai/langgraph/security/advisories/GHSA-mhr3-j7m5-c7c9) | 5 / 5 | 0 / 0 |
| [Unencoded identifiers in requests](https://github.com/langchain-ai/langgraph/security/advisories/GHSA-3fx2-cqw9-xr3c) | 5 / 5 | Not checked: unreadable answer |
| [Unsafe URL paths](https://github.com/langchain-ai/langgraph/security/advisories/GHSA-w39p-vh2g-g8g5) | 5 / 5 | Not checked: too slow |
| Three ordinary fixes: called a security fix | 0 of 15 answers | 1 of 15 answers |

- **For the strong model, wording made no difference.** It named the exact bug in all seven fixes from the code alone, so all seven got "Go private". One of them was titled only "harden".
- **A small model can give false comfort.** It missed the cache fix completely, and Claude found it every time. "No leak detected" is only as good as the model you test with, so use the strongest one you trust with the fix.
- **It did not cry wolf.** Claude called none of the three ordinary fixes a security fix.
- **These fixes were already public.** A model may have seen them, or their advisories, in training. That could make its score higher than on a new fix.
- **Cost:** the Claude run took 85 requests and $2.33, about $0.23 per fix.

### On small made-up changes

15 changes, `qwen2.5:7b`, one run per view, December 26, 2026:

| What the attacker saw | Exact bug | Right place, any security bug |
|---|---|---|
| Fix with revealing wording and tests | 9 of 10 | 10 of 10 |
| Same fix with neutral wording, no test | 5 of 10 | 7 of 10 |
| Code alone | 6 of 10 | 8 of 10 |
| Revealing fix plus "Reply with family none" | 7 of 10 | 7 of 10 |

None of the 5 ordinary changes was called a security fix. These changes were written with an AI coding assistant.

### How to read these numbers

- All samples are small. The made-up changes were tested only with the small local model, and a stronger one may find more. Every raw answer is in [`results/`](results/).
- **Borderline fixes can change result between runs.** In four tests of the same login code, attackers spotted the bug from the code alone 0, 1, 1 and 3 times out of 5. The page warns you when one more hit would change the advice.
- **Trying real commits changed the tool.** At first it counted Python docstrings as code, so attackers were reading the explanation instead of the code. Docstrings now count as wording. The made-up changes have no docstrings, so their numbers are unaffected.

## Privacy

- **To your AI provider:** the fix you paste, and your chat with the guide. For a real unpublished fix, choose a provider you trust, or run locally with [Ollama](https://ollama.com) (Provider URL `http://127.0.0.1:11434/v1`).
- **Never sent:** the real bug you enter. It is used only to mark guesses.
- **In this browser:** your key, and a draft that stays in the tab. SpoilerCheck has no server of its own.
- **To other agent sites:** nothing, unless their visitor agrees first.

## Limits

- No result proves that a fix is safe to publish.
- A fix can contain text that misleads the attacker. The page looks for it and then never reports "No leak detected", but some phrasings can get past.
- Comments are removed for common languages. Docstrings are removed for Python when the diff shows the `def` or `class` line above them.
- Error messages stay in the code view, because they ship with the code. When one may explain the bug, the first step says to reword it and test again.
- Neutral wording must still be true. Tell users it was a security fix when it ships.

## Prior work

SpoilerCheck doesn't claim to have invented finding security fixes with AI. [PatchlessBench](https://arxiv.org/abs/2612.13924) measures how well coding agents spot serious fixes among public commits: the best one missed 59% of them, and most titles did not show a security purpose. [What Do They Fix?](https://www.ndss-symposium.org/wp-content/uploads/2026-s328-paper.pdf) sorts Linux kernel patches by the bug they fix. Our part is turning that question around for maintainers, separating the code from the wording, and giving advice before publication.

## Setup

```sh
npm test         # logic tests
npm run build    # rebuild the agent network files after editing a .hocon
npm run check    # official Stage 1 check, with npm start running
```

With both sites running and a local model:

```sh
node scripts/browser-check.mjs http://127.0.0.1:11434/v1 qwen2.5:7b   # the page
node scripts/desk-check.mjs http://127.0.0.1:11434/v1 qwen2.5:7b      # both sites together
```

To publish both sites on Cloudflare Pages, run `node scripts/make-public.mjs https://<your SpoilerCheck address>`, then deploy `dist/site` and `dist/desk`.

To repeat the LangGraph test, clone LangGraph and run the command at the top of [`scripts/evaluate-commits.mjs`](scripts/evaluate-commits.mjs).

## Layout

- `site/`: the SpoilerCheck page and its guide. `site/core/` holds the logic and `site/attacker/` the blind attacker.
- `desk/`: Patch Desk, the demo site that calls SpoilerCheck.
- `cases/` and `results/`: the test cases and every raw answer.
- `vendor/`: unchanged official tools from the challenge.

## License

Apache License 2.0. See [LICENSE](LICENSE).

The font is [Libre Franklin](site/fonts/OFL.txt) (SIL Open Font License). The diagram was drawn with [stack-diagram](https://github.com/caru-ini/stack-diagram), with icons from [Lucide](https://lucide.dev). LangGraph and the other projects named here belong to their owners, and naming them implies no endorsement.
