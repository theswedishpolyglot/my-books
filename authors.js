"use strict";
{
  let all = null, pictures = {}, known = false, changed = false;
  const groups = window.Groups, FEW = 12;
  const link = (one, code) => groups.link({ author: one.id, ...(code ? { l: code } : {}) });
  const mine = (one) => one.books.map((id) => byId.get(id)).filter(Boolean);
  const last = (one) => one.name.split(" ").at(-1);
  const bare = (name) => plain(name).replace(/[^\p{L}]/gu, "");
  const is = (one, name) => [one.name, ...one.also].some((other) => bare(other) === bare(name));
  const ORDERS = {
    read: (a, b) => b.one.read - a.one.read || b.read - a.read || ORDERS.most(a, b),
    most: (a, b) => b.count - a.count || ORDERS.title(a, b),
    missing: (a, b) => b.one.others - a.one.others || ORDERS.title(a, b),
    title: (a, b) => compare(last(a), last(b)) || compare(a.name, b.name),
    first: (a, b) => compare(a.name, b.name),
  };
  const SHOW = {
    "": ["Everybody", () => true],
    follow: ["Those I follow", (one) => one.follow],
    read: ["Those I have read", (one) => one.read > 0],
    missing: ["Read, with missing titles", (one) => one.read > 0 && one.others > 0],
    unread: ["Not read yet", (one) => !one.read],
  };
  function face(one, some) {
    if (pictures[one.picture]) return make("img", { class: "face", src: `author-picture?id=${one.picture}`, alt: "", loading: "lazy", decoding: "async" });
    return picture(some.map(coverOf).find(Boolean)?.id, one.name);
  }
  const years = (one) => (one.born && one.died ? `${one.born}–${one.died}` : one.born ? `born ${one.born}` : null);
  groups.authors = {
    sorts: { read: "Most read", most: "Most books", missing: "Most missing", title: "Last name", first: "First name" },
    async load() {
      if (all && !changed) return;
      const answer = await fetch("authors.json");
      if (!answer.ok) throw new Error(answer.status);
      const got = await answer.json();
      for (const one of got.authors) one.text = plain(one.name);
      [pictures, known, all, changed] = [got.pictures, Boolean(got.made), got.authors, false];
    },
    show(wanted) {
      const free = { ...wanted, words: [] }, fitting = [];
      const any = [...FILTERS, "source", "format", "read"].every((field) => !wanted[field]?.length) && (!part || wanted.words.length > 0);
      for (const one of all ?? []) {
        const named = wanted.words.every((word) => one.text.includes(word));
        const some = mine(one).filter((book) => matches(book, named ? free : wanted));
        if (some.length || (any && named)) fitting.push({ one, name: one.name, some, named: named && wanted.words.length > 0, count: some.length, read: some.filter((book) => book.read === "yes").length });
      }
      form.elements.show.replaceChildren(...Object.entries(SHOW).map(([value, [name, test]]) => make("option", { value }, `${name} (${fitting.filter(({ one }) => test(one)).length})`)));
      form.elements.show.value = SHOW[wanted.show] ? wanted.show : "";
      const chosen = fitting.filter(({ one }) => (SHOW[wanted.show] ?? SHOW[""])[1](one)), order = ORDERS[wanted.sort] ?? ORDERS.read;
      chosen.sort((a, b) => b.named - a.named || order(a, b));
      found = [...new Set(chosen.flatMap((each) => each.some))];
      $("#count").textContent = chosen.length ? `${many(chosen.length, "author")}, ${many(found.length, wordOf())} in your library` : "No authors found. Try fewer words or filters.";
      $("#groups-hint").textContent = "How many you have read comes from your reading sheet. The same book in several languages counts once.";
      $("#groups").replaceChildren(...chosen.slice(0, shown).map(({ one, some, count }) => make("li", {}, make("a", { href: link(one, wanted.language?.length === 1 && some.length ? wanted.language[0] : "") }, face(one, some), make("span", { class: "title" }, one.name),
        make("span", { class: "facts" }, one.read ? `${short(one.read)} read` : "None read"), make("span", { class: "facts" }, count ? `${many(count, wordOf())} in your library` : part ? `No ${wordOf()}s in your library` : "Nothing in your library"),
        one.follow && one.others ? make("span", { class: "gap" }, `${many(one.others, "title")} missing`) : null))));
      return chosen.length;
    },
    find: (name) => all.find((one) => one.id === name) ?? all.find((one) => is(one, name)),
    page(one) {
      const every = mine(one), some = every.filter((book) => !part || PARTS[part].holds(book)), credit = pictures[one.picture];
      const only = new Set(one.edited), edited = some.filter((book) => only.has(book.id));
      const series = groups.series.of((name) => is(one, name)).filter((each) => !each.about), titles = make("div", {}, make("p", { class: "facts" }, "One moment…")), sum = make("p", { class: "facts" });
      const follow = make("button", { type: "button", "aria-pressed": String(one.follow) }, one.follow ? "Following" : "Follow");
      follow.addEventListener("click", async () => {
        const answer = await send("follow", { id: one.id, on: !one.follow });
        if (answer.problem) return void (sum.textContent = answer.problem);
        [one.follow, changed] = [!one.follow, true];
        follow.setAttribute("aria-pressed", String(one.follow));
        follow.textContent = one.follow ? "Following" : "Follow";
        tell(one, sum);
      });
      tell(one, sum);
      list(one, titles, sum, one.read > 0);
      return [make("div", { class: "author-top" },
        credit ? make("figure", {}, make("img", { class: "face", src: `author-picture?id=${one.picture}`, alt: `Picture of ${one.name}` }),
          make("figcaption", {}, "Picture: ", outside(credit.page, credit.by || "Wikimedia Commons"), ", ", credit.licence_page ? outside(credit.licence_page, credit.licence) : credit.licence)) : null,
        make("div", {}, make("h2", {}, one.name), make("p", { class: "facts" }, [years(one), `${short(one.read)} read`, `${many(some.length, wordOf())} in your library`].filter(Boolean).join(" · ")), sum,
          make("div", { class: "buttons" }, follow, some.length ? groups.selectAll(some) : null))),
      titles,
      ...(series.length ? [make("h3", {}, "Series in your library that Wikidata does not have"), make("ul", { class: "others" }, ...series.map((each) => groups.series.line(each)))] : []),
      ...(edited.length ? [make("h3", {}, "Edited by them"), make("ul", { class: "cards small" }, ...edited.sort(ORDER.title).map((book) => groups.tile(book)))] : [])];
    },
  };
  const outside = (href, ...text) => make("a", { href, target: "_blank", rel: "noopener noreferrer" }, ...text);
  function tell(one, place) {
    if (!one.sure || !one.read) return void place.replaceChildren();
    const waiting = one.unread.map((id) => byId.get(id)).filter(Boolean), left = one.others + waiting.length;
    const parts = [one.others ? `${many(one.others, "title")} missing${one.gone ? `, ${short(one.gone)} of them could not be found` : ""}` : null, waiting.length ? `${short(waiting.length)} in your library` : null].filter(Boolean);
    place.replaceChildren(left ? `Read all but ${short(left)} of the titles known here: ${parts.join(", and ")}.` : "You have read every title known here.",
      ...(waiting.length && waiting.length <= 6 ? [" Not read yet: ", ...waiting.flatMap((book, i) => [i ? ", " : "", make("a", { href: bookLink(book) }, book.title)]), "."] : []));
  }
  const MARKS = { want: "Want to read", gone: "Couldn't find", no: "Not interested", here: "I have it" }, HERE = "It is one of your books, or one you have read, under another title";
  const isAside = (book) => book.mark === "no" || book.mark === "here";
  async function list(one, place, sum, missing) {
    const got = await about(one, missing);
    if (!got) return void place.replaceChildren("This could not be read. Close the library and open it again.");
    const problem = make("p", { class: "hint", role: "status" }), state = {};
    async function mark(book, wanted) {
      const answer = await send("title", { id: one.id, key: book.key, mark: wanted });
      problem.textContent = answer.problem ?? "";
      if (answer.problem) return;
      [book.mark, changed] = [wanted, true];
      show();
    }
    const row = (book) => make("li", {}, make("span", {}, outside(`https://openlibrary.org/works/${book.work ?? book.id}`, book.title), make("span", { class: "facts" }, [book.year ?? book.date?.slice(0, 4), book.editions > 1 && book.work ? many(book.editions, "edition") : null, book.listed && book.mark !== "want" ? "on your wishlist" : null].filter(Boolean).join(" · "))),
      make("span", { class: "buttons" }, ...Object.entries(MARKS).map(([name, text]) => {
        const button = make("button", { type: "button", "aria-pressed": String(book.mark === name), ...(name === "here" ? { title: HERE } : {}) }, text);
        button.addEventListener("click", () => mark(book, book.mark === name ? null : name));
        return button;
      })));
    const folded = (name, some, open) => (some.length ? [make("details", open ? { open: "" } : {}, make("summary", {}, `${name} (${some.length})`), make("ul", { class: "others marks" }, ...some.map(row)))] : []);
    const foot = (item) => {
      const choice = make("select", { "aria-label": `Mark ${item.title}`, title: `${MARKS.here}: ${HERE}` }, make("option", { value: "" }, "Mark as…"), ...Object.entries(MARKS).map(([value, name]) => make("option", { value }, name)));
      choice.value = item.mark ?? "";
      choice.addEventListener("change", () => mark(item.work, choice.value || null));
      return make("span", { class: "facts" }, item.listed && item.mark !== "want" ? "On your wishlist" : null, choice, item.site ? outside(item.site, "About it") : null);
    };
    const every = [...got.works, ...got.aside].sort((a, b) => compare(a.date || "9999", b.date || "9999"));
    function show() {
      const works = every.filter((work) => !isAside(work)), items = groups.itemsOf(works).map((item, i) => ({ ...item, work: works[i] })), left = missing ? works.filter((work) => work.key && !work.aside) : [], set = [...every, ...got.perhaps].filter(isAside), opened = place.querySelector("details.aside")?.open;
      if (one.read && one.sure) [one.others, one.gone] = [left.length, left.filter((work) => work.mark === "gone").length];
      tell(one, sum);
      const put = folded("Set aside", set, opened), ask = missing || !known || !one.sure ? null : make("button", { type: "button" }, "Show missing titles");
      put[0]?.classList.add("aside");
      ask?.addEventListener("click", () => list(one, place, sum, true));
      place.replaceChildren(problem, items.length ? Completion.show(items, { series: got.series, few: 24, state, foot, open: groups.series.open }) : "", ask ?? "", ...put, ...folded("Perhaps by somebody else with this name", got.perhaps.filter((book) => !isAside(book))),
        make("p", { class: "hint" }, ...(!known ? ["The list of what authors wrote is not on this computer yet."] : !one.sure ? ["What is missing is not known. None of your books was found under this name at Open Library, so it could be somebody else with the same name."]
          : ["The titles come from ", outside(`https://openlibrary.org/authors/${one.key}`, "Open Library"), " and Wikidata. The list is not complete, and now and then it has a book of yours under another title."])), groups.toldBy(got.works));
    }
    show();
  }
  async function about(one, missing) {
    try { return await (await fetch("author.json?" + new URLSearchParams({ id: one.id, ...(missing ? { missing: 1 } : {}) }))).json(); } catch { return null; }
  }
}
