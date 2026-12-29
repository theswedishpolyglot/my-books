"use strict";
window.ComicTitles = {};
{
  const titles = window.ComicTitles, KINDS = { "": "Volumes and single titles", volumes: "Volumes of a series", single: "Single titles", chapters: "Single chapters", all: "Everything" };
  const HOLDS = { "": (one) => one.kind !== "chapters", all: () => true, volumes: (one) => one.kind === "volumes", single: (one) => one.kind === "single", chapters: (one) => one.kind === "chapters" };
  const READ = { "": "Any", yes: "Read", no: "Not read" };
  titles.sorts = { title: "Title", author: "Author", read_on: "Last read" };
  let all = null, shownNow = [], booksNow = [];
  const readOn = (one) => one.books.map((book) => book.read_on ?? "").sort().at(-1) ?? "";
  const author = (one) => one.of.author || one.of.writers[0]?.name || "￿";
  const ORDERS = {
    title: (a, b) => compare(a.of.series, b.of.series) || compare(languageName(a.of.language), languageName(b.of.language)) || (a.kind === "chapters") - (b.kind === "chapters") || (a.item.number ?? Infinity) - (b.item.number ?? Infinity) || compare(a.name, b.name) || 0,
    author: (a, b) => compare(author(a), author(b)) || ORDERS.title(a, b),
    read_on: (a, b) => readOn(b).localeCompare(readOn(a)) || ORDERS.title(a, b),
  };
  function collect() {
    const one = (of, item, kind) => {
      const files = item.parts ?? [item], number = item.number == null ? null : numberName(item);
      const name = number == null ? looseName(item) : of.single && kind === "single" ? of.series : `${of.series} ${kind === "chapters" ? "chapter " : ""}${number}`;
      const about = item.number != null && item.title ? item.title : "";
      return { of, item, kind, name, about, number, files, read: Boolean(item.read), books: [...new Set(files.map((file) => byId.get(file.book)).filter(Boolean))], text: `${of.names} ${plain(`${name} ${about}`)}` };
    };
    all = series.flatMap((of) => [...volumesOf(of).map((item) => one(of, item, of.single ? "single" : "volumes")), ...of.chapters.map((item) => one(of, item, of.single ? "single" : "chapters")), ...of.other.map((item) => one(of, item, "single"))]).filter((each) => each.books.length);
  }
  const says = (one, word) => (/^\d+$/.test(word) ? one.text.split(/[^\p{L}\p{N}]+/u).includes(word) || one.item.number <= Number(word) && Number(word) <= (one.item.last ?? one.item.number) : one.text.includes(word));
  function body(one) {
    const { of, item } = one, links = [item.parts ? make("a", { href: `#pages?file=${item.parts[0].file}&whole=1` }, "Read") : null, make("a", { href: seriesLink(of) }, of.single ? "Its page" : "All of the series")];
    const place = one.files.map((file) => begun(file.file)).find(Boolean);
    const top = make("p", { class: "comic-links" }, ...links, place ? make("span", { class: "facts" }, place) : null);
    if (!item.parts) return [top, ...one.books.map((book) => details(book))];
    return [make("div", { class: "more" }, top, make("p", {}, "Made of the chapters ", ...item.parts.flatMap((part, i) => [i ? ", " : "", make("a", { href: partLink(part) }, numberName(part))]), item.missing.length ? `. Without ${spansName(item.missing)}.` : "."))];
  }
  function row(one) {
    const { of, item } = one, people = [...new Map([...of.writers, ...of.artists].map((who) => [who.id, who.name])).values()].join(", ") || of.author;
    const facts = [people, languageName(of.language), COMIC_ORIGINS[of.origin], one.kind === "single" ? "single title" : null, one.kind === "single" && !of.single ? `beside ${of.series}` : null, item.parts ? `chapters ${haveName(item.parts)}` : null];
    const line = make("details", {}, make("summary", {}, make("span", { class: "title" }, one.name, one.about ? `: ${one.about}` : ""), make("span", { class: "read" }, one.read ? "✓ Read" : ""), make("span", { class: "facts" }, facts.filter(Boolean).join(" · "))));
    line.addEventListener("toggle", () => { if (line.open && line.children.length === 1) line.append(...body(one)); });
    const tick = make("input", { type: "checkbox", "aria-label": `Select ${one.name}` });
    tick.checked = one.books.every((book) => selected.has(book));
    tick.addEventListener("change", () => { select(one.books, tick.checked); choose(); });
    const cover = one.files.find((file) => covers.has(file.file));
    return make("li", {}, tick, covers.size ? picture(cover?.file) : null, line);
  }
  function choose() {
    const button = $("#comic-titles-select"), every = booksNow.length > 0 && booksNow.every((book) => selected.has(book));
    button.hidden = !booksNow.length;
    button.textContent = `${every ? "Unselect" : "Select"} all ${short(shownNow.length)}`;
  }
  $("#comic-titles-select").addEventListener("click", () => {
    select(booksNow, !booksNow.every((book) => selected.has(book)));
    for (const [i, line] of [...$("#comic-titles").children].entries()) line.firstChild.checked = shownNow[i].books.every((book) => selected.has(book));
    choose();
  });
  titles.show = (wanted, words) => {
    if (!all) collect();
    const fits = (one, except) => (except === "language" || !wanted.language || (one.of.language || NONE) === wanted.language) && (except === "origin" || !wanted.origin || (one.of.origin || NONE) === wanted.origin)
      && (except === "kind" || (HOLDS[wanted.kind] ?? HOLDS[""])(one)) && (except === "read" || !wanted.read || one.read === (wanted.read === "yes")) && words.every((word) => says(one, word));
    const left = (except) => all.filter((one) => fits(one, except));
    const fill = (name, options, value = wanted[name]) => {
      comicForm.elements[name].replaceChildren(...options.map(([key, text]) => make("option", { value: key }, text)));
      comicForm.elements[name].value = options.some(([key]) => key === value) ? value : options[0][0];
    };
    const spoken = new Map(wanted.language ? [[wanted.language, 0]] : []);
    for (const { of } of left("language")) spoken.set(of.language || NONE, (spoken.get(of.language || NONE) ?? 0) + 1);
    fill("language", [["", "Any"], ...[...spoken].sort((a, b) => b[1] - a[1]).map(([code, n]) => [code, `${languageName(code)} (${n})`])]);
    const from = left("origin"), kinds = left("kind"), read = left("read");
    fill("origin", [["", "Any"], ...[...Object.entries(COMIC_ORIGINS), [NONE, "Not known"]].map(([value, name]) => [value, `${name} (${from.filter((one) => (one.of.origin || NONE) === value).length})`])]);
    fill("kind", Object.entries(KINDS).map(([value, name]) => [value, `${name} (${kinds.filter(HOLDS[value]).length})`]));
    fill("read", Object.entries(READ).map(([value, name]) => [value, value ? `${name} (${read.filter((one) => one.read === (value === "yes")).length})` : name]));
    fill("sort", Object.entries(titles.sorts), wanted.sort ?? "title");
    shownNow = left().sort(ORDERS[wanted.sort] ?? ORDERS.title);
    booksNow = [...new Set(shownNow.flatMap((one) => one.books))];
    const done = shownNow.filter((one) => one.read).length, chapters = kinds.filter(HOLDS.chapters).length;
    $("#comic-count").textContent = !series.length ? "There are no comics in the library yet." : shownNow.length ? `${short(shownNow.length)} found, ${short(done)} read` : "Nothing found. Try fewer words or filters.";
    $("#comic-hint").textContent = [chapters && !Object.hasOwn(KINDS, wanted.kind || "-") ? `${many(chapters, "single chapter")} that no volume holds ${chapters === 1 ? "is" : "are"} not in this list, but under "Kind".` : "",
      "A single title is complete in one volume, or a file without a number beside a series, such as a side story or an art book."].filter(Boolean).join(" ");
    $("#comic-titles").replaceChildren(...shownNow.slice(0, comicsShown).map(row));
    $("#comic-more").hidden = shownNow.length <= comicsShown;
    choose();
  };
}
