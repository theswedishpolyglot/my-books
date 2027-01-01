"use strict";
const comicForm = $("#comic-filters");
let series = null, comicsRead = {}, places = {}, comicsShown = STEP, comicQuery = "", comicFrom = "", comicsBefore = "";
const countIn = (spans) => spans.reduce((sum, [first, last]) => sum + last - first + 1, 0);
const volumesOf = (one) => [...one.volumes, ...one.bundles].sort((a, b) => a.number - b.number);
const chaptersGone = (one) => [...one.bundles.flatMap((bundle) => bundle.missing), ...one.missing_chapters].sort((a, b) => a[0] - b[0]);
const missingOf = (one) => countIn(one.missing) + countIn(chaptersGone(one));
const spanName = ([first, last]) => (first === last ? String(first) : `${first}–${last}`);
const spansName = (spans, most = 8) => spans.slice(0, most).map(spanName).join(", ") + (spans.length > most ? " and more" : "");
const gapsName = (spans, word, most, all = countIn(spans)) => `${many(all, word)} missing${all > countIn(spans) ? ", among them" : ":"} ${countIn(spans) === 1 ? "number" : "numbers"} ${spansName(spans, most)}`;
const numberName = (item) => spanName([item.number, item.last ?? item.number]);
const holds = (one) => [one.volumes.length ? many(one.volumes.length, "volume") : null, one.bundles.length ? `${many(one.bundles.length, "volume")} from chapters` : null, one.chapters.length ? many(one.chapters.length, "chapter") : null,
  one.other.length ? `${short(one.other.length)} without a number` : null].filter(Boolean).join(", ");
const partsOf = (one) => [...volumesOf(one).flatMap((item) => item.parts ?? item), ...one.chapters, ...one.other];
const seriesLink = (one) => "#comics?" + new URLSearchParams({ series: one.id });
const keyOf = (one) => one.id.split("|")[0];
function bySeries(some) {
  const found = new Map();
  for (const one of some) found.set(keyOf(one), [...(found.get(keyOf(one)) ?? []), one]);
  return [...found.values()];
}
const COMIC_SHOW = {
  "": ["Everything", () => true],
  gaps: ["With missing numbers", (one) => missingOf(one) > 0],
  whole: ["Without gaps", (one) => missingOf(one) === 0 && volumesOf(one).length + one.chapters.length > 0],
  chapters: ["Only single chapters", (one) => one.chapters.length > 0 && !volumesOf(one).length],
};
const COMIC_ORIGINS = { manga: "Manga, Japan", manhwa: "Manhwa, Korea", manhua: "Manhua, China and Taiwan", western: "Western" };
const COMIC_ORDER = {
  title: (a, b) => compare(a.series, b.series) || compare(languageName(a.language), languageName(b.language)),
  most: (a, b) => volumesOf(b).length - volumesOf(a).length || b.chapters.length - a.chapters.length,
  missing: (a, b) => missingOf(b) - missingOf(a),
};
const COMIC_SORTS = { title: "Title", most: "Most volumes", missing: "Most missing" };
const usualComicSort = ({ view, sort }) => (view === "titles" ? (sort in window.ComicTitles.sorts ? sort : "title") : window.ComicGroups.is(view) ? (sort in window.ComicGroups.sorts ? sort : "most") : sort in COMIC_SORTS ? sort : "title");
function partSpans(one, spans) {
  const read = new Set(comicsRead[keyOf(one)]?.[one.language]), parts = { read: [], not: [] };
  for (const [first, last] of spans) for (let number = first; number <= last; number++) {
    const part = parts[read.has(number) ? "read" : "not"], before = part.at(-1);
    if (before?.[1] === number - 1) before[1] = number; else part.push([number, number]);
  }
  return parts;
}
const READ_AWAY = "Not in your library, but read:";
function missingLines(one) {
  const line = (word, spans) => (spans.length ? make("span", { class: "gap" }, gapsName(spans, word)) : null);
  const { read, not } = partSpans(one, one.missing);
  return [line("volume", not), read.length ? make("span", { class: "facts" }, `${READ_AWAY} ${spansName(read)}`) : null, line("chapter", chaptersGone(one))];
}
function afterLast(one) {
  if (!one.known) return null;
  const items = one.known.chapters ? one.chapters : volumesOf(one);
  const have = Math.floor(Math.max(0, ...items.map((item) => item.last ?? item.number))), { here = 0, original = 0 } = one.known;
  if (!items.length) return null;
  return { here: here > have ? [have + 1, here] : null, original: original > Math.max(have, here) ? [Math.max(have, here) + 1, original] : null };
}
const editionName = (one) => `edition with ${one.known.edition} volumes`;
function afterCell(one) {
  const after = afterLast(one);
  if (!after) return make("td", { class: "none" }, "Not known");
  if (one.known.edition) return make("td", {}, `Nothing, if it is the ${editionName(one)}`);
  if (!after.here && !after.original) return make("td", {}, one.known.running ? "Nothing newer known" : "Nothing, it is complete");
  return make("td", {}, after.here ? make("span", { class: "gap" }, spanName(after.here)) : null, after.original ? make("small", {}, `${spanName(after.original)} in the original edition`) : null);
}
const comesAfter = (one) => { const after = afterLast(one); return Boolean(after?.here || after?.original); };
function shareOf(one) {
  const have = volumesOf(one).length, all = one.known?.chapters ? 0 : one.known?.here;
  return have && all > have && !one.other.length ? `${short(have)} of ${many(all, "volume")}` : holds(one);
}
function seriesCard(some) {
  const items = some.flatMap(partsOf), first = items.find((item) => covers.has(item.file)) ?? items[0], [one] = some;
  const whole = series.filter((other) => keyOf(other) === keyOf(one)).length === some.length;
  const lines = [...some].sort(COMIC_ORDER.most).flatMap((each) => [make("span", { class: "facts" }, `${languageName(each.language)}: ${shareOf(each)}`), ...missingLines(each)]);
  return make("li", {}, make("a", { href: seriesLink(whole || some.length > 1 ? { id: keyOf(one) } : one) }, picture(first.file, one.series), make("span", { class: "title" }, one.series), ...lines));
}
function haveName(items) {
  const spans = [];
  for (const { number, last = number } of items) {
    const before = spans.at(-1);
    if (before && number <= Math.floor(before[1]) + 1) before[1] = Math.max(before[1], last); else spans.push([number, last]);
  }
  return spansName(spans, Infinity);
}
const gapCell = (one, { not, read }) => make("td", {}, make("span", { class: "gap" }, spansName(not, Infinity) || "–"), read.length ? make("small", {}, `${READ_AWAY} ${spansName(read, Infinity)}`) : null);
function gapRow(one) {
  const volumes = volumesOf(one), both = volumes.length > 0 && one.chapters.length > 0;
  const chapters = [...one.bundles.flatMap((bundle) => bundle.parts), ...one.chapters].sort((a, b) => a.number - b.number);
  const all = [["volume", volumes, one.missing], ["chapter", chapters, chaptersGone(one)]].filter(([, items]) => items.length);
  const lines = all.filter(([, , spans], i) => !i || spans.length);
  return lines.map(([kind, items, spans], i) => make("tr", i ? { class: "part" } : {},
    make("th", { scope: "row" }, i ? "" : make("a", { href: seriesLink(one) }, one.series), !i && one.also ? make("small", {}, one.also) : null),
    make("td", {}, `${kind === "volume" ? "Volumes" : both ? "Single chapters" : "Chapters"} ${haveName(items)}`),
    gapCell(one, kind === "volume" ? partSpans(one, spans) : { not: spans, read: [] }),
    i ? make("td") : afterCell(one)));
}
function gapList(some, unknown) {
  const languages = new Map();
  for (const one of some) languages.set(one.language, [...(languages.get(one.language) ?? []), one]);
  const total = (list) => {
    const volumes = countIn(list.flatMap((one) => partSpans(one, one.missing).not)), chapters = countIn(list.flatMap(chaptersGone)), later = list.filter(comesAfter).length;
    const between = [volumes ? many(volumes, "volume") : null, chapters ? many(chapters, "chapter") : null].filter(Boolean).join(" and ");
    return [between ? `${between} missing in between` : null, later ? `${short(later)} with something newer` : null].filter(Boolean).join(", ");
  };
  const lists = [...languages].sort((a, b) => b[1].length - a[1].length || compare(languageName(a[0]), languageName(b[0])));
  $("#comic-gaps").replaceChildren(...lists.map(([code, list]) => make("details", { open: "" },
    make("summary", {}, languageName(code), make("small", {}, `${short(list.length)} series: ${total(list)}`)),
    make("div", { class: "scroll" }, make("table", {}, make("thead", {}, make("tr", {}, ...["Series", "You have", "Missing in between", "After your last one"].map((name) => make("th", { scope: "col" }, name)))),
      make("tbody", {}, ...list.flatMap(gapRow)))))),
    ...(unknown.length ? [make("details", {}, make("summary", {}, "No gaps, but not known whether more came out", make("small", {}, `${short(unknown.length)} series`)),
      make("p", {}, ...unknown.flatMap((one, i) => [i ? ", " : "", make("a", { href: seriesLink(one) }, one.series), ` (${languageName(one.language)})`])))] : []));
  return total(some);
}
const COMIC_FINDS = ["new", "discover", "find-franchises", "find-creators"];
function comicViews(wanted) {
  $("#comic-new").hidden = $("#comic-discover").hidden = $("#comic-group").hidden = true;
  return COMIC_FINDS.includes(wanted.view);
}
function comicList(wanted) {
  comicViews(wanted);
  const gapsOnly = wanted.view === "missing", grouped = window.ComicGroups.is(wanted.view);
  $("#comic-list").hidden = false;
  $("#comic-one").hidden = true;
  const single = wanted.view === "titles", own = { role: wanted.view === "creators", kind: single, read: single };
  for (const [name, here] of Object.entries(own)) {
    comicForm.elements[name].parentElement.hidden = !here;
    if (!here) comicForm.elements[name].replaceChildren();
  }
  $("#comic-titles").hidden = !single;
  if (!single) {
    $("#comic-titles").replaceChildren();
    $("#comic-titles-select").hidden = true;
  }
  const words = plain(wanted.q).split(/\s+/).filter(Boolean);
  if (single) {
    comicForm.elements.show.parentElement.hidden = $("#comic-cards").hidden = true;
    $("#comic-gaps").replaceChildren();
    return window.ComicTitles.show(wanted, words);
  }
  const fits = (one, except) => (except === "language" || !wanted.language || (one.language || NONE) === wanted.language)
    && (except === "origin" || !wanted.origin || (one.origin || NONE) === wanted.origin) && (!gapsOnly || missingOf(one) > 0 || comesAfter(one)) && (except === "show" || gapsOnly || COMIC_SHOW[wanted.show]?.[1](one) !== false) && (except === "words" || words.every((word) => one.text.includes(word)));
  const fill = (name, options) => {
    comicForm.elements[name].replaceChildren(...options.map(([value, text]) => make("option", { value }, text)));
    comicForm.elements[name].value = wanted[name] || "";
  };
  const spoken = new Map(wanted.language ? [[wanted.language, 0]] : []);
  for (const one of series) if (fits(one, "language")) spoken.set(one.language || NONE, (spoken.get(one.language || NONE) || 0) + 1);
  fill("language", [["", "Any"], ...[...spoken].sort((a, b) => b[1] - a[1]).map(([code, n]) => [code, `${languageName(code)} (${n})`])]);
  fill("origin", [["", "Any"], ...[...Object.entries(COMIC_ORIGINS), [NONE, "Not known"]].map(([value, name]) => [value, `${name} (${bySeries(series.filter((one) => fits(one, "origin") && (one.origin || NONE) === value)).length})`])]);
  fill("show", Object.entries(COMIC_SHOW).map(([value, [name, test]]) => [value, `${name} (${bySeries(series.filter((one) => fits(one, "show") && test(one))).length})`]));
  fill("sort", Object.entries(grouped ? window.ComicGroups.sorts : COMIC_SORTS));
  comicForm.elements.sort.value = usualComicSort(wanted);
  if (grouped) {
    comicForm.elements.show.parentElement.hidden = $("#comic-cards").hidden = false;
    $("#comic-gaps").replaceChildren();
    return window.ComicGroups.show(wanted, series.filter((one) => fits(one, "words")), words);
  }
  const some = series.filter((one) => fits(one)).sort(COMIC_ORDER[wanted.sort] ?? COMIC_ORDER.title);
  const sum = (field) => some.reduce((all, one) => all + one[field].length, 0);
  comicForm.elements.show.parentElement.hidden = gapsOnly;
  $("#comic-cards").hidden = gapsOnly;
  $("#comic-gaps").replaceChildren();
  $("#comic-hint").replaceChildren(...(!gapsOnly ? ["Missing means a gap below the highest number you have. What came out after it is under \"What is missing\"."]
    : !series.some((one) => one.known) ? ["These are the gaps below the highest number you have. Whether more came out after your last one is not known here, so a series that is not in this list can still be incomplete."]
      : ["Gaps come from your files. What came out after your last one comes from ", make("a", { href: "https://mangabaka.org", target: "_blank", rel: "noopener noreferrer" }, "MangaBaka"),
        ": it is the highest volume known there in that language, and the number of the original edition where that goes further. Another edition, such as a deluxe one, can be numbered differently. Which chapters a volume holds comes from ",
        make("a", { href: "https://en.wikipedia.org", target: "_blank", rel: "noopener noreferrer" }, "Wikipedia"), "."]));
  if (gapsOnly) {
    const unknown = series.filter((one) => !missingOf(one) && !afterLast(one) && (volumesOf(one).length || one.chapters.length)
      && (!wanted.language || (one.language || NONE) === wanted.language) && (!wanted.origin || (one.origin || NONE) === wanted.origin) && words.every((word) => one.text.includes(word))).sort(COMIC_ORDER.title);
    const total = gapList(some, unknown);
    $("#comic-count").textContent = some.length ? `${short(some.length)} series: ${total}` : "Nothing missing was found.";
    $("#comic-more").hidden = true;
    return;
  }
  const shown = bySeries(some);
  $("#comic-count").textContent = !series.length ? "There are no comics in the library yet."
    : some.length ? `${short(shown.length)} series, ${many(sum("volumes"), "volume")} and ${many(sum("chapters"), "single chapter")}` : "Nothing found. Try fewer words or filters.";
  $("#comic-cards").replaceChildren(...shown.slice(0, comicsShown).map(seriesCard));
  $("#comic-more").hidden = shown.length <= comicsShown;
}
function partLink(item) {
  const book = byId.get(item.book);
  return book ? openLink(book, book.files.find((file) => file.id === item.file)) : `#book?id=${item.book}`;
}
const begun = (id) => (places[id]?.page < places[id]?.of ? `Page ${places[id].page} of ${places[id].of}` : null);
const looseName = (item) => byId.get(item.book)?.title || item.title;
async function loadSeries() {
  if (series) return;
  const answer = await fetch("series.json");
  if (!answer.ok) throw new Error(answer.status);
  const { series: some, read = {} } = await answer.json();
  for (const one of some) {
    one.names = plain([one.series, one.also, one.author, one.franchise, ...[...one.writers, ...one.artists].map((each) => each.name), ...one.publishers.flatMap((each) => [each.name, each.own])].filter(Boolean).join(" "));
    one.titles = plain([one.series, one.also, ...partsOf(one).map((item) => item.title)].filter(Boolean).join(" "));
    one.text = [one.titles, plain([one.author, one.franchise, ...[...one.writers, ...one.artists].map((each) => each.name), ...one.publishers.flatMap((each) => [each.name, each.own])].filter(Boolean).join(" "))].join(" ");
  }
  for (const same of bySeries(some)) { const text = same.map((one) => one.text).join(" "); for (const one of same) one.text = text; }
  comicsRead = read;
  series = some;
}
async function startOver(ids, name, line = $("#comics-reset"), again = goOn) {
  const before = ids.filter((id) => places[id]).map((id) => [id, places[id]]);
  const undo = make("button", { type: "button" }, "Undo");
  for (const [id] of before) {
    if (!(await send("comic-forget", { id })).kept) return void (line.textContent = "This could not be reset. Close the library and open it again.");
    delete places[id];
  }
  again();
  undo.addEventListener("click", async () => {
    for (const [id, place] of before) {
      if (!places[id] && !(await send("comic-place", { id, ...place })).kept) return void (line.textContent = "This could not be undone.");
      places[id] ??= place;
    }
    line.replaceChildren();
    again();
  });
  line.replaceChildren(`${name} starts from the beginning again. `, undo);
  undo.focus();
}
function begunComics() {
  const volumes = new Map((series ?? []).flatMap((one) => volumesOf(one).filter((item) => item.parts).flatMap((item) => item.parts.map((part) => [part.file, { one, item }]))));
  const some = new Map();
  for (const id of Object.keys(places).filter((id) => byFile.has(id)).sort((a, b) => places[b].read - places[a].read)) {
    const { one, item } = volumes.get(id) ?? {}, book = byFile.get(id), { page, of, read } = places[id];
    if (readSince(book, read)) { if (item) some.set(item, null); continue; }
    if (!item) {
      if (begun(id)) some.set(id, { ids: [id], picture: id, name: book.title || book.files[0].name, reached: begun(id), share: page / of, read, href: `#pages?file=${id}` });
      continue;
    }
    if (some.has(item)) continue;
    const at = item.parts.findIndex((part) => part.file === id), next = item.parts[at + 1];
    const reached = begun(id) ? `Chapter ${numberName(item.parts[at])}, ${begun(id).toLowerCase()}` : next ? `Chapter ${numberName(next)}` : null;
    some.set(item, reached && { ids: item.parts.map((part) => part.file), picture: item.parts[0].file, name: `${one.series} ${numberName(item)}`, reached, share: (at + page / of) / item.parts.length, read, href: `#pages?file=${item.parts[0].file}&whole=1` });
  }
  return [...some.values()].filter(Boolean);
}
function goOn() {
  const shown = begunComics().slice(0, 6);
  const now = new URLSearchParams(comicQuery);
  $("#comics-begun").hidden = !shown.length || now.has("q") || !["titles", null].includes(now.get("view"));
  $("#comics-begun ul").replaceChildren(...shown.map((each) => {
    const reset = make("button", { type: "button", "aria-label": `Reset ${each.name}`, title: "Take it off this list and start from the beginning next time" }, "Reset");
    reset.addEventListener("click", () => startOver(each.ids, each.name));
    return make("li", {}, make("a", { href: each.href }, picture(each.picture, each.name), make("span", { class: "title" }, each.name), make("span", { class: "facts" }, each.reached)), reset);
  }));
}
async function comics(query, stay = false) {
  if ($("#back").hash.startsWith("#reads")) comicsBefore = $("#back").hash;
  if (!/[?&](?:series|of)=/.test(location.hash)) comicsBefore = "";
  $("#back").href = location.hash;
  if (comicViews(Object.fromEntries(new URLSearchParams(query)))) {
    $("#comic-list").hidden = $("#comic-one").hidden = true;
    if (stay) return;
    comicFrom = comicQuery = query;
    return openDiscover(query);
  }
  if (!series) $("#comic-count").textContent = "Sorting the comics…";
  try {
    await window.placeKept;
    [places] = await Promise.all([fetch("comic-places.json").then((answer) => answer.json()), loadSeries()]);
  } catch { return void ($("#comic-count").textContent = "This could not be fetched. Check the connection and try again. What is new in the app comes here when the laptop has sent it."); }
  if (!window.Lists) await new Promise((done) => document.addEventListener("DOMContentLoaded", done, { once: true }));
  if ($("#comics").hidden || (location.hash.split("?")[1] ?? "") !== query) return;
  const wanted = Object.fromEntries(new URLSearchParams(query)), same = wanted.series ? series.filter((one) => keyOf(one) === wanted.series.split("|")[0]) : [];
  loadNew().catch(() => {});
  if (same.length) { window.ComicSeries.show(same, wanted.series.split("|")[1]); return void (stay || scrollTo(0, 0)); }
  if (wanted.of && window.ComicGroups.is(wanted.view) && window.ComicGroups.page(wanted.view, wanted.of)) {
    $("#comic-list").hidden = $("#comic-one").hidden = true;
    $("#comic-group").hidden = false;
    comicFrom = query;
    return void (stay || scrollTo(0, 0));
  }
  comicForm.elements.q.value = wanted.q ?? "";
  comicForm.elements.view.value = wanted.view ?? "";
  comicFrom = comicQuery = wanted.series ? "" : query;
  comicList({ q: "", show: "", language: "", origin: "", ...wanted });
  goOn();
}
addEventListener("hashchange", ({ oldURL }) => {
  const [page, query = ""] = new URL(oldURL).hash.split("?"), before = new URLSearchParams(query);
  if (page === "#comics" && before.has("of") && before.get("of") === new URLSearchParams(comicFrom).get("of")) comicFrom = query;
});
comicForm.addEventListener("submit", (event) => event.preventDefault());
comicForm.addEventListener("reset", (event) => {
  event.preventDefault();
  const { view } = comicForm.elements;
  location.hash = view.value ? `#comics?view=${view.value}` : "#comics";
});
comicForm.addEventListener("input", () => {
  const wanted = Object.fromEntries(new FormData(comicForm));
  comicsShown = STEP;
  comicFrom = comicQuery = String(new URLSearchParams(Object.entries(wanted).filter(([name, value]) => value && !(name === "sort" && value === usualComicSort({ view: wanted.view })))));
  history.replaceState(null, "", `#comics${comicQuery ? "?" + comicQuery : ""}`);
  $("#back").href = location.hash;
  comicList(wanted);
  goOn();
});
$("#comic-more").addEventListener("click", () => { comicsShown += STEP; comicList(Object.fromEntries(new FormData(comicForm))); });
document.addEventListener("covers", () => { if (series && !$("#comics").hidden) comics(location.hash.split("?")[1] ?? "", true); });
