"use strict";
{
  let all = null, names = [], known = false, changed = false, now = new Map(), audible = new Map(), begun = new Set();
  const groups = window.Groups;
  const link = (one) => groups.link({ franchise: one.id });
  const mine = (one) => one.books.map((id) => byId.get(id)).filter(Boolean);
  const inPart = (some) => some.filter((book) => !part || PARTS[part].holds(book));
  const read = (some) => some.filter((book) => book.read === "yes").length;
  const seriesIn = (some) => new Set(some.map((book) => (book.series ? `${book.series}|${book.language}` : null)).filter(Boolean)).size;
  const volumes = (one) => [...new Set(partsOf(one).map((item) => byId.get(item.book)).filter(Boolean))];
  const comicsOf = (id) => (part ? [] : (series ?? []).filter((one) => one.franchise_id === id));
  const comicFacts = (some) => { const all = some.flatMap(volumes); return some.length ? `${many(some.length, "comic")} with ${many(all.length, "file")}${read(all) ? `, ${short(read(all))} read` : ""}` : null; };
  const readOf = ({ one, every }) => Math.max(read(every), one.read ?? 0);
  const facts = (some, one) => [many(some.length, wordOf()), seriesIn(some) ? `${seriesIn(some)} series` : null, one.read ? `${many(one.read, "different title")} read` : read(some) ? `${read(some)} read` : null].filter(Boolean).join(", ");
  const ORDERS = {
    title: (a, b) => compare(a.one.name, b.one.name),
    most: (a, b) => b.every.length - a.every.length || ORDERS.title(a, b),
    read: (a, b) => readOf(b) - readOf(a) || ORDERS.most(a, b),
  };
  const SHOW = {
    "": ["Everything", () => true],
    read: ["Read something of", (each) => readOf(each) > 0],
    unread: ["Nothing read yet", (each) => !readOf(each)],
    unsure: ["With unsure books", ({ some, comics }) => [...some, ...comics].some((one) => one.franchise_from === "unsure")],
    now: ["Reading now", (each) => each.now.length > 0],
    begun: ["Begun, not finished", (each) => each.now.length > 0 || begun.has(each.one.id)],
    both: ["Books and comics", ({ some, comics }) => some.length > 0 && comics.length > 0],
  };
  groups.franchises = {
    sorts: { title: "Name", most: "Most books", read: "Most read" },
    async load() {
      if (!part) await loadSeries();
      [now, audible, begun] = await window.Reads.now();
      if (all && !changed) return;
      const answer = await fetch("franchises.json");
      if (!answer.ok) throw new Error(answer.status);
      const got = await answer.json();
      for (const one of got.franchises) one.text = plain([one.name, ...(one.also ?? [])].join(" "));
      [all, names, known, changed] = [got.franchises, got.names, Boolean(got.made), false];
    },
    show(wanted) {
      const free = { ...wanted, words: [] }, fitting = [];
      for (const one of everything()) {
        const named = wanted.words.every((word) => one.text.includes(word)), fits = (book) => matches(book, named ? free : wanted);
        const some = mine(one).filter(fits), comics = comicsOf(one.id).filter((other) => volumes(other).some(fits));
        if (some.length || comics.length) fitting.push({ one, some, comics, every: [...some, ...comics.flatMap(volumes)], now: [...some, ...comics.flatMap(volumes)].filter((book) => now.has(book)), there: some.filter((book) => audible.has(book) && !now.has(book)) });
      }
      form.elements.show.replaceChildren(...Object.entries(SHOW).filter(([value]) => value !== "both" || !part).map(([value, [name, test]]) => make("option", { value }, `${name} (${fitting.filter(test).length})`)));
      form.elements.show.value = SHOW[wanted.show] ? wanted.show : "";
      const chosen = fitting.filter((SHOW[wanted.show] ?? SHOW[""])[1]).sort(ORDERS[wanted.sort] ?? ORDERS.title);
      found = [...new Set(chosen.flatMap((each) => each.every))];
      $("#count").textContent = chosen.length ? `${many(chosen.length, "franchise")} with ${together(chosen)}` : "No franchises found. Try fewer words or filters.";
      $("#groups-hint").textContent = known ? "Series and single books that take place in the same world. This comes from Wikidata, and for comics also from MangaBaka, which do not know every world. On a book's page you can say what it belongs to."
        : "The list of franchises is not on this computer yet. On a book's page you can say what it belongs to.";
      $("#groups").replaceChildren(...chosen.slice(0, shown).map(({ one, some, comics, every, now: open, there }) => {
        const told = (word, books, far) => (books.length ? make("span", { class: "facts now" }, `${word}: ${books.slice(0, 2).map((book) => `${book.title || book.files[0]?.name}, ${far.get(book)}`).join("; ")}${books.length > 2 ? ` and ${books.length - 2} more` : ""}`) : null);
        const first = every.find(coverOf) ?? every[0];
        return make("li", {}, make("a", { href: link(one) }, picture(coverOf(first)?.id, one.name), make("span", { class: "title" }, one.name), some.length ? make("span", { class: "facts" }, facts(some, one)) : null, comics.length ? make("span", { class: "facts" }, comicFacts(comics)) : null, told("Now", open, now), told("Begun at Audible", there, audible)));
      }));
      return chosen.length;
    },
    find: (id) => everything().find((one) => one.id === id),
    page(one) {
      const every = mine(one), some = inPart(every), rest = every.filter((book) => !some.includes(book)), unsure = some.filter((book) => book.franchise_from === "unsure").length;
      const comics = comicsOf(one.id), whole = [...some, ...comics.flatMap(volumes)];
      return [make("div", { class: "found" }, make("h2", {}, one.name), whole.length ? groups.selectAll(whole) : null),
        make("p", { class: "facts" }, "In your library: ", [some.length ? facts(some, one) : null, comicFacts(comics)].filter(Boolean).join(" · "), unsure ? ` · ${short(unsure)} unsure, which you can confirm or change on the book's page` : ""),
        some.length ? booksOf(one, some, comics.length > 0) : null, comics.length ? window.ComicGroups.world(one.id, comics, some.length > 0) : null, ...groups.rest(rest)];
    },
  };
  function everything() {
    const there = new Set((all ?? []).map((one) => one.id)), more = new Map();
    if (!part) for (const one of series ?? []) if (one.franchise_id && !there.has(one.franchise_id)) more.set(one.franchise_id, { id: one.franchise_id, name: one.franchise, books: [], text: plain(one.franchise) });
    return [...(all ?? []), ...more.values()];
  }
  function together(chosen) {
    const some = new Set(chosen.flatMap((each) => each.some)), comics = new Set(chosen.flatMap((each) => each.comics));
    return [some.size || !comics.size ? many(some.size, wordOf()) : null, comics.size ? `${short(comics.size)} series of comics` : null].filter(Boolean).join(" and ");
  }
  const askFor = async (address, id) => { const answer = await fetch(`${address}?${new URLSearchParams({ id })}`); if (!answer.ok) throw new Error(answer.status); return answer.json(); };
  const titled = (name, titles) => (titles ? [make("h3", {}, name)] : []);
  function booksOf(one, some, titles) {
    const place = make("div", {}, make("p", { class: "hint", role: "status" }, "Reading…"));
    const at = (book) => Number.parseFloat(book.number ?? "") || Infinity;
    const order = (a, b) => (a.series ? 0 : 1) - (b.series ? 0 : 1) || compare(a.series ?? "", b.series ?? "") || (at(a) === at(b) ? 0 : at(a) - at(b)) || ORDER.title(a, b);
    const lines = (books) => groups.series.among(new Set(books));
    const plainly = () => [...(lines(some).length ? [make("h3", {}, "Series"), make("ul", { class: "others" }, ...lines(some).map((each) => groups.series.line(each)))] : []), ...groups.byLanguage(some, order)];
    askFor("franchise.json", one.id).then((got) => {
      if (!got.works.length) return place.replaceChildren(...plainly());
      const rest = new Set(got.rest), left = some.filter((book) => rest.has(book.id));
      const more = (code) => {
        const those = (books) => books.filter((book) => !code || book.language === code), unknown = those(left), there = lines(those(some)).filter((each) => !each.about && (!code || each.languages.includes(code)));
        return [...(unknown.length ? [make("h3", {}, "In your library, but not in this list"), make("ul", { class: "cards small" }, ...unknown.sort(order).map((book) => groups.tile(book)))] : []),
          ...(there.length ? [make("details", code ? { open: "" } : {}, make("summary", {}, `Series in your library (${there.length})`), make("ul", { class: "others" }, ...there.map((each) => groups.series.line(each))))] : [])];
      };
      place.replaceChildren(...titled("Books", titles), Completion.show(groups.itemsOf(got.works), { series: got.series, more, open: (id, code) => { const series = groups.series.find(id); return series ? groups.series.link(series, code) : null; } }),
        make("p", { class: "hint" }, "Which books belong to it comes from ", make("a", { href: /^Q\d+$/.test(one.id) ? `https://www.wikidata.org/wiki/${one.id}` : "https://www.wikidata.org", target: "_blank", rel: "noopener noreferrer" }, "Wikidata"),
          ", and the languages and covers of missing ones from Open Library. Neither is complete, so a book or a translation can exist that is not told of here."), groups.toldBy(got.works));
    }).catch(() => place.replaceChildren(...plainly()));
    return place;
  }
  groups.franchiseOf = (book) => {
    const place = make("span", {}), said = make("span", { class: "hint", role: "status" });
    const volumes = book.series ? books.filter((other) => other.series === book.series && other.language === book.language && other.type !== "comic") : [];
    async function say(name, some) {
      const answer = await send("franchise", { books: some.map((each) => each.id), name });
      if (answer.problem) return void (said.textContent = ` ${answer.problem}`);
      for (const [id, what] of Object.entries(answer.books)) Object.assign(byId.get(id), what);
      changed = true;
      tell();
    }
    function tell() {
      const from = { you: " chosen by you ", unsure: " unsure " }[book.franchise_from] ?? " ";
      said.textContent = "";
      place.replaceChildren(book.franchise ? make("a", { href: groups.link({ franchise: book.franchise_id }) }, book.franchise) : "None", make("span", { class: "hint" }, from),
        ...(book.franchise_from === "unsure" ? [button("That is right", () => say(book.franchise, [book])), " "] : []), button("Change", write), said);
    }
    async function write() {
      if (!(await groups.load("franchises"))) return;
      const field = make("input", { type: "text", list: "franchise-names", maxlength: "100", placeholder: "Name of the franchise", "aria-label": `Franchise of ${book.title}` }), whole = make("input", { type: "checkbox" });
      const some = () => (whole.checked ? volumes : [book]);
      const box = make("form", { class: "belongs" }, field, make("button", {}, "Keep"), book.franchise ? button("None", () => say("-", some())) : null,
        book.franchise_from === "you" ? button("Take my choice back", () => say(null, some())) : null, button("Cancel", tell),
        volumes.length > 1 ? make("label", {}, whole, ` for all ${volumes.length} books of ${book.series}`) : null,
        make("datalist", { id: "franchise-names" }, ...[...new Set([...all.map((one) => one.name), ...names])].sort(compare).map((value) => make("option", { value }))), said);
      field.value = book.franchise ?? "";
      whole.checked = volumes.length > 1;
      box.addEventListener("submit", (event) => { event.preventDefault(); if (field.value.trim()) say(field.value.trim(), some()); });
      place.replaceChildren(box);
      field.focus();
    }
    tell();
    return place;
  };
}
