"use strict";
(() => {
const box = $("#audio-filters"), fields = box.elements;
const KINDS = { made: "Made here", audible: "Audible", files: "Files" };
const HEARD = { started: "Started", "": "Not started", finished: "Finished" };
let made = [], every = [], shown = STEP, playing = null;
const minutesOf = (book) => book.audio[0]?.minutes || book.files.find(isAudio)?.minutes || 0;
function heardOf(book) {
  if (book.audio.some((one) => one.finished)) return "finished";
  if (book.audio.some((one) => one.left && one.minutes && one.left < one.minutes)) return "started";
  return book.files.some((file) => isAudio(file) && localStorage.getItem(`heard ${file.id}`)) ? "started" : "";
}
function gather() {
  const others = books.filter((book) => book.audio.length || book.files.some(isAudio));
  every = [
    ...made.map((one) => {
      const book = byFile.get(one.book);
      return { one, book, title: one.title, authors: book?.authors, language: one.language || book?.language, subtype: book ? valueOf(book, "subtype") : NONE, minutes: one.length / 60, kinds: ["made"], bought: "",
        heard: !one.at ? "" : one.length - one.at < 30 ? "finished" : "started", text: plain([one.title, book?.authors, one.reader].filter(Boolean).join(" ")) };
    }),
    ...others.map((book) => ({ book, title: book.title || book.files[0].name, authors: book.authors, language: book.language, subtype: valueOf(book, "subtype"), minutes: minutesOf(book), text: book.text, heard: heardOf(book),
      kinds: [book.audio.length ? "audible" : "", book.files.some(isAudio) ? "files" : ""].filter(Boolean), bought: book.audio.map((one) => one.bought || "").sort().at(-1) ?? "" })),
  ];
}
const FIELDS = { language: (one) => [one.language || NONE], subtype: (one) => [one.subtype], kind: (one) => one.kinds, heard: (one) => [one.heard || "no"] };
const ORDERS = {
  title: (a, b) => compare(a.title, b.title), author: (a, b) => compare(a.authors || "￿", b.authors || "￿"),
  bought: (a, b) => b.bought.localeCompare(a.bought), short: (a, b) => (a.minutes || Infinity) - (b.minutes || Infinity), long: (a, b) => b.minutes - a.minutes,
};
function show() {
  const wanted = { ...chosenIn(box), words: plain(fields.q.value).split(/\s+/).filter(Boolean) };
  const fits = (one, except) => wanted.words.every((word) => one.text.includes(word)) && Object.entries(FIELDS).every(([name, values]) => name === except || values(one).some((value) => fitsChoice(wanted, name, value)));
  for (const [name, values] of Object.entries(FIELDS)) {
    const counts = new Map();
    for (const one of every) if (fits(one, name)) for (const value of values(one)) counts.set(value, (counts.get(value) || 0) + 1);
    if (MANY.includes(name)) { fillFilter(box, name, counts, wanted); continue; }
    const names = name === "kind" ? KINDS : { started: HEARD.started, no: HEARD[""], finished: HEARD.finished }, chosen = fields[name].value;
    fields[name].replaceChildren(make("option", { value: "" }, "Any"), ...Object.entries(names).filter(([value]) => counts.has(value) || value === chosen).map(([value, text]) => make("option", { value }, `${text} (${counts.get(value) ?? 0})`)));
    fields[name].value = chosen;
  }
  const some = every.filter((one) => fits(one)).sort((a, b) => ORDERS[fields.sort.value](a, b) || compare(a.title, b.title));
  $("#audio-count").textContent = some.length ? many(some.length, "audiobook") : every.length ? "Nothing found. Try fewer words or filters." : "There are no audiobooks here yet.";
  $("#audio-list").replaceChildren(...some.slice(0, shown).map((one) => (one.one ? madeRow(one) : row(one.book))));
  $("#audio-more").hidden = some.length <= shown;
}
function madeRow({ one, book, authors, language }) {
  const left = one.length - (one.at || 0), roughly = window.roughTime;
  const heard = !one.at ? roughly(one.length) : left < 30 ? "finished" : `${roughly(left)} left of ${roughly(one.length)}`;
  const facts = [authors?.replaceAll("; ", ", "), languageName(language), one.reader && `read by ${one.reader}`, heard, playing === one.id ? "playing now" : ""];
  const line = make("div", { class: "made" }, make("a", { class: "title", href: `#listen?id=${one.id}` }, one.title), chip(KINDS.made), make("span", { class: "facts" }, facts.filter(Boolean).join(" · ")));
  if (one.at) line.append(make("progress", { max: one.length, value: one.at, "aria-label": `Heard of ${one.title}` }), window.resetListening(one.book, one.title));
  return make("li", {}, make("span"), book ? thumb(book) : covers.size ? picture() : null, line);
}
window.showAudiobooks = (some, now) => {
  [made, playing] = [some, now];
  gather();
  show();
};
window.filterAudiobooks = (query) => {
  fromAddress(box, query);
  for (const name of ["q", "kind", "heard"]) {
    const value = query.get(name) ?? "", field = fields[name];
    if (field.options && ![...field.options].some((option) => option.value === value)) field.append(make("option", { value }));
    field.value = value;
  }
  fields.sort.value = ORDERS[query.get("sort")] ? query.get("sort") : "title";
  shown = STEP;
};
const wantedNow = () => new URLSearchParams([...new FormData(box)].filter(([name, value]) => value && !(name === "sort" && value === "title")));
box.addEventListener("submit", (event) => event.preventDefault());
box.addEventListener("input", () => {
  const query = wantedNow();
  history.replaceState(null, "", `#listen${query.size ? "?" + query : ""}`);
  $("#back").href = location.hash;
  shown = STEP;
  show();
});
box.addEventListener("reset", (event) => {
  event.preventDefault();
  window.filterAudiobooks(new URLSearchParams());
  history.replaceState(null, "", "#listen");
  $("#back").href = "#listen";
  show();
});
$("#audio-more").addEventListener("click", () => { shown += STEP; show(); });
})();
