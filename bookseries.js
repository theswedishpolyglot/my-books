"use strict";
window.Groups = {};
{
  let all = null, by = new Map(), known = false, whole = {}, every = [], sums = new Map();
  const groups = window.Groups;
  const booksOf = (one) => [...one.books.flatMap((book) => [book.id, ...(book.more ?? [])]), ...(one.whole ?? [])].map((id) => byId.get(id)).filter(Boolean);
  groups.link = (what) => "#group?" + new URLSearchParams({ ...what, ...(part ? { in: part } : {}) });
  const link = (one, code) => groups.link({ series: one.id, ...(code ? { l: code } : {}) });
  function inPart(one) {
    if (!part) return one;
    const holds = (id) => byId.has(id) && PARTS[part].holds(byId.get(id)), books = [], missing = [...one.missing];
    for (const book of one.books) {
      const some = [book.id, ...(book.more ?? [])].filter(holds);
      if (some.length) books.push({ ...book, id: some[0], more: some.slice(1) });
      else if (byId.has(book.id)) missing.push({ ...book, there: true });
    }
    const whole = one.whole?.filter(holds), at = (book) => (book.number == null ? Infinity : Number(book.number));
    return { ...one, books, missing: missing.sort((a, b) => at(a) - at(b) || 0), whole: whole?.length ? whole : undefined };
  }
  const read = (one) => one.books.filter((book) => [book.id, ...(book.more ?? [])].some((id) => byId.get(id)?.read === "yes")).length;
  const holds = (one) => [one.books.length ? (one.of ? `${one.of - one.missing.length} of ${many(one.of, wordOf())}` : many(one.books.length, wordOf())) : null,
    one.whole ? many(one.whole.length, "collection") : null, read(one) ? `${read(one)} read` : null].filter(Boolean).join(", ");
  function spansOf(some) {
    const spans = [];
    for (const number of some.flatMap((book) => { const [from, to = from] = String(book.number ?? "").split("-").map(Number.parseFloat); return Number.isFinite(from) ? Array.from({ length: Math.max(1, to - from + 1) }, (_, i) => from + i) : []; })) spans.at(-1)?.[1] === number - 1 ? (spans.at(-1)[1] = number) : spans.push([number, number]);
    return spans;
  }
  groups.itemsOf = (works) => works.map((work) => {
    const every = work.books.map((each) => ({ ...each, book: byId.get(each.id) })).filter((each) => each.book), some = every.filter(({ book }) => !part || PARTS[part].holds(book)), away = every.filter((each) => !some.includes(each));
    return {
      title: work.title, year: work.date?.slice(0, 4), of: work.of ?? {}, read: work.read, aside: work.aside, by: work.by, extra: work.beside, section: work.section, rank: work.editions, key: work.key, mark: work.mark, listed: work.listed,
      site: /^Q\d+$/.test(work.id) ? `https://www.wikidata.org/wiki/${work.id}` : /^OL\d+W$/.test(work.id) ? `https://openlibrary.org/works/${work.id}` : null,
      languages: Object.fromEntries(Object.entries(work.languages).map(([code, one]) => [code, one.title])),
      covers: Object.fromEntries(Object.entries(work.languages).filter(([, one]) => one.cover).map(([code, one]) => [code, Completion.cover(one.cover)])),
      have: some.map(({ book, part: volume, whole }) => copyOf(book, { part: volume, note: whole ? "In a collection" : null })),
      elsewhere: (code) => (away.some(({ book }) => !code || book.language === code) ? groups.otherwise() : null),
    };
  });
  const LIBRARIES = { "libris.kb.se": ["Libris"], "nlv.gov.vn": ["the National Library of Vietnam"], "ndlsearch.ndl.go.jp": ["the National Diet Library of Japan", "https://creativecommons.org/licenses/by/4.0/", "CC BY 4.0"] };
  groups.toldBy = (works) => {
    const from = [...new Set(works.flatMap((work) => Object.values(work.languages).map((one) => one.from)).filter(Boolean))].map((address) => new URL(address)), articles = from.filter(({ hostname }) => hostname.endsWith("wikipedia.org")).sort((a, b) => compare(a.href, b.href));
    const outside = (href, ...text) => make("a", { href, target: "_blank", rel: "noopener noreferrer" }, ...text), licensed = ([page, licence, called]) => [page, ...(licence ? [" (", outside(licence, called), ")"] : [])];
    const places = Object.entries(LIBRARIES).filter(([host]) => from.some(({ hostname }) => hostname === host)).map(([host, [name, ...licence]]) => licensed([outside(`https://${host}`, name), ...licence]));
    if (articles.length) places.push(licensed(["Wikipedia", "https://creativecommons.org/licenses/by-sa/4.0/", "CC BY-SA 4.0"]));
    if (!places.length) return "";
    const named = articles.flatMap((one, i) => [i ? ", " : "", outside(one.href, decodeURIComponent(one.pathname.replace("/wiki/", "")).replaceAll("_", " ")), ` (${languageName(one.hostname.split(".")[0])})`]);
    return make("div", { class: "hint" }, "Some editions come from ", ...places.flatMap((one, i) => [i ? (i === places.length - 1 ? " and " : ", ") : "", ...one]), ".",
      articles.length ? make("details", {}, make("summary", {}, `The articles at Wikipedia (${articles.length})`), ...named) : "");
  };
  const copyOf = (book, more = {}) => ({ language: book.language ?? "", title: book.title, link: bookLink(book), kind: soundOnly(book) ? "audiobook" : "book", picture: Object.assign((title) => picture(coverOf(book)?.id, title), { covered: Boolean(coverOf(book)) }), ...more });
  function volumesOf(record) {
    const id = record.id.split("|")[0], one = inPart(record);
    const volume = (book, there) => ({ title: book.title || `Volume ${book.number}`, year: book.year, of: { [id]: book.number ?? "" }, covers: {}, languages: { [record.language]: "" }, read: book.read ?? (there.some((each) => each.read === "yes") ? [record.language] : []),
      have: there.filter((each) => !part || PARTS[part].holds(each)).map((each) => copyOf(each)), elsewhere: () => (there.length ? groups.otherwise() : null) });
    return [...one.books.map((book) => { const there = [book.id, ...(book.more ?? [])].map((id) => byId.get(id)).filter(Boolean); return volume({ ...book, title: there[0]?.title }, there); }),
      ...one.missing.map((book) => volume(book, book.there ? [byId.get(book.id)] : []))].sort((a, b) => Number.parseFloat(a.of[id] || "Infinity") - Number.parseFloat(b.of[id] || "Infinity") || 0);
  }
  function entry(id, records) {
    const about = whole[id], names = about?.series[id] ?? {}, largest = [...records].sort((a, b) => b.books.length - a.books.length)[0], loose = new Set(about?.rest);
    const apart = new Map(records.filter((one) => about && one.original && one.books.some((book) => [book.id, ...(book.more ?? [])].some((id) => loose.has(id)))).map((one) => [one.language, one]));
    const own = new Map(records.map((one) => [one.language, one.series]));
    const made = { id, records, about, authors: largest.authors, languages: records.map((one) => one.language), name: (code) => (about ? names[code] || (own.get(code)?.includes(",") ? null : own.get(code)) || names.en || largest.series : largest.series),
      books: () => [...new Set(records.map(inPart).flatMap(booksOf))], text: plain([...Object.values(names), ...records.map((one) => one.text)].join(" ")), apart };
    const kept = new Map();
    const once = (code, make) => { const key = `${part}/${code}`; if (!kept.has(key)) kept.set(key, make()); return kept.get(key); };
    made.items = () => once("", () => groups.itemsOf(about.works));
    made.in = (code) => (apart.has(code) ? once(code, () => volumesOf(apart.get(code))) : made.items());
    return made;
  }
  function sumOf(one, code = "") {
    const key = `${part}/${one.id}/${code}`;
    if (!sums.has(key)) {
      if (one.about) {
        const items = code ? one.in(code) : one.items(), [have, all] = Completion.share(items, code);
        sums.set(key, { have, all, books: one.books().length, gone: Completion.missing(items, code).map((item) => item.of?.[one.id]).filter(Boolean).map((number) => ({ number })), missing: all - have });
      } else {
        const record = inPart(one.records[0]);
        sums.set(key, { have: record.books.length, all: record.of ?? 0, books: booksOf(record).length, gone: record.whole ? [] : record.missing, missing: record.whole ? 0 : record.missing.length, said: holds(record) });
      }
    }
    return sums.get(key);
  }
  const nameIn = (one, code) => one.name(code && one.languages.includes(code) ? code : undefined);
  const SHOW = {
    "": ["Everything", () => true],
    gaps: ["With missing books", (sum) => sum.missing > 0],
    whole: ["Complete", (sum) => !sum.missing && sum.all > 0],
    unknown: ["Not known how many", (sum) => !sum.all && !sum.missing],
  };
  const byName = (a, b) => compare(a.shown, b.shown) || compare(languageName(a.one.languages[0]), languageName(b.one.languages[0]));
  const ORDERS = {
    title: byName,
    author: (a, b) => compare(a.one.authors[0] ?? "\uffff", b.one.authors[0] ?? "\uffff") || byName(a, b),
    most: (a, b) => b.sum.books - a.sum.books || byName(a, b),
    missing: (a, b) => b.sum.missing - a.sum.missing || byName(a, b),
    last: (a, b) => !a.sum.missing - !b.sum.missing || a.sum.missing - b.sum.missing || byName(a, b),
  };
  const missingLine = (one) => (one.missing.length ? make("span", one.whole ? { class: "facts" } : { class: "gap" }, one.whole ? `Not as single books: ${spansOf(one.missing).length === 1 && countIn(spansOf(one.missing)) === 1 ? "number" : "numbers"} ${spansName(spansOf(one.missing), Infinity)}` : gapsName(spansOf(one.missing), wordOf(), Infinity, one.missing.length)) : null);
  function shares(one, only) {
    if (!one.about) return `${languageName(one.languages[0])} · ${sumOf(one).said}`;
    const some = [...one.languages].map((code) => [code, sumOf(one, code)]).filter(([code, sum]) => sum.have && (!only || code === only)).sort((a, b) => b[1].have - a[1].have || compare(languageName(a[0]), languageName(b[0])));
    const told = some.slice(0, 4).map(([code, { have, all }]) => `${languageName(code)} ${have} of ${all}`);
    return [...(only ? [] : [`Any ${sumOf(one).have} of ${sumOf(one).all}`]), ...told, some.length > 4 ? `${some.length - 4} more ${some.length === 5 ? "language" : "languages"}` : null].filter(Boolean).join(", ");
  }
  function card({ one, sum, shown }, code) {
    const some = one.books(), first = some.find((book) => coverOf(book) && (!code || book.language === code)) ?? some.find(coverOf) ?? some[0];
    return make("li", {}, make("a", { href: link(one, one.about && code) }, picture(coverOf(first)?.id, shown), make("span", { class: "title" }, shown), make("span", { class: "facts" }, one.authors.join(", ")),
      make("span", { class: "facts" }, shares(one, code)), sum.missing ? make("span", { class: "gap" }, sum.gone.length ? gapsName(spansOf([...sum.gone].sort((a, b) => Number.parseFloat(a.number) - Number.parseFloat(b.number))), wordOf(), Infinity, sum.missing) : `${many(sum.missing, wordOf())} missing`) : null));
  }
  groups.series = {
    sorts: { title: "Name", author: "Author", most: "Most books", missing: "Most missing", last: "Fewest missing" },
    async load() {
      if (all) return;
      const answer = await fetch("book-series.json");
      if (!answer.ok) throw new Error(answer.status);
      const { series, whole: told, made } = await answer.json(), records = new Map();
      [whole, sums] = [told ?? {}, new Map()];
      for (const one of series) {
        by.set(one.id, one);
        one.text = plain([one.series, one.also, ...one.authors, ...one.missing.flatMap((book) => [book.title, book.also])].filter(Boolean).join(" "));
        const id = one.id.split("|")[0], key = whole[id] ? id : one.id;
        records.set(key, [...(records.get(key) ?? []), one]);
      }
      every = [...records].map(([id, some]) => entry(id, some));
      [all, known] = [series, Boolean(made)];
    },
    show(wanted) {
      const free = { ...wanted, words: [] }, code = wanted.language?.length === 1 ? wanted.language[0] : "";
      const some = every.filter((one) => { const books = one.books(); return books.some((book) => matches(book, free)) && (wanted.words.every((word) => one.text.includes(word)) || books.some((book) => matches(book, wanted))); })
        .map((one) => ({ one, sum: sumOf(one, one.about ? code : ""), shown: nameIn(one, code) }));
      const chosen = some.filter(({ sum }) => (SHOW[wanted.show] ?? SHOW[""])[1](sum)).sort(ORDERS[wanted.sort] ?? ORDERS.title);
      form.elements.show.replaceChildren(...Object.entries(SHOW).map(([value, [name, test]]) => make("option", { value }, `${name} (${some.filter(({ sum }) => test(sum)).length})`)));
      form.elements.show.value = SHOW[wanted.show] ? wanted.show : "";
      found = [...new Set(chosen.flatMap(({ one }) => one.books()))].filter((book) => !code || book.language === code);
      const gone = chosen.reduce((sum, each) => sum + each.sum.missing, 0);
      $("#count").textContent = chosen.length ? `${short(chosen.length)} series with ${many(found.length, wordOf())}${gone ? `, ${short(gone)} missing${code ? ` in ${languageName(code)}` : " in any language"}` : ""}` : "No series found. Try fewer words or filters.";
      $("#groups-hint").textContent = known ? "A series is one entry, whatever the language, and each language has a tab on its page. Choose one language in the filter to see what is missing in it. Which books belong to a series comes from Wikidata, where new or little-known ones can be absent; a series that is not there has an entry for each language."
        : "Only what the titles of your books tell. The list of all series is not on this computer yet.";
      $("#groups").replaceChildren(...chosen.slice(0, shown).map((each) => card(each, code)));
      return chosen.length;
    },
    of: (author) => every.filter((one) => one.authors.some(author) && one.books().length).sort((a, b) => compare(a.name(), b.name())),
    among: (some) => every.filter((one) => one.books().some((book) => some.has(book))).sort((a, b) => compare(a.name(), b.name())),
    books: (one) => one.books(),
    link,
    line: (one, code) => make("li", {}, make("a", { href: link(one, one.about && code) }, one.name(code)), make("span", { class: "facts" }, shares(one, code))),
  };
  groups.tile = (book, name, more, note) => {
    const title = book.title || book.files[0]?.name;
    return make("li", {}, make("a", { href: bookLink(book) }, picture(coverOf(book)?.id, title), make("span", { class: "title" }, name || title, book.read === "yes" ? make("span", { class: "read" }, " ✓ Read") : null),
      name && name !== title ? make("span", { class: "facts" }, title) : null, part !== "audiobooks" && soundOnly(book) ? make("span", { class: "facts" }, "Audiobook") : null, more ? make("span", { class: "facts" }, `${more + 1} times in the library`) : null, note ? make("span", { class: "gap" }, note) : null));
  };
  groups.otherwise = () => "Only as a book";
  groups.byLanguage = (some, order = ORDER.title) => {
    const languages = new Map();
    for (const book of [...some].sort(order)) languages.set(book.language, [...(languages.get(book.language) ?? []), book]);
    return [...languages].sort((a, b) => b[1].length - a[1].length).flatMap(([code, books]) => [make("h3", {}, `In your library: ${languageName(code)}`), make("ul", { class: "cards small" }, ...books.map((book) => groups.tile(book)))]);
  };
  groups.rest = (rest) => (rest.length ? [make("details", {}, make("summary", {}, `${groups.otherwise()} (${rest.length})`), make("ul", { class: "cards small" }, ...rest.sort(ORDER.title).map((book) => groups.tile(book))))] : []);
  groups.readIn = (codes) => (codes?.length ? make("span", { class: "read" }, `✓ Read in ${codes.map(languageName).join(", ")}`) : null);
  function gone(one, book) {
    const label = one.whole ? "Not as a single book" : "Missing";
    const abroad = one.of && book.title && !book.here && one.language !== "en" ? "No translation known" : null;
    return make("li", { class: "empty" }, make("span", { class: "cover" }, label), make("span", { class: "title" }, [book.number, book.title].filter(Boolean).join(". ")),
      make("span", { class: "facts" }, [book.also, book.year].filter(Boolean).join(", ")), abroad ? make("span", { class: "facts" }, abroad) : null, groups.readIn(book.read));
  }
  groups.selectAll = (mine) => {
    const button = make("button", { type: "button" }), every = () => mine.every((book) => selected.has(book));
    const tell = () => (button.textContent = `${every() ? "Unselect" : "Select"} all ${short(mine.length)}`);
    button.addEventListener("click", () => { select(mine, !every()); tell(); });
    tell();
    return button;
  };
  function page(one) {
    if (!one.about) return plainPage(inPart(one.records[0]));
    const id = one.id, some = one.books(), series = { [id]: Object.keys(one.about.series[id]).length ? one.about.series[id] : one.name() }, left = one.about.rest.map((id) => byId.get(id)).filter((book) => book && some.includes(book));
    const records = new Map(one.records.map((record) => [record.language, inPart(record)])), shownIn = (code) => one.apart.has(code);
    const above = (code) => (shownIn(code) ? [make("p", { class: "facts" }, `This edition is divided in another way than the original, which has ${many(one.apart.get(code).original, "book")}, so its own volumes are counted. What came after your last one is not known here.`)] : []);
    const more = (code) => {
      const unknown = left.filter((book) => (code ? book.language === code && !shownIn(code) : true)), whole = [...records].filter(([language]) => !code || language === code).flatMap(([, record]) => record.whole ?? []).map((id) => byId.get(id)).filter((book) => book && !unknown.includes(book));
      return [...(unknown.length ? [make("h3", {}, "In your library, but not in this list"), make("ul", { class: "cards small" }, ...unknown.sort(ORDER.title).map((book) => groups.tile(book)))] : []),
        ...(whole.length ? [make("h3", {}, "Collections"), make("ul", { class: "cards small" }, ...whole.map((book) => groups.tile(book)))] : [])];
    };
    return [make("div", { class: "found" }, make("h2", {}, one.name()), groups.selectAll(some)),
      make("p", { class: "facts" }, ...one.authors.flatMap((name, i) => [i ? ", " : "", make("a", { href: groups.link({ author: name }) }, name)]), ` · ${many(some.length, wordOf())} in your library`),
      Completion.show(one.items(), { series, inTab: one.in, more, above, word: (code) => (shownIn(code) ? "volume" : "book"), alone: true }),
      make("p", { class: "hint" }, "The list of books comes from ", make("a", { href: `https://www.wikidata.org/wiki/${id}`, target: "_blank", rel: "noopener noreferrer" }, "Wikidata"),
        ", and the languages and covers of missing ones from Open Library. Neither is complete, so a translation can exist that is not told of here."), groups.toldBy(one.about.works)];
  }
  function plainPage(one) {
    const at = (book) => (book.number == null ? Infinity : Number.parseFloat(book.number));
    const have = one.books.filter((book) => byId.has(book.id)).map((book) => [at(book), groups.tile(byId.get(book.id), book.number, book.more?.length)]);
    const tiles = [...have, ...one.missing.map((book) => [at(book), book.there ? groups.tile(byId.get(book.id), book.number, book.more?.length, groups.otherwise()) : gone(one, book)])].sort((a, b) => (a[0] === b[0] ? 0 : a[0] - b[0])).map(([, tile]) => tile);
    const id = one.id.split("|")[0];
    const extra = (one.extra ?? []).filter((book) => book.title);
    return [make("div", { class: "found" }, make("h2", {}, one.series), groups.selectAll([...new Set(booksOf(one))])),
      make("p", { class: "facts" }, ...(one.also ? [`${one.also} · `] : []), ...one.authors.flatMap((name, i) => [i ? ", " : "", make("a", { href: groups.link({ author: name }) }, name)]), ` · ${languageName(one.language)} · ${holds(one)}`),
      make("p", {}, missingLine(one),
        one.whole && one.missing.length ? make("span", { class: "facts" }, "Your collection below may have these books in it. ") : null,
        one.original ? make("span", { class: "facts" }, `This edition is divided in another way than the original, which has ${many(one.original, "book")}. What came after your last one is not known here.`)
          : !one.of ? make("span", { class: "facts" }, "How many books there are is not known here, only gaps below your last number.") : null),
      make("ul", { class: "cards small" }, ...tiles),
      ...(one.whole ? [make("h3", {}, "Collections"), make("ul", { class: "cards small" }, ...one.whole.map((id) => byId.get(id)).filter(Boolean).map((book) => groups.tile(book)))] : []),
      ...(extra.length ? [make("h3", {}, "Belongs to it, without a number of its own"), make("ul", { class: "others" }, ...extra.map((book) => make("li", {}, book.title, make("span", { class: "facts" }, book.year ?? ""), " ", groups.readIn(book.read))))] : []),
      known && one.of ? make("p", { class: "hint" }, "The list of books comes from ", make("a", { href: /^Q\d+$/.test(id) ? `https://www.wikidata.org/wiki/${id}` : "https://www.wikidata.org", target: "_blank", rel: "noopener noreferrer" }, "Wikidata"),
        ". A translation that is not known there or at Open Library can exist all the same.") : null];
  }
  groups.load = async (...views) => {
    try {
      for (const view of views) await groups[view].load();
      return true;
    } catch {
      $("#count").textContent = "This could not be read. Close the library and open it again.";
      return false;
    }
  };
  const PAGES = { series: "series", franchise: "franchises", author: "authors", publisher: "publishers", narrator: "narrators", translator: "translators" };
  groups.series.open = (id, code) => { const one = every.find((each) => each.id === id); return one && one.books().length ? link(one, code) : null; };
  groups.series.find = (id) => every.find((one) => one.id === id) ?? every.find((one) => one.id === (id ?? "").split("|")[0]);
  groups.series.page = page;
  groups.open = async (wanted) => {
    const place = $("#group-one"), hash = location.hash, kind = Object.keys(PAGES).find((kind) => wanted.has(kind)) ?? "series", view = PAGES[kind];
    if (!$("#back").hash.startsWith("#group")) $("#group-back").href = $("#back").hash.startsWith(`#${view}`) || $("#back").hash.startsWith("#reads") ? $("#back").hash : `#${view}` + (part ? `?in=${part}` : "");
    $("#group-back").textContent = $("#group-back").hash.startsWith("#reads") ? `← Back to ${part === "audiobooks" ? "Listen" : "Read"}` : `← All ${GROUP_VIEWS.find((some) => $("#group-back").hash.startsWith(`#${some}`)) ?? view}`;
    place.replaceChildren(make("p", { class: "hint", role: "status" }, "Reading…"));
    const ready = await groups.load(...new Set(["series", view]));
    if (part === "audiobooks") await window.loadMade?.();
    if (location.hash !== hash) return;
    const one = ready && groups[view].find(wanted.get(kind) ?? "");
    if (view === "series" && one?.about && wanted.get("series") !== one.id) history.replaceState(null, "", link(one, wanted.get("series").split("|")[1]));
    $("#back").href = location.hash;
    place.replaceChildren(...(one ? groups[view].page(one) : [make("p", {}, ready ? "This is not in the library any more." : "This could not be read. Close the library and open it again.")]).filter(Boolean));
    scrollTo(0, 0);
  };
}
