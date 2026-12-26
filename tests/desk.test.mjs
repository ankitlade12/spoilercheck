import test from "node:test";
import assert from "node:assert/strict";
import { Desk } from "../desk/desk.js";

test("publishing uses the saved draft, once", () => {
  const desk = new Desk({ title: "Fix login bypass", message: "Details" });
  desk.edit({ title: "Handle blank input", message: "Details" });
  assert.equal(desk.read().published, null);
  assert.equal(desk.refusal(), "");
  assert.equal(desk.publish().ok, true);
  assert.equal(desk.read().published.title, "Handle blank input");
  assert.match(desk.refusal(), /already/);
  assert.match(desk.publish().reason, /already/);
});

test("refuses an empty title and an edit after publishing", () => {
  const desk = new Desk({ title: "A", message: "" });
  assert.equal(desk.edit({ title: " ", message: "" }).ok, false);
  assert.equal(desk.read().title, "A");
  desk.publish();
  assert.equal(desk.edit({ title: "B", message: "" }).ok, false);
  assert.equal(desk.read().title, "A");
});
