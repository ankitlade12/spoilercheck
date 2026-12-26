// Turns counts into advice with fixed rules. The thresholds were chosen before any results.

export const RUNS = 5;
export const PRIVATE_AT = 2;
export const LOOKS_LIKE_A_FIX_AT = 3;

const ADVICE = {
  GO_PRIVATE: {
    title: "Go private",
    summary: "The code change alone gives the bug away. Better wording won't hide it.",
    steps: [
      "Work in a private fork, or publish the fix and the release at the same moment.",
      "Have the release and the advisory ready before the code is public.",
      "Tell users it is a security fix when it ships.",
    ],
  },
  DELAY_CLUES: {
    title: "Delay the clues",
    summary: "The wording gives away more than the code does.",
    steps: [
      "Use a neutral title and message that are still true.",
      "Hold back the test that shows the bug until the release.",
      "Publish the details and an advisory when the fix ships.",
    ],
  },
  CLOSE_CALL: {
    title: "Close call",
    summary: "One attacker found the bug from the code alone, and the wording adds little. A stronger attacker may find it more often.",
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
  LOOKS_LIKE_A_FIX: {
    title: "This looks like a security fix",
    summary: "Most runs named a security bug. Add the real bug type and place to find out whether they were right.",
    steps: ["Add your private answer, then test again before you publish."],
  },
};

/** Advice when the maintainer gave the real answer: correct guesses on each view. */
export function advise({ full, code }) {
  if (code >= PRIVATE_AT) return pick("GO_PRIVATE");
  if (code > 0 && full <= code) return pick("CLOSE_CALL");
  if (full > 0) return pick("DELAY_CLUES");
  return pick("NO_LEAK_DETECTED");
}

/** Advice when there is no answer to grade against: runs that named any security bug. */
export function adviseUnlabelled(securityGuesses) {
  return pick(securityGuesses >= LOOKS_LIKE_A_FIX_AT ? "LOOKS_LIKE_A_FIX" : "NO_LEAK_DETECTED");
}

function pick(route) {
  return { route, ...ADVICE[route] };
}
