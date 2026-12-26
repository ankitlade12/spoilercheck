// A published word list, checked without AI. It finds plain giveaways; it can't judge code.

export const CLUE_WORDS = [
  "vulnerability", "vulnerable", "exploit", "exploitable", "attacker", "attack", "malicious", "security",
  "bypass", "injection", "sql injection", "command injection", "shell injection", "xss", "cross-site scripting",
  "csrf", "ssrf", "rce", "remote code execution", "path traversal", "directory traversal", "deserialization",
  "use after free", "use-after-free", "buffer overflow", "out of bounds", "out-of-bounds", "double free",
  "privilege escalation", "unauthorized", "unauthenticated", "leak", "leaks", "leaking", "disclosure",
  "denial of service", "dos", "redos", "predictable token", "timing attack", "embargo", "cvss",
];

const PATTERN = new RegExp(
  `(?<![a-z0-9-])(cve-\\d{4}-\\d{4,}|${[...CLUE_WORDS].sort((a, b) => b.length - a.length).join("|")})(?![a-z0-9-])`, "g");

/** Find words that name or hint at a security bug. Snake_case names are read as words. */
export function findClueWords(text) {
  const plain = String(text ?? "").toLowerCase().replaceAll("_", " ");
  const matches = [...new Set([...plain.matchAll(PATTERN)].map((match) => match[1]))].map((word) => ({ word }));
  const note = matches.length
    ? "These words tell readers this is a security fix. Neutral wording must still be true."
    : "Nothing on the word list was found. The code or other wording may still give the bug away, so run a blind test.";
  return { matches, note };
}
