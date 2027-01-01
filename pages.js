"use strict";
(() => {
const box = $("#pages"), view = $("#pages-view"), slider = $("#pages-place"), modes = $("#pages-mode"), ways = $("#pages-way"), fits = $("#pages-fit");
const NEAR = 8;
const SILENT = "This could not be fetched. Check the connection and try again. What is new in the app comes here when the laptop has sent it.";
let comic = null;
let turning = 0, wide = Number(localStorage.getItem("comic width")) || 50, seen = null, waiting = 0, aim = null;
const recall = (name) => { try { return JSON.parse(localStorage.getItem(name)) ?? {}; } catch { return {}; } };
const numbered = (item, list) => (item.number == null ? item.title : `${list === "chapters" ? "Chapter" : "Volume"} ${numberName(item)}`);
function placeInSeries(book, file) {
  const has = (item) => item.file === file.id || item.book === book.id || item.more?.includes(book.id);
  for (const one of series ?? []) for (const [list, items] of [["volumes", volumesOf(one)], ["chapters", one.chapters], ["other", one.other]]) {
    const at = items.findIndex((item) => (item.parts ? item.parts.some(has) : has(item)));
    if (at < 0) continue;
    const beside = [items[at - 1], items[at + 1]].map((item) => item && { item, name: numbered(item, list) });
    return { one, item: items[at], name: numbered(items[at], list) + (items[at].missing?.length ? ", incomplete" : ""), beside: list === "other" ? [] : beside };
  }
  return { beside: [] };
}
function readsRight(one, file, noted) {
  const name = one?.id.split("|")[0];
  return noted || one?.language === "ja" || (one && series.some((other) => other.language === "ja" && other.id.split("|")[0] === name)) || /\bmanga\b/i.test(file.folder ?? "");
}
window.openComic = async (query) => {
  const wanted = new URLSearchParams(query), id = wanted.get("file"), book = byFile.get(id), file = book?.files.find((file) => file.id === id);
  if (comic?.query === query) return;
  closeComic();
  const mine = ++turning;
  document.body.classList.add("reading");
  const list = window.listBefore;
  $("#pages-back").href = list || "#comics";
  for (const part of box.querySelectorAll("[data-open]")) part.hidden = true;
  $("#pages-title").textContent = file ? book.title || file.name : "";
  $("#pages-title").href = file ? bookLink(book) : "#search";
  view.className = "";
  view.replaceChildren(note(file ? "Opening…" : "This comic is not in the library any more."));
  if (!file) return;
  let found = { beside: [] }, parts = [{ id }], about;
  try {
    await loadSeries();
    found = placeInSeries(book, file);
    parts = found.item?.parts?.map((part) => ({ id: part.file, name: `Chapter ${numberName(part)}` })) ?? parts;
    const abouts = await Promise.all(parts.map((part) => fetch(`comic.json?id=${part.id}`).then((answer) => answer.json())));
    let start = 1;
    for (const [i, part] of parts.entries()) {
      Object.assign(part, { start, count: abouts[i].pages ?? 1, place: abouts[i].place });
      start += part.count;
    }
    about = abouts.every((one) => one.problem) ? abouts[0] : { pages: start - 1, right: abouts.some((one) => one.right) };
  } catch { about = { problem: SILENT }; }
  if (mine !== turning) return;
  if (!list && found.one) $("#pages-back").href = seriesLink(found.one);
  if (found.one) $("#pages-title").textContent = [found.one.series, found.name].filter(Boolean).join(" · ");
  if (about.problem) return void view.replaceChildren(note(about.problem));
  const key = found.one?.id ?? id, chosen = recall("comic views")[key] ?? {};
  const last = parts.filter((part) => part.place).sort((a, b) => b.place.read - a.place.read)[0], part = (wanted.get("whole") ? last : parts.find((part) => part.id === id)) ?? parts[0];
  const done = part.place && part.place.page >= part.place.of, next = wanted.get("whole") && done ? parts[parts.indexOf(part) + 1] ?? parts[0] : part;
  const at = next.start + (next.place && next.place.page < next.place.of ? Math.min(next.place.page, next.count) - 1 : 0);
  comic = { query, parts, file, book, key, ...found, count: about.pages, pictures: new Map(), at, opened: at, saved: next.place ? next.start + next.place.page - 1 : 0, right: chosen.right ?? readsRight(found.one, file, about.right),
    mode: chosen.mode ?? localStorage.getItem("comic mode") ?? "one", fit: localStorage.getItem("comic fit") ?? "whole" };
  if (!chosen.mode) {
    const some = await Promise.all([picture(Math.min(2, comic.count)), picture(Math.ceil(comic.count / 2))]);
    if (mine !== turning) return;
    if (some.every((page) => page.shape > 2.2)) comic.mode = "strip";
  }
  for (const part of box.querySelectorAll("[data-open]")) part.hidden = false;
  slider.max = comic.count;
  arrange();
  view.focus();
};
window.closeComic = () => {
  if (comic) keep();
  turning++;
  comic = null;
  seen?.disconnect();
  view.replaceChildren();
  document.body.classList.remove("reading");
};
const note = (text) => make("p", { class: "note", role: "status" }, text);
function arrange() {
  const { right, mode, fit, beside } = comic, strip = mode === "strip";
  modes.value = mode;
  ways.value = right ? "right" : "left";
  fits.value = fit;
  ways.parentElement.hidden = strip;
  fits.parentElement.hidden = strip || mode === "half";
  $("#pages-width").hidden = !strip;
  view.className = strip ? "strip" : `${mode === "half" ? "half" : fit} ${right ? "right" : ""}`;
  const turned = right && !strip;
  $("#pages-bottom").classList.toggle("right", turned);
  slider.dir = turned ? "rtl" : "ltr";
  $("#pages-before").textContent = turned ? "›" : "‹";
  $("#pages-after").textContent = turned ? "‹" : "›";
  for (const [button, other] of [["#volume-before", beside[0]], ["#volume-after", beside[1]]]) {
    $(button).hidden = !other;
    $(button).textContent = other?.name ?? "";
  }
  seen?.disconnect();
  strip ? layStrip() : show(comic.at);
}
function choose(what, value) {
  comic[what] = value;
  if (what === "fit") localStorage.setItem("comic fit", value);
  else {
    const views = recall("comic views");
    views[comic.key] = { ...views[comic.key], [what]: value };
    localStorage.setItem("comic views", JSON.stringify(views));
    if (what === "mode" && value !== "strip") localStorage.setItem("comic mode", value);
  }
  arrange();
  view.focus();
}
function picture(number, { parts, pictures } = comic) {
  if (!pictures.has(number)) pictures.set(number, load(parts, number).then((page) => {
    if (page.failed) pictures.delete(number);
    return page;
  }));
  return pictures.get(number);
}
const partAt = (parts, number) => parts.findLast((part) => part.start <= number);
async function load(parts, all) {
  const { id, start } = partAt(parts, all), number = all - start + 1;
  const image = make("img", { src: `page?id=${id}&page=${number}`, alt: `Page ${number}` });
  image.draggable = false;
  try {
    await image.decode();
    const shape = image.naturalHeight / image.naturalWidth;
    image.style.setProperty("--shape", shape);
    return { image, shape };
  } catch { return { image: await broken(id, number), shape: 1.5, failed: true }; }
}
async function broken(id, number) {
  let why = "This page is not a picture that can be shown.";
  try {
    const answer = await fetch(`page?id=${id}&page=${number}`);
    if (!answer.ok) why = await answer.text();
  } catch { why = SILENT; }
  return note(`Page ${number}: ${why}`);
}
async function together(first, open) {
  if (open.mode !== "two" || first < 2 || first >= open.count) return false;
  return (await picture(first, open)).shape >= 1 && (await picture(first + 1, open)).shape >= 1;
}
async function show(number, end = false) {
  const mine = ++turning, open = comic;
  const slow = setTimeout(() => { if (mine === turning) $("#pages-count").textContent = `Opening page ${number}…`; }, 300);
  const both = await together(number, open), some = [await picture(number, open), both ? await picture(number + 1, open) : null].filter(Boolean);
  clearTimeout(slow);
  if (mine !== turning) return;
  Object.assign(comic, { at: number, last: number + some.length - 1, ended: false });
  view.replaceChildren(...some.map((page) => page.image));
  aim = null;
  view.scrollTo({ top: end ? view.scrollHeight : 0, behavior: "instant" });
  tell();
  for (const near of comic.pictures.keys()) if (Math.abs(near - number) > NEAR) comic.pictures.delete(near);
  for (const next of [comic.last + 1, comic.last + 2, number - 1, comic.last + 3, number - 2]) {
    if (next >= 1 && next <= open.count) await picture(next, open);
    if (mine !== turning) return;
  }
}
function tell() {
  const { at, last, count } = comic;
  slider.value = at;
  $("#pages-count").textContent = [comic.parts.length > 1 ? partAt(comic.parts, at).name : "", `${last > at ? `${at}–${last}` : at} of ${count}`].filter(Boolean).join(" · ");
  clearTimeout(waiting);
  waiting = setTimeout(keep, 800);
}
function keep() {
  clearTimeout(waiting);
  const page = comic.last === comic.count ? comic.count : comic.at;
  if (page === comic.saved || (page === comic.opened && !comic.saved && partAt(comic.parts, page).start === page)) return;
  comic.saved = page;
  const part = partAt(comic.parts, page);
  store(part, page - part.start + 1);
}
function store({ id, count }, page) {
  const sent = fetch("comic-place", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, page, of: count }), keepalive: true }).catch(() => {});
  window.placeKept = Promise.all([window.placeKept, sent]);
}
function pass(next) {
  comic.parts.forEach((part, i) => { if (part.start > comic.at && part.start <= next) store(comic.parts[i - 1], comic.parts[i - 1].count); });
}
async function turn(on) {
  const open = comic, mine = turning;
  if (comic.mode === "strip") return jump(comic.at + (on ? 1 : -1));
  if (comic.mode === "half" && !comic.ended && halfway(on)) return;
  if (on) {
    if (comic.ended) return comic.beside[1] ? other(1) : undefined;
    if (comic.last === comic.count) return finish();
    pass(comic.last + 1);
    return show(comic.last + 1);
  }
  if (comic.ended || comic.at === 1) return show(comic.at, comic.ended);
  const back = comic.mode === "two" && comic.at > 3 && (await together(comic.at - 2, comic)) ? 2 : 1;
  if (comic === open && mine === turning) show(comic.at - back, true);
}
function halfway(on) {
  const bottom = view.scrollHeight - view.clientHeight, now = aim ?? view.scrollTop;
  if (on ? bottom - now < 5 : now < 5) return false;
  aim = Math.min(bottom, Math.max(0, now + (on ? 0.9 : -0.9) * view.clientHeight));
  if (on ? bottom - aim < 5 : aim < 5) aim = on ? bottom : 0;
  view.scrollTo({ top: aim, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
  return true;
}
for (const moved of ["scrollend", "wheel", "pointerdown"]) view.addEventListener(moved, () => { aim = null; }, { passive: true });
function jump(number) {
  number = Math.min(comic.count, Math.max(1, number));
  if (comic.mode === "strip") return view.children[number - 1].scrollIntoView();
  show(comic.mode === "two" && number > 1 && number % 2 ? number - 1 : number);
}
function theEnd() {
  const { one, item, beside: [, next] } = comic, lines = [make("p", {}, "This was the last page.")];
  if (next) {
    if (item.number != null && next.item.number > Math.floor(item.last ?? item.number) + 1) lines.push(make("p", { class: "facts" }, "The numbers in between are missing in your library."));
    const button = make("button", { type: "button" }, `Go on with ${next.name}`);
    button.addEventListener("click", (event) => { event.stopPropagation(); other(1); });
    lines.push(button);
  } else if (one) lines.push(make("p", { class: "facts" }, "Nothing comes after it in your library."));
  return make("div", { class: "end" }, ...lines);
}
function finish() {
  turning++;
  comic.ended = true;
  view.replaceChildren(theEnd());
}
function other(which) {
  const { item } = comic.beside[which];
  if (item.parts) return location.replace(`#pages?file=${item.parts[0].file}&whole=1`);
  const book = byId.get(item.book), file = book?.files.find((file) => file.id === item.file);
  if (book) location.replace(openLink(book, file));
}
function layStrip() {
  turning++;
  const { parts, count, at } = comic, places = [];
  view.style.setProperty("--wide", `${wide}%`);
  for (let number = 1; number <= count; number++) places.push(make("div", { "data-page": number }));
  view.replaceChildren(...places, theEnd());
  seen = new IntersectionObserver((some) => {
    for (const { isIntersecting, target } of some) if (isIntersecting) {
      seen.unobserve(target);
      load(parts, Number(target.dataset.page)).then(({ image, shape, failed }) => {
        if (!failed && !view.style.getPropertyValue("--shape")) view.style.setProperty("--shape", `1 / ${shape}`);
        target.replaceChildren(image);
        target.classList.add("here");
      });
    }
  }, { root: view, rootMargin: "1800px 0px" });
  view.style.removeProperty("--shape");
  comic.last = at;
  if (at > 1) places[at - 1].scrollIntoView();
  for (const place of places) seen.observe(place);
  tell();
}
view.addEventListener("scroll", () => {
  if (comic?.mode !== "strip" || !view.firstElementChild?.dataset.page) return;
  const line = view.getBoundingClientRect().top + view.clientHeight / 3, pages = view.children;
  let low = 0, high = comic.count - 1;
  while (low < high) {
    const middle = Math.ceil((low + high) / 2);
    if (pages[middle].getBoundingClientRect().top <= line) low = middle; else high = middle - 1;
  }
  const now = view.scrollTop + view.clientHeight > view.scrollHeight - 150 ? comic.count : low + 1;
  if (now === comic.at) return;
  if (now === comic.at + 1) pass(now);
  comic.at = comic.last = now;
  tell();
});
function widen(by) {
  wide = Math.min(100, Math.max(20, wide + by));
  localStorage.setItem("comic width", wide);
  const { at } = comic;
  view.style.setProperty("--wide", `${wide}%`);
  view.children[at - 1].scrollIntoView();
}
function onward(on) {
  if (comic.mode === "half") return turn(on);
  const left = on ? view.scrollHeight - view.clientHeight - view.scrollTop : view.scrollTop;
  if (comic.mode === "strip" || left > 5) return view.scrollBy({ top: (on ? 0.85 : -0.85) * view.clientHeight, behavior: "smooth" });
  turn(on);
}
const bare = (on = !box.classList.contains("bare")) => box.classList.toggle("bare", on);
function fill() {
  document.fullscreenElement ? document.exitFullscreen() : box.requestFullscreen().catch(() => bare());
}
document.addEventListener("fullscreenchange", () => {
  bare(Boolean(document.fullscreenElement));
  $("#pages-full").textContent = document.fullscreenElement ? "Leave full screen" : "Full screen";
  view.focus();
});
box.addEventListener("mousemove", (event) => box.classList.toggle("peek", event.clientY < 70 || event.clientY > box.clientHeight - 80));
view.addEventListener("click", (event) => {
  if (!comic || event.target.closest("button, a")) return;
  const side = event.clientX / view.clientWidth;
  if (comic.mode === "strip" || (side > 0.35 && side < 0.65)) return void bare();
  turn((side > 0.5) !== comic.right);
});
addEventListener("keydown", (event) => {
  if (box.hidden || event.ctrlKey || event.altKey || event.metaKey) return;
  if (event.key === "Escape") return void (document.fullscreenElement || (location.hash = $("#pages-back").hash));
  if (!comic || event.target.closest?.("select, input") || (event.target.closest?.("button, a") && [" ", "Enter"].includes(event.key))) return;
  const right = comic.right && comic.mode !== "strip";
  const act = { ArrowLeft: () => turn(right), ArrowRight: () => turn(!right), PageDown: () => onward(true), PageUp: () => onward(false), " ": () => onward(!event.shiftKey),
    Home: () => jump(1), End: () => jump(comic.count), f: fill }[event.key];
  if (!act) return;
  event.preventDefault();
  act();
});
modes.addEventListener("change", () => choose("mode", modes.value));
ways.addEventListener("change", () => choose("right", ways.value === "right"));
fits.addEventListener("change", () => choose("fit", fits.value));
slider.addEventListener("input", () => { $("#pages-count").textContent = `${slider.value} of ${comic.count}`; });
slider.addEventListener("change", () => { jump(Number(slider.value)); view.focus(); });
$("#pages-before").addEventListener("click", () => turn(false));
$("#pages-after").addEventListener("click", () => turn(true));
$("#volume-before").addEventListener("click", () => other(0));
$("#volume-after").addEventListener("click", () => other(1));
$("#pages-narrower").addEventListener("click", () => widen(-10));
$("#pages-wider").addEventListener("click", () => widen(10));
$("#pages-full").addEventListener("click", fill);
addEventListener("pagehide", () => { if (comic) keep(); });
})();
