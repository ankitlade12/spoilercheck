// The draft commit on Patch Desk. A demo: publishing only changes this page.

const ALREADY = "This draft is already published.";

export class Desk {
  #draft;
  #published = null;

  constructor(draft) {
    this.#draft = { ...draft };
  }

  read() {
    return { ...this.#draft, published: this.#published && { ...this.#published } };
  }

  edit({ title, message }) {
    if (this.#published) return { ok: false, reason: ALREADY };
    if (!title.trim()) return { ok: false, reason: "The title can't be empty." };
    this.#draft = { title: title.trim(), message: message.trim() };
    return { ok: true, ...this.read() };
  }

  /** Why publishing would be refused, or an empty string. Changes nothing. */
  refusal() {
    return this.#published ? ALREADY : "";
  }

  publish() {
    const reason = this.refusal();
    if (reason) return { ok: false, reason };
    this.#published = { ...this.#draft };
    return { ok: true, published: { ...this.#published } };
  }
}
