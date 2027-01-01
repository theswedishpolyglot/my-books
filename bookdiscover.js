"use strict";
{
  const form = $("#books-filters"), fields = form.elements, WISH = "Add to wishlist", WISHED = "✓ On your wishlist";
  const GONE = "This could not be fetched. Check the connection and try again. What is new in the app comes here when the laptop has sent it.";
  const SHOW = {
    "": [["", "New to me"], ["wished", "On my wishlist"], ["hidden", "Not for me"]],
    series: [["", "Series I have not begun"], ["begun", "Series to go on with"], ["hidden", "Not for me"]],
    franchises: [["", "New to me"], ["begun", "More from those I know"], ["hidden", "Not for me"]],
    authors: [["", "Authors I have not read"], ["hidden", "Not for me"]],
  };
  const HINTS = {
    suggested: "The first ones are liked by the readers of the books you rated highest. Your answers in \"Review\" make this better.",
    rating: "Most books here have between 4.3 and 4.8, because people are kind at shops. A rating counts more the more people gave it.",
    levels: "In levels by the number of people who rated them, and by rating within each level.",
    gems: "Well rated, but not among the best known: rated by 100 to 2,000 people.",
  };
  let shown = 0, asked = 0, level = null;
  const wantedNow = () => new URLSearchParams([...new FormData(form)].filter(([, value]) => value));
  const heardOnly = () => fields.in.value === "audiobooks";
  const address = (what) => { const query = new URLSearchParams(Object.entries({ ...what, in: what.view ? "" : fields.in.value }).filter(([, value]) => value)).toString(); return query ? `#discover?${query}` : "#discover"; };
  const say = (text) => { $("#books-problem").textContent = text; };
  const stars = (one) => one.rating && `★ ${one.rating.toFixed(1)} (${many(one.raters, "rating")})`;
  const search = (one) => encodeURIComponent(one.isbn || `${one.title} ${one.authors.split("; ")[0]}`);
  const atAudible = (words, text) => outside(`https://www.audible.com/search?keywords=${encodeURIComponent(words)}`, text);
  function heard(one) {
    if (!one.audio) return null;
    const { minutes, readers } = one.audio;
    return make("p", { class: "heard" }, ["Also as an audiobook", minutes ? window.roughTime(minutes * 60) : null, readers.length ? `read by ${readers.join(", ")}` : null].filter(Boolean).join(" · "));
  }
  function face(one) {
    const empty = () => make("span", { class: "cover" });
    if (!one.isbn) return empty();
    const image = make("img", { class: "cover", src: `https://covers.openlibrary.org/b/isbn/${one.isbn}-M.jpg?default=false`, alt: "", loading: "lazy", decoding: "async", referrerpolicy: "no-referrer" });
    image.addEventListener("error", () => image.replaceWith(empty()), { once: true });
    return image;
  }
  function wishButton(one, text = WISH) {
    const wish = button(one.wished ? WISHED : text, async () => {
      const answer = await send("book-wish", { id: one.id, on: !one.wished });
      if (answer.problem) return say(answer.problem);
      one.wished = !one.wished;
      wish.textContent = one.wished ? WISHED : text;
    });
    return wish;
  }
  function notForMe(kind, one, name, item, again) {
    const choose = (on) => send("book-choice", { kind, id: one.id, on });
    return button(one.hidden ? "Show it again" : "Not for me", async () => {
      const answer = await choose(!one.hidden);
      if (answer.problem) return say(answer.problem);
      one.hidden = !one.hidden;
      const undo = make("li", { class: "gone" }, `${name} is ${one.hidden ? "not shown any more" : "shown again"}. `, button("Undo", async () => {
        if ((await choose(!one.hidden)).problem) return;
        one.hidden = !one.hidden;
        undo.replaceWith(again(one));
      }));
      item().replaceWith(undo);
    });
  }
  function why(one) {
    if (!one.why.length) return null;
    const some = one.why.map((book) => `${book.title}${book.rating ? ` (you gave it ${Number(book.rating.toFixed(1))})` : ""}`);
    return make("p", { class: "why" }, `Liked by readers of ${some.length > 1 ? `${some.slice(0, -1).join(", ")} and ${some.at(-1)}` : some[0]}`);
  }
  const volumeOf = (one) => (one.number ? `volume ${one.number} of ` : "part of ");
  function people(names) {
    return names.split("; ").flatMap((name, i) => [i ? ", " : "", make("a", { href: address({ q: name }), title: `Books by ${name}` }, name)]);
  }
  function bookRow(one) {
    const facts = [one.year, one.language && one.language !== "en" ? languageName(one.language) : null].filter(Boolean).join(" · ");
    const tag = (name) => {
      const link = make("button", { type: "button", class: "tag", title: `Only books about "${name}"` }, name);
      link.addEventListener("click", () => {
        const now = wantedNow();
        if (!now.getAll("subject").includes(name)) now.append("subject", name);
        location.hash = "#discover?" + now;
      });
      return link;
    };
    const item = make("li", { class: "find" }, face(one), make("div", {},
      make("span", { class: "title" }, one.title), one.subtitle ? make("span", { class: "facts" }, one.subtitle) : null,
      make("span", { class: "facts" }, ...people(one.authors), facts ? ` · ${facts}` : ""),
      one.series ? make("span", { class: "facts" }, volumeOf(one), make("a", { href: address({ view: "series", q: `${one.series.name} ${one.authors.split("; ")[0]}` }) }, one.series.name)) : null,
      make("span", { class: "facts" }, stars(one) || ""), heard(one), why(one),
      one.read_by ? make("p", { class: "why" }, `You have read ${many(one.read_by, "book")} by ${one.authors.split("; ")[0]}`) : null,
      one.about ? make("details", { class: "about" }, make("summary", {}, one.about)) : null,
      make("p", { class: "tags" }, ...one.subjects.map(tag))),
    make("div", { class: "tools" }, wishButton(one), notForMe("books", one, one.title, () => item, bookRow),
      outside(`https://www.goodreads.com/search?q=${search(one)}`, "Goodreads"), outside(`https://openlibrary.org/search?q=${search(one)}`, "Open Library"),
      atAudible(`${one.title} ${one.authors.split("; ")[0]}`, "Search at Audible")));
    return item;
  }
  function seriesRow(one) {
    const mark = (volume) => (volume.read ? " ✓ read" : volume.here ? " ✓ in your library" : "");
    const line = (volume) => make("li", {}, `${volume.number ? `${volume.number}. ` : ""}${volume.title}`, make("span", { class: "facts" }, [volume.year, stars(volume)].filter(Boolean).join(" · ")), make("span", { class: "good" }, mark(volume)));
    const read = one.volumes.filter((volume) => volume.read).length, numbered = one.volumes.filter((volume) => volume.number), rest = one.volumes.filter((volume) => !volume.number);
    const item = make("li", { class: "find" }, face(one.next), make("div", {},
      make("span", { class: "title" }, one.name), make("span", { class: "facts" }, ...people(one.authors)),
      make("span", { class: "facts" }, `${many(one.volumes.length, "book")} known here${one.rating ? ` · ★ ${one.rating.toFixed(1)} on average, the best known rated by ${one.raters.toLocaleString("en")}` : ""}`),
      one.begun ? make("p", { class: "why" }, `You have read ${read} of them`) : why(one),
      one.next.about ? make("details", { class: "about" }, make("summary", {}, `${one.next.title}: ${one.next.about}`)) : null,
      make("ol", { class: "volumes" }, ...numbered.map(line)),
      rest.length ? make("details", {}, make("summary", { class: "facts" }, `${many(rest.length, "book")} without a number, among them companions and collections`), make("ol", { class: "volumes" }, ...rest.map(line))) : null),
    make("div", { class: "tools" }, make("span", { class: "facts" }, `${one.begun ? "Next" : "First"}: ${one.next.title}`), wishButton(one.next), notForMe("series", one, one.name, () => item, seriesRow)));
    return item;
  }
  function franchiseRow(one) {
    const all = one.parts.flatMap((part) => part.volumes), read = all.filter((volume) => volume.read).length, here = all.filter((volume) => volume.here && !volume.read).length;
    const mark = (volume) => (volume.read ? " ✓ read" : volume.here ? " ✓ in your library" : "");
    const line = (volume) => make("li", {}, `${volume.number ? `${volume.number}. ` : ""}${volume.title}`, make("span", { class: "facts" }, [volume.year, stars(volume)].filter(Boolean).join(" · ")), make("span", { class: "good" }, mark(volume)));
    const books = one.parts.flatMap((part) => [one.parts.length > 1 || part.name ? make("p", { class: "part" }, part.name || "Other books") : null, make("ol", { class: "volumes" }, ...part.volumes.map(line))]).filter(Boolean);
    const names = people(one.authors), others = one.writers - one.authors.split("; ").length;
    const item = make("li", { class: "find" }, face(one.next), make("div", {},
      make("span", { class: "title" }, one.name), make("span", { class: "facts" }, ...names, others > 0 ? ` and ${others} more` : ""),
      make("span", { class: "facts" }, `${many(one.count, "book")} known here${one.rating ? ` · ★ ${one.rating.toFixed(1)} on average, the best known rated by ${one.raters.toLocaleString("en")}` : ""}`),
      one.begun ? make("p", { class: "why" }, [read ? `You have read ${read} of them` : "You have read none of them yet", here ? `${here}${read ? " more" : ""} wait${here === 1 ? "s" : ""} in your library` : null].filter(Boolean).join(", ")) : why(one),
      one.next.about ? make("details", { class: "about" }, make("summary", {}, `${one.next.title}: ${one.next.about}`)) : null,
      all.length > 6 ? make("details", {}, make("summary", { class: "facts" }, `Show the ${all.length} books`), ...books) : make("div", {}, ...books),
      one.more ? make("span", { class: "facts" }, `and ${one.more.toLocaleString("en")} more: collections, companions and other editions`) : null),
    make("div", { class: "tools" }, make("span", { class: "facts" }, `${one.begun ? "Next" : "First"}: ${one.next.title}`), wishButton(one.next),
      one.mine ? make("a", { href: `#group?${new URLSearchParams({ franchise: one.id, in: "books" })}` }, "Your books of it") : null, notForMe("franchises", one, one.name, () => item, franchiseRow)));
    return item;
  }
  function authorRow(one) {
    const line = (book) => make("li", {}, make("span", {}, book.title, make("span", { class: "facts" }, [book.year, stars(book)].filter(Boolean).join(" · ")), book.mine?.here ? make("span", { class: "good" }, " ✓ in your library") : null), book.mine?.here ? null : wishButton(book, "Wishlist"));
    const item = make("li", { class: "find" }, face(one.books[0]), make("div", {},
      make("span", { class: "title" }, make("a", { href: address({ q: one.name }) }, one.name)),
      make("span", { class: "facts" }, [`${many(one.count, "book")} known here`, one.here ? `${many(one.here, "unread book")} in your library` : null].filter(Boolean).join(" · ")), why(one),
      make("ul", { class: "volumes wishes" }, ...one.books.map(line))),
    make("div", { class: "tools" }, make("a", { href: address({ q: one.name }) }, "All their books"), atAudible(one.name, "Search at Audible"), notForMe("authors", one, one.name, () => item, authorRow)));
    return item;
  }
  function rows(now, view) {
    const row = { series: seriesRow, franchises: franchiseRow, authors: authorRow }[view] ?? bookRow;
    return now.found.flatMap((one) => {
      if (view || now.order !== "levels" || one.level === level) return [row(one)];
      level = one.level;
      return [make("li", { class: "level" }, one.level ? `Rated by ${one.level.toLocaleString("en")} ${one.below ? `to ${one.below.toLocaleString("en")} people` : "people or more"}` : "Rated by fewer than 100 people"), row(one)];
    });
  }
  function counted(now, view) {
    if (!now.total) return "Nothing found. Try fewer words or filters.";
    const number = now.total.toLocaleString("en"), what = { series: "series", franchises: now.total === 1 ? "franchise" : "franchises", authors: now.total === 1 ? "author" : "authors" }[view] ?? (now.total === 1 ? "book" : "books");
    return { hidden: `${number} ${what} not for you`, wished: `${number} ${what} on your wishlist`, begun: view === "franchises" ? `${number} ${what} you know, with books you do not have` : `${number} series you have begun, with books you do not have` }[fields.show.value]
      ?? `${number} ${what} ${view === "authors" ? "you have not read" : view === "franchises" ? "of which you have read nothing and have nothing" : view ? "you have not begun" : "you have not read and do not have"}`;
  }
  async function find(next = false) {
    const mine = ++asked, wanted = wantedNow(), view = fields.view.value;
    if (heardOnly()) wanted.set("audio", "yes");
    if (next) wanted.set("at", shown);
    else $("#books-count").textContent = "Comparing with what you have read…";
    let now;
    try {
      const answer = await fetch("book-discover.json?" + wanted);
      if (!answer.ok) throw new Error(answer.status);
      now = await answer.json();
    } catch { return void ($("#books-count").textContent = GONE); }
    if (mine !== asked) return;
    form.hidden = !now.ready;
    $("#books-audio").hidden = heardOnly() || !now.audio && !fields.audio.value;
    if (!now.ready) return void ($("#books-count").textContent = "The list of books is not here yet. Ask Claude to put book_catalogue.db into the data folder of the library.");
    if (!next) {
      say(heardOnly() && !now.audio ? "The list of audiobooks is not here yet. Ask Claude to fetch it from Hardcover." : "");
      const chosen = wanted.getAll("subject"), counts = new Map(now.subjects);
      for (const name of chosen) if (!counts.has(name)) counts.set(name, 0);
      fillMany(form.querySelector("[data-name=subject]"), [...counts].map(([name, n]) => [name, `${name} (${n.toLocaleString("en")})`]), chosen);
      $("#books-count").textContent = counted(now, view);
      const top = !view && Number(wanted.get("top"));
      $("#books-hint").textContent = top ? `Only the ${top.toLocaleString("en")} that most people rated, counted after the other filters (except the rating) and without the books you have or have read.${now.order === "rating" ? " The best average comes first." : ""}` : now.tasted ? (view && now.order === "suggested" && fields.show.value === "begun" ? "Those you liked most stand first." : HINTS[now.order] ?? "") : "Suggestions appear when some of your books are read or reviewed.";
      $("#books-list").replaceChildren();
      shown = 0;
      level = null;
    }
    $("#books-list").append(...rows(now, view));
    shown += now.found.length;
    $("#books-more").hidden = shown >= now.total;
  }
  let soon = 0;
  form.addEventListener("submit", (event) => event.preventDefault());
  form.addEventListener("input", (event) => {
    if (event.target.name === "top" && event.target.value && !fields.sort.value) fields.sort.value = "rating";
    history.replaceState(null, "", "#discover?" + wantedNow());
    clearTimeout(soon);
    soon = setTimeout(find, ["search", "number"].includes(event.target.type) ? 300 : 0);
  });
  form.addEventListener("reset", (event) => { event.preventDefault(); location.hash = address({ view: fields.view.value }); });
  $("#books-more").addEventListener("click", () => find(true));
  window.openBookDiscover = (query) => {
    const wanted = new URLSearchParams(query), within = wanted.get("in") === "audiobooks" ? "audiobooks" : "", view = !within && SHOW[wanted.get("view")] ? wanted.get("view") : "";
    fields.show.replaceChildren(...SHOW[view].map(([value, text]) => make("option", { value }, text)));
    if (fields.view.value !== view || fields.in.value !== within) {
      $("#books-list").replaceChildren();
      $("#books-hint").textContent = "";
      $("#books-more").hidden = true;
    }
    for (const field of fields) if (field.name && field.type !== "checkbox") field.value = wanted.get(field.name) ?? "";
    fields.view.value = view;
    fields.in.value = within;
    if (within) fields.audio.value = "";
    $("#books-top").hidden = Boolean(view);
    if (view) fields.top.value = "";
    if (fields.show.selectedIndex < 0) fields.show.value = "";
    fields.q.placeholder = { series: "Name of the series, title or author", franchises: "Name of the franchise, title or author", authors: "Name of an author, or a title" }[view] ?? "Title, author or series";
    const subjects = wanted.getAll("subject");
    fillMany(form.querySelector("[data-name=subject]"), subjects.map((name) => [name, name]), subjects);
    find();
  };
}
