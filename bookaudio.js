"use strict";
{
  const form_ = $("#filters"), form = $("#spoken-filters"), fields = form.elements, list = $("#spoken-list"), STEPS = 40;
  let now = null, asking = null, shown = STEPS;
  const of = new Map();
  const has = (book) => book.audio.length > 0 || book.files.some(isAudio) || Boolean(window.madeAudio?.has(book));
  const own = (book) => book.language || NONE;
  const inMine = (one, book) => one.language !== "" && one.language === book.language;
  const KNOWN = { exists: "An audiobook exists", have: "I have the audiobook", none: "No audiobook known" };
  const Spoken = window.Spoken = { KNOWN };
  Spoken.ready = () => Boolean(now);
  Spoken.fits = (book, wanted) => {
    if (!now || !PARTS.books.holds(book) || soundOnly(book)) return false;
    const there = (has(book) && !now.plays?.includes(book.id)) || (of.get(book.id) ?? []).some((one) => inMine(one, book) && one.have.length), exists = there || (of.get(book.id) ?? []).some((one) => inMine(one, book));
    return { exists, have: there, none: !exists }[wanted];
  };
  Spoken.load = () => asking ??= (async () => {
    try {
      const [sent] = await Promise.all([fetch("book-audio.json"), window.loadMade?.()]);
      if (!sent.ok) throw new Error(sent.status);
      const answer = await sent.json();
      of.clear();
      for (const one of answer.editions) {
        one.mine = one.books.map((id) => byId.get(id)).filter(Boolean);
        for (const book of one.mine) of.get(book.id)?.push(one) ?? of.set(book.id, [one]);
      }
      for (const one of answer.editions) {
        one.texts = one.mine.filter((book) => book.files.some((file) => !isAudio(file)));
        one.read = [...new Set(one.mine.filter((book) => book.read === "yes").map(own))];
        one.best = [...one.texts].sort((a, b) => weighed(b) - weighed(a) || atAmazon(b) - atAmazon(a))[0];
        one.near = one.texts.some((book) => inMine(one, book));
        one.text = plain([one.title, one.publisher, ...one.readers, ...one.mine.map((book) => book.text)].join(" "));
      }
      now = answer;
    } catch { asking = null; }
    return Boolean(now);
  })();
  const spokenIn = (one) => (one.language ? `in ${languageName(one.language)}` : "language not known");
  const facts = (one) => [one.minutes ? window.roughTime(one.minutes * 60) : null, one.readers.length ? `read by ${one.readers.join(", ")}` : null, one.publisher, one.year].filter(Boolean).join(" · ");
  const sourcesOf = (one) => Object.entries(one.links).map(([name, link]) => outside(link, name));
  const atAudible = (one) => outside(`https://www.audible.com/search?keywords=${encodeURIComponent(`${one.title} ${one.mine[0]?.authors?.split("; ")[0] ?? ""}`)}`, "Search at Audible");
  const toBook = (book) => make("a", { href: bookLink(book) }, `${book.title} (${languageName(book.language)})`);
  Spoken.ofBook = (book) => {
    const place = make("div", { class: "spoken" });
    if (!PARTS.books.holds(book)) return place;
    Spoken.load().then(() => {
      const some = (of.get(book.id) ?? []).filter((one) => !(inMine(one, book) && has(book) && one.have.includes(book.id)) || book.files.some((file) => !isAudio(file)));
      const rank = (one) => (inMine(one, book) ? 0 : one.have.length ? 1 : 2), lines = [...some].sort((a, b) => rank(a) - rank(b) || compare(languageName(a.language), languageName(b.language))).map((one) => {
        const mine = one.have.map((id) => byId.get(id)).filter(Boolean);
        return make("li", {}, make("a", { href: `#book-audio?${new URLSearchParams({ of: book.id, show: "all" })}` }, `${one.title}, ${spokenIn(one)}`), make("small", {}, ` ${facts(one)}`),
          ...(mine.length ? [make("span", { class: "good" }, " ✓ You have it "), ...mine.filter((other) => other !== book).map((other) => make("a", { href: bookLink(other) }, "Open"))] : []));
      });
      const texts = [...new Set((of.get(book.id) ?? []).flatMap((one) => one.texts))].filter((other) => other !== book);
      if (lines.length) place.append(make("h4", {}, "Audiobooks"), make("ul", {}, ...lines));
      if (texts.length && has(book)) place.append(make("h4", {}, "The same book as text"), make("ul", {}, ...texts.map((other) => make("li", {}, toBook(other)))));
      if (now && !lines.length && !has(book)) place.append(make("p", { class: "hint" }, "No audiobook known. The lists have gaps, so there can still be one."));
    });
    return place;
  };
  form_.elements.spoken.replaceChildren(...[["", "Any"], ...Object.entries(KNOWN)].map(([value, text]) => make("option", { value }, text)));
  const SHOW = {
    "": ["Not read, not in my audiobooks", (one) => !one.read.length && !one.have.length], unheard: ["Not in my audiobooks", (one) => !one.have.length], have: ["In my audiobooks", (one) => one.have.length > 0],
    all: ["Everything", () => true], hidden: ["Not for me", null],
  };
  const NEAR = { "": ["Any", () => true], same: ["Same language as my book", (one) => one.near], other: ["Another language than my book", (one) => !one.near] };
  const SORTS = {
    "": ["Best rated", (a, b) => weighed(b.best) - weighed(a.best) || atAmazon(b.best) - atAmazon(a.best)], title: ["Title", () => 0], author: ["Author", (a, b) => compare(a.best.authors || "￿", b.best.authors || "￿")],
    short: ["Shortest", (a, b) => (a.minutes ?? 1e6) - (b.minutes ?? 1e6)], long: ["Longest", (a, b) => (b.minutes ?? 0) - (a.minutes ?? 0)],
  };
  const wantedNow = () => new URLSearchParams([...new FormData(form)].filter(([, value]) => value));
  function row(one) {
    const item = make("li", { class: "find plain" }, make("div", {},
      make("span", { class: "title" }, one.title), make("span", { class: "facts" }, one.best.authors?.replaceAll("; ", ", ") ?? ""),
      make("span", { class: "facts" }, [one.language ? languageName(one.language) : "Language not known", facts(one)].filter(Boolean).join(" · ")),
      make("span", { class: "facts" }, "Your book: ", ...one.texts.flatMap((book, i) => [i ? ", " : "", toBook(book)])),
      readersOf(one.best) ? make("span", { class: "facts" }, readersOf(one.best)) : null,
      one.read.length ? make("span", { class: "good facts" }, `✓ Read in ${one.read.map(languageName).join(", ")}`) : null,
      one.have.length ? make("span", { class: "good facts" }, "✓ In your audiobooks ", ...one.have.map((id) => byId.get(id)).filter(Boolean).slice(0, 1).map((book) => make("a", { href: bookLink(book) }, "Open"))) : null),
    make("div", { class: "tools" }, one.have.length ? null : atAudible(one), ...sourcesOf(one), button(one.hidden ? "Show it again" : "Not for me", async () => {
      const choose = (on) => send("book-choice", { kind: "audio-books", id: one.id, on }), answer = await choose(!one.hidden);
      if (answer.problem) return void ($("#spoken-problem").textContent = answer.problem);
      one.hidden = !one.hidden;
      const undo = make("li", { class: "gone" }, `${one.title} is ${one.hidden ? "not shown any more" : "shown again"}. `, button("Undo", async () => {
        if ((await choose(!one.hidden)).problem) return;
        one.hidden = !one.hidden;
        undo.replaceWith(row(one));
      }));
      item.replaceWith(undo);
    })));
    return item;
  }
  function show() {
    const wanted = wantedNow(), words = plain(wanted.get("q") ?? "").split(/\s+/).filter(Boolean), about = wanted.get("of"), hiding = wanted.get("show") === "hidden";
    const some = now.editions.filter((one) => one.texts.length && one.best), test = SHOW[wanted.get("show") ?? ""]?.[1], near = (NEAR[wanted.get("near") ?? ""] ?? NEAR[""])[1];
    const fits = (one, except) => (about ? one.books.includes(about) : true) && (hiding ? one.hidden : !one.hidden && test(one)) && near(one) && words.every((word) => one.text.includes(word))
      && (!wanted.get("fiction") || one.best.fiction === wanted.get("fiction")) && (except === "genre" || !wanted.get("genre") || one.best.genre === wanted.get("genre"))
      && (except === "l" || !wanted.getAll("l").length || wanted.getAll("l").includes(one.language || NONE));
    const offer = (name, value, text) => {
      const counts = new Map(wanted.getAll(name).map((one) => [one, 0]));
      for (const one of some) if (value(one) && fits(one, name)) counts.set(value(one), (counts.get(value(one)) ?? 0) + 1);
      return [...counts].sort((a, b) => b[1] - a[1]).map(([each, n]) => [each, `${text(each)} (${n})`]);
    };
    fillMany(form.querySelector("[data-name=l]"), offer("l", (one) => one.language || NONE, languageName), wanted.getAll("l"));
    fields.genre.replaceChildren(...[["", "Any"], ...offer("genre", (one) => one.best.genre, (name) => name)].map(([value, text]) => make("option", { value }, text)));
    fields.genre.value = wanted.get("genre") ?? "";
    const order = (SORTS[wanted.get("sort") ?? ""] ?? SORTS[""])[1], found = some.filter((one) => fits(one)).sort((a, b) => order(a, b) || compare(a.title, b.title));
    $("#spoken-of").replaceChildren(...(about && byId.get(about) ? ["Audiobooks of ", toBook(byId.get(about)), " · ", make("a", { href: "#book-audio" }, "Show those of all my books")] : []));
    $("#spoken-count").textContent = found.length ? `${many(found.length, "audiobook")} of books in your library` : "Nothing found. Try fewer words or filters.";
    list.replaceChildren(...found.slice(0, shown).map(row));
    $("#spoken-more").hidden = found.length <= shown;
    $("#spoken-from").textContent = [now.day ? `Looked up at Open Library and Libris on ${listedDay(now.day)}` : "Nothing was looked up at Open Library and Libris yet", now.hardcover ? "and compared with Hardcover's list" : ""].filter(Boolean).join(" ") + ".";
  }
  form.addEventListener("submit", (event) => event.preventDefault());
  form.addEventListener("input", () => {
    history.replaceState(null, "", "#book-audio?" + wantedNow());
    shown = STEPS;
    if (now) show();
  });
  form.addEventListener("reset", (event) => { event.preventDefault(); location.hash = "#book-audio"; window.openBookAudio(""); });
  $("#spoken-more").addEventListener("click", () => { shown += STEPS; show(); });
  for (const [name, options] of [["show", SHOW], ["near", NEAR], ["sort", SORTS]]) fields[name].replaceChildren(...Object.entries(options).map(([value, [text]]) => make("option", { value }, text)));
  window.openBookAudio = async (query) => {
    const wanted = new URLSearchParams(query), chosen = wanted.getAll("l"), genre = wanted.get("genre");
    fillMany(form.querySelector("[data-name=l]"), chosen.map((code) => [code, languageName(code)]), chosen);
    fields.genre.replaceChildren(...["", ...(genre ? [genre] : [])].map((value) => make("option", { value }, value || "Any")));
    for (const field of fields) if (field.name && field.type !== "checkbox") {
      field.value = wanted.get(field.name) ?? "";
      if (field.selectedIndex < 0) field.value = "";
    }
    $("#spoken-problem").textContent = "";
    shown = STEPS;
    if (!now) $("#spoken-count").textContent = "Comparing your books with the lists of audiobooks…";
    if (!await Spoken.load()) return void ($("#spoken-count").textContent = "This could not be fetched. Check the connection and try again. What is new in the app comes here when the laptop has sent it.");
    show();
  };
}
