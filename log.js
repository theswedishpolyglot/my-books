"use strict";
const logForm = $("#log-filters");
let documents = [], logChanged = 0, logBusy = false, logShown = STEP, logOrder = { column: "documents", down: true }, groupsShown = STEP, logAsked = false;
const WORDS_A_MINUTE = 250;
const hoursOf = (one) => (one.words || 0) / WORDS_A_MINUTE / 60;
const total = (some, value) => some.reduce((sum, one) => sum + (value(one) || 0), 0);
const distinct = (some, field) => new Set(some.flatMap((one) => one[field] ?? []).map(plain)).size;
const rated = (some) => some.filter((one) => one.rating);
const average = (some) => (rated(some).length ? total(rated(some), (one) => one.rating) / rated(some).length : null);
const day = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
const dayOf = (text) => new Date(+text.slice(0, 4), +text.slice(5, 7) - 1, +text.slice(8, 10));
const later = (date, days) => new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
const daysBetween = (from, until) => Math.round((until - from) / 864e5) + 1;
const monday = (date) => later(date, -((date.getDay() + 6) % 7));
const monthName = (date) => date.toLocaleDateString("en", { month: "short", year: "numeric" });
const dayName = (date) => date.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
const yearName = (year) => (year < 0 ? `${-year} BC` : String(year));
const stars = (rating) => "★".repeat(rating) + "☆".repeat(Math.max(0, 5 - rating));
const short = (value) => (value == null ? "–" : value.toLocaleString("en", { maximumFractionDigits: value && Math.abs(value) < 10 && value % 1 ? 1 : 0 }));
const isBook = (one) => one.type === "Book", isFiction = (one) => one.fiction === "fiction", isFact = (one) => one.fiction === "non-fiction";
const MEASURES = {
  documents: ["Documents", (some) => some.length],
  books: ["Books", (some) => some.filter(isBook).length],
  pages: ["Pages", (some) => total(some, (one) => one.pages)],
  words: ["Words", (some) => total(some, (one) => one.words)],
  hours: ["Hours", (some) => total(some, hoursOf)],
  chapters: ["Comic chapters", (some) => total(some, (one) => one.chapters)],
};
const STATES = { "": ["Read", (one) => one.read], no: ["Not read yet", (one) => !one.read], all: ["Everything in the sheet", () => true] };
const WHERE = {
  files: ["In my library", (one) => one.books.some((id) => byId.get(id)?.files.length)],
  audible: ["On Audible", (one) => one.books.some((id) => byId.get(id)?.audio.length)],
  perhaps: ["Perhaps in my library", (one) => !one.books.length && one.perhaps.length > 0],
  no: ["Not in my library", (one) => !one.books.length && !one.perhaps.length],
};
const CHOICES = {
  language: (one) => one.languages, fiction: (one) => [one.fiction], type: (one) => [one.type], subtype: (one) => [one.subtype],
  genre: (one) => one.genres, form: (one) => one.forms, rating: (one) => [one.rating && String(one.rating)],
};
const TYPED = { topic: (one) => one.topics, author: (one) => one.authors, series: (one) => [one.series] };
const some = (values) => { const kept = values.filter(Boolean); return kept.length ? kept : [NONE]; };
const choiceName = (field, value) => value === NONE ? "None" : field === "language" ? languageName(value) : field === "rating" ? stars(+value)
  : field === "fiction" ? label("fiction", value) : value;
function fitsLog(one, wanted, except) {
  return (except === "state" || STATES[wanted.state || ""][1](one))
    && Object.entries(CHOICES).every(([field, values]) => field === except || !wanted[field] || some(values(one)).includes(wanted[field]))
    && (except === "where" || !wanted.where || WHERE[wanted.where][1](one))
    && Object.entries(TYPED).every(([field, values]) => !wanted[field] || some(values(one)).some((value) => plain(value) === wanted[field]))
    && (!wanted.from || (one.date && one.date >= wanted.from)) && (!wanted.until || (one.date && one.date <= wanted.until))
    && (!wanted.first || (one.year != null && one.year >= +wanted.first)) && (!wanted.last || (one.year != null && one.year <= +wanted.last))
    && wanted.words.every((word) => one.text.includes(word));
}
function wantedLog() {
  const wanted = Object.fromEntries(new FormData(logForm));
  for (const field of Object.keys(TYPED)) wanted[field] = plain(wanted[field].trim());
  return { ...wanted, words: plain(wanted.q).split(/\s+/).filter(Boolean) };
}
function logChoices(wanted) {
  const fill = (field, options) => {
    logForm.elements[field].replaceChildren(...options.map(([value, text]) => make("option", { value }, text)));
    logForm.elements[field].value = wanted[field] || "";
  };
  const count = (field, test) => documents.filter((one) => fitsLog(one, wanted, field) && test(one)).length;
  fill("state", Object.entries(STATES).map(([value, [name, test]]) => [value, `${name} (${short(count("state", test))})`]));
  fill("where", [["", "Any"], ...Object.entries(WHERE).map(([value, [name, test]]) => [value, `${name} (${short(count("where", test))})`])]);
  for (const [field, values] of Object.entries(CHOICES)) {
    const counts = new Map(wanted[field] ? [[wanted[field], 0]] : []);
    for (const one of documents) if (fitsLog(one, wanted, field)) for (const value of some(values(one))) counts.set(value, (counts.get(value) || 0) + 1);
    const sorted = [...counts].sort((a, b) => (a[0] === NONE) - (b[0] === NONE) || (field === "rating" ? b[0] - a[0] : b[1] - a[1]));
    fill(field, [["", "Any"], ...sorted.map(([value, n]) => [value, `${choiceName(field, value)} (${short(n)})`])]);
  }
}
const logAddress = (changes) => {
  const query = new URLSearchParams(Object.entries({ ...Object.fromEntries(new FormData(logForm)), view: logView, ...changes }).filter(([name, value]) => value && !(name === "view" && value === "overview")));
  return `#log${query.size ? "?" + query : ""}`;
};
function overview(chosen) {
  const books = chosen.filter(isBook), words = total(chosen, (one) => one.words), dated = chosen.filter((one) => one.date);
  const here = chosen.filter((one) => one.books.length).length;
  const tiles = [
    ["Documents", short(chosen.length), `${short(chosen.filter(isFact).length)} non-fiction, ${short(chosen.filter(isFiction).length)} fiction`],
    ["Books", short(books.length), `${short(books.filter((one) => one.subtype === "Novel").length)} novels, ${short(books.filter((one) => one.subtype === "Textbook").length)} textbooks`],
    ["Articles", short(chosen.filter((one) => one.type === "Article").length)],
    ["Comics", short(chosen.filter((one) => one.type === "Comic").length), `${short(total(chosen, (one) => one.chapters))} chapters`],
    ["Pages", short(total(chosen, (one) => one.pages))],
    ["Words", words >= 1e6 ? `${(words / 1e6).toFixed(1)} million` : short(words)],
    ["Hours", short(Math.round(total(chosen, hoursOf))), `at ${WORDS_A_MINUTE} words a minute`],
    ["Average rating", average(chosen)?.toFixed(1) ?? "–", `${short(rated(chosen).length)} rated`],
    ["Languages", distinct(chosen, "languages")], ["Genres", distinct(chosen, "genres")], ["Topics", distinct(chosen, "topics")],
    ["Authors", short(distinct(chosen, "authors"))], ["Series", distinct(chosen, "series")],
    ["In my library", short(here), `${chosen.length ? Math.round((100 * here) / chosen.length) : 0}%, files or Audible`],
  ];
  $("#log-tiles").replaceChildren(...tiles.map(([name, value, more]) => make("div", {}, make("dt", {}, name, more ? make("small", {}, more) : null), make("dd", {}, String(value)))));
  chart(dated);
  const without = chosen.length - dated.length;
  $("#log-undated").textContent = without ? `${short(without)} of these have no date in your sheet, so they count in the totals but not over time.` : "";
}
const STEPS = {
  year: { start: (date) => new Date(date.getFullYear(), 0, 1), next: (date) => new Date(date.getFullYear() + 1, 0, 1), name: (date) => String(date.getFullYear()) },
  month: { start: (date) => new Date(date.getFullYear(), date.getMonth(), 1), next: (date) => new Date(date.getFullYear(), date.getMonth() + 1, 1), name: monthName },
  week: { start: monday, next: (date) => later(date, 7), name: (date) => `Week of ${dayName(date)}` },
};
function chart(dated) {
  const box = $("#log-chart"), size = $("#log-step-size").value, step = STEPS[size], [what, measure] = MEASURES[$("#log-measure").value];
  if (!dated.length) return void box.replaceChildren(make("p", { class: "hint" }, "Nothing with a date here."));
  const parts = new Map();
  for (const one of dated) { const at = day(step.start(dayOf(one.date))); parts.set(at, [...(parts.get(at) ?? []), one]); }
  const last = [...parts.keys()].sort().at(-1), bars = [];
  for (let at = step.start(dayOf([...parts.keys()].sort()[0])); day(at) <= last; at = step.next(at)) bars.push({ at, value: measure(parts.get(day(at)) ?? []) });
  const most = Math.max(...bars.map((bar) => bar.value), 1), rough = most / 4, power = 10 ** Math.floor(Math.log10(rough));
  const tick = Math.max(1, [1, 2, 5, 10].find((n) => n * power >= rough) * power), top = Math.ceil(most / tick) * tick;
  const ticks = Array.from({ length: Math.round(top / tick) + 1 }, (_, i) => i * tick), told = make("output", { hidden: "" });
  const compact = (value) => value.toLocaleString("en", { notation: "compact" });
  const tell = (bar, element) => {
    told.replaceChildren(make("strong", {}, step.name(bar.at)), `${short(bar.value)} ${what.toLowerCase()}`);
    told.hidden = false;
    const plot = box.firstChild.getBoundingClientRect(), place = element.getBoundingClientRect(), half = told.offsetWidth / 2;
    told.style.left = `${Math.min(plot.width - half, Math.max(half, place.left + place.width / 2 - plot.left))}px`;
  };
  const drawn = bars.map((bar) => {
    const element = make("a", { href: logAddress({ view: "list", from: day(bar.at), until: day(later(step.next(bar.at), -1)) }), "aria-label": `${step.name(bar.at)}: ${short(bar.value)} ${what.toLowerCase()}` }, make("b"));
    element.firstChild.style.height = `${(100 * bar.value) / top}%`;
    for (const event of ["pointerenter", "focus"]) element.addEventListener(event, () => tell(bar, element));
    for (const event of ["pointerleave", "blur"]) element.addEventListener(event, () => { told.hidden = true; });
    return element;
  });
  const line = (value, tag) => { const element = make(tag); element.style.bottom = `${(100 * value) / top}%`; return element; };
  const firsts = bars.map((bar, i) => size === "year" || !i || bar.at.getFullYear() !== bars[i - 1].at.getFullYear());
  const close = bars.length > 1 && size !== "year" && firsts.indexOf(true, 1) > 0 && firsts.indexOf(true, 1) < bars.length / 16;
  box.replaceChildren(make("div", { class: "plot" },
    make("div", { class: "scale" }, ...ticks.map((value) => { const mark = line(value, "span"); mark.textContent = compact(value); return mark; })),
    make("div", { class: `bars${bars.length > 120 ? " dense" : ""}` }, ...ticks.slice(1).map((value) => line(value, "i")), ...drawn),
    make("div", { class: `names${size === "year" ? " centred" : ""}` }, ...bars.map((bar, i) => make("span", {}, firsts[i] && !(close && !i) ? String(bar.at.getFullYear()) : ""))), told));
}
const GROUPED = {
  language: ["Language", (one) => one.languages, languageName, (value) => ({ language: value })],
  genre: ["Genre", (one) => one.genres, String, (value) => ({ genre: value })],
  topic: ["Topic", (one) => one.topics, String, (value) => ({ topic: value })],
  author: ["Author", (one) => one.authors, String, (value) => ({ author: value })],
  series: ["Series", (one) => [one.series], String, (value) => ({ series: value })],
  type: ["Type", (one) => [one.type], String, (value) => ({ type: value })],
  subtype: ["Sub-type", (one) => [one.subtype], String, (value) => ({ subtype: value })],
  fiction: ["Fiction or non-fiction", (one) => [one.fiction], (value) => label("fiction", value), (value) => ({ fiction: value })],
  form: ["Form", (one) => one.forms, String, (value) => ({ form: value })],
  rating: ["My rating", (one) => [one.rating && String(one.rating)], (value) => stars(+value), (value) => ({ rating: value })],
  published: ["Year published", (one) => [one.year != null && String(one.year)], (value) => yearName(+value), (value) => ({ first: value, last: value })],
  decade: ["Decade published", (one) => [one.year != null && String(Math.floor(one.year / 10) * 10)], (value) => (+value < 0 ? yearName(+value) : `${value}s`), (value) => ({ first: value, last: String(+value + 9) })],
  year: ["Year read", (one) => [one.date?.slice(0, 4)], String, (value) => ({ from: `${value}-01-01`, until: `${value}-12-31` })],
  month: ["Month read", (one) => [one.date?.slice(0, 7)], (value) => monthName(dayOf(`${value}-01`)), (value) => ({ from: `${value}-01`, until: day(later(STEPS.month.next(dayOf(`${value}-01`)), -1)) })],
  week: ["Week read", (one) => [one.date && day(monday(dayOf(one.date)))], (value) => STEPS.week.name(dayOf(value)), (value) => ({ from: value, until: day(later(dayOf(value), 6)) })],
};
const IN_ORDER = ["rating", "published", "decade", "year", "month", "week"];
const COLUMNS = {
  documents: ["Documents", MEASURES.documents[1]], books: ["Books", MEASURES.books[1]],
  articles: ["Articles", (some) => some.filter((one) => one.type === "Article").length], comics: ["Comics", (some) => some.filter((one) => one.type === "Comic").length],
  facts: ["Non-fiction", (some) => some.filter(isFact).length], fiction: ["Fiction", (some) => some.filter(isFiction).length],
  pages: ["Pages", MEASURES.pages[1]], words: ["Words", MEASURES.words[1]], hours: ["Hours", MEASURES.hours[1]], chapters: ["Comic chapters", MEASURES.chapters[1]],
  authors: ["Authors", (some) => distinct(some, "authors")], topics: ["Topics", (some) => distinct(some, "topics")], rating: ["My rating", average],
};
const tableCell = (value, name) => make("td", value ? {} : { class: "none" }, name === "rating" ? value?.toFixed(1) ?? "–" : short(value));
function groupTable(chosen) {
  const by = $("#log-group").value, [name, values, called, filters] = GROUPED[by], groups = new Map();
  const spelled = new Map();
  for (const one of chosen) for (const written of some(values(one))) {
    const value = spelled.get(plain(written)) ?? written;
    spelled.set(plain(written), value);
    groups.has(value) ? groups.get(value).push(one) : groups.set(value, [one]);
  }
  const rows = [...groups].map(([value, group]) => ({ value, name: value === NONE ? "Not filled in" : called(value),
    numbers: Object.fromEntries(Object.entries(COLUMNS).map(([column, [, count]]) => [column, count(group)])) }));
  const { column, down } = logOrder;
  rows.sort((a, b) => (a.value === NONE) - (b.value === NONE)
    || (column === "name" ? (IN_ORDER.includes(by) && by !== "week" && by !== "month" ? a.value - b.value : compare(IN_ORDER.includes(by) ? a.value : a.name, IN_ORDER.includes(by) ? b.value : b.name)) : (a.numbers[column] ?? 0) - (b.numbers[column] ?? 0)) * (down ? -1 : 1)
    || compare(a.name, b.name));
  const head = ([id, text]) => {
    const press = make("button", { type: "button" }, text);
    press.addEventListener("click", () => { logOrder = { column: id, down: logOrder.column === id ? !logOrder.down : id !== "name" }; groupTable(chosen); });
    return make("th", { scope: "col", ...(id === column ? { "aria-sort": down ? "descending" : "ascending" } : {}) }, press);
  };
  $("#log-table").replaceChildren(make("thead", {}, make("tr", {}, ...[["name", name], ...Object.entries(COLUMNS).map(([id, [text]]) => [id, text])].map(head))),
    make("tbody", {}, ...rows.slice(0, groupsShown).map((row) => make("tr", {},
      make("th", { scope: "row" }, row.value === NONE && !(by in CHOICES || by in TYPED) ? row.name : make("a", { href: logAddress({ view: "list", ...filters(row.value) }) }, row.name)),
      ...Object.entries(row.numbers).map(([id, value]) => tableCell(value, id))))));
  $("#log-all").hidden = rows.length <= groupsShown;
  $("#log-all").textContent = `Show all ${short(rows.length)}`;
}
const kind = (type, subtype) => (one) => one.type === type && (!subtype || one.subtype === subtype);
const KINDS = [
  ["Everything", () => true], ["Non-fiction", isFact, 1], ["Fiction", isFiction, 1],
  ["Books", isBook], ["Non-fiction books", (one) => isBook(one) && isFact(one), 1], ["Fiction books", (one) => isBook(one) && isFiction(one), 1],
  ...["Textbook", "Reference Book", "Manual", "Book Chapter", "Novel", "Novella", "Novelette", "Short Story"].map((name) => [name === "Short Story" ? "Short stories" : `${name[0]}${name.slice(1).toLowerCase()}s`, kind("Book", name), 1]),
  ["Articles", kind("Article")], ["Review articles", kind("Article", "Review Article"), 1], ["Web articles", kind("Article", "Web Article"), 1],
  ["Comics", kind("Comic")], ["Manga", kind("Comic", "Manga"), 1], ["Manhwa", kind("Comic", "Manhwa"), 1],
  ["Text documents", kind("Text Document")], ["Guidelines", kind("Text Document", "Guidelines"), 1], ["PowerPoints", kind("PowerPoint")],
];
const COVERED = { languages: "Languages covered", genres: "Genres covered", topics: "Topics covered", authors: "Authors covered", series: "Series covered", forms: "Forms covered" };
const WHATS = { documents: "Documents", pages: "Pages", words: "Words", hours: "Hours", share: "Share of my reading time", rating: "Average rating" };
function spans() {
  const now = later(new Date(), 0), span = (name, from, until, more) => ({ name, from, until: until > now ? now : until, more });
  const month = (back) => { const from = new Date(now.getFullYear(), now.getMonth() - back, 1); return [from, later(new Date(from.getFullYear(), from.getMonth() + 1, 1), -1)]; };
  const year = (back) => [new Date(now.getFullYear() - back, 0, 1), new Date(now.getFullYear() - back, 11, 31)];
  const week = (back) => [later(monday(now), -7 * back), later(monday(now), 6 - 7 * back)];
  const list = (n, one) => Array.from({ length: n }, (_, i) => one(i));
  const first = documents.reduce((first, one) => (one.read && one.date && one.date < first ? one.date : first), day(now));
  const all = { name: "All time", from: dayOf(first), until: now, all: true };
  return {
    recent: ["Lately", [span("Today", now, now), span("Yesterday", later(now, -1), later(now, -1)), span("This week", ...week(0)), span("Last week", ...week(1)), span("This month", ...month(0)), span("Last month", ...month(1)), span("This year", ...year(0)), span("Last year", ...year(1)), all]],
    running: ["The last so many days", [7, 14, 30, 60, 90, 180, 360, 720, 1080].map((n) => span(`${n} days`, later(now, 1 - n), now)).concat(all)],
    weeks: ["Weeks", list(13, (i) => span(dayName(week(i)[0]).replace(/ \d+$/, ""), ...week(i), "week of"))],
    months: ["Months", list(13, (i) => span(monthName(month(i)[0]), ...month(i)))],
    years: ["Years", list(now.getFullYear() - +first.slice(0, 4) + 1, (i) => span(String(now.getFullYear() - i), ...year(i))).concat(all)],
  };
}
function periodTable(chosen) {
  const what = $("#log-what").value, as = $("#log-as").value, [, columns] = spans()[$("#log-spans").value];
  const totals = what === "share" || what === "rating", per = totals ? null : { day: 1, week: 7, month: 30.4375 }[as];
  $("#log-as").disabled = totals;
  const within = columns.map((span) => chosen.filter((one) => (span.all && !per) || (one.date && one.date >= day(span.from) && one.date <= day(span.until))));
  const count = (group, i, test) => {
    const fitting = group.filter(test);
    if (what === "rating") return average(fitting);
    if (what === "share") { const all = total(group, (one) => one.words); return all ? total(fitting, (one) => one.words) / all : null; }
    const number = MEASURES[what][1](fitting);
    return per ? (number * per) / daysBetween(columns[i].from, columns[i].until) : number;
  };
  const say = (value) => value == null ? "–" : what === "share" ? `${(100 * value).toFixed(value && value < 0.1 ? 1 : 0)}%` : what === "rating" ? value.toFixed(1)
    : value.toLocaleString("en", { maximumFractionDigits: per || what === "hours" ? (value < 100 ? (value < 1 ? 2 : 1) : 0) : 0 });
  const line = (name, part, numbers, told = say) => make("tr", part ? { class: "part" } : {}, make("th", { scope: "row" }, name),
    ...numbers.map((value) => make("td", value ? {} : { class: "none" }, told(value))));
  const rows = KINDS.filter(([, test]) => chosen.some(test)).map(([name, test, part]) => line(name, part, within.map((group, i) => count(group, i, test))));
  if (what === "documents") {
    const chapters = within.map((group, i) => (total(group, (one) => one.chapters) * (per ?? 1)) / (per ? daysBetween(columns[i].from, columns[i].until) : 1));
    rows.push(line("Comic chapters", 0, chapters));
    if (!per) for (const [field, name] of Object.entries(COVERED)) rows.push(line(name, 0, within.map((group) => distinct(group, field))));
  }
  $("#log-period-table").replaceChildren(make("thead", {}, make("tr", {}, make("th", { scope: "col" }, WHATS[what]),
    ...columns.map((span) => make("th", { scope: "col", title: `${dayName(span.from)} to ${dayName(span.until)}` }, span.more ? make("small", {}, span.more) : "", span.name)))), make("tbody", {}, ...rows));
  const undated = chosen.filter((one) => !one.date).length;
  $("#log-spans-hint").textContent = [undated ? `${short(undated)} have no date in your sheet, so ${columns.some((span) => span.all) && !per ? 'they count under "All time" only' : "they are left out here"}.` : "",
    per ? `Averages divide by every day of the period until today, also days without reading. ${columns.some((span) => span.all) ? '"All time" starts with your first dated reading.' : ""}` : "",
    what === "share" ? "Measured in words." : ""].filter(Boolean).join(" ");
}
const LOG_ORDER = {
  date: ["Last read", (a, b) => (b.date || "").localeCompare(a.date || "") || b.line - a.line],
  title: ["Title", (a, b) => compare(a.title, b.title)],
  author: ["Author", (a, b) => compare(a.authors[0] || "￿", b.authors[0] || "￿") || compare(a.title, b.title)],
  rating: ["My rating", (a, b) => (b.rating || 0) - (a.rating || 0)],
  pages: ["Most pages", (a, b) => (b.pages || 0) - (a.pages || 0)],
  year: ["Newest", (a, b) => (b.year ?? -9999) - (a.year ?? -9999)],
  oldest: ["Oldest", (a, b) => (a.year ?? 9999) - (b.year ?? 9999)],
  line: ["Order in my sheet", (a, b) => a.line - b.line],
};
const FROM = { library: "from your library", openlibrary: "from Open Library", libris: "from Libris" };
function logDetails(one) {
  const list = make("dl"), files = make("ul");
  const fact = (name, value, field) => {
    if (value) list.append(make("dt", {}, name), make("dd", {}, String(value), one.filled[field] ? make("small", {}, ` (${FROM[one.filled[field]]})`) : null));
  };
  fact("Authors", one.authors.join(", "), "authors");
  fact("Title of the edition", one.also);
  fact("Series", one.series && [one.series, one.number].filter(Boolean).join(" "));
  fact("Edition", one.edition);
  fact("Published", one.year != null && yearName(one.year), "year");
  fact("Publisher", one.publisher, "publisher");
  fact(one.filled.isbn && one.filled.isbn !== "library" ? "ISBN (any edition)" : "ISBN", one.isbn, "isbn");
  fact("Genres", one.genres.join(", "));
  fact("Topics", one.topics.join(", "));
  fact("Subjects", one.subjects, "subjects");
  fact("Read as", one.forms.join(", "));
  fact("Pages", one.pages?.toLocaleString("en"), "pages");
  fact("Words", one.words && `about ${one.words.toLocaleString("en")}, ${short(hoursOf(one))} hours`);
  fact("Comic chapters", one.chapters);
  fact("Read on", one.date);
  fact("My note", one.note);
  fact("In my sheet", `row ${one.line}`);
  for (const [ids, name] of [[one.books, "In your library"], [one.perhaps, "Perhaps in your library"]]) for (const id of ids) {
    const book = byId.get(id), file = book?.files.find(canOpen), sound = book?.audio[0];
    if (!book) continue;
    files.append(make("li", {}, make("a", { href: openLink(book, file) }, file ? openName(file) : "Show"),
      sound ? make("a", { href: sound.link, target: "_blank", rel: "noopener noreferrer" }, "Audible") : null,
      `${name}: ${book.title || book.files[0]?.name}`, make("small", {}, languageName(book.language))));
  }
  if (one.link) files.append(make("li", {}, make("a", { href: one.link, target: "_blank", rel: "noopener noreferrer" }, "Open Library")));
  return make("div", { class: "more" }, list, files);
}
function logRow(one) {
  const places = [WHERE.files[1](one) ? "Files" : "", WHERE.audible[1](one) ? "Audible" : ""].filter(Boolean);
  if (!places.length && !one.perhaps.length) places.push("Not in library");
  const facts = [one.authors.slice(0, 4).join(", ") + (one.authors.length > 4 ? " and others" : ""), one.year != null ? yearName(one.year) : null, one.languages.map(languageName).join(", "),
    one.genres.join(", "), one.subtype || (isBook(one) ? null : one.type), one.series && [one.series, one.number].filter(Boolean).join(" "), one.pages ? `${short(one.pages)} pages` : null, one.date ? `read ${dayName(dayOf(one.date))}` : null];
  const summary = make("summary", {}, make("span", { class: "title" }, one.subtitle ? `${one.title}: ${one.subtitle}` : one.title, ...places.map(chip)),
    make("span", { class: "read", ...(one.rating ? { title: `My rating: ${one.rating}` } : {}) }, one.read ? (one.rating ? stars(one.rating) : "✓ Read") : "Not read yet"),
    make("span", { class: "facts" }, facts.filter(Boolean).join(" · ")));
  const item = make("details", {}, summary);
  item.addEventListener("toggle", () => { if (item.open && item.children.length === 1) item.append(logDetails(one)); });
  return make("li", {}, item);
}
function logList(chosen) {
  const sorted = [...chosen].sort(LOG_ORDER[$("#log-sort").value][1]);
  $("#log-books").replaceChildren(...sorted.slice(0, logShown).map(logRow));
  $("#log-more").hidden = sorted.length <= logShown;
}
const VIEWS = { overview, breakdown: groupTable, periods: periodTable, list: logList };
let logView = "overview";
function showLog() {
  const wanted = wantedLog();
  logChoices(wanted);
  const chosen = documents.filter((one) => fitsLog(one, wanted));
  const all = documents.filter((one) => one.read).length;
  $("#log-count").textContent = documents.length ? `${many(chosen.length, "document")} shown. Your sheet has ${short(all)} that you have read. It was last taken over on ${dayName(new Date(1000 * logChanged))}.` : "";
  for (const link of document.querySelectorAll("#log-views a")) {
    link.href = logAddress({ view: link.dataset.view });
    link.dataset.view === logView ? link.setAttribute("aria-current", "page") : link.removeAttribute("aria-current");
  }
  for (const view of Object.keys(VIEWS)) $(`#log-${view}`).hidden = view !== logView;
  VIEWS[logView](chosen);
}
function takeLog(now) {
  documents = now.documents;
  logChanged = now.changed;
  for (const one of documents) {
    one.text = plain([one.title, one.subtitle, one.also, one.series, one.publisher, one.isbn, one.subjects, one.note, ...one.authors, ...one.genres, ...one.topics].filter(Boolean).join(" "));
  }
  for (const [list, values] of [["topics", TYPED.topic], ["authors", TYPED.author], ["series", TYPED.series]]) {
    const all = [...new Set(documents.flatMap(values).filter(Boolean))].sort(compare);
    $(`#log-${list}`).replaceChildren(...all.map((value) => make("option", { value })));
  }
}
async function followLog() {
  if (logBusy) return;
  logBusy = true;
  let matched = false;
  try {
    for (;;) {
      const answer = await fetch(`log.json${logAsked ? "" : "?again"}`);
      if (!answer.ok) throw new Error(answer.status);
      const now = await answer.json();
      logAsked = true;
      if (!now.log) return void ($("#log-count").textContent = "There is no reading sheet here yet.");
      if (matched && !now.matching && !now.problem) return void location.reload();
      matched ||= now.matching;
      const open = $("#log-books").querySelector("details[open]");
      if (!documents.length || !open || !now.looking) { takeLog(now); if (!$("#log").hidden) showLog(); }
      $("#log-step").textContent = now.problem || (now.matching ? "Looking for the books of your sheet in the library…"
        : now.looking ? `Looking up details at Open Library and Libris: ${many(now.looking, "document")} left.` : "");
      if (!now.matching && !now.looking) return;
      await new Promise((ready) => setTimeout(ready, now.matching ? 2000 : 15000));
    }
  } catch { $("#log-step").textContent = "This could not be fetched. Check the connection and try again. What is new in the app comes here when the laptop has sent it."; }
  finally { logBusy = false; }
}
function readingLog(query) {
  const wanted = new URLSearchParams(query);
  logView = wanted.get("view") in VIEWS ? wanted.get("view") : "overview";
  for (const field of logForm.elements) {
    if (!field.name) continue;
    const value = wanted.get(field.name) || "";
    if (field.tagName === "SELECT" && ![...field.options].some((option) => option.value === value)) field.append(make("option", { value }));
    field.value = value;
  }
  if ([...$("#log-rest").querySelectorAll("[name]")].some((field) => field.value)) $("#log-rest").open = true;
  logShown = groupsShown = STEP;
  $("#back").href = location.hash;
  if (documents.length) showLog();
  if (!logAsked) followLog();
}
logForm.addEventListener("submit", (event) => event.preventDefault());
logForm.addEventListener("input", () => { logShown = groupsShown = STEP; showLog(); history.replaceState(null, "", logAddress({})); $("#back").href = location.hash; });
logForm.addEventListener("reset", (event) => { event.preventDefault(); location.hash = logView === "overview" ? "#log" : `#log?view=${logView}`; });
$("#log-more").addEventListener("click", () => { logShown += STEP; showLog(); });
$("#log-all").addEventListener("click", () => { groupsShown = Infinity; showLog(); });
const options = (id, all) => $(id).append(...Object.entries(all).map(([value, name]) => make("option", { value }, Array.isArray(name) ? name[0] : name)));
options("#log-measure", MEASURES);
options("#log-group", GROUPED);
options("#log-what", WHATS);
options("#log-spans", spans());
options("#log-sort", LOG_ORDER);
for (const id of ["#log-measure", "#log-step-size", "#log-what", "#log-as", "#log-spans", "#log-sort"]) $(id).addEventListener("change", showLog);
$("#log-group").addEventListener("change", (event) => {
  logOrder = { column: IN_ORDER.includes(event.target.value) ? "name" : "documents", down: true };
  groupsShown = STEP;
  showLog();
});
$("#log-update").addEventListener("click", () => { $("#log-new").hidden = !$("#log-new").hidden; });
$("#log-file").addEventListener("change", async () => {
  const file = $("#log-file").files[0];
  if (!file) return;
  const text = await file.text();
  let answer = await send("log", { text });
  if (answer.fewer && confirm(`This file has ${short(answer.lines)} lines, and your sheet had ${short(answer.before)}. Use it anyway?`)) answer = await send("log", { text, fewer: true });
  $("#log-file").value = "";
  if (answer.fewer) return;
  if (answer.problem) return void ($("#log-step").textContent = answer.problem);
  $("#log-new").hidden = true;
  $("#log-step").textContent = `${many(answer.lines, "line")} read from your sheet.`;
  followLog();
});
