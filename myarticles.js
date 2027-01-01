"use strict";
{
  const form = $("#my-article-filters"), fields = form.elements, GONE = "This could not be fetched. Check the connection and try again. What is new in the app comes here when the laptop has sent it.";
  const VIEWS = { "": "article", authors: "author", journals: "journal" };
  const count = (n) => `${n.toLocaleString("en")} article${n === 1 ? "" : "s"}`;
  const last = (name) => name.split(" ").at(-1);
  const TITLES = {
    "": ["Title", (a, b) => compare(a.title, b.title)],
    author: ["Author", (a, b) => compare(last(a.authors[0] ?? "￿"), last(b.authors[0] ?? "￿")) || compare(a.title, b.title)],
    year: ["Newest first", (a, b) => (b.year ?? 0) - (a.year ?? 0) || compare(a.title, b.title)],
    read: ["Read last", (a, b) => (b.date ?? "").localeCompare(a.date ?? "") || compare(a.title, b.title)],
    rating: ["My rating", (a, b) => (b.rating ?? 0) - (a.rating ?? 0) || compare(a.title, b.title)],
  };
  const byName = (part) => (a, b) => (a.name === NONE) - (b.name === NONE) || compare(part(a.name), part(b.name)) || compare(a.name, b.name);
  const groupSorts = (part, name) => {
    const named = byName(part), after = (test) => (a, b) => (a.name === NONE) - (b.name === NONE) || test(a, b) || named(a, b);
    return { "": ["Most articles", after((a, b) => b.some.length - a.some.length || b.read - a.read)], read: ["Most read", after((a, b) => b.read - a.read || b.some.length - a.some.length)], name: [name, named] };
  };
  const SORTS = { "": TITLES, authors: groupSorts(last, "Last name"), journals: groupSorts((name) => name.replace(/^the /i, ""), "Name") };
  const SHOW = { "": () => true, read: (one) => one.read, unread: (one) => !one.read, here: (one) => one.here, away: (one) => !one.here };
  let all = [], waiting = 0, together = 8, finding = {}, shown = STEP, asked = 0;
  const say = (text) => { $("#my-article-problem").textContent = text ?? ""; };
  const linkTo = (what) => "#articles?" + new URLSearchParams({ ...what, ...(fields.read.value ? { read: "yes", sort: "read" } : {}) });
  const between = (some) => some.flatMap((one, i) => (i ? [", ", one] : [one]));
  async function load() {
    const answer = await fetch("my-articles.json");
    if (!answer.ok) throw new Error(answer.status);
    ({ articles: all, waiting, together, finding } = await answer.json());
    for (const one of all) one.text = plain([one.title, ...one.authors, one.journal, ...one.subjects].join(" "));
  }
  function row(one) {
    const mine = one.here && byId.get(one.here), file = mine?.files.find(canOpen);
    const title = mine ? make("a", { href: bookLink(mine) }, one.title) : one.link ? outside(one.link, one.title) : one.title;
    const names = one.authors.slice(0, one.authors.length > 8 ? 6 : 8).map((name) => make("a", { href: linkTo({ author: name }) }, name));
    const facts = [one.journal ? make("a", { href: linkTo({ journal: one.journal }) }, one.journal) : null, one.year, one.language && one.language !== "en" ? languageName(one.language) : null, one.subjects.join(", ")].filter(Boolean);
    const read = one.read ? ["✓ Read", one.date, one.rating ? `my rating ${one.rating}` : null].filter(Boolean).join(" · ") : null;
    const typed = one.typed == null ? null : one.typed ? `Your reading sheet has this as "${one.typed}", not as an article.` : "The library has this as read, but your reading sheet has no article with this title.";
    const place = make("span", { class: "facts" });
    return make("li", { class: "find article" }, make("div", {}, make("span", { class: "title" }, title),
      make("span", { class: "facts" }, ...between(names), one.authors.length > names.length ? ` and ${one.authors.length - names.length} others` : one.others ? " and others" : ""),
      make("span", { class: "facts" }, ...facts.flatMap((fact, i) => (i ? [" · ", fact] : [fact]))), read ? make("span", { class: "facts good" }, read) : null, typed ? make("span", { class: "facts" }, typed) : null, place),
    make("div", { class: "tools" }, file ? make("a", { href: openLink(mine, file) }, openName(file)) : one.here ? null : make("span", { class: "facts" }, "Not in your library"),
      one.link ? outside(one.link, "Page of the article") : null,
      make("a", { href: "#article-discover?" + new URLSearchParams({ view: "like", q: one.title }) }, "Similar articles"),
      button(one.journal ? "Change journal" : "Add journal", () => write(one, place))));
  }
  function write(one, place) {
    if (place.firstChild) return place.replaceChildren();
    const field = make("input", { type: "text", list: "my-journals", "aria-label": `Journal of ${one.title}`, placeholder: "Journal" });
    const box = make("form", { class: "ask" }, field, make("button", {}, "Keep"), make("datalist", { id: "my-journals" }, ...[...new Set(all.map((each) => each.journal).filter(Boolean))].sort(compare).map((value) => make("option", { value }))));
    field.value = one.journal;
    box.addEventListener("submit", async (event) => {
      event.preventDefault();
      const answer = await send("article-journal", { id: one.id, journal: field.value });
      if (answer.problem) return say(answer.problem);
      try { await load(); } catch { return say(GONE); }
      draw();
    });
    place.replaceChildren(box);
    field.focus();
  }
  function matching(but) {
    const words = plain(fields.q.value).split(/\s+/).filter(Boolean), show = SHOW[fields.show.value] ?? SHOW[""];
    return all.filter((one) => words.every((word) => one.text.includes(word)) && show(one) && (!fields.read.value || one.read) && (!fields.author.value || one.authors.includes(fields.author.value))
      && (!fields.journal.value || (one.journal || NONE) === fields.journal.value)
      && (but === "language" || !fields.language.value || one.language === fields.language.value) && (but === "subject" || !fields.subject.value || one.subjects.includes(fields.subject.value)));
  }
  function choices(field, valuesOf, nameOf, chosen) {
    const counts = new Map(chosen ? [[chosen, 0]] : []);
    for (const one of matching(field)) for (const value of valuesOf(one)) counts.set(value, (counts.get(value) ?? 0) + 1);
    fields[field].replaceChildren(make("option", { value: "" }, "Any"), ...[...counts].sort((a, b) => b[1] - a[1] || compare(nameOf(a[0]), nameOf(b[0]))).map(([value, n]) => make("option", { value }, `${nameOf(value)} (${n})`)));
    fields[field].value = chosen;
  }
  function groups(some, view) {
    const found = new Map();
    for (const one of some) {
      for (const name of view === "authors" ? one.authors : [one.journal || NONE]) {
        if (!found.has(name)) found.set(name, { name, some: [], read: 0 });
        const group = found.get(name);
        group.some.push(one);
        group.read += one.read;
      }
    }
    const words = plain(fields.q.value).split(/\s+/).filter(Boolean), named = words.length ? [...found.values()].filter(({ name }) => words.every((word) => plain(name).includes(word))) : [];
    return named.length ? named : [...found.values()];
  }
  function groupRow(group, view) {
    const none = group.name === NONE, away = Object.fromEntries(["show", "language", "subject"].map((name) => [name, fields[name].value]).filter(([, value]) => value));
    const facts = [count(group.some.length), group.read ? `${group.read.toLocaleString("en")} read` : "none read"];
    return make("li", {}, make("a", { href: linkTo({ [view === "authors" ? "author" : "journal"]: group.name, ...away }) }, none ? "Journal not known" : group.name), make("span", { class: "facts" }, facts.join(" · ")));
  }
  function head() {
    const { author, journal } = Object.fromEntries(new FormData(form)), name = author || journal;
    $("#my-article-one").replaceChildren(...(name ? [make("p", {}, make("a", { href: linkTo({ view: author ? "authors" : "journals" }) }, author ? "← All authors" : "← All journals")), make("h2", {}, name === NONE ? "Journal not known" : name),
      ...(author ? [make("p", {}, make("a", { href: "#article-discover?" + new URLSearchParams({ view: "authors", name: author }) }, `Find other articles by ${author}`))] : [])] : []));
  }
  function lookUp() {
    const box = $("#my-article-journals"), rest = all.filter((one) => !one.journal).length;
    if (fields.view.value !== "journals" || !rest && !finding.running) return void box.replaceChildren();
    if (finding.running) return void box.replaceChildren(make("p", { class: "hint", role: "status" }, `Looking for the journals at OpenAlex: ${finding.done} of ${finding.of}…`));
    const start = button(waiting === all.length ? "Look up the journals" : `Look up ${waiting.toLocaleString("en")} more`, async () => {
      const answer = await send("article-journals", {});
      if (answer.problem) return say(answer.problem);
      follow();
    });
    const searches = Math.ceil(waiting / together);
    box.replaceChildren(...[finding.problem ? make("p", { role: "status" }, `Not all were looked up: ${finding.problem}`) : null,
      waiting ? make("p", {}, start, " ", make("span", { class: "hint" }, `Your files and your reading sheet do not say the journal. This sends the titles of ${count(waiting)} to OpenAlex and nothing else about you, and takes about ${searches} of the day's searches.`))
        : make("p", { class: "hint" }, `OpenAlex has no journal for ${count(rest)}, for example theses and web articles. You can add it yourself with "Add journal".`)].filter(Boolean));
  }
  let following = false;
  async function follow() {
    if (following) return;
    following = true;
    try {
      do {
        await load();
        if ($("#articles").hidden) return;
        draw();
        if (finding.running) await new Promise((ready) => setTimeout(ready, 1500));
      } while (finding.running);
    } catch { say(GONE); }
    finally { following = false; }
  }
  function draw() {
    const view = fields.view.value, some = matching(), order = (SORTS[view][fields.sort.value] ?? SORTS[view][""])[1];
    choices("language", (one) => [one.language].filter(Boolean), languageName, fields.language.value);
    choices("subject", (one) => one.subjects, (value) => value, fields.subject.value);
    head();
    lookUp();
    const lines = (view ? groups(some, view) : some).sort(order), list = $("#my-article-list");
    const under = view ? new Set(lines.flatMap((group) => group.some)).size : some.length;
    const known = lines.filter((one) => one.name !== NONE).length, read = some.filter((one) => one.read).length;
    $("#my-article-count").textContent = !all.length ? "There are no articles in your library or your reading sheet yet." : !lines.length ? "Nothing found. Try fewer words or filters."
      : view ? `${many(known, VIEWS[view])}, ${count(under)}` : `${count(some.length)}, ${read.toLocaleString("en")} read`;
    list.className = view ? "others" : "finds";
    list.replaceChildren(...lines.slice(0, shown).map((one) => (view ? groupRow(one, view) : row(one))));
    $("#my-article-more").hidden = lines.length <= shown;
  }
  const goTo = () => { const query = new URLSearchParams([...new FormData(form)].filter(([, value]) => value)).toString(); location.hash = query ? `#articles?${query}` : "#articles"; };
  form.addEventListener("submit", (event) => { event.preventDefault(); goTo(); });
  form.addEventListener("change", goTo);
  form.addEventListener("reset", (event) => { event.preventDefault(); location.hash = fields.read.value ? linkTo(fields.view.value ? { view: fields.view.value } : {}) : fields.view.value ? `#articles?view=${fields.view.value}` : "#articles"; });
  $("#my-article-more").addEventListener("click", () => { shown += STEP; draw(); });
  window.openMyArticles = async (query) => {
    const mine = ++asked, wanted = new URLSearchParams(query), view = Object.hasOwn(VIEWS, wanted.get("view") ?? "") ? wanted.get("view") ?? "" : "";
    fields.sort.replaceChildren(...Object.entries(SORTS[view]).map(([value, [name]]) => make("option", { value }, name)));
    for (const name of ["language", "subject"]) fields[name].replaceChildren(make("option", { value: wanted.get(name) ?? "" }));
    for (const field of fields) if (field.name) field.value = wanted.get(field.name) ?? "";
    fields.view.value = view;
    if (fields.sort.selectedIndex < 0) fields.sort.value = "";
    for (const option of fields.show.options) option.hidden = option.disabled = Boolean(fields.read.value) && ["read", "unread"].includes(option.value);
    if (fields.show.selectedIndex < 0 || fields.show.selectedOptions[0].disabled) fields.show.value = "";
    shown = STEP;
    say("");
    try { await load(); } catch { return say(GONE); }
    if (mine !== asked) return;
    draw();
    if (finding.running) follow();
  };
}
