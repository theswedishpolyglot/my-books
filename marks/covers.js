"use strict";
class Covers {
  constructor({ read }) {
    this.read = read; this.index = {}; this.packs = new Map(); this.there = {};
    this.seen = new IntersectionObserver((rows) => { for (const row of rows) if (row.isIntersecting) { this.seen.unobserve(row.target); this.show(row.target); } }, { rootMargin: "400px 0px" });
  }
  async open() {
    try { this.index = JSON.parse(localStorage["library.covers"] || "{}"); } catch { /* none yet */ }
    const answer = await this.read("covers.json");
    if (answer.ok) try { const text = await answer.text(); this.index = JSON.parse(text); localStorage["library.covers"] = text; this.tidy(); } catch { /* as it was */ }
    return Object.keys(this.index).length > 0;
  }
  store() { return typeof caches === "undefined" ? Promise.reject() : caches.open("library-covers"); }
  async tidy() {
    try { const store = await this.store(), now = new Set(Object.entries(this.index).map(([pack, mark]) => `/${pack}-${mark}`));
      for (const kept of await store.keys()) if (!now.has(new URL(kept.url).pathname)) await store.delete(kept); } catch { /* no store */ }
  }
  pack(name) {
    if (!this.packs.has(name)) this.packs.set(name, this.load(name).then((found) => (this.there[name] = found), () => { this.packs.delete(name); return {}; }));
    return this.packs.get(name);
  }
  async load(name) {
    const place = `/${name}-${this.index[name]}`, store = await this.store().catch(() => null), kept = await store?.match(place);
    if (kept) return kept.json();
    const answer = await this.read(`covers/${name}.json`);
    if (!answer.ok) throw new Error(answer.status);
    const text = await answer.text();
    store?.put(place, new Response(text)).catch(() => {});
    return JSON.parse(text);
  }
  async show(box) {
    const id = box.dataset.c, name = id.slice(0, 2);
    if (!this.index[name]) return;
    const picture = (this.there[name] ?? await this.pack(name))[id];
    if (picture && box.isConnected) { const cover = new Image(); cover.alt = ""; cover.src = "data:image/webp;base64," + picture; box.replaceChildren(cover); }
  }
  draw(list) {
    this.seen.disconnect();
    for (const box of list.querySelectorAll("[data-c]")) if (this.there[box.dataset.c.slice(0, 2)]) this.show(box); else this.seen.observe(box);
  }
  static forget() { if (typeof caches !== "undefined") return caches.delete("library-covers").catch(() => {}); }
}
