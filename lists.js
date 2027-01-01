"use strict";
{
  let all = null, shownTiles = STEP, opened = null;
  const root = $("#lists-body"), GONE = "This could not be fetched. Check the connection and try again. What is new in the app comes here when the laptop has sent it.";
  const link = (query) => "#lists?" + new URLSearchParams(query);
  async function load() {
    const answer = await fetch("lists.json");
    if (!answer.ok) throw new Error(answer.status);
    all = (await answer.json()).lists;
  }
  function card(one) {
    const book = one.books.map((id) => byId.get(id)).find((book) => book && coverOf(book)) ?? byId.get(one.books[0]);
    return make("li", {}, make("a", { href: link({ list: one.id }) }, picture(one.file ?? (book && coverOf(book)?.id), one.name), make("span", { class: "title" }, one.name),
      ...(one.count ? [make("span", { class: "facts" }, `You have ${one.have} of ${one.count}`), one.read ? make("span", { class: "read" }, `✓ ${one.read} read`) : null] : [make("span", { class: "facts" }, "Nothing in it yet")])));
  }
  function maker(after) {
    const said = make("p", { role: "status" }), form = make("form", { class: "ask" }, make("input", { name: "name", maxlength: "100", autocomplete: "off", required: "", placeholder: "Name of the list", "aria-label": "Name of the new list" }), make("button", {}, "Make it"));
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      const answer = await send("list", { do: "make", name: form.elements.name.value });
      if (answer.problem) return void (said.textContent = answer.problem);
      form.reset();
      said.textContent = "";
      await after(answer.id);
    });
    return make("div", {}, form, said);
  }
  function overview() {
    const groups = new Map();
    for (const one of all) groups.set(one.group, [...(groups.get(one.group) ?? []), one]);
    const own = groups.get("Your own lists") ?? [];
    groups.delete("Your own lists");
    root.replaceChildren(
      make("h2", {}, "Your own lists"), own.length ? make("ul", { class: "cards" }, ...own.map(card)) : make("p", { class: "hint" }, "You have no lists of your own yet. They can hold books, audiobooks and comics, also ones you do not have."),
      make("details", {}, make("summary", {}, "Make a list of your own"), maker((id) => { location.hash = link({ list: `own-${id}` }); })),
      ...[...groups].flatMap(([name, some]) => [make("h2", {}, name), make("ul", { class: "cards" }, ...some.map(card))]),
      make("p", { class: "hint" }, "A book counts as yours or as read in any language, as far as the titles of its translations are known. They come from ", outside("https://www.wikidata.org", "Wikidata"), ". The top lists and the winners were put together in December 2026 and January 2027."));
  }
  const SHOW = {
    "": ["Everything", () => true], have: ["What I have", (one) => one.have], missing: ["Not in my library", (one) => !one.have], waiting: ["In my library, not read", (one) => one.have && !one.read],
    unread: ["Not read", (one) => !one.read], read: ["Read", (one) => one.read],
  };
  const nameOf = (one) => one.title || one.authors[0];
  const SORTS = {
    "": ["The order of the list", (a, b) => a.place - b.place], turned: ["Turned round", (a, b) => b.place - a.place],
    title: ["Title", (a, b) => compare(nameOf(a), nameOf(b))], author: ["Author", (a, b) => compare(a.authors[0]?.split(" ").at(-1) ?? "￿", b.authors[0]?.split(" ").at(-1) ?? "￿") || a.place - b.place],
  };
  const small = (text, action) => button(text, action, { class: "small" });
  function wishButton(item) {
    const text = () => (item.wished ? "✓ On your wishlist" : "Add to wishlist");
    const wish = small(text(), async () => {
      const answer = await send("list-wish", { list: opened.id, key: item.key, on: !item.wished });
      if (answer.problem) return void (wish.textContent = answer.problem);
      item.wished = !item.wished;
      wish.textContent = text();
    });
    return wish;
  }
  function sameButton(item) {
    const choose = small("I know it under another title", async () => {
      const place = make("div", { class: "same" }, "Reading…");
      choose.replaceWith(place);
      let titles;
      try { ({ titles } = await (await fetch("list-choices.json?" + new URLSearchParams({ list: opened.id, key: item.key }))).json()); } catch { return void (place.textContent = GONE); }
      const which = make("select", { "aria-label": `Which of your books is ${item.title}?` }, make("option", { value: "" }, "Which one?"), ...titles.map((one, i) => make("option", { value: i }, one.title + (one.have ? "" : " (read, not in your library)"))));
      which.addEventListener("change", () => { if (which.value) sent("list-same", { list: opened.id, key: item.key, same: titles[which.value].same }); });
      place.replaceChildren(which);
      which.focus();
    });
    return choose;
  }
  async function sent(address, what) {
    const answer = await send(address, what);
    if (answer.problem) $("#list-said").textContent = answer.problem;
    else await openList(opened.id, true);
    return answer;
  }
  function tile(item) {
    const book = (item.books ?? []).map((id) => byId.get(id)).find(Boolean), covered = (item.books ?? []).map((id) => byId.get(id)).find((one) => one && coverOf(one)), own = opened.sort === "own";
    const href = item.kind === "series" ? (item.set ? window.Groups.link({ series: item.set }) : book ? bookLink(book) : null) : item.kind === "author" ? (item.author ? window.Groups.link({ author: item.author }) : null) : item.kind === "comic" ? (item.series ? "#comics?" + new URLSearchParams({ series: item.series }) : book ? bookLink(book) : null) : book ? bookLink(book) : null;
    const face = item.have ? picture(item.file ?? (covered && coverOf(covered).id), nameOf(item)) : item.cover ? coverFrom(item) : make("span", { class: "cover" }, item.read ? "Not in your library" : "Missing");
    const languages = item.kind === "book" ? [...new Set((item.books ?? []).map((id) => byId.get(id)?.language).filter(Boolean))] : [];
    const facts = [item.kind !== "author" && item.authors.length ? item.authors.join(", ") : null, opened.sort === "ranking" ? `Number ${item.place} · ★ ${item.rating.toFixed(2)} (${item.raters.toLocaleString("en")})` : [opened.sort === "top" ? `Number ${item.place}` : null, item.note ?? item.year].filter(Boolean).join(" · "),
      item.kind === "comic" && item.series ? (item.volumes ? `You have ${item.volumes}${item.total && item.total >= item.volumes ? ` of ${item.total}` : ""} volumes` : `You have ${many(item.chapters, "chapter")}`) : null,
      ["author", "series"].includes(item.kind) && item.have ? `${many(item.books.length, "book")} in your library` : null,
      languages.length ? `In ${languages.slice(0, 3).map(languageName).join(", ")}${languages.length > 3 ? ` and ${languages.length - 3} more` : ""}` : null, item.within ? `Within ${item.within}` : null, item.kind === "book" && book && soundOnly(book) ? "Audiobook" : null,
      item.also.length ? `${opened.sort === "prize" ? "Also " : ""}${item.also.join(", ")}` : null];
    const read = !item.read ? null : item.kind === "comic" ? (item.read_volumes ? `✓ Read ${many(item.read_volumes, "volume")}` : "✓ Read") : ["author", "series"].includes(item.kind) ? `✓ ${many(item.read_books, "book")} read` : `✓ Read${item.read_in?.length ? ` in ${item.read_in.map(languageName).join(", ")}` : ""}`;
    const inside = [face, make("span", { class: "title" }, nameOf(item)), ...facts.filter(Boolean).map((text) => make("span", { class: "facts" }, String(text))), read ? make("span", { class: "read" }, read) : null];
    return make("li", item.have ? {} : { class: "empty" }, href ? make("a", { href }, ...inside) : make("div", {}, ...inside),
      !item.have && !["author", "series"].includes(item.kind) ? wishButton(item) : null, item.others ? sameButton(item) : null, item.same ? small("Not the same book", () => sent("list-same", { list: opened.id, key: item.key, same: null })) : null,
      own ? small("Take out", () => sent("list", { do: "out", list: opened.id, key: item.key })) : null);
  }
  function draw(query) {
    const some = opened.items.filter(SHOW[query.show]?.[1] ?? SHOW[""][1]).sort(SORTS[query.sort]?.[1] ?? SORTS[""][1]);
    $("#list-tiles").replaceChildren(...some.slice(0, shownTiles).map(tile));
    $("#list-count").textContent = some.length === opened.items.length ? "" : some.length ? `${some.length} of ${opened.items.length}` : "Nothing here fits.";
    $("#list-more").hidden = some.length <= shownTiles;
  }
  function remover(one) {
    const ask = button("Delete this list", () => {
      const sure = make("span", {}, "The titles themselves stay in your library. ", button("Delete it", async () => {
        const answer = await send("list", { do: "remove", list: one.id });
        if (answer.problem) return void ($("#list-said").textContent = answer.problem);
        location.hash = "#lists";
      }), " ", button("Keep it", () => sure.replaceWith(ask)));
      ask.replaceWith(sure);
    });
    return ask;
  }
  function changer(one) {
    const form = make("form", { class: "ask" }, make("input", { name: "name", value: one.name, maxlength: "100", autocomplete: "off", required: "", "aria-label": "Name of the list" }), make("button", {}, "Rename"));
    form.addEventListener("submit", (event) => { event.preventDefault(); sent("list", { do: "rename", list: one.id, name: form.elements.name.value }); });
    return make("details", {}, make("summary", {}, "Rename or delete this list"), form, make("p", {}, remover(one)));
  }
  const asItem = {
    book: (book) => ({ kind: "book", title: book.title || book.files[0].name, authors: (book.authors ?? "").split("; ").filter(Boolean), language: book.language ?? "", book: book.id, ...(Number(book.year) ? { year: Number(book.year) } : {}) }),
    comic: (one) => ({ kind: "comic", title: one.series, authors: one.author ? one.author.split(",").map((name) => name.trim()) : [], language: one.language ?? "", series: one.id }),
    foundBook: (one) => ({ kind: "book", title: one.title, authors: one.authors.split("; "), isbn: one.isbn, language: one.language, ...(one.year ? { year: one.year } : {}) }),
    foundComic: (one) => ({ kind: "comic", title: one.title, authors: one.authors.split("; "), comic: one.id, cover: one.cover, link: one.link, language: one.language, ...(one.year ? { year: one.year } : {}) }),
  };
  function finder(one) {
    const form = make("form", { class: "ask" }, make("input", { type: "search", name: "q", autocomplete: "off", required: "", placeholder: "Title or author", "aria-label": "Find a title to put in" }), make("button", {}, "Find"));
    const results = make("ul", { class: "list" }), said = make("p", { role: "status" });
    const line = (item, facts, face) => {
      const put = button("Put in", async () => {
        const answer = await sent("list", { do: "in", list: one.id, items: [item] });
        if (!answer.problem) put.replaceWith(answer.put ? "✓ In this list" : "Is in this list already");
      });
      return make("li", {}, make("div", {}, make("strong", {}, item.title), make("small", {}, facts.filter(Boolean).join(" · "))), put, face ?? null);
    };
    let asked = 0;
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      const mine = ++asked, q = form.elements.q.value.trim(), words = plain(q).split(/\s+/).filter(Boolean);
      if (!words.length) return;
      results.replaceChildren();
      said.textContent = "Looking…";
      const here = [];
      try { await loadSeries(); } catch { /* the books can still be found */ }
      for (const each of series ?? []) if (words.every((word) => each.titles.includes(word) || plain(each.author ?? "").includes(word))) here.push(line(asItem.comic(each), [each.author, languageName(each.language), "comic in your library"]));
      const fits = (book) => { const text = plain([book.title, book.authors].filter(Boolean).join(" ")); return words.every((word) => text.includes(word)); };
      const mineToo = books.filter((book) => ["book", "audiobook"].includes(book.type) && fits(book)).map((book) => line(asItem.book(book), [book.authors?.replaceAll("; ", ", "), book.year, languageName(book.language), "in your library"]));
      const some = [...here.slice(0, 12), ...mineToo.slice(0, 24)];
      results.replaceChildren(...some);
      const look = async (address, name) => { try { return (await (await fetch(`${address}?` + new URLSearchParams({ q, sort: "popular" }))).json())[name] ?? []; } catch { return []; } };
      const [moreBooks, moreComics] = await Promise.all([look("book-discover.json", "found"), look("discover.json", "series")]);
      if (mine !== asked) return;
      results.append(...moreBooks.slice(0, 12).map((each) => line(asItem.foundBook(each), [each.authors.replaceAll("; ", ", "), each.year, "not in your library"])),
        ...moreComics.slice(0, 12).map((each) => line(asItem.foundComic(each), [each.authors.replaceAll("; ", ", "), each.year, "comic, not in your library"])));
      said.textContent = results.children.length ? "" : "Nothing found. You can type it in below.";
    });
    const typed = make("form", { class: "row" }, make("label", {}, "Title ", make("input", { name: "title", maxlength: "300", required: "", autocomplete: "off" })), make("label", {}, "Author ", make("input", { name: "author", maxlength: "100", autocomplete: "off" })),
      make("label", {}, "Kind ", make("select", { name: "kind" }, make("option", { value: "book" }, "Book"), make("option", { value: "comic" }, "Comic"))), make("button", {}, "Put in"));
    typed.addEventListener("submit", async (event) => {
      event.preventDefault();
      const { title, author, kind } = typed.elements;
      const answer = await sent("list", { do: "in", list: one.id, items: [{ kind: kind.value, title: title.value, authors: author.value.split(/[;,]/).map((name) => name.trim()).filter(Boolean) }] });
      if (!answer.problem) typed.reset();
    });
    return make("details", one.items.length ? {} : { open: "" }, make("summary", {}, "Put titles in"), form, said, results, make("details", {}, make("summary", {}, "Not found? Type it in"), typed));
  }
  function ranking(one) {
    const said = make("span", { role: "status" }), fresh = new Set(one.new);
    const lines = [one.new.length ? `New since the last ranking: ${one.items.filter((item) => fresh.has(item.key)).map(nameOf).join(", ")}.` : null, one.gone.length ? `No longer in it: ${one.gone.join(", ")}.` : null].filter(Boolean);
    return make("div", {}, make("p", { class: "hint" }, `This ranking is from ${listedDay(one.day)}. It stays as it is until you make a new one. `, button("Make a new ranking", async () => { said.textContent = (await sent("list-rank", { list: one.id })).problem ?? ""; }, { class: "small" }), " ", said),
      lines.length ? make("details", {}, make("summary", {}, "What changed"), ...lines.map((text) => make("p", {}, text))) : null);
  }
  let kept = null;
  async function openList(id, again = false) {
    const query = Object.fromEntries(new URLSearchParams(location.hash.split("?")[1] ?? ""));
    const answer = await fetch("list.json?" + new URLSearchParams({ list: id }));
    if (!answer.ok) throw new Error(answer.status);
    const one = await answer.json();
    if (query.list !== id || $("#lists").hidden) return;
    if (one.problem) return void root.replaceChildren(make("p", {}, make("a", { href: "#lists" }, "← All lists")), make("p", {}, one.problem));
    if (!again) shownTiles = STEP;
    opened = one;
    const have = one.items.filter((item) => item.have).length, read = one.items.filter((item) => item.read).length, n = one.items.length;
    const authors = one.items[0]?.kind === "author", some = one.items[0]?.kind === "series", what = authors ? "author" : some ? "series" : "title";
    const form = make("form", { class: "row" }, ...[["show", "Show", SHOW], ["sort", "Sort by", SORTS]].map(([name, text, options]) => make("label", {}, `${text} `, make("select", { name }, ...Object.entries(options)
      .map(([value, [each, test]]) => make("option", { value }, name === "show" ? `${each} (${one.items.filter(test).length})` : value === "" && one.sort === "prize" ? "Newest prize first" : value === "turned" ? (one.sort === "prize" ? "Oldest prize first" : "Last ones first") : each))))));
    for (const field of form.elements) field.value = query[field.name] ?? "";
    form.addEventListener("submit", (event) => event.preventDefault());
    form.addEventListener("input", () => {
      const wanted = Object.fromEntries([...new FormData(form)].filter(([, value]) => value));
      history.replaceState(null, "", link({ list: id, ...wanted }));
      $("#back").href = location.hash;
      shownTiles = STEP;
      draw(wanted);
    });
    if (!again || !kept) kept = one.sort === "own" ? [finder(one), changer(one)] : null;
    const more = button("Show more", () => { shownTiles += STEP; draw(Object.fromEntries(new FormData(form))); }, { id: "list-more", hidden: "" });
    root.replaceChildren(...[make("p", {}, make("a", { href: "#lists" }, "← All lists")), make("h2", {}, one.name),
      make("p", { class: "facts" }, n ? `${what === "series" ? `${n} series` : many(n, what)}. You have ${authors ? "books by " : some ? "books of " : ""}${have} of them and have read ${authors ? "something by " : some ? "something of " : ""}${read}.` : "Nothing in it yet."),
      n ? make("progress", { max: n, value: read, "aria-label": "How much of it you have read" }) : null, one.about ? make("p", { class: "hint" }, one.about) : null, one.sort === "ranking" ? ranking(one) : null,
      make("p", { id: "list-said", role: "status" }), ...(kept ?? []), n ? form : null, make("p", { id: "list-count", class: "hint", role: "status" }), make("ul", { id: "list-tiles", class: "cards small" }), more].filter(Boolean));
    draw(Object.fromEntries(new FormData(form)));
  }
  function chooser(items, name = "Add to a list") {
    const place = make("span", { class: "to-list" }), said = make("span", { class: "hint", role: "status" });
    const put = async (id, called) => {
      const answer = await send("list", { do: "in", list: id, items: items() });
      said.replaceChildren(" ", ...(answer.problem ? [answer.problem] : [answer.put ? "✓ In " : "Already in ", make("a", { href: link({ list: id }) }, called)]));
    };
    const open = button(name, async () => {
      try { await load(); } catch { return void (said.textContent = ` ${GONE}`); }
      const own = all.filter((one) => one.sort === "own"), key = "+";
      const which = make("select", { "aria-label": name }, make("option", { value: "" }, "Which list?"), ...own.map((one) => make("option", { value: one.id }, one.name)), make("option", { value: key }, "A new list…"));
      const back = () => which.replaceWith(open);
      which.addEventListener("change", async () => {
        if (which.value !== key) { await put(which.value, own.find((one) => one.id === which.value).name); return back(); }
        const made = maker(async (id) => { await load(); await put(`own-${id}`, all.find((one) => one.id === `own-${id}`).name); made.replaceWith(open); });
        which.replaceWith(made);
        made.querySelector("input").focus();
      });
      open.replaceWith(which);
      which.focus();
    });
    place.append(open, said);
    return place;
  }
  window.Lists = { chooser, ofBook: (book) => chooser(() => [asItem.book(book)]), ofComic: (one) => chooser(() => [asItem.comic(one)]), ofBooks: (some) => chooser(() => some().map(asItem.book), "Put these in a list") };
  window.openLists = async (text) => {
    if (new URLSearchParams(text).get("list") === "next") return void location.replace("#reads?in=books&view=next");
    const query = Object.fromEntries(new URLSearchParams(text)), here = () => !$("#lists").hidden && location.hash.split("?")[1] === (text || undefined);
    $("#back").href = location.hash;
    root.replaceChildren(make("p", { class: "hint", role: "status" }, "Comparing with your library and what you have read…"));
    kept = null;
    try {
      if (!query.list) {
        await load();
        if (here()) overview();
      } else await openList(query.list);
      if (here()) scrollTo(0, 0);
    } catch { root.replaceChildren(make("p", { role: "status" }, GONE)); }
  };
}
