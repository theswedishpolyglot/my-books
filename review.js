"use strict";
// Going through what is not read yet, one at a time: 1 negative, 2 neutral, 3 positive, 0 not sure. Used by the library page
// (reviewing.js) and the phone page (app.js), which say what there is, keep the answers and draw the covers.
// An item: {ids, title, lang, facts, more, cover, link} and for a series parts: [{ids, title, number, ...}]. The answer of a
// series is kept for each of its books, so that it stays right when a book turns out to belong elsewhere.
const VERDICTS = [[1, "Negative"], [2, "Neutral"], [3, "Positive"], [0, "Not sure"]];
class Review {
  // answers: {get(id), set({id: verdict or null})}; cover(item): an element or null
  constructor(root, { answers, cover }) {
    Object.assign(this, { root, answers, cover, items: [], queue: [], at: 0, show: "new", last: null });
    root.classList.add("review");
    root.innerHTML = `<div class="review-top"><p class="review-count" role="status"></p><label>Show <select class="review-show">
      <option value="new">Not reviewed</option><option value="3">Positive</option><option value="2">Neutral</option><option value="1">Negative</option><option value="0">Not sure</option></select></label></div>
      <progress max="1" value="0" aria-hidden="true"></progress>
      <article class="review-card"><div class="review-cover"></div><div><h2></h2><p class="review-facts"></p><p class="review-more"></p><ol class="review-parts"></ol><p class="review-links"><a target="_blank" rel="noopener">Open</a> <button type="button" class="review-split">Answer one by one</button></p></div></article>
      <p class="review-none"></p>
      <details class="review-all"><summary></summary><div></div></details>
      <div class="review-bar"><p class="review-said" role="status"><span></span> <button type="button" class="review-undo">Undo</button></p><div class="review-keys"></div>
      <div class="review-steps"><button type="button" class="review-back">← Back</button><button type="button" class="review-skip">Skip →</button></div></div>`;
    this.$ = (name) => root.querySelector(name);
    const buttons = (place, act, text) => place.append(...VERDICTS.map(([verdict, name]) => {
      const button = document.createElement("button");
      Object.assign(button, { type: "button", onclick: () => act(verdict) });
      button.dataset.verdict = verdict;
      button.innerHTML = text(verdict, name);
      return button;
    }));
    buttons(this.$(".review-keys"), (verdict) => this.answer(verdict), (verdict, name) => `<kbd>${verdict}</kbd> ${name}`);
    buttons(this.$(".review-all div"), (verdict) => this.answerAll(verdict), (verdict, name) => `All ${name.toLowerCase()}`);
    this.$(".review-undo").onclick = () => this.undo();
    this.$(".review-back").onclick = () => this.step(-1);
    this.$(".review-skip").onclick = () => this.step(1);
    this.$(".review-split").onclick = () => this.split();
    this.$(".review-show").onchange = (event) => { this.show = event.target.value; event.target.blur(); this.start(); };
    document.addEventListener("keydown", (event) => this.key(event));
  }
  // Books of one series in one language (book_series.py gives them the same name) become one item in the place of the first of them
  static group(items) {
    const series = new Map(), found = [];
    for (const item of items) {
      const key = item.series && JSON.stringify([item.series, item.lang]), first = key && series.get(key);
      if (first) first.parts.push(item);
      else { const one = key ? { ...item, parts: [item] } : item; if (key) series.set(key, one); found.push(one); }
    }
    const order = new Intl.Collator(undefined, { numeric: true }).compare;
    return found.map((one) => {
      if (!one.parts) return one;
      if (one.parts.length === 1) return one.parts[0];
      const parts = one.parts.sort((a, b) => order(a.number || "\uffff", b.number || "\uffff") || order(a.title, b.title));
      return { ids: parts.flatMap((part) => part.ids), title: one.series, lang: one.lang, parts, cover: parts[0].cover, link: parts[0].link,
        facts: [`Series: ${parts.length} unread books`, one.author, one.language, one.subject].filter(Boolean) };
    });
  }
  verdict(item) { // undefined when a book in it has no answer, "mixed" when they differ
    const all = new Set(item.ids.map((id) => this.answers.get(id) ?? undefined));
    return all.has(undefined) ? undefined : all.size > 1 ? "mixed" : [...all][0];
  }
  fits(item) { return this.show === "new" ? this.verdict(item) === undefined : item.ids.some((id) => String(this.answers.get(id) ?? "") === this.show); }
  // Other filters, or a first look. What is on the screen stays there if it is still in the list.
  fill(items) {
    const now = this.queue[this.at]?.ids[0];
    this.items = items;
    this.start();
    const again = this.queue.findIndex((item) => item.ids[0] === now);
    if (again > 0) { this.at = again; this.draw(); }
  }
  start() { this.queue = this.items.filter((item) => this.fits(item)); this.at = 0; this.last = null; this.draw(); }
  open() { return this.queue[this.at]; }
  left() { return this.queue.slice(this.at).filter((item) => this.fits(item)); }
  draw() {
    const item = this.open(), n = (number) => number.toLocaleString("en"), done = this.items.filter((one) => this.verdict(one) !== undefined).length;
    this.$(".review-count").textContent = this.items.length ? `${n(done)} of ${n(this.items.length)} reviewed` : "";
    this.$("progress").value = this.items.length ? done / this.items.length : 0;
    this.$(".review-card").hidden = !item;
    this.$(".review-none").hidden = Boolean(item);
    this.$(".review-none").textContent = !this.items.length ? "Nothing found. Try fewer words or filters." : this.show === "new" ? "Everything here is reviewed." : this.queue.length ? "That was the last one." : "Nothing here yet.";
    const verdict = item && this.verdict(item), several = this.left().length;
    for (const button of this.$(".review-keys").children) { button.disabled = !item; button.setAttribute("aria-pressed", item ? String(verdict) === button.dataset.verdict : false); }
    this.$(".review-back").disabled = !this.at;
    this.$(".review-skip").disabled = !item;
    this.$(".review-all").hidden = several < 2;
    this.$(".review-all summary").textContent = `Same answer for all ${n(several)} left in this list`;
    this.$(".review-said").hidden = !this.last;
    this.$(".review-said span").textContent = this.last?.text ?? "";
    if (!item) return;
    this.$("h2").textContent = item.title;
    this.$("h2").lang = item.lang || "";
    this.$(".review-facts").textContent = item.facts.filter(Boolean).join(" · ");
    this.$(".review-more").textContent = item.more || "";
    this.$(".review-parts").replaceChildren(...(item.parts ?? []).map((part) => {
      const line = document.createElement("li"), said = VERDICTS.find(([verdict]) => verdict === this.answers.get(part.ids[0]));
      line.textContent = [part.number && `${part.number}.`, part.title, said && `(${said[1].toLowerCase()})`].filter(Boolean).join(" ");
      return line;
    }));
    this.$(".review-split").hidden = !item.parts;
    this.$(".review-links a").hidden = !item.link;
    if (item.link) this.$(".review-links a").href = item.link;
    this.$(".review-cover").replaceChildren(...[this.cover(item)].filter(Boolean));
    for (const next of this.queue.slice(this.at + 1, this.at + 4)) this.cover(next, true); // in advance, so that you need not wait
  }
  put(items, verdict, text) {
    const before = {}, now = {};
    for (const id of items.flatMap((item) => item.ids)) { before[id] = this.answers.get(id) ?? null; now[id] = verdict; }
    this.last = { before, text, at: this.at, queue: this.queue };
    this.answers.set(now);
  }
  answer(verdict) {
    const item = this.open();
    if (!item) return;
    this.put([item], verdict, `${VERDICTS.find(([value]) => value === verdict)[1]}: ${item.title}`);
    this.at++;
    this.draw();
  }
  answerAll(verdict) {
    const items = this.left();
    this.put(items, verdict, `${VERDICTS.find(([value]) => value === verdict)[1]}: ${items.length.toLocaleString("en")} at once`);
    this.$(".review-all").open = false;
    this.at = this.queue.length;
    this.draw();
  }
  undo() {
    if (!this.last) return;
    this.answers.set(this.last.before);
    this.queue = this.last.queue;
    this.at = this.last.at;
    this.last = null;
    this.draw();
  }
  split() {
    if (!this.open()?.parts) return;
    this.queue = [...this.queue];
    this.queue.splice(this.at, 1, ...this.open().parts);
    this.draw();
  }
  step(by) { this.at = Math.max(0, Math.min(this.at + by, this.queue.length)); this.draw(); }
  key(event) {
    if (this.root.closest("[hidden]") || event.ctrlKey || event.metaKey || event.altKey) return;
    const box = event.target.closest?.("input, select, textarea");
    if (box && box.type !== "checkbox") return;
    const key = event.key.toLowerCase(), act = { 1: () => this.answer(1), 2: () => this.answer(2), 3: () => this.answer(3), 0: () => this.answer(0), arrowleft: () => this.step(-1), arrowright: () => this.step(1),
      z: () => this.undo(), backspace: () => this.undo(), s: () => this.split(), o: () => { if (this.open()?.link) this.$(".review-links a").click(); } }[key];
    if (!act) return;
    event.preventDefault();
    if (!event.repeat) act(); // holding a key down must not run through the list
  }
}
