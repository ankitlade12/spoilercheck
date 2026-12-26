// Turns a pasted fix into the views the blind attacker sees.
//
// A fix has three views: `full` (everything the public would see), `code` (the code change
// with all wording removed), and `clues` (each piece of wording on its own).

export const MAX_FIX_CHARS = 60_000;

const TEST_PATH = /(^|\/)(tests?|specs?|__tests__)\/|(^|\/)test_[^/]*$|[._-](test|spec)\.[^/]*$/i;
const NOTES_PATH = /(^|\/)(change(s|log)|history|news|release[-_ ]?notes)[^/]*$|\.(md|rst|adoc)$/i;
const HASH_COMMENT_PATH = /\.(py|rb|sh|ya?ml|toml|pl|r|jl|ex|exs)$/i;

const CLUE_LABELS = {
  title: "Commit title",
  message: "Commit message",
  tests: "Tests",
  comments: "Code comments",
  notes: "Changelog and docs",
};

/** Parse `git show`, `git log -p`, `git format-patch` or "message then diff" text. */
export function parseFix(text) {
  const input = String(text ?? "").replace(/\r\n/g, "\n");
  if (!input.trim()) return refuse("Paste a commit message and its diff first.");
  if (input.length > MAX_FIX_CHARS) return refuse(`This fix is too long to check. The limit is ${MAX_FIX_CHARS.toLocaleString("en-US")} characters.`);

  const commits = splitCommits(input).map(parseCommit);
  const files = commits.flatMap((commit) => commit.files);
  if (!files.length) return refuse("No code diff found. Paste the output of git show, or a message followed by a diff.");

  const source = files.filter((file) => file.kind === "code").map(separateComments);
  const wording = {
    title: joinText(commits.map((commit) => commit.title)),
    message: joinText(commits.map((commit) => commit.message)),
    tests: joinText(files.filter((file) => file.kind === "tests").map((file) => file.text)),
    comments: joinText(source.flatMap((file) => file.comments)),
    notes: joinText(files.filter((file) => file.kind === "notes").map((file) => file.text)),
  };
  const clues = Object.entries(CLUE_LABELS)
    .filter(([id]) => wording[id])
    .map(([id, label]) => ({ id, label, text: wording[id] }));

  return {
    ok: true,
    fix: {
      full: commits.map(renderCommit).join("\n\n"),
      code: source.map((file) => file.code).join("\n"),
      clues,
    },
  };
}

function refuse(reason) {
  return { ok: false, reason };
}

function joinText(parts) {
  return parts.map((part) => part.trim()).filter(Boolean).join("\n");
}

function splitCommits(input) {
  return input.split(/^(?=commit [0-9a-f]{7,64}\b|From [0-9a-f]{3,64} \w{3} \w{3} )/m).filter((part) => part.trim());
}

function parseCommit(text) {
  const [head, ...diffs] = text.split(/^(?=diff --git )/m);
  const { title, message } = parseMessage(head);
  return { title, message, files: diffs.map(parseFile) };
}

function parseMessage(head) {
  const subject = head.match(/^Subject:\s*(?:\[[^\]]*\]\s*)?(.+(?:\n[ \t]+.+)*)\n?([\s\S]*)$/m);
  if (subject) {
    return { title: subject[1].replace(/\n\s+/g, " ").trim(), message: subject[2].split(/^---$/m)[0].trim() };
  }
  const lines = head.split("\n");
  if (/^commit [0-9a-f]/.test(lines[0])) {
    lines.shift();
    while (/^[A-Za-z]+:\s/.test(lines[0] ?? "")) lines.shift();
  }
  const [title = "", ...rest] = lines.map((line) => line.replace(/^ {4}/, "")).join("\n").trim().split("\n");
  return { title: title.trim(), message: rest.join("\n").trim() };
}

function parseFile(text) {
  const path = text.match(/^diff --git a\/.*? b\/(.*)$/m)?.[1] ?? "unknown file";
  const kind = TEST_PATH.test(path) ? "tests" : NOTES_PATH.test(path) ? "notes" : "code";
  return { path, kind, text: text.trimEnd() };
}

function renderCommit({ title, message, files }) {
  return [title, message, ...files.map((file) => file.text)].filter(Boolean).join("\n\n");
}

/** Split a source file's diff into code lines and comment text. Docstrings count as code. */
function separateComments(file) {
  const comments = [];
  const code = [];
  for (const line of file.text.split("\n")) {
    if (!/^[ +-]/.test(line) || /^(\+\+\+|---) /.test(line)) {
      code.push(line);
      continue;
    }
    const at = commentStart(line.slice(1), file.path);
    if (at < 0) {
      code.push(line);
      continue;
    }
    comments.push(line.slice(1 + at).trim());
    const kept = line.slice(0, 1 + at).trimEnd();
    if (kept.slice(1).trim()) code.push(kept);
  }
  return { comments, code: code.join("\n") };
}

function commentStart(line, path) {
  const indent = line.length - line.trimStart().length;
  const marks = HASH_COMMENT_PATH.test(path) ? ["#"] : ["//", "/*"];
  if (!HASH_COMMENT_PATH.test(path) && /^\*(\s|\/|$)/.test(line.trimStart())) return indent;
  let quote = "";
  for (let i = indent; i < line.length; i += 1) {
    const char = line[i];
    if (quote) {
      if (char === "\\") i += 1;
      else if (char === quote) quote = "";
    } else if (char === '"' || char === "'" || char === "`") {
      quote = char;
    } else if (marks.some((mark) => line.startsWith(mark, i))) {
      return i;
    }
  }
  return -1;
}
