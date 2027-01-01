"use strict";
{
  const KEPT = "reviews not saved", filters = $("#review-filters");
  let answers = {}, waiting = JSON.parse(localStorage.getItem(KEPT) || "{}"), those = null, review = null, sending = false, timer;
  const keep = () => localStorage.setItem(KEPT, JSON.stringify(waiting));
  async function save() {
    if (sending || !Object.keys(waiting).length) return;
    sending = true;
    const now = { ...waiting }, answer = await send("review", { answers: now });
    sending = false;
    if (!answer.problem) {
      for (const [id, verdict] of Object.entries(now)) if (waiting[id] === verdict) delete waiting[id];
      Object.assign(answers, now);
      keep();
    }
    $("#review-saved").textContent = answer.problem ? `${answer.problem} Your answers are kept in this browser and sent again.` : Object.keys(waiting).length ? "Saving…" : answer.github ? "Saved" : "Saved on this computer. It goes to GitHub when there is a connection.";
    clearTimeout(timer);
    if (Object.keys(waiting).length) timer = setTimeout(save, answer.problem ? 20000 : 300);
  }
  const store = {
    get: (id) => (id in waiting ? waiting[id] : answers[id]),
    set(changes) { Object.assign(waiting, changes); keep(); $("#review-saved").textContent = "Saving…"; clearTimeout(timer); timer = setTimeout(save, 1000); },
  };
  function comic(one) {
    const book = byFile.get(one.c);
    return { key: one.i, title: one.t, authors: one.a, language: one.l.split("-")[0], type: "comic", fiction: "fiction", files: book?.files ?? [], audio: [], comic: one, text: plain(`${one.t} ${one.a}`) };
  }
  function item(book) {
    const about = { ids: [book.key], title: book.title || book.files[0]?.name, lang: book.language, author: book.authors?.split(";")[0] ?? "", language: languageName(book.language),
      subject: [book.genre, book.subgenre].filter(Boolean).join(": "), series: book.series, number: book.number, cover: book.comic?.c ?? coverOf(book)?.id };
    if (book.comic) {
      const { vols, chapters, others, read, id } = book.comic;
      return { ...about, link: "#comics?" + new URLSearchParams({ series: id }), facts: ["Comic", vols && many(vols, "volume"), chapters && many(chapters, "chapter"), others && many(others, "other file"), read && `${read} read`, book.authors, about.language] };
    }
    const file = book.files.find(canOpen);
    return { ...about, link: bookLink(book, file), more: [book.topic, book.subjects].filter(Boolean).join("; ").slice(0, 300),
      facts: [book.authors?.replaceAll("; ", ", "), book.year, book.edition > 1 ? `edition ${book.edition}` : null, about.language, about.subject, book.type !== "book" ? book.type : null, pages(book), length(book.files.find(isAudio)?.minutes), readersOf(book)] };
  }
  const SORT = {
    subject: (a, b) => compare(a.genre || "\uffff", b.genre || "\uffff") || compare(a.subgenre || "\uffff", b.subgenre || "\uffff") || compare(a.title ?? "", b.title ?? ""),
    old: (a, b) => (a.year || 9999) - (b.year || 9999), title: ORDER.title, year: ORDER.year, readers: ORDER.readers, amazon: ORDER.amazon,
  };
  function choose() {
    const wanted = chosenIn(filters);
    wanted.words = plain(wanted.q).split(/\s+/).filter(Boolean);
    const some = those.filter((book) => !wanted.until || (book.year && book.year <= wanted.until));
    fillChoices(wanted, filters, some);
    localStorage.setItem("review filters", JSON.stringify(wanted));
    review.fill(Review.group(some.filter((book) => matches(book, wanted)).sort(SORT[wanted.sort]).map(item)));
  }
  async function load() {
    $("#review-saved").textContent = "Reading your reviews…";
    let found;
    try { found = await (await fetch("reviews.json")).json(); } catch { found = { problem: "This could not be fetched. Check the connection and try again. What is new in the app comes here when the laptop has sent it." }; }
    $("#review-saved").textContent = found.problem ?? "";
    if (found.problem) return;
    answers = found.answers;
    those = [...books.filter((book) => found.books[book.id]).map((book) => ({ ...book, key: found.books[book.id] })), ...found.comics.map(comic)];
    if (!review) {
      review = new Review($("#review-one"), { answers: store, cover: (item, ahead) => { if (!ahead) return picture(item.cover); if (covers.has(item.cover)) new Image().src = `cover?id=${item.cover}`; } });
      const before = JSON.parse(localStorage.getItem("review filters") || "{}");
      for (const name of ["q", "until", "sort"]) if (before[name]) filters.elements[name].value = before[name];
      for (const name of ["fiction", "type", "source", "format"]) if (before[name]) filters.elements[name].replaceChildren(make("option", { value: before[name], selected: "" }));
      for (const name of MANY) fillMany(filters.querySelector(`[data-name=${name}]`), (before[name] ?? []).map((value) => [value, value]), before[name] ?? []);
    }
    choose();
    save();
  }
  let typing;
  filters.addEventListener("submit", (event) => { event.preventDefault(); document.activeElement.blur(); });
  filters.addEventListener("input", () => { if (those) { clearTimeout(typing); typing = setTimeout(choose, 150); } });
  filters.addEventListener("change", (event) => { if (event.target.tagName === "SELECT") event.target.blur(); });
  filters.addEventListener("reset", () => setTimeout(() => { for (const name of MANY) fillMany(filters.querySelector(`[data-name=${name}]`), [], []); for (const name of ["fiction", "type", "source", "format"]) filters.elements[name].value = ""; if (those) choose(); }));
  window.openReview = load;
}
