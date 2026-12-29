"use strict";
const FAR = 6000;
const lettersOf = (text) => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
function lastBegun(list, moment, start) {
  let low = 0, high = list.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    start(list[middle]) <= moment ? (low = middle + 1) : (high = middle);
  }
  return low - 1;
}
const readSince = (book, time) => book.read === "yes" && (book.read_on ?? "") >= day(new Date(time * 1000));
const Places = {
  known: {}, audiobooks: [], saved: null,
  async load() {
    await Places.saved;
    try { ({ books: Places.audiobooks, places: Places.known } = await (await fetch("audiobooks.json")).json()); } catch { return false; }
    return true;
  },
  begun() {
    const some = Object.entries(Places.known).filter(([key, place]) => byFile.has(key) && place.share < 0.99 && !readSince(byFile.get(key), place.heard)).sort((a, b) => b[1].heard - a[1].heard);
    return some.map(([key, place]) => {
      const book = byFile.get(key), heard = place.by === "listening", made = heard && Places.audiobooks.find((one) => Places.keyOf(one.book) === key && one.heard > place.heard - 2);
      return { key, place, book, heard, title: book.title || book.files[0].name, href: !heard ? bookLink(book) : made ? `#listen?id=${made.id}` : `#listen?book=${key}` };
    });
  },
  keyOf(id) {
    const book = byFile.get(id), had = (book?.files ?? []).filter((file) => Places.known[file.id]).sort((a, b) => Places.known[b.id].heard - Places.known[a.id].heard)[0];
    return had?.id ?? (book && readable(book)?.id) ?? id;
  },
  find(letters, { text, share }) {
    const wanted = lettersOf(text), size = Math.min(40, wanted.length), about = share * letters.length;
    for (let shift = 0; size && shift + size <= wanted.length; shift += 20) {
      const part = wanted.slice(shift, shift + size);
      let best = -1;
      for (let at = letters.indexOf(part); at >= 0; at = letters.indexOf(part, at + 1)) {
        if (best < 0 || Math.abs(at - about) < Math.abs(best - about)) best = at;
        if (at > about) break;
      }
      if (best >= 0) return Math.max(0, best - shift);
    }
    return Math.round(about);
  },
  follow(key, letters, language) {
    const far = FAR / (["zh", "ja", "ko"].includes(language) ? 2.5 : 1);
    const where = (place) => (place ? Places.find(letters, place) : null);
    const send = (more) => (Places.saved = fetch("place", { method: "POST", keepalive: true, headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ book: key, place: Places.known[key], ...more }) }).catch(() => {}));
    return {
      key, at: where(Places.known[key]),
      get other() {
        const place = Places.known[key]?.other, at = where(place);
        return place && Math.abs(at - this.at) > far ? { ...place, at } : null;
      },
      keep(at, text, share, by, more) {
        const before = Places.known[key];
        let other = before?.other;
        if (before && Math.abs(at - this.at) > far) other ??= { text: before.text, share: before.share, by: before.by, heard: before.heard };
        if (other && Math.abs(at - where(other)) <= far) other = undefined;
        this.at = at;
        Places.known[key] = { text: text.slice(0, 240), share: Math.min(1, share), by, heard: Date.now() / 1000, listened: by === "listening" || Boolean(before?.listened), ...(other && { other }) };
        send(more);
      },
      settle() { delete Places.known[key].other; send(); },
    };
  },
  ask(box, track, go) {
    const place = Places.known[track.key], other = track.other;
    box.hidden = !other;
    if (!other) return box.replaceChildren();
    const day = (time) => { const then = new Date(time * 1000); return then.toDateString() === new Date().toDateString() ? "today" : `on ${dayName(then)}`; };
    const name = (one) => `${Math.round(one.share * 100)}%, ${one.by === "reading" ? "read" : "listened to"} ${day(one.heard)}`;
    const choice = (one, then) => button(name(one), () => { box.hidden = true; then(); });
    box.replaceChildren("You were at two places in this book. Go on at ", choice(place, () => track.settle()), " or at ", choice(other, () => go(other.at)), "?");
  },
};
(() => {
const SOON = 20;
let open = null, waiting = 0;
function* textNodes(page) {
  const walk = page.createTreeWalker(page.body ?? page.documentElement, NodeFilter.SHOW_TEXT);
  while (walk.nextNode()) if (!/^(script|style|title|noscript)$/i.test(walk.currentNode.parentElement?.localName)) yield walk.currentNode;
}
const textOf = (page) => { let all = ""; for (const node of textNodes(page)) all += lettersOf(node.data); return all; };
async function lettersAt(address) {
  const answer = await fetch(address), type = answer.headers.get("Content-Type")?.split(";")[0] ?? "";
  if (!answer.ok) return "";
  const text = await answer.text();
  return type === "text/plain" ? lettersOf(text) : textOf(new DOMParser().parseFromString(text, type === "application/xhtml+xml" ? type : "text/html"));
}
const Reading = (window.Reading = {
  async open(book, id, addresses, turn) {
    const mine = (open = { ready: false });
    window.keepListening?.();
    const [texts] = await Promise.all([Promise.all(addresses.map((address) => lettersAt(address).catch(() => ""))), Places.load()]);
    if (open !== mine) return undefined;
    const starts = [];
    let total = 0;
    for (const text of texts) { starts.push(total); total += text.length; }
    const track = Places.follow(Places.keyOf(id), texts.join(""), book.language);
    const placeOf = (at) => { const part = Math.max(0, lastBegun(starts, Math.min(at, Math.max(0, total - 1)), (start) => start)); return [part, at - starts[part]]; };
    Object.assign(open, { ready: total > 0, starts, total, track, since: Date.now(), view: null });
    const go = (at) => turn(...placeOf(at));
    Places.ask($("#book-other"), track, (at) => { open.settles = true; go(at); });
    return track.at === null ? null : placeOf(track.at);
  },
  shown(view, part, letter, turned) {
    if (!open?.ready) return;
    Object.assign(open, { view, part });
    if (letter) toLetter(view, letter);
    view.contentWindow.addEventListener("scroll", () => later(800), { passive: true });
    open.still = view.contentWindow.scrollY;
    if (turned) { open.still = null; later(800); }
  },
  close() {
    if (waiting) keep();
    clearTimeout(waiting);
    waiting = 0;
    open = null;
    $("#book-other").hidden = true;
  },
});
addEventListener("pagehide", () => { if (waiting) keep(); });
function later(ms) {
  clearTimeout(waiting);
  waiting = setTimeout(keep, ms);
}
function toLetter(view, letter) {
  const page = view.contentDocument;
  let left = letter;
  for (const node of textNodes(page)) {
    const here = lettersOf(node.data).length;
    if (left >= here) { left -= here; continue; }
    let at = 0;
    for (; left >= 0 && at < node.data.length; at++) if (lettersOf(node.data[at])) left--;
    const range = page.createRange();
    range.setStart(node, at - 1);
    range.setEnd(node, at);
    return view.contentWindow.scrollTo(0, view.contentWindow.scrollY + range.getBoundingClientRect().top - 12);
  }
  view.contentWindow.scrollTo(0, page.documentElement.scrollHeight);
}
function atTop(page) {
  const range = page.createRange(), nodes = textNodes(page);
  let before = 0;
  for (const node of nodes) {
    range.selectNodeContents(node);
    const box = range.getBoundingClientRect();
    if (!box.height || box.bottom <= 10 || !lettersOf(node.data)) { before += lettersOf(node.data).length; continue; }
    let low = 0, high = node.data.length;
    while (low + 1 < high) {
      const middle = (low + high) >> 1;
      range.setStart(node, 0);
      range.setEnd(node, middle);
      range.getBoundingClientRect().bottom > 10 ? (high = middle) : (low = middle);
    }
    let text = node.data.slice(low);
    for (const next of nodes) { if (text.length > 240) break; text += ` ${next.data}`; }
    return { letters: before + lettersOf(node.data.slice(0, low)).length, text: text.replace(/\s+/g, " ").trim() };
  }
  return null;
}
function keep() {
  clearTimeout(waiting);
  waiting = 0;
  const page = open?.view?.contentDocument;
  if (!page || window.playingNow?.() === open.track.key) return;
  const { scrollY, innerHeight } = open.view.contentWindow;
  if (open.still !== null && Math.abs(scrollY - open.still) < 5) return;
  const early = SOON * 1000 - (Date.now() - open.since);
  if (open.track.at === null && early > 0) return later(early);
  const there = atTop(page);
  if (!there) return;
  open.still = scrollY;
  const end = open.part === open.starts.length - 1 && scrollY + innerHeight >= page.documentElement.scrollHeight - 4;
  const at = end ? open.total : open.starts[open.part] + there.letters;
  open.track.keep(at, there.text, at / open.total, "reading");
  if (open.settles) { open.settles = false; open.track.settle(); }
}
window.showGoOn = async () => {
  const box = $("#go-on"), free = () => view === "search" && ![...new FormData($("#filters"))].some(([name, value]) => value && !["sort", "in"].includes(name));
  if (!free() || !(await Places.load())) return void (box.hidden = true);
  const some = Places.begun().filter(({ book }) => !part || PARTS[part].holds(book)).slice(0, 6);
  box.hidden = !free() || !some.length;
  box.querySelector("ul").replaceChildren(...some.map(({ key, place, book, heard, title, href }) => {
    const link = make("a", { href }, picture(coverOf(book)?.id, title), make("span", { class: "title" }, title), make("span", { class: "facts" }, `${Math.round(place.share * 100)}%, ${heard ? "listened to" : "read"}`));
    return make("li", {}, link, window.resetListening(key, title, $("#go-on-reset"), window.showGoOn));
  }));
};
})();
