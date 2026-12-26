// The draft commit on Patch Desk. A demo: publishing only changes this page.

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
    if (!this.#published) this.#draft = { title: title.trim(), message: message.trim() };
  }

  /** Why publishing would be refused, or an empty string. Changes nothing. */
  refusal() {
    if (this.#published) return "This draft is already published.";
    return this.#draft.title ? "" : "The title is empty. Write one first.";
  }

  publish() {
    const reason = this.refusal();
    if (reason) return { ok: false, reason };
    this.#published = { ...this.#draft };
    return { ok: true, published: { ...this.#published } };
  }
}
