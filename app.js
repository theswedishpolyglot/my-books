"use strict";
const $ = (selector) => document.querySelector(selector);
const NONE = "–";
const STEP = 100;
const names = new Intl.DisplayNames(["en"], { type: "language" });
const compare = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" }).compare;
const form = $("#filters");
let books = [], shown = STEP, view = "search";
const GROUP_VIEWS = ["series", "franchises", "authors", "publishers", "narrators", "translators"];
let part = "";
const PARTS = {
  books: { holds: (book) => book.type === "book" || book.type === "audiobook", word: "book", titles: "#books" },
  audiobooks: { holds: (book) => book.audio.length > 0 || book.files.some(isAudio) || Boolean(window.madeAudio?.has(book)), word: "audiobook", titles: "#listen" },
};
const soundOnly = (book) => !book.files.some((file) => !isAudio(file)) && (book.audio.length > 0 || book.files.length > 0);
const wordOf = () => PARTS[part]?.word ?? "book";
const plain = (text) => text.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase();
const languageName = (code) => (code && code !== NONE ? names.of(code) : "Unknown language");
const label = (field, value) => {
  if (field === "language") return languageName(value);
  if (value === NONE) return { fiction: "Not sorted", genre: "No genre yet", subgenre: "No subgenre", subtype: "No sub-type" }[field] ?? "None";
  if (field === "fiction") return value === "fiction" ? "Fiction" : "Non-fiction";
  if (field === "type") return value[0].toUpperCase() + value.slice(1) + "s";
  if (field === "source") return SOURCES[value];
  if (field === "subtype") return value.endsWith("?") ? `${value.slice(0, -1)}, unsure` : value;
  return field === "format" ? (value === "audio" ? "Audio" : value.toUpperCase()) : value;
};
function make(tag, attributes = {}, ...children) {
  const element = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
  element.append(...children.filter((child) => child != null));
  return element;
}
const length = (minutes) => (minutes ? `${minutes.toLocaleString("en")} min` : null);
const pages = (book) => (book.pages ? `${book.pages} pages` : book.pages_about ? `about ${book.pages_about} pages` : null);
const sources = (book) => book.wish ? ["Wishlist"] : [book.files.length ? "Files" : "", book.audio.length ? "Audible" : ""].filter(Boolean);
const kinds = (book) => new Set(book.files.map((file) => file.kind));
const chip = (name) => make("span", { class: `chip ${name.toLowerCase().replace(" ", "-")}` }, name);
const SOURCES = { files: "Files", audible: "Audible", both: "Files and Audible" };
const from = (book, source) => ({ files: book.files.length > 0, audible: book.audio.length > 0, both: book.files.length > 0 && book.audio.length > 0 })[source];
const valueOf = (book, field) => (field === "subtype" && book.subtype_from === "unsure" ? `${book.subtype}?` : book[field] || NONE);
const FILTERS = ["language", "fiction", "genre", "subgenre", "type", "subtype"];
const MANY = ["language", "genre", "subgenre", "subtype"];
const chosenIn = (form) => {
  const data = new FormData(form);
  return { ...Object.fromEntries(data), ...Object.fromEntries(MANY.map((field) => [field, data.getAll(field)])) };
};
const fitsChoice = (wanted, field, value) => (MANY.includes(field) ? !wanted[field]?.length || wanted[field].includes(value) : !wanted[field] || wanted[field] === value);
const usualSort = () => ({ authors: "read", publishers: "most", narrators: "most", translators: "most" }[view] ?? "title");
const addressOf = (form) => new URLSearchParams([...new FormData(form)].filter(([name, value]) => value && !(name === "sort" && value === usualSort())));
function fromAddress(form, query) {
  for (const box of form.querySelectorAll(".many")) {
    const values = query.getAll(box.dataset.name);
    fillMany(box, values.map((value) => [value, label(box.dataset.name, value)]), values);
  }
}
function fillFilter(form, field, counts, wanted) {
  for (const value of [wanted[field] ?? []].flat()) if (value && !counts.has(value)) counts.set(value, 0);
  const sure = (value) => (field === "subtype" ? value.replace(/\?$/, "") : value), most = (value) => Math.max(counts.get(sure(value)) ?? 0, field === "subtype" ? counts.get(`${sure(value)}?`) ?? 0 : 0);
  const options = [...counts].sort((a, b) => (a[0] === NONE) - (b[0] === NONE) || most(b[0]) - most(a[0]) || compare(sure(a[0]), sure(b[0])) || a[0].length - b[0].length).map(([value, n]) => [value, `${label(field, value)} (${n})`]);
  if (MANY.includes(field)) return fillMany(form.querySelector(`[data-name=${field}]`), options, wanted[field] ?? []);
  form.elements[field].replaceChildren(make("option", { value: "" }, "Any"), ...options.map(([value, text]) => make("option", { value }, text)));
  form.elements[field].value = wanted[field] || "";
}
function matches(book, wanted, except) {
  return (!wanted.in || PARTS[wanted.in].holds(book)) && FILTERS.every((field) => field === except || fitsChoice(wanted, field, valueOf(book, field)))
    && (except === "format" || !wanted.format || kinds(book).has(wanted.format))
    && (except === "source" || !wanted.source || from(book, wanted.source))
    && (!wanted.spoken || window.Spoken.fits(book, wanted.spoken))
    && (!wanted.read || (book.read === "yes") === (wanted.read === "yes"))
    && wanted.words.every((word) => book.text.includes(word));
}
const readersOf = (book) => [book.readers ? `★ ${book.readers.toFixed(1)} (${book.raters.toLocaleString("en")})` : null, book.amazon ? `Amazon ★ ${book.amazon[0].toFixed(1)} (${book.amazon[1].toLocaleString("en")})` : null].filter(Boolean).join(" · ") || null;
const FEW = 5;
const weighed = (book) => (book.readers ? (book.readers * book.raters + 38) / (book.raters + 10) / (book.raters < FEW ? 10 : 1) : 0);
const atAmazon = (book) => (book.amazon ? (book.amazon[0] * book.amazon[1] + 220) / (book.amazon[1] + 50) : 0);
const TITLE_SORTS = Object.fromEntries([...form.elements.sort.options].map((option) => [option.value, option.textContent]));
const ORDER = {
  title: (a, b) => compare(a.title ?? "", b.title ?? ""),
  author: (a, b) => compare(a.authors || "￿", b.authors || "￿"),
  year: (a, b) => (b.year || 0) - (a.year || 0),
  read_on: (a, b) => (b.read_on || "").localeCompare(a.read_on || ""),
  readers: (a, b) => weighed(b) - weighed(a),
  amazon: (a, b) => atAmazon(b) - atAmazon(a),
  rating: (a, b) => (b.rating || 0) - (a.rating || 0),
  words: (a, b) => (a.words || Infinity) - (b.words || Infinity),
};
function fillChoices(wanted, where = form, some = books) {
  for (const field of [...FILTERS, "source", "format"]) {
    const counts = new Map();
    for (const book of some) {
      if (!matches(book, wanted, field)) continue;
      const values = field === "format" ? kinds(book) : field === "source" ? Object.keys(SOURCES).filter((source) => from(book, source)) : [valueOf(book, field)];
      for (const value of values) counts.set(value, (counts.get(value) || 0) + 1);
    }
    fillFilter(where, field, counts, wanted);
  }
}
let covers = new Set();
const coverOf = (book) => book.files.find((file) => covers.has(file.id));
function picture(id, name) {
  if (!covers.has(id)) return make("span", { class: "cover" }, name ?? "");
  return make("img", { class: "cover", src: `cover?id=${id}`, alt: "", loading: "lazy", decoding: "async" });
}
const thumb = (book) => (covers.size ? picture(coverOf(book)?.id) : null);
const isAudio = (file) => file.kind === "audio";
const kindName = (file) => (isAudio(file) ? (file.tracks?.[0].kind || file.name.split(".").pop()) : file.kind).toUpperCase();
const idsOf = (file) => file.tracks?.map((track) => track.id) ?? [file.id];
const canShow = (file) => file.kind === "pdf" || file.kind === "epub";
const readable = (book) => book.files.find((file) => file.text && file.kind === "epub") || book.files.find((file) => file.text);
const isComic = (file) => file.kind === "zip" || file.kind === "rar";
const canOpen = (file) => canShow(file) || isComic(file);
const openName = (file) => (isComic(file) ? "Read" : `Open ${file.kind.toUpperCase()}`);
var listBefore = "";
const bookLink = (book, file) => `#book?id=${book.id}` + (file ? `&file=${file.id}` : "");
const openLink = (book, file) => (file && isComic(file) ? `#pages?file=${file.id}` : bookLink(book, file));
function player(book, file) {
  const parts = file.tracks ?? [file], key = `heard ${file.id}`;
  let [at, second] = (localStorage.getItem(key) ?? "0 0").split(" ").map(Number);
  if (!parts[at]) at = second = 0;
  const sound = make("audio", { controls: "", preload: "none", "aria-label": `Listen to ${book.title}` });
  const list = make("select", { "aria-label": `Part of ${book.title}` }, ...parts.map((part, i) =>
    make("option", { value: i }, [`${i + 1}`, file.tracks && part.name, part.seconds >= 60 ? length(Math.round(part.seconds / 60)) : null].filter(Boolean).join(" · "))));
  const open = (i, from) => {
    [at, second] = [i, from];
    list.value = i;
    sound.src = `file?id=${parts[i].id}`;
  };
  open(at, second);
  sound.addEventListener("loadedmetadata", () => { if (second && second < sound.duration - 5) sound.currentTime = second; });
  sound.addEventListener("timeupdate", () => { if (!sound.paused) localStorage.setItem(key, `${at} ${Math.floor(sound.currentTime)}`); });
  sound.addEventListener("ended", () => {
    if (!parts[at + 1]) return localStorage.removeItem(key);
    open(at + 1, 0);
    sound.play();
  });
  list.addEventListener("change", () => { open(Number(list.value), 0); sound.play(); });
  return make("div", { class: "player" }, file.tracks ? list : null, sound);
}
const spaced = (some) => some.filter(Boolean).flatMap((one, i) => (i ? [" · ", one] : [one]));
function readBy(recording) {
  const names = window.Groups.peopleIn(recording.narrators);
  return names.length ? make("span", {}, "read by ", ...window.Groups.linked("narrator", names)) : null;
}
function details(book, inside) {
  const facts = [["Subjects", book.subjects], ["Topic", book.topic], ["Edited by", book.editors?.replaceAll("; ", ", ")], ["ISBN", book.isbn], ["ISBN (any edition)", !book.isbn && book.any_isbn],
    ["Pages", book.pages || (book.pages_about ? `about ${book.pages_about}, estimated from the length of the audiobook` : null)], ["Words", book.words?.toLocaleString("en")], ["Read on", book.read_on], ["Readers' rating", book.readers && `${book.readers.toFixed(1)} of 5, from ${many(book.raters, "rating")} at ${book.rated_at ?? "Open Library"}`], ["My rating", book.rating]];
  const list = make("dl");
  for (const [name, value] of facts) if (value) list.append(make("dt", {}, name), make("dd", {}, String(value)));
  const files = make("ul");
  for (const file of book.files) {
    files.append(make("li", {},
      isComic(file) || (canShow(file) && !inside) ? make("a", { href: openLink(book, file) }, openName(file)) : null,
      file.tracks ? make("span", {}, `${many(file.tracks.length, `${kindName(file)} file`)}: `) : make("a", { href: `file?id=${file.id}&download` }, inside || !canShow(file) ? `Download ${kindName(file)}` : "Download"),
      file.link ? make("a", { href: file.link, target: "_blank", rel: "noopener noreferrer" }, "Google Drive") : null,
      `${file.name} (${(file.size / 1e6).toFixed(1)} MB)`, make("small", {}, ...spaced([length(file.minutes), readBy(file), file.folder])),
      isAudio(file) ? player(book, file) : null));
  }
  for (const one of book.audio) {
    const facts = [length(one.minutes), one.abridged ? "abridged" : null, one.finished ? "finished" : one.left ? `${length(one.left)} left` : null,
      readBy(one), one.bought ? `bought ${one.bought}` : null, one.rating ? `my rating ${one.rating}` : null];
    files.append(make("li", {}, make("a", { href: one.link, target: "_blank", rel: "noopener noreferrer" }, "Audible"),
      one.subtitle ? `${one.title}: ${one.subtitle}` : one.title, make("small", {}, ...spaced(facts))));
  }
  for (const id of book.perhaps ?? []) {
    const other = byId.get(id);
    if (other) files.append(sameOrNot(`Perhaps the same book as "${other.title}".`, [`${book.id} ${id}`]));
  }
  const translators = book.audio.flatMap((one) => window.Groups.peopleIn(one.translators));
  if (translators.length) list.append(make("dt", {}, "Translator"), make("dd", {}, ...window.Groups.linked("translator", [...new Set(translators)])));
  if (book.publisher || book.files.length) list.append(make("dt", {}, "Publisher"), make("dd", {}, window.Groups.publisherOf(book)));
  if (book.files.length + book.audio.length && ["book", "audiobook"].includes(book.type)) list.append(make("dt", {}, "Sub-type"), make("dd", {}, subtypeOf(book)), make("dt", {}, "Franchise"), make("dd", {}, window.Groups.franchiseOf(book)));
  const aloud = readable(book) ? make("p", {}, make("a", { href: `#listen?book=${readable(book).id}` }, "Read aloud")) : null;
  const series = book.series ? make("p", {}, make("a", { href: "#series?" + new URLSearchParams({ q: book.series }) }, `Series: ${book.series}`), book.number ? `, number ${book.number}` : "") : null;
  const toList = book.files.length + book.audio.length && ["book", "audiobook"].includes(book.type) ? make("p", {}, window.Lists.ofBook(book)) : null;
  return make("div", { class: "more" }, series, aloud, list, files, window.Spoken.ofBook(book), toList);
}
const SUBTYPES = ["Novel", "Novella", "Novelette", "Short Story", "Textbook", "Manual", "Reference Book", "Collected Works"];
const SUBTYPE_FROM = { you: "chosen by you", sheet: "from your reading sheet", likely: "told from the title and other details", unsure: "unsure" };
function subtypeOf(book) {
  const choice = make("select", { "aria-label": `Sub-type of ${book.title}` }), from = make("span", { class: "hint", role: "status" });
  const tell = () => {
    const kinds = [...new Set([...SUBTYPES, book.subtype].filter(Boolean))];
    choice.replaceChildren(make("option", { value: "-" }, "No sub-type"), ...kinds.map((kind) => make("option", { value: kind }, kind)), ...(book.subtype_from === "you" ? [make("option", { value: "" }, "Take my choice back")] : []));
    choice.value = book.subtype ?? "-";
    from.replaceChildren(` ${SUBTYPE_FROM[book.subtype_from] ?? ""} `, ...(book.subtype_from === "unsure" ? [button("That is right", () => say(book.subtype))] : []));
  };
  const say = async (subtype) => {
    const answer = await send("subtype", { id: book.id, subtype: subtype || null });
    if (answer.problem) return void (from.textContent = ` ${answer.problem}`);
    Object.assign(book, answer);
    tell();
  };
  choice.addEventListener("change", () => say(choice.value));
  tell();
  return make("span", {}, choice, from);
}
function row(book) {
  const facts = [book.authors?.replaceAll("; ", ", "), book.year, book.edition > 1 ? `edition ${book.edition}` : null, languageName(book.language),
    [book.genre, book.subgenre].filter(Boolean).join(": "), book.type !== "book" ? book.type : null, book.subtype ? label("subtype", valueOf(book, "subtype")) : null, pages(book),
    length(book.audio[0]?.minutes || book.files.find(isAudio)?.minutes), book.scan ? "scan without text" : null,
    readersOf(book)];
  const summary = make("summary", {}, make("span", { class: "title" }, book.title || book.files[0].name, ...sources(book).map(chip)),
    make("span", { class: "read" }, book.read === "yes" ? "✓ Read" : ""),
    make("span", { class: "facts" }, facts.filter(Boolean).join(" · ")));
  const item = make("details", {}, summary);
  item.addEventListener("toggle", () => { if (item.open && item.children.length === 1) item.append(details(book)); });
  const tick = make("input", { type: "checkbox", "aria-label": `Select ${book.title || book.files[0].name}` });
  tick.checked = selected.has(book);
  tick.addEventListener("change", () => select([book], tick.checked));
  return make("li", {}, tick, thumb(book), item);
}
const selected = new Set();
const byId = new Map();
const byFile = new Map();
let found = [];
function select(some, on) {
  for (const book of some) on ? selected.add(book) : selected.delete(book);
  localStorage.setItem("selected", JSON.stringify([...selected].map((book) => book.id)));
  showChosen();
}
function nextFew() {
  const number = Math.floor($("#few").value);
  return number > 0 ? found.filter((book) => !selected.has(book)).slice(0, number) : [];
}
function showChosen() {
  $("#chosen").textContent = selected.size.toLocaleString("en");
  $("#nav-selection").hidden = !selected.size;
  $("#rest-selection").hidden = selected.size > 0;
  const all = found.length > 0 && found.every((book) => selected.has(book));
  $("#select-all").hidden = !found.length;
  $(".some").hidden = !found.length;
  const some = nextFew().length;
  $("#select-all").textContent = some && some < found.length ? `Select ${some.toLocaleString("en")}` : all ? `Unselect all ${found.length.toLocaleString("en")}` : `Select all ${found.length.toLocaleString("en")}`;
}
$("#few").addEventListener("input", showChosen);
$("#select-all").addEventListener("click", () => {
  const some = nextFew();
  some.length ? select(some, true) : select(found, !found.every((book) => selected.has(book)));
  for (const [i, line] of [...$("#results").children].entries()) line.firstChild.checked = selected.has(found[i]);
});
async function send(address, what) {
  try {
    const answer = await fetch(address, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(what) });
    return answer.ok ? await answer.json() : { problem: "That did not work. Is this the newest version of the library program?" };
  } catch { return { problem: "This could not be fetched. Check the connection and try again. What is new in the app comes here when the laptop has sent it." }; }
}
const bytes = (size) => (size >= 1e9 ? `${(size / 1e9).toFixed(1)} GB` : `${Math.max(1, Math.round(size / 1e6))} MB`);
const many = (n, word) => `${n.toLocaleString("en")} ${word}${n === 1 ? "" : "s"}`;
function filesToCopy(format) {
  const chosen = [];
  for (const book of selected) {
    const best = (kind) => book.files.find((file) => file.kind === kind);
    if (format === "all") chosen.push(...new Set(book.files.map((file) => best(file.kind))));
    else chosen.push(best(format) || best(format === "epub" ? "pdf" : "epub") || book.files[0]);
  }
  return chosen.filter(Boolean);
}
const folderFor = (book) => `${book.genre || "Other"} (${languageName(book.language)})`;
let asked = 0;
async function plan() {
  const mine = ++asked, format = $("#copy").elements.format.value, folder = $("#folder").value;
  const files = filesToCopy(format);
  $("#copy-start").disabled = true;
  const without = [...selected].filter((book) => !book.files.length).length;
  const left = without ? `${many(without, "book")} left out: only on Audible or your wishlist.` : "";
  if (!files.length) return void ($("#plan").textContent = left);
  $("#plan").textContent = "Checking…";
  const answer = await send("copy", { books: files.flatMap(idsOf), folder });
  if (mine !== asked) return;
  const other = files.filter((file) => !canShow(file)).length;
  const lines = [answer.files ? `${many(answer.files, "file")}, ${bytes(answer.size)}.` : "",
    answer.free != null ? `${bytes(answer.free)} free on that drive.` : "",
    other ? `${many(other, "file")} ${other === 1 ? "is" : "are"} neither EPUB nor PDF.` : "",
    answer.missing && answer.files ? `${many(answer.missing, "file")} not found on the drive.` : "", left, answer.problem];
  $("#plan").textContent = lines.filter(Boolean).join(" ");
  $("#copy-start").disabled = Boolean(answer.problem);
}
let following = false;
async function follow() {
  if (following) return;
  following = true;
  try {
    for (;;) {
      const now = await (await fetch("copying.json")).json();
      $("#copy-stop").hidden = !now.running;
      if (!now.folder) return;
      const facts = now.running ? [`Copying ${now.done + 1} of ${now.files}…`]
        : [now.stopped ? "Stopped." : "Done.", `${many(now.copied, "file")} copied to ${now.folder}.`];
      if (now.there) facts.push(`${many(now.there, "file")} already there.`);
      if (now.problems.length) facts.push(`${many(now.problems.length, "file")} could not be copied: ${now.problems.slice(0, 5).join("; ")}`);
      $("#copied").textContent = facts.join(" ");
      if (!now.running) return;
      await new Promise((ready) => setTimeout(ready, 700));
    }
  } catch { $("#copied").textContent = "This could not be fetched. Check the connection and try again. What is new in the app comes here when the laptop has sent it."; }
  finally { following = false; }
}
$("#copy").addEventListener("input", (event) => {
  localStorage.setItem(event.target.name, event.target.value);
  $("#copy-start").disabled = true;
});
$("#copy").addEventListener("change", plan);
$("#choose").addEventListener("click", async () => {
  $("#choose").disabled = true;
  const answer = await send("folder", {});
  $("#choose").disabled = false;
  if (answer.problem) $("#plan").textContent = answer.problem;
  if (!answer.folder) return;
  $("#folder").value = answer.folder;
  localStorage.setItem("folder", answer.folder);
  plan();
});
$("#copy").addEventListener("submit", async (event) => {
  event.preventDefault();
  if ($("#copy-start").disabled) return void plan();
  $("#copy-start").disabled = true;
  const files = filesToCopy($("#copy").elements.format.value);
  const folders = $("#copy").elements.sorted.value ? Object.fromEntries([...selected].flatMap((book) => book.files.flatMap(idsOf).map((id) => [id, folderFor(book)]))) : {};
  const answer = await send("copy", { books: files.flatMap(idsOf), folder: $("#folder").value, folders, start: true });
  if (answer.problem) return void ($("#plan").textContent = answer.problem);
  await follow();
  plan();
});
$("#copy-stop").addEventListener("click", () => send("stop", {}));
$("#save").addEventListener("submit", async (event) => {
  event.preventDefault();
  const name = $("#save").elements.name.value.trim();
  const files = [...selected].map(readable).filter(Boolean);
  const without = selected.size - files.length;
  const books = files.map((file) => file.id);
  if (!books.length) return void ($("#saved").textContent = "None of these books has text yet.");
  const voices = Object.fromEntries(books.map((id) => [id, window.voiceFor?.(byFile.get(id))?.id]).filter(([, voice]) => voice));
  let answer = await send("save", { name, books, voices });
  if (answer.exists) {
    if (!confirm(`There is already a list called "${name}". Replace it?`)) return;
    answer = await send("save", { name, books, voices, replace: true });
  }
  $("#saved").textContent = answer.problem || `Saved ${many(answer.saved, "book")} as "${name}".` + (without ? ` ${many(without, "book")} left out: no text yet, for example scans, comics or books that are only on Audible.` : "");
  if (!answer.problem) lists();
});
async function rows() {
  $("#sheet-done").textContent = "Filling in the rows…";
  const answer = await send("sheet", { books: [...selected].map((book) => book.id), heard: $("#sheet").elements.heard.value === "yes" });
  if (answer.problem) $("#sheet-done").textContent = answer.problem;
  return answer.problem ? null : answer;
}
function told(answer, what) {
  const facts = [`${many(answer.rows.length, "row")} ${what}`];
  if (answer.estimated) facts.push(`${many(answer.estimated, "page count")} ${answer.estimated === 1 ? "is an estimate" : "are estimates"}.`);
  if (answer.missing) facts.push(`${many(answer.missing, "book")} left out: details not found yet.`);
  $("#sheet-done").textContent = facts.join(" ");
}
const quoted = (cell, mark) => (new RegExp(`["\n${mark}]`).test(cell) ? `"${cell.replaceAll('"', '""')}"` : cell);
$("#sheet-copy").addEventListener("click", async () => {
  const answer = await rows();
  if (!answer) return;
  const text = answer.rows.map((row) => row.slice(answer.first, answer.last + 1).map((cell) => quoted(cell, "\t")).join("\t")).join("\n");
  try { await navigator.clipboard.writeText(text); } catch { return void ($("#sheet-done").textContent = "The browser did not allow copying. Click the page once and try again, or save the CSV."); }
  told(answer, `copied. Paste them in the column "${answer.columns[answer.first]}".`);
});
$("#sheet").addEventListener("submit", async (event) => {
  event.preventDefault();
  const answer = await rows();
  if (!answer) return;
  const text = [answer.columns, ...answer.rows].map((row) => row.map((cell) => quoted(cell, ",")).join(",")).join("\r\n");
  const link = make("a", { href: URL.createObjectURL(new Blob(["\ufeff" + text], { type: "text/csv" })), download: "books for the reading sheet.csv" });
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10000);
  told(answer, "saved in your downloads folder.");
});
let saved = {};
async function lists() {
  try { saved = await (await fetch("selections.json")).json(); } catch { saved = {}; }
  const all = Object.entries(saved);
  $("#open-list").hidden = !all.length;
  $("#open-list").elements.list.replaceChildren(...all.map(([name, ids]) => make("option", { value: name }, `${name} (${ids.length})`)));
}
$("#open-list").addEventListener("submit", (event) => {
  event.preventDefault();
  select(saved[$("#open-list").elements.list.value].map((id) => byFile.get(id)).filter(Boolean), true);
  window.takeVoices?.($("#open-list").elements.list.value);
  selection();
});
$("#clear").addEventListener("click", () => { select([...selected], false); selection(); });
function selection() {
  const n = selected.size;
  $("#selected").textContent = n ? `${many(n, "book")} selected. Untick a book to leave it out.` : "No books are selected. Tick books under Search or Books, one by one or all that were found.";
  $("#copy").hidden = $("#save").hidden = $("#sheet").hidden = $("#clear").hidden = !n;
  $("#selection-list").hidden = !n;
  $("#selection-list").replaceChildren(window.Lists.ofBooks(() => [...selected].filter((book) => !book.wish)));
  $("#sheet-done").textContent = "";
  $("#basket").replaceChildren(...[...selected].slice(0, 500).map(row));
  if (n > 500) $("#basket").append(make("li", { class: "hint" }, "", `and ${n - 500} more`));
  $("#copied").textContent = $("#saved").textContent = "";
  lists();
  plan();
  follow();
  document.dispatchEvent(new Event("selection"));
}
$("#basket").addEventListener("change", plan);
function dropEmpty(changed, where = form) {
  for (const field of changed === "genre" ? ["subgenre"] : ["genre", "subgenre"]) {
    const wanted = { ...chosenIn(where), ...(field === "genre" ? { subgenre: [] } : {}), words: [] };
    const there = new Set(books.filter((book) => matches(book, wanted, field)).map((book) => valueOf(book, field)));
    for (const tick of where.querySelectorAll(`[data-name=${field}] input:checked`)) tick.checked = there.has(tick.value);
  }
}
function search() {
  const wanted = chosenIn(form);
  wanted.words = plain(wanted.q).split(/\s+/).filter(Boolean);
  fillChoices(wanted);
  const grouped = view !== "search";
  $("#results").hidden = grouped;
  $("#groups").hidden = $("#groups-hint").hidden = !grouped;
  if (grouped) {
    const total = window.Groups[view].show(wanted);
    $("#more").hidden = total <= shown;
  } else {
    found = books.filter((book) => matches(book, wanted)).sort(ORDER[wanted.sort] ?? ORDER.title);
    $("#results").replaceChildren(...found.slice(0, shown).map(row));
    const read = found.filter((book) => book.read === "yes").length;
    $("#count").textContent = found.length ? `${found.length.toLocaleString("en")} found, ${read.toLocaleString("en")} read` : "Nothing found. Try fewer words or filters.";
    $("#more").hidden = found.length <= shown;
  }
  showChosen();
  const query = addressOf(form), titles = view === "search" && part === "books";
  if (titles) query.delete("in");
  history.replaceState(null, "", `#${titles ? "books" : view}${query.size ? "?" + query : ""}`);
  $("#back").href = location.hash;
}
const MOST_BOOKS = 300, ask = $("#ask");
let looking = 0, inside = { text: null, books: new Map(), waiting: [], results: [], limit: MOST_BOOKS };
const insideChoices = (wanted) => fillChoices(wanted, ask, inside.text ? [...inside.books.keys()] : books.filter(readable));
let differing = "";
const density = (result) => result.count / (result.length + 200000);
function insideRow({ book, file, result }) {
  const facts = [book.authors?.replaceAll("; ", ", "), book.year, languageName(book.language), [book.genre, book.subgenre].filter(Boolean).join(": ")];
  const tick = make("input", { type: "checkbox", "aria-label": `Select ${book.title}` });
  tick.checked = selected.has(book);
  tick.addEventListener("change", () => { select([book], tick.checked); insideAll(); });
  const places = result.passages.map((passage) => make("a", { class: "passage", href: `#book?id=${book.id}&file=${file}&from=${passage.from}&to=${passage.to}` },
    make("small", {}, `${passage.at}% into the book`), ...passage.parts.map(([text, hit]) => (hit ? make("mark", {}, text) : text))));
  return make("li", {}, tick, thumb(book), make("div", { class: "inside" },
    make("a", { class: "title", href: `#book?id=${book.id}` }, book.title || book.files[0].name), make("span", { class: "read" }, book.read === "yes" ? "✓ Read" : ""),
    make("span", { class: "facts" }, facts.filter(Boolean).join(" · ") + ` · ${many(result.count, "passage")}`), ...places));
}
function insideAll() {
  const some = inside.results.map((each) => each.book), all = some.length && some.every((book) => selected.has(book));
  $("#inside-all").hidden = !some.length;
  $("#inside-all").textContent = `${all ? "Unselect" : "Select"} all ${some.length.toLocaleString("en")}`;
}
$("#inside-all").addEventListener("click", () => {
  const some = inside.results.map((each) => each.book);
  select(some, !some.every((book) => selected.has(book)));
  showInside();
});
function showInside(busy) {
  inside.results.sort((a, b) => density(b.result) - density(a.result));
  $("#inside-results").replaceChildren(...inside.results.slice(0, STEP).map(insideRow));
  const n = inside.results.length, left = inside.waiting.length;
  const facts = [n ? `Found in ${many(n, "book")}, most passages for their length first.` : busy || left ? "" : "Nothing found. Try fewer words, or a star at the end of a word.",
    n > STEP ? `The first ${STEP} are shown.` : "", left ? `${busy ? "Still looking in" : "Not looked in yet:"} ${many(left, "book")}${busy ? "…" : "."}` : ""];
  $("#inside-count").textContent = facts.filter(Boolean).join(" ");
  $("#inside-more").hidden = busy || !left;
  insideAll();
}
async function look(mine) {
  let read = 0;
  while (inside.waiting.length && read < inside.limit) {
    const some = inside.waiting.slice(0, 50);
    const answer = await send("passages", { text: inside.text, books: some.map(([, file]) => file) });
    if (mine !== looking) return;
    if (answer.problem || !Object.keys(answer.found).length) return void ($("#inside-count").textContent = answer.problem || "That did not work.");
    for (const [book, file] of some) if (answer.found[file]?.count) inside.results.push({ book, file, result: answer.found[file] });
    inside.waiting = inside.waiting.filter(([, file]) => !(file in answer.found));
    read += Object.keys(answer.found).length;
    showInside(inside.waiting.length > 0 && read < inside.limit);
  }
  showInside(false);
}
$("#inside-more").addEventListener("click", () => look(++looking));
async function searchInside(query) {
  const asked = new URLSearchParams(query), wanted = { words: [], ...Object.fromEntries(asked), ...Object.fromEntries(MANY.map((field) => [field, asked.getAll(field)])) };
  const text = (wanted.text || "").trim(), mine = ++looking;
  ask.elements.text.value = text;
  ask.elements.read.value = wanted.read || "";
  $("#back").href = location.hash;
  if (!text) {
    inside = { ...inside, text: null, books: new Map(), waiting: [], results: [] };
    insideChoices(wanted);
    $("#inside-results").replaceChildren();
    $("#inside-count").textContent = "";
    return void ($("#inside-more").hidden = $("#inside-all").hidden = true);
  }
  if (inside.query === query && inside.text === text && !inside.waiting.length) return showInside(false);
  if (inside.text !== text) {
    $("#inside-results").replaceChildren();
    $("#inside-more").hidden = $("#inside-all").hidden = true;
    $("#inside-count").textContent = "Searching…";
    const answer = await send("inside", { text });
    if (mine !== looking) return;
    inside = { text: null, books: new Map(), waiting: [], results: [], limit: MOST_BOOKS };
    if (answer.problem) return void ($("#inside-count").textContent = answer.problem);
    const has = new Set(answer.files);
    for (const book of books) {
      const file = book.files.find((file) => has.has(file.id));
      if (file) inside.books.set(book, file.id);
    }
    inside.text = text;
  }
  inside.query = query;
  insideChoices(wanted);
  const words = plain(text).match(/[\p{L}\p{N}]+/gu) ?? [];
  const about = (book) => words.filter((word) => book.text.includes(word)).length;
  inside.results = [];
  inside.waiting = [...inside.books].filter(([book]) => matches(book, wanted)).map((each) => [about(each[0]), each]).sort((a, b) => b[0] - a[0]).map(([, each]) => each);
  showInside(true);
  look(mine);
}
const askInside = () => {
  const query = addressOf(ask);
  location.hash = `#inside${query.size ? "?" + query : ""}`;
};
ask.addEventListener("submit", (event) => { event.preventDefault(); askInside(); });
ask.addEventListener("change", (event) => { 
  if (event.target.name === "text") return;
  if (["language", "fiction", "genre"].includes(event.target.name)) dropEmpty(event.target.name, ask);
  askInside();
});
ask.addEventListener("reset", (event) => { event.preventDefault(); location.hash = "#inside"; });
const LEVELS = ["language", "fiction", "genre", "subgenre"];
function branch(name, group, filters, level) {
  const read = group.filter((book) => book.read === "yes").length;
  const share = read ? Math.max(1, Math.round((100 * read) / group.length)) : 0;
  const cells = [make("span", { class: "name" }, name),
    make("a", { class: "number", href: "#search?" + new URLSearchParams(filters), title: "Show these books" }, group.length.toLocaleString("en")),
    make("progress", { max: group.length, value: read, "aria-label": `Read in ${name}` }),
    make("span", { class: "share" }, `${read.toLocaleString("en")} read, ${share}%`)];
  const field = LEVELS[level];
  const parts = new Map();
  if (field) for (const book of group) {
    const value = valueOf(book, field);
    parts.set(value, [...(parts.get(value) || []), book]);
  }
  if (!field || (parts.size === 1 && parts.has(NONE))) return make("div", { class: "leaf" }, ...cells);
  const item = make("details", {}, make("summary", {}, ...cells));
  item.addEventListener("toggle", () => {
    if (!item.open || item.children.length > 1) return;
    const sorted = [...parts].sort((a, b) => (a[0] === NONE) - (b[0] === NONE) || b[1].length - a[1].length);
    item.append(...sorted.map(([value, part]) => branch(label(field, value), part, { ...filters, [field]: value }, level + 1)));
  });
  return item;
}
function breakdown() {
  const type = $("#counted").value;
  const all = books.filter((book) => !type || book.type === type);
  const total = branch("All languages", all, type ? { type } : {}, 0);
  total.open = true;
  total.firstChild.id = "total";
  $("#tree").replaceChildren(total);
}
function route() {
  const [page, query] = location.hash.slice(1).split("?");
  const current = ["inside", "books", ...GROUP_VIEWS, "group", "reads", "lists", "discover", "audio-discover", "book-audio", "comics", "articles", "article-discover", "review", "breakdown", "log", "listen", "book", "pages", "selection", "wishes", "audible", "import"].includes(page) ? page : "search";
  for (const name of ["search", "inside", "group", "reads", "lists", "discover", "audio-discover", "book-audio", "comics", "articles", "article-discover", "review", "breakdown", "log", "listen", "book", "pages", "selection", "wishes", "audible", "import"]) $("#" + name).hidden = name !== (current === "books" || GROUP_VIEWS.includes(current) ? "search" : current);
  const asked = new URLSearchParams(query), wherever = [...GROUP_VIEWS, "group", "reads"].includes(current);
  part = current === "books" ? "books" : ["listen", "audible"].includes(current) ? "audiobooks" : wherever && PARTS[asked.get("in")] ? asked.get("in") : "";
  document.body.classList.toggle("wide", ["book", "log"].includes(current) || current === "listen" && (asked.has("id") || asked.has("book")));
  window.Reading?.close();
  window.keepListening?.();
  if (current !== "book") $("#frame").replaceChildren();
  if (current === "pages") return openComic(query ?? "");
  window.closeComic?.();
  listBefore = location.hash;
  window.Menu.show(location.hash);
  $("#covers").hidden = !["search", "books", ...GROUP_VIEWS, "comics"].includes(current) || !$("#cover-step").textContent;
  if (current === "breakdown") return breakdown();
  if (current === "comics") return comics(query ?? "");
  if (current === "reads") return window.openReading?.(query ?? "");
  if (current === "lists") return window.openLists?.(query ?? "");
  if (current === "discover") return window.openBookDiscover?.(query ?? "");
  if (current === "audio-discover") return window.openAudioDiscover?.(query ?? "");
  if (current === "book-audio") return window.openBookAudio?.(query ?? "");
  if (current === "articles") return window.openMyArticles?.(query ?? "");
  if (current === "article-discover") return window.openArticles?.(query ?? "");
  if (current === "review") return window.openReview?.();
  if (current === "log") return readingLog(query ?? "");
  if (current === "listen") return window.openListening?.();
  if (current === "book") return openBook(new URLSearchParams(query));
  if (current === "inside") return searchInside(query ?? "");
  if (current === "group") return window.Groups.open(new URLSearchParams(query));
  if (current === "import") return arrivals();
  if (current === "wishes") return wishes();
  if (current === "audible") return differences();
  if (current === "selection") {
    $("#back").href = "#selection";
    return selection();
  }
  $("#back").href = location.hash || "#search";
  const wanted = asked, shownView = current === "books" ? "search" : current;
  part ? wanted.set("in", part) : wanted.delete("in");
  $("#spoken-choice").hidden = part === "audiobooks";
  if (part === "audiobooks") wanted.delete("spoken");
  form.elements.type.parentElement.hidden = Boolean(part);
  if (part) wanted.delete("type");
  if (view !== shownView) {
    view = shownView;
    form.elements.sort.replaceChildren(...Object.entries(window.Groups[view]?.sorts ?? TITLE_SORTS).map(([value, name]) => make("option", { value }, name)));
    form.elements.show.parentElement.hidden = view === "search";
  }
  if (view !== "search") return window.Groups.load(view).then(async (ready) => ready && (part !== "audiobooks" || await window.loadMade?.(), true)).then((ready) => { if (ready && view === current && (wanted.get("in") ?? "") === part && !$("#search").hidden) filterBy(wanted); });
  filterBy(wanted);
}
async function filterBy(wanted) {
  if (wanted.get("spoken") && !window.Spoken.ready()) {
    const before = location.hash;
    $("#count").textContent = "Comparing your books with the lists of audiobooks…";
    if (!await window.Spoken.load()) wanted.delete("spoken");
    if (location.hash !== before) return;
  }
  fromAddress(form, wanted);
  for (const field of form.elements) {
    if (!field.name || field.type === "checkbox") continue;
    const value = wanted.get(field.name) || (field.name === "sort" ? usualSort() : "");
    if (field.tagName === "SELECT" && value && ![...field.options].some((option) => option.value === value)) field.append(make("option", { value }));
    field.value = value;
  }
  shown = STEP;
  search();
  window.showGoOn?.();
}
let opened = { chapters: [], at: 0 }, textSize = 18, place = null;
function openBook(wanted) {
  const book = books.find((book) => book.id === wanted.get("id"));
  $("#chapters").replaceChildren();
  $("#frame").replaceChildren();
  $("#tools").hidden = !book;
  $("#book-title").textContent = book ? book.title || book.files[0].name : "";
  $("#book-details").replaceChildren();
  $("#problem").textContent = book ? "" : "This book is not in the library any more.";
  if (!book) return;
  const facts = [book.authors?.replaceAll("; ", ", "), book.year, languageName(book.language), [book.genre, book.subgenre].filter(Boolean).join(": "), book.read === "yes" ? "✓ Read" : "Not read"];
  if (coverOf(book)) $("#book-details").append(picture(coverOf(book).id));
  $("#book-details").append(make("p", { class: "facts" }, facts.filter(Boolean).join(" · ")), details(book, true));
  window.audiobooksOf?.(book).then((some) => {
    if (location.hash.includes(book.id)) $("#book-details").prepend(...some.map((one) => make("p", {}, make("a", { href: `#listen?id=${one.id}` }, `Read and listen to the audiobook (${one.reader})`))));
  });
  const files = book.files.filter(canShow), texts = book.files.filter((file, i) => !book.scan && file.text && book.files.findIndex((other) => other.id === file.id) === i);
  $("#view").replaceChildren(
    ...files.map((file) => make("option", { value: `file ${file.id}` }, `${file.kind.toUpperCase()}: ${file.name}`)),
    ...texts.map((file) => make("option", { value: `text ${file.id}` }, `Text read from the ${file.kind.toUpperCase()}`)));
  place = wanted.get("from") ? { id: wanted.get("file"), from: wanted.get("from"), to: wanted.get("to") } : null;
  if (place) $("#view").value = `text ${place.id}`;
  else if (wanted.get("file")) $("#view").value = `file ${wanted.get("file")}`;
  else if (localStorage.getItem(`view ${book.id}`)) $("#view").value = localStorage.getItem(`view ${book.id}`);
  if (!$("#view").value) $("#view").selectedIndex = 0;
  $("#view").onchange = () => { localStorage.setItem(`view ${book.id}`, $("#view").value); place = null; Reading.close(); showFile(book); };
  showFile(book);
}
async function showFile(book) {
  const [what, id] = $("#view").value.split(" ");
  const file = book.files.find((file) => file.id === id);
  opened = { chapters: [], at: 0 };
  $("#chapters").replaceChildren();
  $("#frame").replaceChildren();
  $("#turn").hidden = $("#size").hidden = true;
  $("#tools").hidden = !file;
  $("#problem").textContent = file ? "Opening…" : book.files.some(isAudio) ? "There is no text to show. You can listen to it on this page." : "This kind of file cannot be shown here. You can download it instead.";
  const comic = !file && book.files.find(isComic);
  if (comic) $("#problem").replaceChildren(make("a", { href: openLink(book, comic) }, "Read this comic"));
  if (!file) return;
  if (what === "text") {
    $("#size").hidden = false;
    if (place?.id === id) return frame(`text?id=${id}&from=${place.from}&to=${place.to}`, true);
    const show = (_, letter) => frame(`text?id=${id}`, true, { part: 0, letter, turned: Boolean(letter) });
    const there = await Reading.open(book, id, [`text?id=${id}`], show);
    if (there !== undefined) frame(`text?id=${id}`, true, { part: 0, letter: there?.[1] });
    return;
  }
  let answer;
  try { answer = await (await fetch(`contents.json?id=${id}`)).json(); }
  catch { answer = { problem: "This could not be fetched. Check the connection and try again. What is new in the app comes here when the laptop has sent it." }; }
  if ($("#view").value !== `file ${id}` || $("#book").hidden) return;
  $("#problem").textContent = answer.problem;
  if (answer.problem) return;
  if (file.kind === "pdf") return showPdf(book, id);
  opened = { id, chapters: answer.chapters, at: 0 };
  if (!opened.chapters.length) return void ($("#problem").textContent = "This EPUB has no chapters to show.");
  $("#turn").hidden = $("#size").hidden = false;
  const named = opened.chapters.filter((chapter) => chapter.title).length >= 3;
  const links = opened.chapters.map((chapter, i) => {
    if (named && !chapter.title) return "";
    const link = make("a", { href: "#", "data-part": i }, chapter.title || `Part ${i + 1}`);
    link.addEventListener("click", (event) => { event.preventDefault(); turnTo(i, 0, true); });
    return make("li", {}, link);
  }).filter(Boolean);
  $("#chapters").append(make("h3", {}, "Contents"), make("ol", {}, ...links));
  if (place) return turnTo(0);
  $("#problem").textContent = "Opening…";
  const there = await Reading.open(book, id, opened.chapters.map(chapterAddress), (i, letter) => turnTo(i, letter, true));
  if (there !== undefined) there ? turnTo(...there) : turnTo(0);
}
async function showPdf(book, id) {
  await Places.load();
  if ($("#view").value !== `file ${id}` || $("#book").hidden) return;
  const reached = Places.known[Places.keyOf(id)], page = reached && book.pages ? Math.max(1, Math.round(reached.share * book.pages)) : 0;
  const text = [...$("#view").options].find((option) => option.value === `text ${id}`), box = $("#book-other");
  frame(`file?id=${id}#navpanes=0&view=FitH${page > 1 ? `&page=${page}` : ""}`, false);
  box.hidden = !text;
  if (text) box.replaceChildren(page > 1 ? `Opened near page ${page}, estimated from where you were. ` : "", "The page you reach in a PDF is not remembered. In its text it is. ",
    button("Read the text", () => { $("#view").value = text.value; $("#view").onchange(); }));
}
const chapterAddress = (chapter) => `epub/${opened.id}/` + chapter.path.split("/").map(encodeURIComponent).join("/");
function turnTo(i, letter = 0, turned = false) {
  if (i < 0 || i >= opened.chapters.length) return;
  frame(chapterAddress(opened.chapters[i]), true, { part: i, letter, turned });
}
function frame(address, closed, goal) {
  const view = make("iframe", { title: "The book", ...(closed ? { sandbox: "allow-same-origin" } : {}) });
  view.addEventListener("load", () => {
    $("#problem").textContent = "";
    if (!closed) return;
    dress(view);
    if (!opened.chapters.length) return goal && Reading.shown(view, 0, goal.letter, goal.turned);
    if (!place && shownPart(view) >= 0) Reading.shown(view, opened.at, goal?.letter, goal ? goal.turned : true);
    goal = null;
  });
  view.src = address;
  $("#frame").replaceChildren(view);
}
function shownPart(view) {
  const path = decodeURIComponent(view.contentWindow.location.pathname).split("/").slice(3).join("/");
  return opened.chapters.findIndex((chapter) => chapter.path === path);
}
function dress(view) {
  const page = view.contentDocument;
  if (!page?.documentElement) return;
  const style = page.createElementNS("http://www.w3.org/1999/xhtml", "style");
  style.id = "library-size";
  (page.head || page.documentElement).append(style);
  resize();
  page.getElementById("here")?.scrollIntoView({ block: "center" });
  const at = shownPart(view);
  if (at >= 0) opened.at = at;
  $("#previous").disabled = opened.at === 0;
  $("#next").disabled = opened.at === opened.chapters.length - 1;
  const all = [...document.querySelectorAll("#chapters a")];
  const current = all.findLast((link) => at >= 0 && link.dataset.part <= at);
  for (const link of all) link === current ? link.setAttribute("aria-current", "true") : link.removeAttribute("aria-current");
}
function resize() {
  const style = $("#frame iframe")?.contentDocument?.getElementById("library-size");
  if (style) style.textContent = `html { background: #fff; color: #1d1d1d; font-size: ${textSize}px; }
    body { max-width: 42em; margin: 0 auto !important; padding: 24px !important; line-height: 1.55; font-size: 1em; }
    img, svg { max-width: 100%; height: auto; } pre { white-space: pre-wrap; font-family: Georgia, serif; font-size: 1em; }`;
}
const GROUPS = { new: "New", unsure: "Maybe in the library already", problem: "Not usable", "in the library": "Already in the library" };
const canAdd = (one) => (one.state === "new" || one.state === "unsure") && one.folder;
const ticked = () => [...$("#arrivals").querySelectorAll("li input:checked")].map((tick) => tick.value);
function countArrivals() {
  const n = ticked().length;
  $("#add-new").textContent = `Copy ${many(n, "book")} into the library`;
  $("#add-new").disabled = !n;
}
function arrival(one) {
  const file = one.file.split("\\").pop();
  const line = (text, look) => (text ? make("small", look ? { class: "look" } : {}, text) : null);
  const tick = make("input", { type: "checkbox", value: one.file, "aria-label": `Add ${one.name || file}` });
  tick.checked = one.state === "new";
  return make("li", {}, make("strong", {}, canAdd(one) ? tick : null, one.name || file), line(one.name && one.name !== file ? `Now: ${file}` : ""),
    line(one.folder && `Goes to: ${one.folder}`), line(one.reason && one.reason[0].toUpperCase() + one.reason.slice(1)),
    line(one.library_file && `In the library: ${one.library_file}`), line(one.notes.length && `To look at: ${one.notes.join("; ")}`, true));
}
$("#arrivals").addEventListener("change", (event) => {
  const some = event.target.dataset.all && event.target.closest("details").querySelectorAll("li input");
  for (const tick of some || []) tick.checked = event.target.checked;
  countArrivals();
});
async function addNew() {
  const files = ticked();
  if (!confirm(`Copy ${many(files.length, "book")} into your library? The files in your folder stay where they are.`)) return;
  const answer = await send("add", { files });
  if (answer.problem) return void ($("#step").textContent = answer.problem);
  await arrivals();
}
let watching = false;
async function arrivals() {
  if (watching) return;
  watching = true;
  try {
    let now = await (await fetch("checking.json")).json(), added = false;
    while (now.running) {
      added ||= now.command === "add";
      $("#check-start").disabled = true;
      for (const field of $("#arrivals").querySelectorAll("input, button")) field.disabled = true;
      $("#step").textContent = now.command === "add" ? `${now.step}…` : `${now.step}… (${now.folder})`;
      await new Promise((ready) => setTimeout(ready, 1000));
      now = await (await fetch("checking.json")).json();
    }
    $("#check-start").disabled = false;
    if (added) return void location.reload();
    $("#step").textContent = now.problem || (now.command === "add" ? now.step : "");
    const answer = await (await fetch("import.json")).json();
    if (now.problem && now.command !== "add") return void $("#arrivals").replaceChildren();
    if (!$("#new-folder").value) $("#new-folder").value = answer.folder;
    if (!answer.folder) return;
    if (!answer.files.length) $("#step").textContent = `No files in ${answer.folder}.`;
    const add = answer.files.some(canAdd) ? button("", addNew, { id: "add-new" }) : null;
    $("#arrivals").replaceChildren(make("p", { class: "hint" }, `Last checked: ${answer.folder}`), add ?? "", ...Object.entries(GROUPS).map(([state, name]) => {
      const some = answer.files.filter((one) => one.state === state);
      if (!some.length) return "";
      const group = make("details", {}, make("summary", {}, `${name} (${some.length})`), make("ul", {}, ...some.map(arrival)));
      if (some.filter(canAdd).length > 1) {
        const all = make("input", { type: "checkbox", "data-all": "yes" });
        all.checked = state === "new";
        group.children[1].before(make("label", { class: "all" }, all, "All of these"));
      }
      group.open = state !== "in the library";
      return group;
    }));
    if (add) countArrivals();
  } catch { $("#step").textContent = "This could not be fetched. Check the connection and try again. What is new in the app comes here when the laptop has sent it."; }
  finally { watching = false; }
}
$("#choose-new").addEventListener("click", async () => {
  $("#choose-new").disabled = true;
  const answer = await send("folder", { for: "import" });
  $("#choose-new").disabled = false;
  if (answer.folder) $("#new-folder").value = answer.folder;
  $("#step").textContent = answer.problem || "";
});
$("#check").addEventListener("submit", async (event) => {
  event.preventDefault();
  const answer = await send("check", { folder: $("#new-folder").value });
  if (answer.problem) return void ($("#step").textContent = answer.problem);
  $("#arrivals").replaceChildren();
  arrivals();
});
const wishForm = $("#wish-filters");
const WISH_SOURCES = { manual: "Manual", todo: "Microsoft To Do", audible: "Audible" };
const WISH_TYPES = { book: "Books", article: "Articles", comic: "Comics", "text document": "Documents" };
const WISH_SHOW = {
  "": ["Everything", () => true],
  check: ["To check", (wish) => ["unsure", "not found", "waiting"].includes(wish.state)],
  here: ["In my library", (wish) => wish.here?.some((one) => one.sure && one.language === wish.book.language)],
  other: ["In my library in another language", (wish) => wish.here?.some((one) => one.sure && one.language !== wish.book.language)],
  missing: ["Not in my library", (wish) => wish.state === "found" && !wish.here.some((one) => one.sure)],
  read: ["Read already", (wish) => wish.read?.length > 0],
  unread: ["Not read in any language", (wish) => wish.state === "found" && !wish.read.length],
};
const wishType = (wish) => wish.book.type ?? "book";
let assistant = {};
let wished = [], wishShown = STEP, wishing = false, wishFound = [];
const wishBooks = new Map();
function asBook(wish) {
  const id = `w${wish.id}`, book = wishBooks.get(id) ?? { id, files: [], audio: [], wish: true, type: "book" };
  wishBooks.set(id, book);
  byFile.set(id, book);
  return Object.assign(book, wish.book, { id, title: wish.book.title ?? wish.line, pages: wish.pages, pages_about: wish.pages_about });
}
function takeWishes(list) {
  wished = list;
  for (const wish of wished) { for (const name of wish.lists ?? []) WISH_SOURCES[name] ??= `${name[0].toUpperCase()}${name.slice(1)} assistant`; wish.lists ??= [wish.asin ? "audible" : "manual"]; asBook(wish); }
  const there = new Set(wished.map((wish) => `w${wish.id}`));
  select([...selected].filter((book) => book.wish && !there.has(book.id)), false);
}
async function change(wish, what) {
  for (const id of what.remove ? wish.ids ?? [wish.id] : [wish.id]) {
    const answer = await send("change", { id, ...what });
    if (answer.problem) return void ($("#wish-step").textContent = answer.problem);
  }
  await wishes();
}
function button(text, action, attributes = {}) {
  const element = make("button", { type: "button", ...attributes }, text);
  element.addEventListener("click", async () => { element.disabled = true; await action(); element.disabled = false; });
  return element;
}
const bookFacts = (book) => [book.authors?.replaceAll("; ", ", "), book.year, book.language ? languageName(book.language) : "language not known"];
const LINKS = { "libris.kb.se": "Libris", "openlibrary.org": "Open Library", "pubmed.ncbi.nlm.nih.gov": "PubMed", "pmc.ncbi.nlm.nih.gov": "Open the article", "www.audible.com": "Audible" };
const linkName = (link) => LINKS[new URL(link).hostname] ?? "Open";
function wishRow(wish) {
  const book = wish.book, facts = [], lines = [], tools = [];
  if (wish.state === "found") facts.push(...bookFacts(book), book.kind, book.journal, pages(wish), length(book.minutes), book.price ? `price ${book.price}` : null, readersOf(book));
  for (const one of wish.here ?? []) {
    const other = one.language !== book.language;
    const what = `${one.sure ? "In your library" : "Perhaps in your library"}${other ? ` in ${languageName(one.language)}` : ""}: `;
    const entry = byId.get(one.id), file = entry?.files.find(canOpen);
    const name = `${one.title} (${one.kinds.map((kind) => (kind === "audible" ? "Audible" : kind.toUpperCase())).join(", ")})`;
    const link = file ? make("a", { href: openLink(entry, file) }, name) : make("a", { href: "#search?" + new URLSearchParams({ q: one.title }) }, name);
    lines.push(make("small", { class: other || !one.sure ? "" : "good" }, what, link));
  }
  const readHere = wish.read?.includes(book.language), others = (wish.read ?? []).filter((code) => code !== book.language);
  if (others.length) lines.push(make("small", {}, `Read in ${others.map(languageName).join(", ")}`));
  for (const title of wish.perhaps_read ?? []) lines.push(make("small", {}, `Perhaps read: "${title}" in your sheet`));
  if (book.why) lines.push(make("small", { class: "why", lang: "sv" }, book.why));
  if (book.topics?.length) lines.push(make("small", { title: book.topics.join(", ") }, `${book.first ? "Read first · " : ""}Recommended for: ${book.topics.slice(0, 4).join(", ")}${book.topics.length > 4 ? ` and ${book.topics.length - 4} more` : ""}`));
  else if (book.first) lines.push(make("small", {}, "Read first"));
  if (wish.state === "waiting") lines.push(make("small", {}, "Waiting to be looked up"));
  if (wish.state === "not found") lines.push(make("small", { class: "look" }, "Not found. Remove it and write it another way, for example with the author or the ISBN."));
  if (!wish.asin && !wish.item && !book.comic && !book.article && !book.wanted && wish.state !== "waiting") {
    const language = make("select", { "aria-label": "Language" }, make("option", { value: "" }, "Any language"),
      ...["en", "sv", "de", "fr", "es", "it", "pt", "nl", "da", "no", "ja", "zh", "pl", "ca", "ko"].map((code) => make("option", { value: code }, languageName(code))));
    if (wish.language && ![...language.options].some((option) => option.value === wish.language)) language.append(make("option", { value: wish.language }, languageName(wish.language)));
    language.value = wish.language;
    language.addEventListener("change", () => change(wish, { language: language.value }));
    tools.push(language);
  }
  tools.push(button("Remove", () => change(wish, { remove: true }), wish.lists.length > 1 ? { title: `Takes it off ${wish.lists.map((name) => WISH_SOURCES[name]).join(" and ")}` } : {}));
  const link = book.link ? make("a", { href: book.link, target: "_blank", rel: "noopener noreferrer" }, wish.asin ? "Audible" : book.comic ? "MangaBaka" : book.article ? "Open the article" : linkName(book.link)) : null;
  const title = wish.state === "found" ? (book.subtitle ? `${book.title}: ${book.subtitle}` : book.title) : wish.line;
  const typed = wish.state === "found" && !wish.asin && !wish.item && !book.comic && !book.article && !book.wanted ? make("small", {}, `You wrote: ${wish.line}`) : null;
  const tick = make("input", { type: "checkbox", "aria-label": `Select ${title}` });
  tick.checked = selected.has(asBook(wish));
  tick.addEventListener("change", () => { select([asBook(wish)], tick.checked); wishAll(); });
  const item = make("li", {}, tick, make("div", {}, make("span", { class: "title" }, title, ...wish.lists.map((name) => chip(WISH_SOURCES[name]))),
    make("span", { class: "read" }, readHere ? "✓ Read" : ""), make("small", {}, facts.filter(Boolean).join(" · ")), ...lines, typed), make("div", { class: "tools" }, link, ...tools));
  if (wish.options.length && (wish.state === "unsure" || wish.options.length > 1 || wish.state === "not found")) {
    const choices = make("ul", {}, ...wish.options.map((option, i) => make("li", {}, button("This one", () => change(wish, { option: i })),
      make("span", {}, option.subtitle ? `${option.title}: ${option.subtitle}` : option.title, make("small", {}, bookFacts(option).filter(Boolean).join(" · "))))));
    if (wish.state === "unsure") choices.append(make("li", {}, button("None of these", () => change(wish, { option: -1 }))));
    const box = make("details", { class: "choices" }, make("summary", {}, wish.state === "unsure" ? "Which book do you mean?" : "Another book?"), choices);
    box.open = wish.state === "unsure";
    item.append(box);
  }
  return item;
}
function wishAll() {
  const all = wishFound.length > 0 && wishFound.every((wish) => selected.has(asBook(wish)));
  $("#wish-all").hidden = !wishFound.length;
  $("#wish-all").textContent = `${all ? "Unselect" : "Select"} all ${wishFound.length.toLocaleString("en")}`;
}
$("#wish-all").addEventListener("click", () => {
  select(wishFound.map(asBook), !wishFound.every((wish) => selected.has(asBook(wish))));
  showWishes();
});
function showWishes() {
  const wanted = Object.fromEntries(new FormData(wishForm)), words = plain(wanted.q).split(/\s+/).filter(Boolean);
  const fits = (wish, except) => (except === "source" || !wanted.source || wish.lists.includes(wanted.source))
    && (except === "type" || !wanted.type || wishType(wish) === wanted.type)
    && (except === "language" || !wanted.language || (wish.book.language || NONE) === wanted.language)
    && (except === "show" || WISH_SHOW[wanted.show || ""][1](wish))
    && words.every((word) => plain([wish.line, wish.book.title, wish.book.subtitle, wish.book.authors, wish.book.series, wish.book.journal, wish.book.topics?.join(" ")].filter(Boolean).join(" ")).includes(word));
  const fill = (name, options) => {
    wishForm.elements[name].replaceChildren(...options.map(([value, text]) => make("option", { value }, text)));
    wishForm.elements[name].value = wanted[name] || "";
  };
  const count = (except, test) => wished.filter((wish) => fits(wish, except) && test(wish)).length;
  const used = (names, has) => Object.entries(names).filter(([value]) => value === wanted.source || value === wanted.type || wished.some((wish) => has(wish, value)));
  const on = (wish, value) => wish.lists.includes(value), is = (wish, value) => wishType(wish) === value;
  fill("source", [["", `All together (${count("source", () => true)})`], ...used(WISH_SOURCES, on).map(([value, name]) => [value, `${name} (${count("source", (wish) => on(wish, value))})`])]);
  fill("type", [["", "Any"], ...used(WISH_TYPES, is).map(([value, name]) => [value, `${name} (${count("type", (wish) => is(wish, value))})`])]);
  const spoken = new Map(wished.map((wish) => [wish.book.language || NONE, 0]));
  for (const code of spoken.keys()) spoken.set(code, count("language", (wish) => (wish.book.language || NONE) === code));
  fill("language", [["", "Any"], ...[...spoken].sort((a, b) => b[1] - a[1]).map(([code, n]) => [code, `${languageName(code)} (${n})`])]);
  fill("show", Object.entries(WISH_SHOW).map(([value, [name, test]]) => [value, `${name} (${count("show", test)})`]));
  const urgent = { unsure: 0, "not found": 1, waiting: 2, found: 3 };
  const some = wished.filter((wish) => fits(wish)).sort((a, b) => urgent[a.state] - urgent[b.state] || (wanted.sort === "readers" ? weighed(b.book) - weighed(a.book) : 0));
  wishFound = some.filter((wish) => wish.state === "found");
  wishAll();
  $("#wish-count").textContent = wished.length ? `${many(some.length, "title")} shown of ${wished.length.toLocaleString("en")} on the list` : "The list is empty.";
  $("#wish-list").replaceChildren(...some.slice(0, wishShown).map(wishRow));
  $("#wish-more").hidden = some.length <= wishShown;
  const about = $("#wish-assistant");
  about.hidden = ["", "manual", "todo", "audible"].includes(wanted.source ?? "") && !assistant.problem && !assistant.running;
  const again = make("button", { type: "button", id: "assistant-again" }, "Fetch it now");
  again.addEventListener("click", async () => { again.disabled = true; const answer = await send("assistant-list", {}); if (answer.problem) about.textContent = answer.problem; else await wishes(); });
  about.replaceChildren(...[assistant.running ? "Fetching the list of your assistant…" : assistant.problem || (assistant.fetched ? `From your assistant, fetched on ${listedDay(assistant.fetched.slice(0, 10))}, and again each day.` : ""),
    assistant.left_out ? ` ${many(assistant.left_out, "public document")}, such as national guidelines, ${assistant.left_out === 1 ? "is" : "are"} left out.` : "", " ", assistant.on && !assistant.running ? again : ""]);
}
async function wishes() {
  if (wishing) return;
  wishing = true;
  try {
    if (!wished.length) $("#wish-count").textContent = "Comparing the list with your library…";
    for (;;) {
      const answer = await fetch("wishes.json");
      if (!answer.ok) throw new Error(answer.status);
      const now = await answer.json();
      takeWishes(now.books);
      assistant = now.assistant ?? {};
      showWishes();
      const waiting = wished.filter((wish) => wish.state === "waiting").length;
      $("#wish-step").textContent = now.problem || (waiting ? `Looking up ${many(waiting, "book")}…` : "");
      if (!now.running && !assistant.running) break;
      await new Promise((ready) => setTimeout(ready, 2000));
    }
  } catch { $("#wish-step").textContent = "This could not be fetched. Check the connection and try again. What is new in the app comes here when the laptop has sent it."; }
  finally { wishing = false; }
}
$("#add-wishes").addEventListener("submit", async (event) => {
  event.preventDefault();
  const answer = await send("wish", { text: $("#lines").value, list: event.target.elements.list.value });
  if (answer.problem) return void ($("#wish-step").textContent = answer.problem);
  $("#lines").value = "";
  await wishes();
  if (answer.there) $("#wish-step").textContent = `${many(answer.there, "line")} left out: already on the list.`;
});
wishForm.addEventListener("submit", (event) => event.preventDefault());
wishForm.addEventListener("input", () => { wishShown = STEP; showWishes(); });
$("#wish-more").addEventListener("click", () => { wishShown += STEP; showWishes(); });
const DIFFERENCES = {
  "audible only": ["Finished on Audible, not in your sheet", "Your sheet has no line for these in this language that is marked as read."],
  "log only": ["Read in your sheet, not finished on Audible", "Only books you own on Audible."],
  unsure: ["Not sure: finished on Audible, and your sheet may have it under another title", "Say which line is the same book, or that none is."],
};
async function answerTo(keys, answer) {
  const said = await send("answer", { keys, answer });
  if (said.problem) alert(said.problem);
  return !said.problem;
}
function sameOrNot(text, keys) {
  const line = make("li", {}, make("small", { class: "look" }, text));
  const say = async (answer) => { if (await answerTo(keys, answer)) line.replaceChildren(make("small", {}, "Noted. It is used when you reload the page.")); };
  line.append(button("Same book", () => say(true)), " ", button("Another book", () => say(false)));
  return line;
}
function difference(one) {
  const book = byId.get(one.book), audio = book?.audio.find((each) => each.asin === one.asin);
  if (!audio) return "";
  const line = (...parts) => make("small", {}, ...parts);
  const item = make("li", {});
  const settle = async (keys, answer, text) => {
    if (!(await answerTo(keys, answer))) return;
    const before = [...item.childNodes];
    item.replaceChildren(line(`${audio.title}: ${text} `, button("Undo", async () => { if (await answerTo(keys, null)) item.replaceChildren(...before); })));
  };
  const lines = one.lines.map((each) => line(`In your sheet: ${[each.title, each.series, each.form, each.date].filter(Boolean).join(" · ")}`));
  const maybe = one.maybe.map((each) => make("li", {}, button("This one", () => settle([`${one.asin} ${each.key}`], true, "the same book as in your sheet.")),
    make("span", {}, [each.title, each.series, each.date].filter(Boolean).join(" · "), line(each.reason[0].toUpperCase() + each.reason.slice(1)))));
  if (maybe.length) maybe.push(make("li", {}, button("None of these", () => settle(one.maybe.map((each) => `${one.asin} ${each.key}`), false, "not in your sheet."))));
  const others = one.others.map(languageName).join(", ");
  item.append(make("div", {}, make("span", { class: "title" }, audio.subtitle ? `${audio.title}: ${audio.subtitle}` : audio.title, ...sources(book).map(chip)),
    line([audio.authors?.replaceAll("; ", ", "), languageName(audio.language), length(audio.minutes), audio.left ? `${length(audio.left)} left` : audio.finished ? "finished on Audible" : "not started on Audible"].filter(Boolean).join(" · ")),
    ...lines, others ? line(`Your sheet has it as read in ${others}`) : "", one.started ? line("Your sheet has it as not finished") : ""),
    make("div", { class: "tools" }, make("a", { href: audio.link, target: "_blank", rel: "noopener noreferrer" }, "Audible"),
      maybe.length ? "" : button("Fine as it is", () => settle([`${one.asin} ok`], true, "left as it is."))));
  if (maybe.length) item.append(make("ul", { class: "choices" }, ...maybe));
  return item;
}
const tellDifferences = (now) => {
  differing = now.log && now.differences.length ? ` (${now.differences.length})` : "";
  for (const place of document.querySelectorAll(".differ")) place.textContent = differing;
};
window.countDifferences = async () => { try { tellDifferences(await (await fetch("audible.json")).json()); } catch { /* the list is there without the number */ } };
async function differences() {
  try {
    const answer = await fetch("audible.json");
    if (!answer.ok) throw new Error(answer.status);
    const now = await answer.json();
    tellDifferences(now);
    $("#audible-count").textContent = !now.books ? "There is no export of your Audible library yet."
      : !now.log ? `${many(now.books, "audiobook")}. There is no reading sheet to compare them with.`
      : `${many(now.books, "audiobook")}, ${now.finished.toLocaleString("en")} finished on Audible. Your sheet decides what counts as read; below is where the two disagree. Nothing is changed in either of them.`;
    $("#differences").replaceChildren(...Object.entries(DIFFERENCES).map(([kind, [name, hint]]) => {
      const some = now.differences.filter((one) => one.kind === kind);
      if (!some.length) return "";
      const group = make("details", {}, make("summary", {}, `${name} (${some.length})`), make("p", { class: "hint" }, hint), make("ul", { class: "list" }, ...some.map(difference)));
      group.open = true;
      return group;
    }));
  } catch { $("#audible-count").textContent = "This could not be fetched. Check the connection and try again. What is new in the app comes here when the laptop has sent it."; }
}
let coverProblem = "", drawing = false;
async function takeCovers() {
  const now = await (await fetch("covers.json")).json();
  covers = new Set(now.ready);
  document.body.classList.toggle("covers", covers.size > 0);
  const left = `${many(now.left, "file")} without a cover yet.`;
  $("#cover-step").textContent = now.running ? `Making covers: ${now.step}` : [coverProblem || now.problem, now.left ? left : ""].filter(Boolean).join(" ");
  $("#cover-start").hidden = now.running || !now.left;
  $("#cover-stop").hidden = !now.running;
  const page = location.hash.slice(1).split("?")[0] || "search";
  $("#covers").hidden = !["search", "books", ...GROUP_VIEWS, "comics"].includes(page) || !$("#cover-step").textContent;
  return now.running;
}
async function followCovers() {
  if (drawing) return;
  drawing = true;
  try {
    while (await takeCovers()) await new Promise((ready) => setTimeout(ready, 3000));
    if (!$("#search").hidden && view === "search") $("#results").replaceChildren(...found.slice(0, shown).map(row));
    document.dispatchEvent(new Event("covers"));
  } catch { $("#cover-step").textContent = "This could not be fetched. Check the connection and try again. What is new in the app comes here when the laptop has sent it."; }
  finally { drawing = false; }
}
$("#cover-start").addEventListener("click", async () => {
  coverProblem = (await send("covers", {})).problem ?? "";
  followCovers();
});
$("#cover-stop").addEventListener("click", () => send("covers", { stop: true }));
$("#previous").addEventListener("click", () => turnTo(opened.at - 1, 0, true));
$("#next").addEventListener("click", () => turnTo(opened.at + 1, 0, true));
$("#smaller").addEventListener("click", () => { textSize = Math.max(12, textSize - 2); resize(); });
$("#larger").addEventListener("click", () => { textSize = Math.min(34, textSize + 2); resize(); });
form.addEventListener("submit", (event) => event.preventDefault());
form.addEventListener("input", async (event) => {
  if (event.target.name === "spoken" && event.target.value && !window.Spoken.ready()) {
    $("#count").textContent = "Comparing your books with the lists of audiobooks…";
    if (!await window.Spoken.load()) event.target.value = "";
  }
  if (["language", "fiction", "genre"].includes(event.target.name)) dropEmpty(event.target.name);
  shown = STEP;
  search();
  window.showGoOn?.();
});
form.addEventListener("reset", (event) => { event.preventDefault(); location.hash = part ? (view === "search" ? PARTS[part].titles : `#${view}?in=${part}`) : "#" + view; route(); });
$("#more").addEventListener("click", () => { shown += STEP; search(); });
$("#counted").addEventListener("change", breakdown);
$("#open-all").addEventListener("click", () => { for (const item of $("#tree").querySelectorAll(":scope > details > details")) item.open = true; });
addEventListener("hashchange", route);
const scripts = new Promise((done) => document.addEventListener("DOMContentLoaded", done, { once: true }));
(async () => {
  try {
    const answer = await fetch("books.json");
    if (!answer.ok) throw new Error(answer.status);
    books = await answer.json();
  } catch {
    $("#status").textContent = "The catalogue could not be read. Is the library program still running?";
    return;
  }
  for (const book of books)
    book.text = plain([book.title, book.authors, book.subjects, book.genre, book.subgenre, book.topic, book.isbn, book.any_isbn, book.publisher, book.franchise, book.editors, ...book.files.map((file) => file.name),
      ...book.audio.flatMap((one) => [one.title, one.subtitle, one.series, one.narrators, one.translators])].filter(Boolean).join(" "));
  for (const book of books) {
    byId.set(book.id, book);
    byFile.set(book.id, book);
    for (const file of book.files) byFile.set(file.id, book);
  }
  const before = JSON.parse(localStorage.getItem("selected") || "[]");
  if (before.some((id) => /^w\d+$/.test(id))) {
    try { for (const wish of (await (await fetch("wishes.json")).json()).books) asBook(wish); } catch { /* the rest of the selection is still there */ }
  }
  for (const id of before) if (byFile.has(id)) selected.add(byFile.get(id));
  for (const name of ["folder", "format", "sorted"]) if (localStorage.getItem(name)) $("#copy").elements[name].value = localStorage.getItem(name);
  showChosen();
  const types = new Map();
  for (const book of books) types.set(book.type, (types.get(book.type) || 0) + 1);
  $("#counted").append(...[...types].sort((a, b) => b[1] - a[1]).map(([type, n]) => make("option", { value: type }, `${label("type", type)} (${n})`)),
    make("option", { value: "" }, `Everything (${books.length})`));
  let making = false;
  try { making = await takeCovers(); } catch { /* the page works without covers */ }
  await scripts;
  $("#status").hidden = true;
  route();
  document.dispatchEvent(new Event("library"));
  if (making) followCovers();
})();
