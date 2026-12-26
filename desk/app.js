import { Desk } from "./desk.js";

const $ = (id) => document.getElementById(id);

export const desk = new Desk({
  title: "Fix login bypass with empty password",
  message: "An attacker could sign in to any account by leaving the password blank.",
});

export function draw() {
  const { title, message, published } = desk.read();
  $("title").value = title;
  $("message").value = message;
  $("state").textContent = published ? `Published on this demo page as "${published.title}".` : "Draft. Nobody outside can see it yet.";
  for (const id of ["title", "message", "save"]) $(id).disabled = Boolean(published);
}

$("draft").addEventListener("submit", (event) => {
  event.preventDefault();
  const result = desk.edit({ title: $("title").value, message: $("message").value });
  if (result.ok) draw();
  $("saved").textContent = result.ok ? "Saved." : result.reason;
});
draw();
