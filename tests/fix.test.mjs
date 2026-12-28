import test from "node:test";
import assert from "node:assert/strict";
import { locateBug, parseFix } from "../site/core/fix.js";

const GIT_SHOW = `commit 1a2b3c4d
Author: Dev <dev@example.org>
Date:   Mon Jan 4 10:00:00 2027 -0600

    Fix login bypass with empty password

    An empty password was accepted for any account.

diff --git a/auth/login.py b/auth/login.py
index 111..222 100644
--- a/auth/login.py
+++ b/auth/login.py
@@ -10,4 +10,6 @@ def check_password(user, password):
     stored = load(user)
+    # empty passwords bypassed the hash check
+    if not password:  # reject blank
+        return False
     url = "https://example.org/#top"
     return verify(stored, password)
diff --git a/tests/test_login.py b/tests/test_login.py
--- a/tests/test_login.py
+++ b/tests/test_login.py
@@ -1,2 +1,4 @@
+def test_empty_password_bypass():
+    assert not check_password("ann", "")
diff --git a/CHANGELOG.md b/CHANGELOG.md
--- a/CHANGELOG.md
+++ b/CHANGELOG.md
@@ -1 +1,2 @@
+- Security: fixed login bypass
`;

test("splits a git show paste into the clues the public would see", () => {
  const { ok, fix } = parseFix(GIT_SHOW);
  assert.equal(ok, true);
  const clue = Object.fromEntries(fix.clues.map((c) => [c.id, c.text]));
  assert.equal(clue.title, "Fix login bypass with empty password");
  assert.equal(clue.message, "An empty password was accepted for any account.");
  assert.match(clue.tests, /test_empty_password_bypass/);
  assert.match(clue.notes, /Security: fixed login bypass/);
  assert.match(clue.comments, /empty passwords bypassed the hash check/);
  assert.match(clue.comments, /reject blank/);
});

test("code alone keeps paths and code but none of the wording", () => {
  const { fix } = parseFix(GIT_SHOW);
  assert.match(fix.code, /auth\/login\.py/);
  assert.match(fix.code, /if not password:/);
  assert.match(fix.code, /https:\/\/example\.org\/#top/, "a # inside a string is code");
  assert.doesNotMatch(fix.code, /bypass|reject blank|test_|Security/);
});

test("the full view never includes the author or their email", () => {
  const { fix } = parseFix(GIT_SHOW);
  assert.match(fix.full, /Fix login bypass/);
  assert.match(fix.full, /test_empty_password_bypass/);
  assert.doesNotMatch(fix.full, /dev@example\.org/);
});

test("accepts a plain message followed by a diff, and C preprocessor lines are code", () => {
  const { fix } = parseFix(`Tidy buffer handling

diff --git a/src/buf.c b/src/buf.c
--- a/src/buf.c
+++ b/src/buf.c
@@ -1 +1,3 @@
+#define MAX 64
+  // stop the overflow
+  if (n > MAX) return -1;
`);
  assert.equal(fix.clues[0].text, "Tidy buffer handling");
  assert.match(fix.code, /#define MAX 64/);
  assert.doesNotMatch(fix.code, /overflow/);
});

test("reads a format-patch email subject", () => {
  const { fix } = parseFix(`From abc Mon Sep 17 00:00:00 2001
From: Dev <dev@example.org>
Date: Mon, 4 Jan 2027 10:00:00 -0600
Subject: [PATCH 1/2] Check the path

Longer text.
---
 a.py | 1 +
 1 file changed, 1 insertion(+)

diff --git a/a.py b/a.py
--- a/a.py
+++ b/a.py
@@ -1 +1,2 @@
+x = 1
`);
  assert.equal(fix.clues.find((c) => c.id === "title").text, "Check the path");
  assert.equal(fix.clues.find((c) => c.id === "message").text, "Longer text.");
});

test("keeps every commit, because a deleted clue stays in the history", () => {
  const { fix } = parseFix(GIT_SHOW + GIT_SHOW.replace("Fix login bypass with empty password", "Remove revealing test").replace("1a2b3c4d", "9f8e7d6c"));
  const title = fix.clues.find((c) => c.id === "title").text;
  assert.match(title, /Fix login bypass/);
  assert.match(title, /Remove revealing test/);
});

test("refuses text it cannot check, with a reason", () => {
  assert.match(parseFix("").reason, /Paste/);
  assert.match(parseFix("just some words").reason, /diff/);
  assert.match(parseFix(GIT_SHOW + "x".repeat(60_001)).reason, /too long/i);
});

const change = (path, ...lines) => parseFix(`Title\n\ndiff --git a/${path} b/${path}\n--- a/${path}\n+++ b/${path}\n@@ -1 +1,2 @@\n${lines.map((l) => `+${l}`).join("\n")}\n`);

test("source files with names like newsletter or history are code", () => {
  for (const path of ["src/newsletter.py", "src/history.js", "lib/changeset.rb", "src/release_notes.py", "src/spec/parse.c"]) {
    assert.match(change(path, "x = 1").fix.code, /x = 1/, path);
  }
});

test("removing comments never removes code", () => {
  const code = (path, line) => change(path, line).fix.code.split("\n").at(-1).slice(1).trim();
  assert.equal(code("a.c", "if (/* admin */ !is_admin(u)) return -1;"), "if ( !is_admin(u)) return -1;");
  assert.equal(code("a.c", "/* cap */ n = min(n, MAX);"), "n = min(n, MAX);");
  assert.equal(code("a.c", "* b;"), "* b;");
  assert.equal(code("a.sh", "if [ $# -lt 1 ]; then exit 1; fi"), "if [ $# -lt 1 ]; then exit 1; fi");
  assert.equal(code("a.sh", "name=${1#../}"), "name=${1#../}");
  assert.equal(code("Dockerfile", "RUN curl https://x.org/i | sha256sum -c"), "RUN curl https://x.org/i | sha256sum -c");
});

test("a block comment over several lines is a comment", () => {
  const { fix } = change("a.js", "/*", " * stops the overflow", " */", "run();");
  assert.doesNotMatch(fix.code, /overflow/);
  assert.match(fix.code, /run\(\);/);
});

test("refuses pastes whose code it would misread", () => {
  assert.match(parseFix("Merge\n\ndiff --cc a.py\nindex 1,2..3\n--- a/a.py\n+++ b/a.py\n@@@ -1,1 -1,1 +1,2 @@@\n++check()\n").reason, /merge/i);
  assert.match(change("tests/test_a.py", "assert x").reason, /source code/i);
});

test("the private answer must match the pasted fix, or every guess would look wrong", () => {
  const { fix } = parseFix(GIT_SHOW);
  assert.deepEqual(locateBug(fix, { file: "login.py", function: "" }), { ok: true, files: ["auth/login.py"], functions: [] });
  assert.deepEqual(locateBug(fix, { file: "", function: "check_password()" }), { ok: true, files: [], functions: ["check_password"] });
  assert.match(locateBug(fix, { file: "logn.py", function: "" }).reason, /logn\.py/);
  assert.match(locateBug(fix, { file: "", function: "chek_password" }).reason, /chek_password/);
  assert.match(locateBug(fix, { file: "", function: "" }).reason, /file or the function/);
});

const pythonFix = (body) => parseFix(`Tidy input\n\ndiff --git a/app/core.py b/app/core.py\n--- a/app/core.py\n+++ b/app/core.py\n${body}`).fix;
const commentsOf = (fix) => fix.clues.find(({ id }) => id === "comments")?.text ?? "";

test("a Python docstring is wording, not code", () => {
  const fix = pythonFix(`@@ -1,4 +1,8 @@
 def read(value):
-    """Read a value."""
-    return value
+    """Read a value.
+
+    Attackers could inject text here.
+    """
+    checked = scan(value)
+    return checked`);
  assert.doesNotMatch(fix.code, /Attackers|Read a value/);
  assert.match(fix.code, /checked = scan\(value\)/);
  assert.match(commentsOf(fix), /Attackers could inject/);
});

test("an edited docstring opening does not swallow the code after it", () => {
  const fix = pythonFix(`@@ -1,5 +1,5 @@
 def read(value):
-    """Old words
+    """New words
     shared words
     """
-    return value
+    return scan(value)`);
  assert.match(fix.code, /\+ {4}return scan\(value\)/);
  assert.doesNotMatch(fix.code, /words/);
});

test("triple-quoted SQL and a docstring cut off by the hunk stay code", () => {
  const sql = pythonFix(`@@ -1,4 +1,4 @@
 def find(db, name):
     return db.execute(
-        """SELECT * FROM users WHERE name = '%s'""" % name)
+        """SELECT * FROM users WHERE name = ?""", (name,))`);
  assert.match(sql.code, /WHERE name = \?/);
  const cut = pythonFix(`@@ -10,4 +10,4 @@ def read(value):
     end of the words
     """
-    return value
+    return scan(value)`);
  assert.match(cut.code, /return scan\(value\)/);
});

test("lists added messages that explain the change, but not queries", () => {
  const fix = pythonFix(`@@ -1,2 +1,5 @@
 def read(value):
+    if not value:
+        raise ValueError("redaction would be silently disabled for it")
+    db.execute("SELECT name FROM users WHERE id = ?")
+    log("ok")
     return value`);
  assert.deepEqual(fix.messages, ["redaction would be silently disabled for it"]);
  assert.match(fix.code, /silently disabled/, "messages ship with the code, so they stay in the code view");
});

test("code fragments inside strings are not messages", () => {
  const fix = pythonFix(`@@ -1,2 +1,5 @@
 def read(value):
+    clause = "(store.prefix = %s OR store.prefix LIKE %s ESCAPE '!')"
+    print(f"+ {cmd} {' '.join(map(str, args))}")
+    raise ValueError(f"Unknown rule {rule!r}, redaction would be silently off")
     return value`);
  assert.deepEqual(fix.messages, ["Unknown rule {rule!r}, redaction would be silently off"]);
});
