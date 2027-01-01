"use strict";
{
  const form = $("#article-filters"), fields = form.elements, FEW = 20;
  const NEWEST = [["", "Newest"], ["cited", "Most cited"]], BEST = [["", "Best match"], ["cited", "Most cited"]];
  const SORTS = { "": [...BEST, ["new", "Newest"]], follow: NEWEST, subject: [...BEST, ["new", "Newest"]], like: [["", "Most similar"]], authors: [...BEST, ["most", "Most articles about it"], ["mine", "Most of your articles"]], journals: [...BEST, ["most", "Most articles about it"]] };
  const ASK = { "": ["Articles about a subject, for example: cognitive therapy insomnia", "Find articles about a subject"], follow: ["Words in the articles of these authors", "Search in the articles of the authors you follow"], subject: ["Words in the title or summary, for example: cognitive therapy insomnia", "Find articles about a subject"], like: ["Title of an article", "Title of the article to start from"], authors: ["An author, by name", "Find an author"], journals: ["Journals about a subject, for example: sleep", "Find journals about a subject"] };
  const ASK_ONE = { authors: ["Words in the articles of this author", "Search in the articles of this author"], journals: ["Words in the articles of this journal", "Search in this journal"] };
  const TITLES = ["", "follow", "subject", "like"];
  const LANGUAGES = ["en", "sv", "de", "fr", "es", "pt", "it", "nl", "da", "no", "pl", "ca", "ja", "zh", "ko"];
  const TYPES = { review: "review", preprint: "preprint", "book-chapter": "chapter", editorial: "editorial", letter: "letter", report: "report", "conference-paper": "conference paper" };
  const GONE = "This could not be fetched. Check the connection and try again. What is new in the app comes here when the laptop has sent it.";
  let people = null, starts = null, list = [], total = 0, shown = 0, page = 1, asked = 0, more = false;
  fields.language.append(...LANGUAGES.map((code) => make("option", { value: code }, languageName(code))));
  const wantedNow = () => new URLSearchParams([...new FormData(form)].filter(([, value]) => value));
  const goTo = (what) => { const query = new URLSearchParams(Object.entries(what).filter(([, value]) => value)).toString(); location.hash = query ? `#article-discover?${query}` : "#article-discover"; };
  const change = (what) => goTo({ ...Object.fromEntries(wantedNow()), ...(fields.view.value === "follow" ? {} : { author: "" }), ...what });
  const open = () => ["authors", "journals"].includes(fields.view.value) && Boolean(fields.id.value);
  const say = (text) => { $("#article-problem").textContent = text; };
  async function read(address) {
    const answer = await fetch(address);
    if (!answer.ok) throw new Error(answer.status);
    return answer.json();
  }
  function allowance(now) {
    $("#article-left").textContent = now.asked ? `About ${many(now.searches, "search").replace("searchs", "searches")} left today.` : "";
    $("#article-key summary").textContent = now.key ? "Your key for OpenAlex is in use" : "Use a free key for more searches";
  }
  function names(one) {
    const some = one.authors.length > 6 ? one.authors.slice(0, 5) : one.authors;
    const linked = some.map((name, i) => (one.people[i] ? make("a", { href: `#article-discover?view=authors&id=${one.people[i]}` }, name) : name));
    return [...linked.flatMap((name, i) => (i ? [", ", name] : [name])), one.authors.length > some.length ? " and others" : ""];
  }
  function row(one) {
    const facts = [one.journal, one.day && !one.day.endsWith("-01-01") ? dayOf(one.day) : one.year, one.language && one.language !== "en" ? languageName(one.language) : null, TYPES[one.type], one.cited ? `cited ${one.cited.toLocaleString("en")} times`.replace("cited 1 times", "cited once") : null];
    const wish = button(one.wished ? "✓ On your wishlist" : "Add to wishlist", async () => {
      const answer = await send("article-wish", { id: one.id, on: !one.wished });
      if (answer.problem) return say(answer.problem);
      one.wished = !one.wished;
      wish.textContent = one.wished ? "✓ On your wishlist" : "Add to wishlist";
    });
    const mine = one.here && byId.get(one.here), file = mine?.files.find(canOpen);
    const item = make("li", { class: "find article" }, make("div", {}, make("span", { class: "title" }, outside(one.link, one.title)),
      make("span", { class: "facts by" }, ...names(one)), one.why?.name ? make("p", { class: "why" }, `About ${one.why.name}, ${reason(one.why)}`) : null, one.by?.length && !fields.author.value ? make("p", { class: "why" }, `You follow ${one.by.join(" and ")}`) : null, make("span", { class: "facts" }, facts.filter(Boolean).join(" · ")),
      one.read ? make("span", { class: "facts good" }, "✓ Read") : null,
      mine ? make("span", { class: "facts good" }, file ? make("a", { href: openLink(mine, file) }, "In your library") : "In your library") : null,
      one.about ? make("details", { class: "about" }, make("summary", {}, one.about)) : null,
      one.subject ? make("p", { class: "tags" }, tag(one.subject)) : null),
    make("div", { class: "tools" }, one.free ? outside(one.free, "Read it for free") : make("span", { class: "facts" }, "No free copy known"), wish,
      make("a", { href: `#article-discover?view=like&id=${one.id}` }, "Similar articles"),
      button(one.hidden ? "Show it again" : "Not for me", async () => {
        const answer = await send("article-choice", { id: one.id, on: !one.hidden });
        if (answer.problem) return say(answer.problem);
        one.hidden = !one.hidden;
        const undo = make("li", { class: "gone" }, `${one.title} is ${one.hidden ? "not shown any more" : "shown again"}. `, button("Undo", async () => {
          if ((await send("article-choice", { id: one.id, on: !one.hidden })).problem) return;
          one.hidden = !one.hidden;
          undo.replaceWith(row(one));
        }));
        item.replaceWith(undo);
      })));
    return item;
  }
  const dayOf = (day) => new Date(`${day}T12:00`).toLocaleDateString("en", { day: "numeric", month: "short", year: "numeric" });
  function tag(name) {
    const link = make("button", { type: "button", class: "tag", title: `Articles about "${name}"` }, name);
    link.addEventListener("click", () => goTo({ view: "subject", q: name }));
    return link;
  }
  function draw(again) {
    if (again) { $("#article-list").replaceChildren(); shown = 0; }
    const some = list.slice(shown, shown + FEW), dated = (fields.view.value === "follow" || open()) && !fields.sort.value;
    for (const one of some) {
      const before = shown ? list[shown - 1] : null;
      if (dated && (!before || before.new !== one.new)) $("#article-list").append(make("li", { class: "part" }, make("h3", {}, one.new ? "New in the last six months" : "Earlier")));
      $("#article-list").append(row(one));
      shown++;
    }
    $("#article-more").hidden = shown >= list.length && !more;
  }
  function counted(now) {
    const away = now.away ?? {}, left = [away.read ? `${away.read} you have read` : null, away.hidden ? `${away.hidden} not for you` : null].filter(Boolean).join(" and ");
    const start = now.start ? `Like "${now.start.title}": ` : fields.view.value === "journals" && list.length ? `${list[0].journal}: ` : "";
    const n = now.total > list.length + (away.read ?? 0) + (away.hidden ?? 0) ? `${many(now.total, "article")} found, the first ${list.length} are here` : many(list.length, "article");
    return start + (list.length || left ? n + (left ? ` (without ${left})` : "") : "nothing found. Try fewer words or filters.");
  }
  async function find(next = false) {
    if (fields.view.value === "journals" && !open()) return findJournals();
    if (fields.view.value === "authors" && !open()) return findAuthors();
    const mine = ++asked, wanted = wantedNow(), view = fields.view.value;
    say("");
    page = next ? page + 1 : 1;
    if (page > 1) wanted.set("page", page);
    if (!next) { list = []; more = false; draw(true); }
    if (view === "subject" && !fields.q.value.trim() || view === "like" && !fields.id.value && !fields.q.value.trim()) return void ($("#article-count").textContent = "");
    if (view === "follow" && !(people ?? []).some((one) => one.ids.length)) return void $("#article-count").replaceChildren("None of the authors you follow has been found at OpenAlex yet. See ", make("a", { href: "#article-discover?view=authors" }, "Authors"), ".");
    if (view === "like" && !fields.id.value) wanted.set("title", fields.q.value);
    $("#article-count").textContent = "Looking for articles…";
    let now;
    try { now = await read("articles.json?" + wanted); } catch { return void ($("#article-count").textContent = GONE); }
    if (mine !== asked || $("#article-discover").hidden) return;
    allowance(now);
    const there = new Set(list.map((one) => one.id));
    list.push(...now.articles.filter((one) => !there.has(one.id)));
    total = now.total;
    more = now.key && !["", "like"].includes(view) && page * 100 < total && page < 20;
    say(now.problem);
    if (!view) {
      fillSubjects(now.subjects ?? [], wanted.get("subject") ?? "");
      if (!now.problem && !now.subjects.length) return void $("#article-count").replaceChildren(...nothingYet("write a subject above."));
    }
    if (view === "authors") showPerson();
    const text = counted(now);
    $("#article-count").textContent = now.problem && !list.length ? "" : text[0].toUpperCase() + text.slice(1);
    draw(!next);
  }
  $("#article-more").addEventListener("click", () => (shown < list.length ? draw(false) : find(true)));
  function fillSubjects(some, chosen) {
    fields.subject.replaceChildren(make("option", { value: "" }, "All your articles"), ...some.map((one) => make("option", { value: one.id }, `${one.name} (${one.count})`)));
    fields.subject.value = some.some((one) => one.id === chosen) ? chosen : "";
  }
  const nothingYet = (otherwise) => ["The suggestions start from your own articles. Press \"Look up the journals\" under ", make("a", { href: "#articles?view=journals" }, "Browse, Journals"), ` first, or ${otherwise}`];
  function leaveOut(one, address, item, rowAgain) {
    return button(one.hidden ? "Show it again" : "Not for me", async () => {
      const answer = await send(address, { id: one.id, on: !one.hidden });
      if (answer.problem) return say(answer.problem);
      one.hidden = !one.hidden;
      const undo = make("li", { class: "gone" }, `${one.name} is ${one.hidden ? "not suggested any more" : "suggested again"}. `, button("Undo", async () => {
        if ((await send(address, { id: one.id, on: !one.hidden })).problem) return;
        one.hidden = !one.hidden;
        undo.replaceWith(rowAgain());
      }));
      item().replaceWith(undo);
    });
  }
  function journalRow(one, since) {
    const about = one.why.map(({ about, count }) => `${many(count, "article")} about ${about}`).join(" and ");
    const why = [about ? `${about} since ${since}` : null, one.followed ? `${many(one.followed, "article")} by authors you follow` : null, one.mine ? `you have or have read ${many(one.mine, "article")} from it` : null].filter(Boolean);
    const facts = [one.broad ? "about many different subjects" : null, one.kind === "conference" ? "conference" : null, one.publisher, `${many(one.articles, "article")} in all`, one.cited ? `cited ${one.cited} times per article in two years` : null];
    const to = `#article-discover?view=journals&id=${one.id}`;
    const item = make("li", { class: "find article" }, make("div", {}, make("span", { class: "title" }, make("a", { href: to }, one.name)),
      make("p", { class: "why" }, why.join(" · ")), make("span", { class: "facts" }, facts.filter(Boolean).join(" · ")),
      make("p", { class: "tags" }, ...one.topics.map((name) => button(name, () => goTo({ view: "journals", q: name }), { class: "tag", title: `Journals about "${name}"` })))),
    make("div", { class: "tools" }, make("span", { class: "facts" }, one.free ? "Free to read" : one.partly ? `${one.partly}% free to read` : "Not free to read"),
      make("a", { href: to }, "Its articles"), outside(one.link, "Its own page"),
      leaveOut(one, "journal-choice", () => item, () => journalRow(one, since))));
    return item;
  }
  async function findJournals() {
    const mine = ++asked, wanted = wantedNow(), chosen = fields.subject.value, text = fields.q.value.trim();
    say("");
    [list, more] = [[], false];
    draw(true);
    $("#article-count").textContent = "Looking for journals…";
    let now;
    try { now = await read("find-journals.json?" + wanted); } catch { return void ($("#article-count").textContent = GONE); }
    if (mine !== asked || $("#article-discover").hidden) return;
    allowance(now);
    say(now.problem);
    fillSubjects(now.subjects, chosen);
    if (!now.problem && !text && !now.subjects.length)
      return void $("#article-count").replaceChildren(...nothingYet("write a subject above."));
    const away = [now.away.known ? `${now.away.known} you have articles from` : null, now.away.hidden ? `${now.away.hidden} not for you` : null].filter(Boolean).join(" and ");
    $("#article-count").textContent = now.problem ? "" : now.journals.length || away ? `${many(now.journals.length, "journal")}${text ? ` about "${text}"` : ""}${away ? ` (without ${away})` : ""}` : "Nothing found. Try fewer words or filters.";
    const broad = fields.sort.value ? -1 : now.journals.findIndex((one) => one.broad);
    $("#article-list").replaceChildren(...now.journals.flatMap((one, i) => [i === broad ? make("li", { class: "part" }, make("h3", {}, "Broad ones, about many different subjects")) : null, journalRow(one, now.since)].filter(Boolean)));
  }
  function followButton(one, then) {
    const press = button(one.following ? "✓ Following" : "Follow", async () => {
      const answer = await send("article-follow", { id: one.id, name: one.name, on: !one.following });
      if (answer.problem) return say(answer.problem);
      one.following = !one.following;
      press.textContent = one.following ? "✓ Following" : "Follow";
      press.setAttribute("aria-pressed", String(one.following));
      then?.();
    }, { "aria-pressed": String(Boolean(one.following)) });
    return press;
  }
  const byBooks = (id) => (people ?? []).some((one) => one.by !== "follow" && one.ids.includes(id));
  const reason = ({ own, shared, count }) => (own ? `cites ${many(own, "article")} of yours` : shared ? "builds on the same work as articles of yours" : `like ${many(count, "article")} of yours`);
  function authorRow(one, since) {
    const about = one.why.filter(({ about }) => about).map(({ about, count, near }) => `${many(count, "article")} ${near ? "close to yours " : ""}about ${about}`).join(" and ");
    const why = [one.mine ? `${many(one.mine, "article")} of yours${one.read ? `, ${one.read} read` : ""}` : null, about ? `${about} since ${since}` : null].filter(Boolean);
    const facts = [one.at, `${many(one.articles, "article")} in all`, one.cited ? `cited ${many(one.cited, "time")}` : null];
    const to = `#article-discover?view=authors&id=${one.id}`;
    const item = make("li", { class: "find article" }, make("div", {}, make("span", { class: "title" }, make("a", { href: to }, one.name)),
      make("p", { class: "why" }, why.join(" · ")), make("span", { class: "facts" }, facts.filter(Boolean).join(" · ")), make("p", { class: "tags" }, ...one.topics.map(tag))),
    make("div", { class: "tools" }, make("a", { href: to }, "Their articles"), byBooks(one.id) ? make("span", { class: "facts good" }, "✓ You follow them") : followButton(one, loadPeople),
      leaveOut(one, "author-choice", () => item, () => authorRow(one, since))));
    return item;
  }
  async function findAuthors() {
    const mine = ++asked, wanted = wantedNow(), chosen = fields.subject.value;
    say("");
    [list, more] = [[], false];
    draw(true);
    $("#article-count").textContent = "Looking for authors…";
    let now;
    try { now = await read("find-authors.json?" + wanted); } catch { return void ($("#article-count").textContent = GONE); }
    if (mine !== asked || $("#article-discover").hidden) return;
    allowance(now);
    say(now.problem);
    fillSubjects(now.subjects, chosen);
    if (!now.problem && !now.subjects.length) return void $("#article-count").replaceChildren(...nothingYet("write a name above."));
    const away = [now.away.followed ? `${now.away.followed} you follow` : null, now.away.hidden ? `${now.away.hidden} not for you` : null].filter(Boolean).join(" and ");
    $("#article-count").textContent = now.problem ? "" : now.authors.length || away ? `${many(now.authors.length, "author")} to discover${away ? ` (without ${away})` : ""}` : "Nobody found.";
    $("#article-list").replaceChildren(...now.authors.map((one) => authorRow(one, now.since)));
  }
  function showPerson() {
    const id = fields.id.value, one = list.find((each) => each.people.includes(id)), known = people?.find((each) => each.ids.includes(id));
    const name = (one && one.authors[one.people.indexOf(id)]) || known?.name;
    if (!name || $("#article-start h2")) return;
    $("#article-start").append(make("h2", {}, name), make("p", {}, byBooks(id) ? "You follow this author." : followButton({ id, name, following: Boolean(known) }), " ", outside(`https://openalex.org/${id}`, "At OpenAlex")));
  }
  const person = (one) => [one.name, one.at, many(one.works, "article"), one.topics.join(", ")].filter(Boolean).join(" · ");
  const examples = (one) => (one.titles?.length ? make("small", {}, `For example: ${one.titles.join("; ")}`) : null);
  async function whoIs(one, ids) {
    const answer = await send("article-person", { id: one.id, ids });
    if (answer.problem) return say(answer.problem);
    await loadPeople();
    find();
  }
  function choose(one) {
    const box = make("details", { class: "who" }, make("summary", {}, one.name));
    const ticks = one.options.map((option) => { const tick = make("input", { type: "checkbox", value: option.id }); tick.checked = one.ids.includes(option.id); return tick; });
    box.append(one.options.length ? make("ul", {}, ...one.options.map((option, i) => make("li", {}, make("label", {}, ticks[i], make("span", {}, person(option), examples(option)))))) : make("p", { class: "hint" }, "Nobody with this name was found."));
    if (one.options.length) box.append(button("Keep", () => whoIs(one, ticks.filter((tick) => tick.checked).map((tick) => tick.value))), " ", make("span", { class: "hint" }, "Tick several when one person stands there more than once, or none when nobody is right."));
    return box;
  }
  function showPeople(finding) {
    const all = people.filter((one) => one.ids.length).toSorted((a, b) => compare(a.name, b.name)), known = all.filter((one) => one.by !== "follow"), open = people.filter((one) => !one.ids.length && one.by === "app" && one.options.length), none = people.filter((one) => !one.ids.length && one.by && !open.includes(one)), novels = people.filter((one) => one.novels && !one.by);
    const value = fields.author.value || new URLSearchParams(location.hash.split("?")[1]).get("author") || "";
    fields.author.replaceChildren(make("option", { value: "" }, `All ${all.length} found`), ...all.map((one) => make("option", { value: one.id }, one.name)));
    fields.author.value = all.some((one) => one.id === value) ? value : "";
    const part = (text, some) => (some.length ? make("details", {}, make("summary", {}, `${text} (${some.length})`), ...some.map(choose)) : null);
    const step = finding.running ? `Looking for your authors at OpenAlex: ${finding.done} of ${finding.of}…` : finding.problem ? `Not all authors were looked for: ${finding.problem}` : "";
    const box = $("#article-people"), opened = new Set([...box.querySelectorAll("details[open] > summary")].map((each) => each.textContent.replace(/ \(\d+\)$/, "")));
    box.replaceChildren(...[
      !people.length ? make("p", { class: "hint" }, "You do not follow any authors yet. Press \"Follow\" below, or at the ", make("a", { href: "#authors?in=books" }, "authors of your books"), ".") : null,
      all.length ? make("details", {}, make("summary", {}, `Authors you follow (${all.length})`), make("p", { class: "tags" }, make("a", { href: "#article-discover?view=follow" }, "The newest articles by all of them")),
        make("p", { class: "tags" }, ...all.map((one) => button(one.name, () => goTo({ view: "follow", author: one.id }), { class: "tag", title: `Articles by ${one.name}` })))) : null,
      step ? make("p", { class: "hint", role: "status" }, step) : null,
      part("Which person is it? Others have the same name", open), part("Found, change who it is", known), part("Not found, or nobody was right", none),
      novels.length ? make("details", {}, make("summary", {}, `Write novels, not looked for (${novels.length})`), make("p", { class: "tags" }, ...novels.map((one) => button(one.name, () => whoIs(one, null), { class: "tag", title: "Look for this author too" })))) : null].filter(Boolean));
    for (const each of box.querySelectorAll("summary")) if (opened.has(each.textContent.replace(/ \(\d+\)$/, ""))) each.parentElement.open = true;
  }
  let following = false;
  async function loadPeople() {
    const now = await read("article-people.json");
    people = now.people;
    showPeople(now.finding);
    allowance(now);
    if (now.finding.running && !following) follow();
    return now;
  }
  async function follow() {
    following = true;
    try {
      for (;;) {
        await new Promise((ready) => setTimeout(ready, 2500));
        if ($("#article-discover").hidden || !["follow", "authors"].includes(fields.view.value) || open()) return;
        if (!(await loadPeople()).finding.running) return void (new URLSearchParams(location.hash.split("?")[1]).get("name") || find());
      }
    } catch { say(GONE); }
    finally { following = false; }
  }
  async function another(name) {
    const mine = asked, box = $("#article-start"), back = box.firstElementChild;
    box.replaceChildren(back, make("p", { class: "hint" }, "Looking for the author…"));
    let now;
    try { now = await read("article-names.json?" + new URLSearchParams({ q: name })); } catch { now = { problem: GONE }; }
    if (mine !== asked) return;
    if (now.problem) return void box.replaceChildren(back, make("p", {}, now.problem));
    box.replaceChildren(back, make("h3", {}, now.people.length ? `Which ${name}?` : `Nobody called ${name} was found. Write the first name and the last name.`),
      make("ul", { class: "starts" }, ...now.people.slice(0, 12).map((one) => make("li", {}, button(person(one), () => goTo({ view: "authors", id: one.id }))))));
  }
  async function loadStarts() {
    starts ??= await read("article-starts.json");
    allowance(starts);
    return starts;
  }
  function showRead() {
    const some = starts.read.slice(0, 12);
    $("#article-start").replaceChildren(...(some.length ? [make("h3", {}, "Articles you have read, the best rated first"), make("ul", { class: "starts" }, ...some.map((one) => make("li", {}, button(one.title, () => goTo({ view: "like", q: one.title })),
      make("small", {}, [one.authors.join(", "), one.rating ? `you gave it ${one.rating}` : null].filter(Boolean).join(" · ")))))] : []));
  }
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const words = fields.q.value.trim(), view = fields.view.value, before = location.hash;
    if (view === "authors" && !open()) goTo({ view, name: words });
    else change({ view: view || (words ? "subject" : ""), id: open() ? fields.id.value : "", q: words, subject: "", ...(view ? {} : { sort: "" }) });
    if (location.hash === before) find();
  });
  form.addEventListener("change", (event) => {
    if (event.target.closest("#article-mode")) change({ view: event.target.value, id: "", q: "", subject: "", sort: "" });
    else if (event.target.name !== "q") change(event.target.name === "subject" || fields.view.value === "authors" && !open() ? { q: "" } : {});
  });
  form.addEventListener("reset", (event) => { event.preventDefault(); goTo({ view: fields.view.value, id: open() ? fields.id.value : "" }); });
  $("#article-key form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const key = event.target.elements.key, answer = await send("article-key", { key: key.value });
    $("#article-key-problem").textContent = answer.problem || (key.value ? "The key works and is kept." : "The key is forgotten.");
    if (answer.problem) return;
    key.value = "";
    starts = null;
    route();
  });
  window.openArticles = async (query) => {
    const wanted = new URLSearchParams(query), view = SORTS[wanted.get("view")] ? wanted.get("view") : "";
    const lists = !TITLES.includes(view), one = lists && Boolean(wanted.get("id")), name = view === "authors" && !one && wanted.get("name");
    fields.sort.replaceChildren(...(one ? NEWEST : SORTS[view]).map(([value, text]) => make("option", { value }, text)));
    fields.subject.replaceChildren(make("option", { value: wanted.get("subject") ?? "" }, wanted.get("subject") ? "…" : "All your articles"));
    for (const field of fields) if (field.name && field.name !== "author") field.value = wanted.get(field.name) ?? "";
    fields.view.value = view;
    if (fields.sort.selectedIndex < 0) fields.sort.value = "";
    if (name) fields.q.value = name;
    const [example, purpose] = (one ? ASK_ONE : ASK)[view];
    fields.q.placeholder = example;
    fields.q.setAttribute("aria-label", purpose);
    $("#article-mode").hidden = lists;
    fields.language.options[0].textContent = view ? "Any" : "Those of your articles";
    $("#article-mode select").value = lists ? "" : view;
    $("#article-author").hidden = view !== "follow";
    $("#article-people").hidden = view !== "authors" || one || Boolean(name);
    $("#article-free").hidden = view === "authors" && !one;
    form.querySelector(".row").hidden = Boolean(name);
    $("#article-sort").hidden = view === "like";
    $("#article-subject").hidden = one || !["", "authors", "journals"].includes(view);
    for (const each of form.querySelectorAll(".of-articles")) each.hidden = lists && !one;
    $("#article-subjects").replaceChildren();
    $("#article-start").replaceChildren(...(one || name ? [make("p", {}, make("a", { href: `#article-discover?view=${view}` }, `← All suggested ${view}`))] : []));
    asked++;
    $("#article-list").replaceChildren();
    $("#article-count").textContent = $("#article-problem").textContent = "";
    $("#article-more").hidden = true;
    if (name) return void another(name);
    try {
      if (view === "follow" || view === "authors") {
        await loadPeople();
        if ((location.hash.split("?")[1] ?? "") !== (query ?? "")) return;
      } else {
        await loadStarts();
        if (location.hash.split("?")[1] !== query && query) return;
        if (view === "subject") $("#article-subjects").replaceChildren(...starts.subjects.map(tag));
        else if (view === "like" && !wanted.get("id") && !wanted.get("q")) showRead();
      }
    } catch { return void ($("#article-count").textContent = GONE); }
    if (view === "follow") fields.author.value = [...fields.author.options].some((one) => one.value === wanted.get("author")) ? wanted.get("author") : "";
    find();
  };
}
