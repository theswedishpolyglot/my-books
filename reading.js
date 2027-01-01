"use strict";
window.Reads = {};
{
  const root = $("#reads-body"), FIRST = 8;
  const TABS = {
    books: { word: "book", done: "read", now: "Reading now", fits: isBook, places: (book) => PARTS.books.holds(book), what: "book", part: "Book" },
    comics: { word: "comic", done: "read", now: "Reading now", fits: (one) => one.type === "Comic", places: () => false, what: "comic", part: "Volume" },
    audiobooks: { word: "audiobook", done: "listened to", now: "Listening now", fits: (one) => isBook(one) && one.forms.some((form) => /^audiobook/i.test(form)), places: (book, heard) => heard && PARTS.books.holds(book), what: "audiobook", part: "Book" },
    articles: { word: "article", done: "read", now: "Reading now", fits: (one) => one.type === "Article", places: (book) => book.type === "article", what: "article" },
  };
  let tab = "books", view = "", items = [], shownNow = STEP, asked = 0;
  let bookSeries = null, known = {};
  const address = (query) => "#reads?" + new URLSearchParams({ in: tab, ...query });
  const last = (some) => some.reduce((latest, one) => (one.date && one.date > latest ? one.date : latest), "");
  const when = (time) => { const then = new Date(time * 1000); return then.toDateString() === new Date().toDateString() ? "today" : `on ${dayName(then)}`; };
  async function get(name) {
    const answer = await fetch(name);
    if (!answer.ok) throw new Error(answer.status);
    return answer.json();
  }
  const once = async (name) => (known[name] ??= await get(name));
  const atAudible = (book) => (book.read === "yes" ? null : book.audio.find((one) => !one.finished && one.left && one.minutes && one.left < one.minutes));
  const played = () => books.flatMap((book) => book.files.filter((file) => isAudio(file) && localStorage.getItem(`heard ${file.id}`)).map((file) => {
    const [at, second] = localStorage.getItem(`heard ${file.id}`).split(" ").map(Number), parts = file.tracks ?? [file], sum = (some) => some.reduce((all, one) => all + (one.seconds || 0), 0);
    const all = parts.every((one) => one.seconds) ? sum(parts) : 60 * (file.tracks ? 0 : file.minutes ?? 0);
    return { book, file, share: all ? Math.min(1, (sum(parts.slice(0, at)) + second) / all) : null, reached: parts.length > 1 ? `Part ${at + 1} of ${parts.length}` : null };
  }));
  function current(said, again) {
    const { places: fits, done } = TABS[tab];
    if (tab === "comics") return begunComics().map((one) => ({ title: one.name, href: one.href, cover: one.picture, book: byFile.get(one.picture), share: one.share, reached: one.reached, time: one.read, reset: () => button("Reset", () => startOver(one.ids, one.name, said, again), { "aria-label": `Reset ${one.name}`, title: "Take it off this list and start from the beginning next time" }) }));
    const some = Places.begun().filter(({ book, place, heard }) => fits(book, heard || place.listened)).map(({ key, place, book, title, href, heard }) => ({ title, href, cover: coverOf(book)?.id, book, share: place.share, reached: null, by: heard ? "listened to" : "read", time: place.heard, reset: () => window.resetListening(key, title, said, again) }));
    if (tab !== "audiobooks") return some;
    return [...some, ...played().filter(({ book }) => book.read !== "yes").map(({ book, file, share, reached }) => ({ title: book.title || file.name, href: bookLink(book), cover: coverOf(book)?.id, book, share, reached, by: done, reset: () => button("Reset", () => {
      const key = `heard ${file.id}`, before = localStorage.getItem(key), undo = button("Undo", async () => { localStorage.setItem(key, before); said.replaceChildren(); await again(); });
      localStorage.removeItem(key);
      return Promise.resolve(again()).then(() => said.replaceChildren(`${book.title || file.name} starts from the beginning again. `, undo));
    }, { "aria-label": `Reset ${book.title || file.name}`, title: "Forget the place and start from the beginning next time" }) }))];
  }
  const percent = (share) => `${Math.max(1, Math.round(100 * share))}%`;
  function nowRow(one) {
    const { book } = one, facts = [book?.authors?.replaceAll("; ", ", "), book?.language ? languageName(book.language) : null];
    return make("li", { class: "find" }, picture(one.cover), make("div", {}, make("span", { class: "title" }, make("a", { href: one.href, ...(one.away ? { target: "_blank", rel: "noopener noreferrer" } : {}) }, one.title)),
      make("span", { class: "facts" }, facts.filter(Boolean).join(" · ")), one.share == null ? null : make("progress", { max: 1, value: one.share, "aria-label": `How far you are in ${one.title}` }),
      make("span", { class: "facts" }, [one.share == null ? null : percent(one.share), one.reached, one.time ? `${one.by ?? "read"} ${when(one.time)}` : null].filter(Boolean).join(" · "))),
    make("div", { class: "tools" }, one.reset?.()));
  }
  function nowPage() {
    const said = make("p", { class: "hint", role: "status" }), list = make("div", {}), { now, word, done, what } = TABS[tab];
    const again = async () => {
      if (tab === "comics") places = await get("comic-places.json"); else await Places.load();
      draw();
    };
    function draw() {
      const some = current(said, again);
      list.replaceChildren(some.length ? make("ul", { class: "finds" }, ...some.map(nowRow)) : make("p", { class: "hint" }, tab === "audiobooks" ? "Nothing begun. An audiobook made here, a sound file or a book that is read aloud comes here when you have listened to some of it."
        : `Nothing begun. ${tab === "articles" ? "An article" : `A ${what}`} comes here when you have read some of it in the library, and leaves when you finish it or your sheet has it as read.`));
    }
    draw();
    const parts = [summary(), make("h2", {}, now), said, list];
    const audible = tab !== "audiobooks" ? [] : books.map((book) => ({ book, one: atAudible(book) })).filter(({ one }) => one).sort((a, b) => a.one.left / a.one.minutes - b.one.left / b.one.minutes);
    if (audible.length) parts.push(make("details", {}, make("summary", {}, `Begun at Audible (${short(audible.length)})`), make("p", { class: "hint" }, "By your last export from Audible, furthest first. Audible keeps these places, so they cannot be reset here."),
      make("ul", { class: "finds" }, ...audible.map(({ book, one }) => nowRow({ title: book.title || one.title, href: one.link, away: true, cover: coverOf(book)?.id, book, share: 1 - one.left / one.minutes, reached: `${length(one.left)} left` })))));
    const strip = tab === "articles" ? [] : window.ReadNext.strip(tab, FIRST), more = tab === "articles" ? 0 : window.ReadNext.count(tab);
    if (more) parts.push(heading(tab === "audiobooks" ? "Listen next" : "Read next", address({ view: "next" }), `All ${short(more)} series`), strip.length ? make("ul", { class: "cards small" }, ...strip) : make("p", { class: "hint" }, "None of them is in your library."));
    const lately = items.filter(({ one }) => one.date).sort((a, b) => ORDERS.date[1](a.one, b.one)).slice(0, FIRST);
    if (lately.length) parts.push(heading(tab === "audiobooks" ? "Listened to lately" : "Read lately", tab === "articles" ? "#articles?read=yes&sort=read" : address({ view: "titles" }), `All ${short(items.length)}`), make("ul", { class: "cards small" }, ...lately.map(tile)));
    root.replaceChildren(...parts);
    function summary() {
      if (!documents.length) return make("p", { class: "hint" }, "Your reading sheet is not here yet, so it is not known what you have read. It is loaded under ", make("a", { href: "#log" }, "History"), ".");
      const year = String(new Date().getFullYear()), lately = items.filter(({ one }) => one.date?.startsWith(year)).length;
      return make("p", { class: "facts" }, `You have ${done} ${many(items.length, word)}${lately ? `, ${short(lately)} of them this year` : ""}. More numbers are under `, make("a", { href: "#log" }, "History"), ".");
    }
  }
  const heading = (name, href, more) => make("div", { class: "found" }, make("h2", {}, make("a", { href }, name)), make("a", { href }, more));
  const bookOf = (one) => { const some = one.books.map((id) => byId.get(id)).filter(Boolean); return some.find(coverOf) ?? some[0]; };
  function hrefOf(book) {
    if (!book) return null;
    const comic = tab === "comics" && book.files.find(isComic);
    return comic ? openLink(book, comic) : bookLink(book);
  }
  const titleOf = (one) => (tab === "comics" && one.series && one.number ? `${one.series} ${one.number}` : one.title);
  const madeBy = (href, ...inside) => (href ? make("a", { href }, ...inside) : make("div", {}, ...inside));
  function tile({ one }) {
    const book = bookOf(one);
    return make("li", {}, madeBy(hrefOf(book), picture(book && coverOf(book)?.id, titleOf(one)), make("span", { class: "title" }, titleOf(one)), make("span", { class: "facts" }, one.languages.map(languageName).join(", ")),
      one.date ? make("span", { class: "facts" }, dayName(dayOf(one.date))) : null, one.rating ? make("span", { class: "read", title: `My rating: ${one.rating}` }, stars(one.rating)) : null));
  }
  function titleRow({ one }) {
    const line = logRow(one), book = bookOf(one);
    line.prepend(make("span"), covers.size ? picture(book && coverOf(book)?.id) : "");
    return line;
  }
  function grouped(lines, homeOf, nameIn) {
    const homes = new Map(), votes = new Map(), found = new Map();
    for (const one of lines) {
      const home = homeOf(one), name = nameIn(one);
      homes.set(one, home);
      if (home && name) { const some = votes.get(plain(name)) ?? new Map(); some.set(home.id, { home, n: (some.get(home.id)?.n ?? 0) + 1 }); votes.set(plain(name), some); }
    }
    for (const one of lines) {
      const name = nameIn(one), chosen = name ? [...(votes.get(plain(name))?.values() ?? [])].sort((a, b) => b.n - a.n)[0]?.home : homes.get(one);
      const id = chosen?.id ?? (name ? `sheet ${plain(name)}` : null);
      if (!id) continue;
      const group = found.get(id) ?? { id, home: chosen, name: chosen?.name ?? name, some: [] };
      group.some.push(one);
      found.set(id, group);
    }
    return [...found.values()];
  }
  function numbersIn(some) {
    const found = new Set();
    for (const one of some) {
      const match = /^(\d{1,4})(?:\s*[-–]\s*(\d{1,4}))?$/.exec(one.number ?? String(bookOf(one)?.number ?? ""));
      if (match) for (let n = Number(match[1]), to = Number(match[2] ?? match[1]); n <= to && to - n < 500; n++) found.add(n);
    }
    return [...found].sort((a, b) => a - b);
  }
  function seriesOfBooks() {
    const homes = new Map();
    if (tab === "comics") {
      for (const one of series ?? []) for (const item of partsOf(one)) homes.set(item.book, { id: keyOf(one), name: one.series, total: one.known?.chapters ? 0 : one.known?.original, href: seriesLink({ id: keyOf(one) }), world: one.franchise_id && [one.franchise_id, one.franchise] });
      return homes;
    }
    for (const one of bookSeries ?? []) {
      const [id] = one.id.split("|"), shared = /^Q\d+$/.test(id);
      for (const book of one.books) for (const each of [book.id, ...(book.more ?? [])]) if (!homes.has(each) || byId.get(each)?.series === one.series) homes.set(each, { id: shared ? id : one.id, name: one.series, total: one.of, href: window.Groups.link({ series: one.id }) });
    }
    return homes;
  }
  const words = (name) => plain(name).split(/[^\p{L}\p{N}]+/u).filter(Boolean).sort().join(" ");
  const VIEWS = {
    async series(lines) {
      if (tab !== "comics") ({ series: bookSeries } = await once("book-series.json"));
      const homes = seriesOfBooks(), found = grouped(lines, (one) => one.books.map((id) => homes.get(id)).find(Boolean) ?? null, (one) => one.series);
      return found.map((group) => {
        const numbers = numbersIn(group.some), total = group.home?.total ?? 0, whole = total > 1 && numbers.length > 0 && numbers.at(-1) <= total;
        return { ...group, href: group.home?.href, share: whole ? numbers.length / total : null, facts: [numbers.length ? `${TABS[tab].part}${numbers.length > 1 ? "s" : ""} ${haveName(numbers.map((number) => ({ number })))}` : many(group.some.length, TABS[tab].word), whole ? `${short(numbers.length)} of ${short(total)} ${TABS[tab].done}` : null] };
      });
    },
    async franchises(lines, all) {
      if (tab !== "comics") ({ series: bookSeries } = await once("book-series.json"));
      const homes = seriesOfBooks(), world = (id) => { const book = byId.get(id), of = homes.get(id)?.world; return of ? { id: of[0], name: of[1] } : book?.franchise_id ? { id: book.franchise_id, name: book.franchise } : null; };
      const found = grouped(lines, (one) => one.books.map(world).find(Boolean) ?? null, (one) => one.series).filter((group) => group.home);
      if (tab === "books") {
        const there = new Map(found.map((group) => [group.id, group])), { franchises } = await get("franchises.json");
        for (const one of franchises) {
          if (there.has(one.id)) Object.assign(there.get(one.id), { name: one.name, titles: one.read, stand: one.books });
          else if (all && one.read) found.push({ id: one.id, name: one.name, some: [], titles: one.read, stand: one.books });
        }
      }
      return found.map((group) => ({ ...group, href: tab === "comics" ? "#comics?" + new URLSearchParams({ view: "franchises", of: group.id }) : window.Groups.link({ franchise: group.id }), facts: countsOf(group, all) }));
    },
    async authors(lines, all) {
      const { authors, pictures } = await get("authors.json"), known = new Map(authors.flatMap((one) => [one.name, ...(one.also ?? [])].map((name) => [words(name), one])));
      return people(lines, (one) => one.authors, (name) => known.get(words(name)), (one) => ({ name: one.name, titles: tab === "books" ? one.read : 0, href: window.Groups.link({ author: one.id }), portrait: pictures[one.picture] ? one.picture : null }), all);
    },
    async creators(lines, all) {
      const known = new Map((series ?? []).flatMap((one) => [...one.writers, ...one.artists]).map((who) => [words(who.name), who]));
      return people(lines, (one) => one.authors, (name) => known.get(words(name)), (who) => ({ name: who.name, href: "#comics?" + new URLSearchParams({ view: "creators", of: who.id }) }), all);
    },
    async narrators(lines, all) {
      const names = (one) => [...new Set(one.books.map((id) => byId.get(id)).filter(Boolean).filter((book) => !one.languages.length || one.languages.includes(book.language)).flatMap((book) => [...book.audio, ...book.files]).flatMap((each) => window.Groups.peopleIn(each.narrators)))];
      return people(lines, names, (name) => ({ id: plain(name), name }), (who) => ({ name: who.name, href: window.Groups.linked("narrator", [who.name])[1].getAttribute("href") }), all);
    },
  };
  function people(lines, namesOf, find, about, all) {
    const found = new Map();
    for (const one of lines) for (const name of new Set(namesOf(one))) if (plain(name) !== "unknown") {
      const who = find(name), id = who?.id ?? words(name), group = found.get(id) ?? { id, name, sorted: "", some: [], ...(who ? about(who) : {}) };
      if (!group.some.includes(one)) group.some.push(one);
      found.set(id, group);
    }
    return [...found.values()].map((group) => ({ ...group, sorted: group.name.split(" ").at(-1), facts: countsOf(group, all) }));
  }
  const countsOf = ({ some, titles }, all) => [some.length ? `${many(some.length, TABS[tab].word)} ${TABS[tab].done}` : null, all && titles && (titles < some.length || !some.length) ? `${many(titles, "different title")}` : null];
  const ORDERS = {
    date: ["Last read", (a, b) => (b.date || "").localeCompare(a.date || "") || b.line - a.line],
    title: ["Title", (a, b) => compare(a.series && tab === "comics" ? a.series : a.title, b.series && tab === "comics" ? b.series : b.title) || compare(a.number ?? "", b.number ?? "")],
    author: ["Author", (a, b) => compare(a.authors[0] || "￿", b.authors[0] || "￿") || compare(a.title, b.title)],
    rating: ["My rating", (a, b) => (b.rating || 0) - (a.rating || 0) || (b.date || "").localeCompare(a.date || "")],
  };
  const GROUP_ORDERS = {
    date: ["Last read", (a, b) => last(b.some).localeCompare(last(a.some)) || compare(a.name, b.name)],
    most: ["Most read", (a, b) => b.some.length - a.some.length || (b.titles ?? 0) - (a.titles ?? 0) || compare(a.name, b.name)],
    title: ["Name", (a, b) => compare(a.sorted || a.name, b.sorted || b.name) || compare(a.name, b.name)],
  };
  const NAMES = { series: ["series", "series"], franchises: ["franchise", "franchises"], authors: ["author", "authors"], creators: ["creator", "creators"], narrators: ["narrator", "narrators"] };
  function groupTile(group) {
    const { some, stand } = group, inside = [...some].sort(ORDERS.date[1]).map(bookOf).filter(Boolean), book = inside.find(coverOf) ?? (stand ?? []).map((id) => byId.get(id)).find((one) => one && coverOf(one)) ?? inside[0], day = last(some);
    const face = group.portrait ? make("img", { class: "face", src: `author-picture?id=${group.portrait}`, alt: "", loading: "lazy", decoding: "async" }) : picture(book && coverOf(book)?.id, group.name);
    return make("li", {}, madeBy(group.href, face, make("span", { class: "title" }, group.name), ...group.facts.filter(Boolean).map((text) => make("span", { class: "facts" }, text)),
      group.share == null ? null : make("progress", { max: 1, value: group.share, "aria-hidden": "true" }), make("span", { class: "facts" }, [...new Set(some.flatMap((one) => one.languages))].map(languageName).join(", ")), day ? make("span", { class: "facts" }, `Last ${dayName(dayOf(day))}`) : null));
  }
  function listPage(query, mine) {
    const names = NAMES[view], orders = names ? GROUP_ORDERS : ORDERS, count = make("p", { role: "status" }), list = make(names ? "ul" : "ol", { class: names ? "cards" : "books" });
    const more = button("Show more", () => { shownNow += STEP; return draw(); }, { hidden: "" });
    const choice = (name, text) => make("label", {}, `${text} `, make("select", { name }));
    const form = make("form", {}, make("input", { type: "search", name: "q", placeholder: tab === "comics" ? "Series, title or author" : "Title, author, series or topic", "aria-label": "Find something you have read", autocomplete: "off" }),
      make("div", { class: "row" }, choice("language", "Language"), choice("year", "Read in"), choice("sort", "Sort by"), make("button", { type: "reset" }, "Clear")));
    const fields = form.elements, fill = (field, options, value) => { fields[field].replaceChildren(...options.map(([key, text]) => make("option", { value: key }, text))); fields[field].value = value; };
    fields.q.value = query.q ?? "";
    fill("sort", Object.entries(orders).map(([value, [name]]) => [value, name]), orders[query.sort] ? query.sort : "date");
    const wanted = { language: query.language ?? "", year: query.year ?? "" };
    const fits = ({ one }, except) => fields.q.value.split(/\s+/).filter(Boolean).every((word) => one.text.includes(plain(word))) && (except === "language" || !wanted.language || one.languages.includes(wanted.language)) && (except === "year" || !wanted.year || (one.date?.slice(0, 4) ?? NONE) === wanted.year);
    const counts = (field, valuesOf) => {
      const found = new Map(wanted[field] ? [[wanted[field], 0]] : []);
      for (const item of items) if (fits(item, field)) for (const value of valuesOf(item.one)) found.set(value, (found.get(value) ?? 0) + 1);
      return [...found];
    };
    let turn = 0;
    async function draw() {
      const now = ++turn;
      fill("language", [["", "Any"], ...counts("language", (one) => one.languages).sort((a, b) => b[1] - a[1]).map(([code, n]) => [code, `${languageName(code)} (${short(n)})`])], wanted.language);
      fill("year", [["", "Any year"], ...counts("year", (one) => [one.date?.slice(0, 4) ?? NONE]).sort((a, b) => (a[0] === NONE) - (b[0] === NONE) || b[0] - a[0]).map(([year, n]) => [year, `${year === NONE ? "No date" : year} (${short(n)})`])], wanted.year);
      const some = items.filter((item) => fits(item)), all = some.length === items.length && !fields.q.value.trim(), order = orders[fields.sort.value][1];
      let found;
      try { found = names ? await VIEWS[view](some.map((item) => item.one), all) : some; } catch { return void (count.textContent = GONE); }
      if (now !== turn || mine !== asked) return;
      const sorted = names ? found.sort(order) : [...found].sort((a, b) => order(a.one, b.one));
      count.textContent = !documents.length ? "Your reading sheet is not here yet, so it is not known what you have read." : !sorted.length ? "Nothing found. Try fewer words or filters."
        : names ? `${short(sorted.length)} ${names[sorted.length === 1 ? 0 : 1]}` : `${many(some.length, TABS[tab].word)} ${TABS[tab].done}`;
      list.replaceChildren(...sorted.slice(0, shownNow).map(names ? groupTile : titleRow));
      more.hidden = sorted.length <= shownNow;
    }
    form.addEventListener("submit", (event) => event.preventDefault());
    form.addEventListener("input", () => {
      Object.assign(wanted, { language: fields.language.value, year: fields.year.value });
      shownNow = STEP;
      keep(Object.fromEntries([...new FormData(form)].filter(([name, value]) => value && !(name === "sort" && value === "date"))));
      draw();
    });
    form.addEventListener("reset", (event) => { event.preventDefault(); location.hash = address({ view }); });
    const hint = { narrators: "Who read the audiobooks, as far as they are in your library or at Audible.", franchises: "Series and single books in the same world, as far as the library knows it." }[view];
    root.replaceChildren(form, make("div", { class: "found" }, count), hint ? make("p", { class: "hint" }, hint) : "", list, more);
    return draw();
  }
  function keep(query) {
    history.replaceState(null, "", address({ view, ...query }));
    $("#back").href = location.hash;
  }
  const GONE = "This could not be fetched. Check the connection and try again. What is new in the app comes here when the laptop has sent it.";
  async function loadLog() {
    if (documents.length) return;
    const now = await get("log.json");
    if (now.log && now.documents.length) takeLog(now);
  }
  const readArticles = async () => (await get("my-articles.json")).articles.filter((one) => one.read).map((one, line) => ({ one: { ...one, line, books: one.here ? [one.here] : [], languages: [one.language].filter(Boolean) } }));
  window.openReading = async (text) => {
    const mine = ++asked, query = Object.fromEntries(new URLSearchParams(text)), here = () => mine === asked && !$("#reads").hidden;
    tab = Object.hasOwn(TABS, query.in ?? "") ? query.in : "books";
    view = query.view ?? "";
    $("#back").href = location.hash;
    root.replaceChildren(make("p", { class: "hint", role: "status" }, "Comparing with your library and what you have read…"));
    shownNow = STEP;
    try {
      await window.placeKept;
      await Promise.all([loadLog(), window.ReadNext.load(true), tab === "audiobooks" ? window.loadMade?.() : null]);
      if (!here()) return;
      items = tab === "articles" ? await readArticles() : documents.filter((one) => one.read && TABS[tab].fits(one)).map((one) => ({ one }));
      if (!here()) return;
      if (view === "next" && tab !== "articles") {
        root.replaceChildren();
        window.ReadNext.page(root, query, keep, tab);
      } else if (tab !== "articles" && (view === "titles" || Object.hasOwn(VIEWS, view))) await listPage(query, mine);
      else nowPage();
      if (here()) scrollTo(0, 0);
    } catch { if (here()) root.replaceChildren(make("p", { role: "status" }, GONE)); }
  };
  window.Reads.now = async () => {
    const found = new Map(), audible = new Map(), worlds = new Set();
    try {
      await window.ReadNext.load(true);
      for (const book of books) { const one = atAudible(book); if (one) { audible.set(book, percent(1 - one.left / one.minutes)); if (book.franchise_id) worlds.add(book.franchise_id); } }
      for (const { book, share } of played()) if (book.read !== "yes") found.set(book, share == null ? "begun" : percent(share));
      for (const { book, place } of Places.begun()) found.set(book, percent(place.share));
      for (const one of begunComics()) for (const id of one.ids) if (byFile.has(id)) found.set(byFile.get(id), percent(one.share));
      const going = new Set(window.ReadNext.begun());
      for (const one of series ?? []) if (going.has(one.id) && one.franchise_id) worlds.add(one.franchise_id);
      for (const one of (await once("book-series.json")).series) if (going.has(one.id)) for (const book of one.books) if (byId.get(book.id)?.franchise_id) worlds.add(byId.get(book.id).franchise_id);
    } catch { /* the franchises are there without it */ }
    return [found, audible, worlds];
  };
  if (!$("#reads").hidden) window.openReading(location.hash.split("?")[1] ?? "");
}
