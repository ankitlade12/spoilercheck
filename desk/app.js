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
  for (const id of ["title", "message"]) $(id).disabled = Boolean(published);
}

// The form is the draft: the helper always reads what is on screen.
$("draft").addEventListener("input", () => desk.edit({ title: $("title").value, message: $("message").value }));
$("draft").addEventListener("submit", (event) => event.preventDefault());
draw();
