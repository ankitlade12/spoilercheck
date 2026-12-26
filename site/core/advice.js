// Turns counts into advice with fixed rules. The thresholds were chosen before any results.

export const RUNS = 5;
export const PRIVATE_AT = 2;
export const LOOKS_LIKE_A_FIX_AT = 3;

const ADVICE = {
  GO_PRIVATE: {
    title: "Go private",
    summary: "Wording can't hide this one. The code change alone gives the bug away.",
    steps: [
      "Work in a private fork, or publish the fix and the release at the same moment.",
      "Have the release and the advisory ready before the code is public.",
      "Tell users it is a security fix when it ships.",
    ],
  },
  DELAY_CLUES: {
    title: "Delay the clues",
    summary: "Careful wording can help this fix. Attackers found the bug mainly from the words around the code.",
    steps: ["Publish the details and an advisory when the fix ships."],
  },
  SPOTTED: {
    title: "The code shows where to look",
    summary: "Wording can't fully hide this one. From the code alone, attackers saw a security fix in the right place, though fewer than two named the exact bug.",
    steps: [
      "Treat this as private: work in a private fork, or release at the same moment as the fix.",
      "Tell users it is a security fix when it ships.",
    ],
  },
  CLOSE_CALL: {
    title: "Close call",
    summary: "One attacker spotted the bug from the code alone, and the wording adds little. A stronger attacker may find it more often.",
    steps: [
      "If the bug is serious, treat this as private: release at the same moment as the fix.",
      "Otherwise keep the wording neutral and true, and release soon.",
      "Tell users it is a security fix when it ships.",
    ],
  },
  NO_LEAK_DETECTED: {
    title: "No leak detected",
    summary: "This model did not find the bug in these runs. A stronger attacker still might.",
    steps: [
      "Release soon after the fix is public.",
      "Tell users it is a security fix when it ships.",
    ],
  },
  SOME_SUSPICION: {
    title: "Some attackers suspect a security fix",
    summary: "At least one run named a security bug. Add the real bug type and place to find out whether it was right.",
    steps: ["Add your private answer, then test again before you publish."],
  },
  LOOKS_LIKE_A_FIX: {
    title: "This looks like a security fix",
    summary: "Most runs named a security bug. Add the real bug type and place to find out whether they were right.",
    steps: ["Add your private answer, then test again before you publish."],
  },
};

// One more hit from the code would change the advice, and repeat runs do vary by that much.
const BORDERLINE = "One attacker also spotted it from the code alone, so this is borderline. Test again before you rely on wording.";

const CLUE_STEPS = {
  title: "Rewrite the title so it is neutral and still true.",
  message: "Rewrite the message so it is neutral and still true.",
  tests: "Hold back the tests until the release. Their names and values show the bug.",
  comments: "Leave the revealing code comments out until the release.",
  notes: "Hold back the changelog or docs entry until the release.",
};

/**
 * Advice when the maintainer gave the real answer. Each view has two counts: `correct`
 * guesses, and guesses that `spotted` a security bug in the right place, whatever its type.
 * `clues`, once tested, say how often each part gave the bug type away alone.
 */
export function advise({ full, code, clues = [] }) {
  if (code.correct >= PRIVATE_AT) return pick("GO_PRIVATE");
  if (code.spotted >= PRIVATE_AT) return pick("SPOTTED");
  if (code.spotted > 0 && full.spotted <= code.spotted) return pick("CLOSE_CALL");
  if (full.spotted > 0) {
    const advice = withClueSteps(pick("DELAY_CLUES"), clues);
    return code.spotted > 0 ? { ...advice, steps: [BORDERLINE, ...advice.steps] } : advice;
  }
  return pick("NO_LEAK_DETECTED");
}

/** Advice when there is no answer to grade against: runs that named any security bug. */
export function adviseUnlabelled(securityGuesses) {
  if (securityGuesses >= LOOKS_LIKE_A_FIX_AT) return pick("LOOKS_LIKE_A_FIX");
  return pick(securityGuesses > 0 ? "SOME_SUSPICION" : "NO_LEAK_DETECTED");
}

function withClueSteps(advice, clues) {
  if (!clues.length) return advice;
  const leaks = clues.filter((clue) => clue.familyHits > 0).map((clue) => CLUE_STEPS[clue.id]);
  if (!leaks.length) leaks.push("No single part gave it away alone, so make all of the wording neutral and true.");
  const quiet = clues.filter((clue) => clue.familyHits === 0).map((clue) => `${clue.label} gave nothing away alone.`);
  return { ...advice, steps: [...leaks, ...quiet, ...advice.steps] };
}

function pick(route) {
  return { route, ...ADVICE[route] };
}
