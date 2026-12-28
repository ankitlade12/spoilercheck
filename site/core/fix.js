// Turns a pasted fix into the views the blind attacker sees.
//
// A fix has three views: `full` (everything the public would see), `code` (the code change
// with all wording removed), and `clues` (each piece of wording on its own).

export const MAX_FIX_CHARS = 60_000;

const TEST_PATH = /(^|\/)(tests?|__tests__)\/|(^|\/)test_[^/]*$|[._-](test|spec)\.[^/]*$/i;
const NOTES_PATH = /(^|\/)(changes|changelog|history|news|release[-_ ]?notes)(\.txt)?$|\.(md|rst|adoc)$/i;
const HASH_COMMENT_PATH = /\.(py|rb|sh|ya?ml|toml|pl|r|jl|ex|exs)$/i;

const SLASH_COMMENT_PATH = /\.(c|h|cc|cpp|hpp|cs|java|kt|scala|swift|go|rs|js|jsx|mjs|cjs|ts|tsx|php|dart|css|scss)$/i;

const CLUE_LABELS = {
  title: "Commit title",
  message: "Commit message",
  tests: "Tests",
  comments: "Comments and docstrings",
  notes: "Changelog and docs",
};

/** Parse `git show`, `git log -p`, `git format-patch` or "message then diff" text. */
export function parseFix(text) {
  const input = String(text ?? "").replace(/\r\n/g, "\n");
  if (!input.trim()) return refuse("Paste a commit message and its diff first.");
  if (input.length > MAX_FIX_CHARS) return refuse(`This fix is too long to check. The limit is ${MAX_FIX_CHARS.toLocaleString("en-US")} characters.`);

  if (/^diff --(cc|combined) /m.test(input)) return refuse("This is a merge commit, which can't be read reliably. Paste the commits it merged instead.");

  const commits = splitCommits(input).map(parseCommit);
  const files = commits.flatMap((commit) => commit.files);
  if (!files.length) return refuse("No code diff found. Paste the output of git show, or a message followed by a diff.");

  const sourceFiles = files.filter((file) => file.kind === "code");
  if (!sourceFiles.length) return refuse("No source code change found. Tests and docs alone can't be checked.");
  const source = sourceFiles.map(separateComments);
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
      paths: [...new Set(sourceFiles.map((file) => file.path))],
      code: source.map((file) => file.code).join("\n"),
      clues,
      messages: explainingMessages(source),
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

/** Split a source file's diff into code and comment text. Unknown file types stay code. */
function separateComments(file) {
  const style = commentStyle(file.path);
  const python = /\.pyi?$/i.test(file.path);
  const comments = [];
  const code = [];
  // The old and new file are read side by side, so an edited opening line counts once in each.
  const fresh = () => ({ "-": { inBlock: false, docstring: "", last: "" }, "+": { inBlock: false, docstring: "", last: "" } });
  let sides = fresh();
  for (const line of file.text.split("\n")) {
    if (!/^[ +-]/.test(line) || /^(\+\+\+|---) /.test(line)) {
      sides = fresh();
      code.push(line);
      continue;
    }
    const side = sides[line[0] === "-" ? "-" : "+"];
    const text = line.slice(1);
    const split = (python && splitDocstring(text, side)) || splitLine(text, style, side.inBlock);
    side.inBlock = split.inBlock;
    if (split.code.trim()) side.last = split.code.trim();
    if (line[0] === " ") sides["-"] = { ...side };
    if (split.comment.trim()) comments.push(split.comment.trim());
    if (split.code.trim() || !split.comment) code.push(line[0] + split.code.trimEnd());
  }
  return { comments, code: code.join("\n") };
}

/**
 * Read one line of a Python docstring, or return null. Only a string right after a `def` or
 * `class` line counts: a triple-quoted query passed to a call is code.
 */
function splitDocstring(line, side) {
  let start = 0;
  if (!side.docstring) {
    const open = line.match(/^\s*[rRuU]?("""|''')/);
    if (!open || !/[\w)\]]\s*:$/.test(side.last)) return null;
    side.docstring = open[1];
    start = open[0].length;
  }
  const end = line.indexOf(side.docstring, start);
  if (end < 0) return { code: "", comment: line, inBlock: false };
  const after = end + side.docstring.length;
  side.docstring = "";
  return { code: line.slice(after), comment: line.slice(0, after), inBlock: false };
}

/** Added strings that read like sentences, such as error messages. They stay in the code too. */
function explainingMessages(source) {
  const added = source.flatMap((file) => file.code.split("\n")).filter((line) => /^\+(?!\+\+ )/.test(line));
  const strings = added.flatMap((line) => [...line.matchAll(/(["'`])((?:\\.|(?!\1).)*)\1/g)].map((match) => match[2].trim()));
  const query = /\b(select|insert|update|delete|create|drop)\b.*\b(from|into|set|table)\b|%s|\blike\b.*\bescape\b/i;
  const words = (text) => text.replace(/\{[^{}]*\}/g, " ").match(/[A-Za-z]{2,}/g) ?? [];
  return [...new Set(strings)].filter((text) => words(text).length >= 5 && !/[<>]/.test(text) && !query.test(text));
}

function commentStyle(path) {
  if (HASH_COMMENT_PATH.test(path)) return "hash";
  return SLASH_COMMENT_PATH.test(path) ? "slash" : "unknown";
}

function splitLine(line, style, inBlock) {
  const out = { code: "", comment: "", inBlock };
  let quote = "";
  for (let i = 0; i < line.length; i += 1) {
    if (out.inBlock) {
      const end = line.indexOf("*/", i);
      out.comment += line.slice(i, end < 0 ? undefined : end + 2);
      if (end < 0) return out;
      out.inBlock = false;
      i = end + 1;
    } else if (quote) {
      out.code += line[i];
      if (line[i] === "\\") out.code += line[++i] ?? "";
      else if (line[i] === quote) quote = "";
    } else if (style === "slash" && line.startsWith("/*", i)) {
      out.inBlock = true;
      out.comment += "/*";
      i += 1;
    } else if ((style === "slash" && line.startsWith("//", i)) || (style === "hash" && line[i] === "#" && /(^|\s)$/.test(line.slice(0, i)))) {
      out.comment += line.slice(i);
      return out;
    } else {
      if (/["'`]/.test(line[i])) quote = line[i];
      out.code += line[i];
    }
  }
  return out;
}

/** Match the maintainer's private place to the paste. A typo would make every guess look wrong. */
export function locateBug(fix, { file, function: name }) {
  const wanted = file.trim().replace(/^\.?\//, "");
  const functionName = name.trim().replace(/\(.*$/s, "");
  if (!wanted && !functionName) return refuse("Add the file or the function where the bug was, so guesses can be marked.");
  const files = fix.paths.filter((path) => path === wanted || path.endsWith(`/${wanted}`));
  if (wanted && files.length !== 1) return refuse(files.length ? `More than one file matches ${wanted}. Type the full path.` : `${wanted} is not a changed source file in this diff. Check the path.`);
  if (functionName && !fix.full.includes(functionName.split(/\.|::|#|->/).pop())) return refuse(`${functionName} does not appear in this fix. Check the name.`);
  return { ok: true, files: wanted ? files : [], functions: functionName ? [functionName] : [] };
}
