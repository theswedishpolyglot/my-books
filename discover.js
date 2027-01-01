"use strict";
const findForm = $("#find-filters"), newForm = $("#new-filters");
const STATUS = { releasing: "still coming out", completed: "complete", hiatus: "paused", cancelled: "cancelled", upcoming: "not out yet" };
const ORIGINS = { ja: "Japanese", ko: "Korean", zh: "Chinese" };
const outside = (href, text) => make("a", { href, target: "_blank", rel: "noopener noreferrer" }, text);
const listedDay = (day) => new Date(`${day}T12:00`).toLocaleDateString("en", { day: "numeric", month: "long", year: "numeric" });
let newOnes = null, findShown = 0, findAsked = 0, findLevel = null;
function coverFrom(one) {
  const empty = () => make("span", { class: "cover" });
  if (!one.cover) return empty();
  const image = make("img", { class: "cover", src: one.cover.replace("{width}", "180").replace("{format}", "jpg"), alt: "", loading: "lazy", decoding: "async", referrerpolicy: "no-referrer" });
  image.addEventListener("error", () => image.replaceWith(empty()), { once: true });
  return image;
}
const updateLine = (state, day) => (state.running ? `${state.step || "Starting"}…` : state.problem ? `The list could not be renewed: ${state.problem}`
  : day ? `The list of comics is from ${listedDay(day)}. It is renewed once a week when you open the library.` : "");
let updating = false;
async function followUpdate() {
  if (updating) return;
  updating = true;
  try {
    for (;;) {
      const now = await (await fetch("comics-update.json")).json();
      for (const line of document.querySelectorAll(".comics-step")) line.textContent = updateLine(now);
      if (!now.running) {
        newOnes = null;
        if (!now.problem && !$("#comics").hidden) route();
        break;
      }
      await new Promise((ready) => setTimeout(ready, 1500));
    }
  } catch { for (const line of document.querySelectorAll(".comics-step")) line.textContent = "This could not be fetched. Check the connection and try again. What is new in the app comes here when the laptop has sent it."; }
  finally { updating = false; }
}
async function updateComics() {
  const answer = await send("comics-update", {});
  if (answer.problem) for (const line of document.querySelectorAll(".comics-step")) line.textContent = answer.problem;
  else followUpdate();
}
const WAITS = 'The renewed list is ready. Press "Restart" at the top to use it.';
function comicsState(root, now) {
  const waits = now.waits && !now.update.running && !now.update.problem;
  root.querySelector(".comics-step").textContent = waits ? WAITS : now.ready || now.update.running || now.update.problem ? updateLine(now.update, now.day)
    : "The list of comics is not here yet. It is about 260 MB to download and takes a few minutes. After that it is renewed once a week when you open the library.";
  const get = root.querySelector(".comics-update");
  get.hidden = now.update.running || waits;
  get.textContent = now.ready ? "Renew now" : "Get the list";
  if (now.update.running) followUpdate();
  return now.ready;
}
for (const get of document.querySelectorAll(".comics-update")) get.addEventListener("click", updateComics);
async function loadNew() {
  if (!newOnes) {
    const answer = await fetch("new-volumes.json");
    if (!answer.ok) throw new Error(answer.status);
    newOnes = await answer.json();
  }
  const fresh = (newOnes.series ?? []).filter((one) => one.read && one.new && !one.quiet).length;
  window.Menu.newVolumes(fresh);
  return newOnes;
}
const spoken = (volumes) => Object.entries(volumes).map(([code, n]) => `${n} in ${languageName(code)}`).join(", ");
function newRow(one) {
  const from = one.reached + 1, several = one.last > from, language = ORIGINS[one.language.slice(0, 2)] ?? "original";
  const reached = `${one.read ? "You have read up to" : "You have up to"} volume ${one.reached}${one.reached_in.length ? ` (${one.reached_in.map(languageName).join(", ")})` : ""}`;
  const lines = [make("span", { class: "facts" }, reached), make("span", { class: "gap" }, `${language} edition: volume${several ? "s" : ""} ${spanName([from, one.last])}`)];
  if (Object.keys(one.in).length) lines.push(make("span", { class: "facts" }, `Highest volume known in a language you read it in: ${spoken(one.in)}`));
  if (one.read && Object.values(one.have).some((n) => n > one.reached)) lines.push(make("span", { class: "facts good" }, `In your library: up to ${spoken(one.have)}`));
  if (one.day) lines.push(make("span", { class: "facts" }, `Volume ${one.volume} was listed on ${listedDay(one.day)}`));
  lines.push(make("span", { class: "facts" }, STATUS[one.status] ? STATUS[one.status][0].toUpperCase() + STATUS[one.status].slice(1) : ""));
  const quiet = button(one.quiet ? "Show it again" : "Leave this series out", async () => {
    const answer = await send("comic-choice", { what: "quiet", id: one.id, on: !one.quiet });
    if (answer.problem) return void ($("#new-problem").textContent = answer.problem);
    one.quiet = !one.quiet;
    await loadNew();
    showNew();
  });
  return make("li", { class: "find" }, one.file && covers.has(one.file) ? picture(one.file) : coverFrom(one),
    make("div", {}, make("span", { class: "title" }, one.entry ? make("a", { href: "#comics?" + new URLSearchParams({ series: one.entry }) }, one.title) : one.title, one.new && !one.quiet ? make("span", { class: "chip new" }, "New") : null), ...lines),
    make("div", { class: "tools" }, outside(one.link, "MangaBaka"), quiet));
}
function showNew() {
  const all = newOnes.series.filter((one) => newForm.elements.whose.value || one.read), some = all.filter((one) => !one.quiet), quiet = all.filter((one) => one.quiet);
  const recent = some.filter((one) => one.new), older = some.filter((one) => !one.new);
  $("#new-lists").replaceChildren(
    ...(recent.length ? [make("h3", {}, "New in the last six months"), make("ul", { class: "finds" }, ...recent.map(newRow))] : [make("p", { class: "hint" }, "No new volumes in the last six months are known.")]),
    ...(older.length ? [make("h3", {}, "Other volumes after your last one"), make("ul", { class: "finds" }, ...older.map(newRow))] : []),
    ...(quiet.length ? [make("details", {}, make("summary", {}, `Left out (${quiet.length})`), make("ul", { class: "finds" }, ...quiet.map(newRow)))] : []));
  const doubt = newOnes.unsure, unknown = newOnes.unknown;
  $("#new-unsure").hidden = !doubt.length && !unknown.length;
  $("#new-unsure summary").textContent = `${many(doubt.length + unknown.length, "comic")} of yours not compared`;
  $("#new-unsure div").replaceChildren(...doubt.map((one) => make("p", {}, `${one.name}${one.authors ? ` by ${one.authors}` : ""}: perhaps "${one.title}" by ${one.by || "an unknown author"}, but the authors do not agree.`)),
    ...(unknown.length ? [make("p", {}, `Not found in the list: ${unknown.join(", ")}`)] : []));
}
newForm.addEventListener("input", () => {
  history.replaceState(null, "", `#comics?view=new${newForm.elements.whose.value ? "&whose=all" : ""}`);
  showNew();
});
newForm.addEventListener("submit", (event) => event.preventDefault());
const FIND_MANY = ["genre", "tag", "without"];
const findWanted = () => new URLSearchParams([...new FormData(findForm)].filter(([, value]) => value));
let findView = "discover";
const FIND_GROUPS = {
  "find-franchises": { what: "franchises", word: "franchise", unknown: "that you have nothing of", q: "Name of a franchise, or a title",
    show: [["", "New to me"], ["begun", "With comics I have or have read"], ["hidden", "Not for me"]], known: "of which you have or have read something",
    hint: "Comics that take place in the same world, spin-offs too. This comes from Wikidata and MangaBaka, which do not know every world." },
  "find-creators": { what: "creators", word: "creator", unknown: "of whom you have nothing", q: "Name of a writer or artist, or a title",
    show: [["", "New to me"], ["begun", "Of whom I have or have read something"], ["hidden", "Not for me"]], known: "of whom you have or have read something", hint: "" },
};
const FIND_SHOW = [["", "New to me"], ["wished", "On my wishlist"], ["hidden", "Not for me"]];
const findAddress = (query) => { query.set("view", findView); return "#comics?" + query; };
const inFull = (name, id) => "#comics?" + new URLSearchParams({ view: "discover", [name]: id });
function findRow(one) {
  const facts = [one.native, one.authors.replaceAll("; ", ", "), ORIGINS[one.language.slice(0, 2)] ?? (one.language ? languageName(one.language) : null), one.year, one.volumes ? many(one.volumes, "volume") : one.chapters ? many(one.chapters, "chapter") : null, STATUS[one.status]];
  const seen = Object.entries(one.seen).filter(([code]) => code.slice(0, 2) !== one.language.slice(0, 2));
  const why = one.why ?? { like: [], share: [] }, lines = [];
  if (why.belongs) lines.push(make("p", { class: "why" }, why.belongs));
  if (why.like.length) lines.push(make("p", { class: "why" }, `Like ${why.like.join(" and ")}${why.share.length ? `: ${why.share.join(", ").toLowerCase()}` : ""}`));
  const tagged = (name, field) => {
    const link = make("button", { type: "button", class: "tag", title: `Only comics with "${name}"` }, name);
    link.addEventListener("click", () => {
      const now = findWanted();
      if (!now.getAll(field).includes(name)) now.append(field, name);
      location.hash = findAddress(now);
    });
    return link;
  };
  const row = make("li", { class: "find" }, coverFrom(one), make("div", {}, make("span", { class: "title" }, one.title),
    make("span", { class: "facts" }, facts.filter(Boolean).join(" · ")), one.rating ? make("span", { class: "facts" }, `★ ${one.rating.toFixed(2)} of 5, ${many(one.raters, "reader")}`) : null, ...lines,
    one.about ? make("details", { class: "about" }, make("summary", {}, one.about)) : null,
    make("p", { class: "tags" }, ...one.genres.map((name) => tagged(name, "genre")), ...one.tags.map((name) => tagged(name, "tag"))),
    seen.length ? make("span", { class: "facts" }, `Translations known: ${seen.map(([code, n]) => `${languageName(code)} (${n})`).join(", ")}`) : null),
  make("div", { class: "tools" }, comicWish(one), notThisComic("hidden", one, one.title, () => row, findRow), outside(one.link, "MangaBaka")));
  return row;
}
const listed = (names) => names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}` : names[0];
function comicWish(one, text = "Add to wishlist") {
  const wish = button(one.wished ? "✓ On your wishlist" : text, async () => {
    const answer = await send("comic-wish", { id: one.id, on: !one.wished });
    if (answer.problem) return void ($("#find-problem").textContent = answer.problem);
    one.wished = !one.wished;
    wish.textContent = one.wished ? "✓ On your wishlist" : text;
  });
  return wish;
}
function notThisComic(what, one, name, item, again) {
  return button(one.hidden ? "Show it again" : "Not for me", async () => {
    const answer = await send("comic-choice", { what, id: one.id, on: !one.hidden });
    if (answer.problem) return void ($("#find-problem").textContent = answer.problem);
    one.hidden = !one.hidden;
    const undo = make("li", { class: "gone" }, one.hidden ? `${name} is not shown any more. ` : `${name} is shown again. `, button("Undo", async () => {
      if ((await send("comic-choice", { what, id: one.id, on: !one.hidden })).problem) return;
      one.hidden = !one.hidden;
      undo.replaceWith(again(one));
    }));
    item().replaceWith(undo);
  });
}
const FIRST_SERIES = 6, DOES = { both: "Writes and draws", writes: "Only writes", draws: "Only draws" };
function groupRow(one) {
  const { what } = FIND_GROUPS[findView], filter = what === "franchises" ? "franchise" : "creator";
  const line = (series) => {
    const facts = [series.year, series.volumes ? many(series.volumes, "volume") : series.chapters ? many(series.chapters, "chapter") : null, series.rating ? `★ ${series.rating.toFixed(2)} (${many(series.raters, "reader")})` : null,
      one.role === "both" && series.does !== "both" ? { wrote: "only wrote it", drew: "only drew it" }[series.does] : null, series.hidden && !one.hidden ? "not for you" : null];
    const mine = series.read ? "✓ read" : series.here ? "✓ in your library" : null;
    return make("li", {}, make("span", {}, series.entry ? make("a", { href: "#comics?" + new URLSearchParams({ series: series.entry }) }, series.title) : series.title,
      make("span", { class: "facts" }, facts.filter(Boolean).join(" · ")), mine ? make("span", { class: "good" }, mine) : null), series.read || series.here ? null : comicWish(series, "Wishlist"));
  };
  const known = (series) => series.read || series.here, sorted = [...one.series].sort((a, b) => (known(b) || b.fits) - (known(a) || a.fits));
  const first = sorted.slice(0, FIRST_SERIES), rest = sorted.slice(FIRST_SERIES), owned = one.series.filter(known).length, left = one.count - one.series.length;
  const why = one.why ?? { like: [], share: [] };
  const row = make("li", { class: "find" }, coverFrom(one), make("div", {}, make("span", { class: "title" }, make("a", { href: inFull(filter, one.id) }, one.name),
    one.also?.length ? make("span", { class: "facts" }, ` with ${listed(one.also)}`) : null),
    make("span", { class: "facts" }, [one.role ? DOES[one.role] : null, `${one.count.toLocaleString("en")} series`, owned ? `you have or have read ${owned.toLocaleString("en")} of them` : null].filter(Boolean).join(" · ")),
    why.like.length && !owned ? make("p", { class: "why" }, `Like ${why.like.join(" and ")}${why.share.length ? `: ${why.share.join(", ").toLowerCase()}` : ""}`) : null,
    make("ul", { class: "volumes wishes" }, ...first.map(line)),
    rest.length ? make("details", {}, make("summary", { class: "facts" }, `${rest.length.toLocaleString("en")} more`), make("ul", { class: "volumes wishes" }, ...rest.map(line)), left > 0 ? make("p", { class: "facts" }, `and ${left.toLocaleString("en")} less known ones`) : null) : null),
  make("div", { class: "tools" }, make("a", { href: inFull(filter, one.id) }, "With descriptions"), notThisComic(what, one, one.name, () => row, groupRow)));
  return row;
}
const HINTS = {
  rating: "A rating counts more the more readers gave it: one from a few hundred readers hardly counts.",
  levels: "In levels by the number of readers who rated them, and by rating within each level.",
  gems: "Well rated, but not among the best known: rated by 1,000 to 10,000 readers.",
};
function findRows(now) {
  return now.series.flatMap((one) => {
    if (now.order !== "levels" || one.level === findLevel) return [findRow(one)];
    findLevel = one.level;
    return [make("li", { class: "level" }, one.level ? `Rated by ${one.level.toLocaleString("en")} ${one.below ? `to ${one.below.toLocaleString("en")} readers` : "readers or more"}` : "Rated by few readers, or not at all"), findRow(one)];
  });
}
async function findComics(more = false) {
  const asked = ++findAsked, wanted = findWanted();
  if (more) wanted.set("at", findShown);
  else $("#find-count").textContent = "Looking for comics…";
  let now;
  try {
    if (FIND_GROUPS[findView]) wanted.set("view", FIND_GROUPS[findView].what);
    const answer = await fetch("discover.json?" + wanted);
    if (!answer.ok) throw new Error(answer.status);
    now = await answer.json();
  } catch { return void ($("#find-count").textContent = "This could not be fetched. Check the connection and try again. What is new in the app comes here when the laptop has sent it."); }
  if (asked !== findAsked) return;
  const kind = FIND_GROUPS[findView];
  const ready = comicsState($("#comic-discover"), now);
  $("#find-body").hidden = !ready;
  if (!ready) return;
  if (!more) {
    const options = (list, chosen) => { const all = new Map(list); for (const name of chosen) if (!all.has(name)) all.set(name, 0); return [...all].map(([name, n]) => [name, `${name} (${n.toLocaleString("en")})`]); };
    for (const name of FIND_MANY) fillMany(findForm.querySelector(`[data-name=${name}]`), name === "without" ? now.genres.map(([genre]) => [genre, genre]).concat(wanted.getAll(name).filter((genre) => !now.genres.some(([other]) => other === genre)).map((genre) => [genre, genre]))
      : options(name === "tag" ? now.tags : now.genres, wanted.getAll(name)), wanted.getAll(name), name === "without" ? "None" : "Any");
    $("#find-of").hidden = kind || now.of === undefined;
    if (!$("#find-of").hidden) {
      const by = wanted.get("creator");
      $("#find-of").replaceChildren(now.of ? `${by ? "By" : now.of.startsWith("World of ") ? "From the" : "From the world of"} ${now.of}${now.also?.length ? ` with ${listed(now.also)}` : ""}. ` : "This is not in the list any more. ", make("a", { href: findAddress(new URLSearchParams([...wanted].filter(([name]) => !["creator", "franchise"].includes(name)))) }, "Look among all series"));
    }
    $("#find-count").textContent = now.total ? `${many(now.total, "series").replace(/seriess$/, "series")} that you do not have${now.order === "suggested" && !wanted.get("q") && !now.top && now.of === undefined ? ", with ratings of 50 readers or more" : ""}` : "Nothing found. Try fewer words or filters.";
    if (wanted.get("show") === "hidden") $("#find-count").textContent = `${now.total} not for you`;
    if (wanted.get("show") === "wished") $("#find-count").textContent = `${now.total} on your wishlist`;
    if (kind && !now.old) {
      const number = many(now.total, kind.word), show = wanted.get("show");
      if (now.total) $("#find-count").textContent = show === "hidden" ? `${number} not for you` : `${number} ${show === "begun" ? kind.known : kind.unknown}`;
      if (now.other && show !== "hidden") {
        const to = findWanted();
        show ? to.delete("show") : to.set("show", "begun");
        $("#find-count").append(" ", make("a", { href: findAddress(to) }, `${now.other.toLocaleString("en")} more ${show ? kind.unknown : kind.known}`));
      }
    }
    if (kind && now.old) $("#find-count").textContent = now.update.running ? "The list is being renewed. This view needs the new one." : now.waits ? WAITS : "This view needs a newer list. Press \"Renew now\" below; it takes a few minutes.";
    $("#find-hint").textContent = kind ? (now.old ? "" : `${kind.hint}${now.order === "suggested" ? " The first ones have most in common with the comics you have read and rated." : " Each stands where its best series would stand."}`.trim()) : now.top ? `Only the ${now.top.toLocaleString("en")} that most readers rated, counted after the other filters (except the rating) and without the series you have or have read.${now.order === "rating" ? " The best average comes first." : ""}` : now.order === "suggested" ? "The first ones have most in common with the comics you have read and rated, and are liked by other readers. Your answers in \"Review\" make this better." : HINTS[now.order] ? HINTS[now.order]
      : !now.tasted ? "Suggestions appear when some of your comics are read or reviewed." : "";
    $("#find-list").replaceChildren();
    findShown = 0;
    findLevel = null;
  }
  const rows = kind ? now.found.map(groupRow) : findRows(now);
  $("#find-list").append(...rows);
  findShown += (kind ? now.found : now.series).length;
  $("#find-more").hidden = findShown >= now.total;
}
let findSoon = 0;
findForm.addEventListener("submit", (event) => event.preventDefault());
findForm.addEventListener("input", (event) => {
  if (event.target.name === "top" && event.target.value && !findForm.elements.sort.value) findForm.elements.sort.value = "rating";
  history.replaceState(null, "", findAddress(findWanted()));
  clearTimeout(findSoon);
  findSoon = setTimeout(findComics, ["search", "number"].includes(event.target.type) ? 300 : 0);
});
findForm.addEventListener("reset", (event) => { event.preventDefault(); location.hash = `#comics?view=${findView}`; });
$("#find-more").addEventListener("click", () => findComics(true));
async function openDiscover(query) {
  const wanted = new URLSearchParams(query), view = wanted.get("view");
  $("#comic-new").hidden = view !== "new";
  $("#comic-discover").hidden = view === "new";
  if (view !== "new") {
    const kind = FIND_GROUPS[view];
    if (findView !== view) {
      $("#find-list").replaceChildren();
      $("#find-hint").textContent = $("#find-problem").textContent = "";
      $("#find-of").hidden = $("#find-more").hidden = true;
    }
    findView = view;
    findForm.elements.show.replaceChildren(...(kind?.show ?? FIND_SHOW).map(([value, text]) => make("option", { value }, text)));
    findForm.elements.q.placeholder = kind?.q ?? "Title or author, in any language";
    $("#find-role").hidden = view !== "find-creators";
    $("#find-top").hidden = Boolean(kind);
    for (const field of findForm.elements) if (field.name && field.type !== "checkbox") field.value = wanted.get(field.name) ?? "";
    if (kind) findForm.elements.top.value = findForm.elements.franchise.value = findForm.elements.creator.value = "";
    if (view !== "find-creators") findForm.elements.role.value = "";
    if (findForm.elements.show.selectedIndex < 0) findForm.elements.show.value = "";
    for (const name of FIND_MANY) fillMany(findForm.querySelector(`[data-name=${name}]`), wanted.getAll(name).map((value) => [value, value]), wanted.getAll(name), name === "without" ? "None" : "Any");
    return findComics();
  }
  newForm.elements.whose.value = wanted.get("whose") === "all" ? "all" : "";
  if (!newOnes) $("#new-lists").replaceChildren(make("p", { class: "hint" }, "Comparing your comics…"));
  try { await loadNew(); } catch { return void $("#new-lists").replaceChildren(make("p", {}, "This could not be fetched. Check the connection and try again. What is new in the app comes here when the laptop has sent it.")); }
  const ready = comicsState($("#comic-new"), newOnes);
  newForm.hidden = $("#new-hint").hidden = !ready;
  if (ready) showNew(); else $("#new-lists").replaceChildren();
}
