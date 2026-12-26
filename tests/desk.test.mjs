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

test("refuses to publish an empty title, and to edit after publishing", () => {
  const desk = new Desk({ title: "A", message: "" });
  desk.edit({ title: " ", message: "" });
  assert.match(desk.refusal(), /empty/);
  assert.equal(desk.publish().ok, false);
  assert.equal(desk.read().published, null);
  desk.edit({ title: "B", message: "" });
  desk.publish();
  desk.edit({ title: "C", message: "" });
  assert.equal(desk.read().title, "B");
});
