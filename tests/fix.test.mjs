import test from "node:test";
import assert from "node:assert/strict";
import { parseFix } from "../site/core/fix.js";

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
