"use strict";
{
  const groups = window.Groups;
  const link = (name) => groups.link({ publisher: name });
  const read = (some) => some.filter((book) => book.read === "yes").length;
  const ORDERS = {
    title: (a, b) => compare(a.name, b.name),
    most: (a, b) => b.some.length - a.some.length || ORDERS.title(a, b),
    read: (a, b) => b.read - a.read || ORDERS.most(a, b),
  };
  const SHOW = {
    "": ["Everybody", () => true],
    several: ["With several books", (one) => one.some.length > 1],
    read: ["Read something of", (one) => one.read > 0],
    unread: ["Nothing read yet", (one) => !one.read],
    unsure: ["Unsure for some books", (one) => one.some.some((book) => book.publisher_from === "unsure")],
  };
  const facts = (some) => [many(some.length, wordOf()), read(some) ? `${short(read(some))} read` : null].filter(Boolean).join(", ");
  groups.publisherOf = (book) => {
    const place = make("span", {}), said = make("span", { class: "hint", role: "status" });
    async function say(name) {
      const answer = await send("publisher", { id: book.id, name });
      if (answer.problem) return void (said.textContent = ` ${answer.problem}`);
      Object.assign(book, answer);
      tell();
    }
    function tell() {
      const from = { you: " chosen by you ", unsure: " unsure, from another edition " }[book.publisher_from] ?? " ";
      said.textContent = "";
      const name = !book.publisher ? "Not known" : book.house ? make("a", { href: link(book.house) }, book.publisher) : book.publisher;
      place.replaceChildren(name, make("span", { class: "hint" }, from), ...(book.publisher_from === "unsure" ? [button("That is right", () => say(book.publisher)), " "] : []),
        ...(book.files.length ? [button("Change", write)] : []), said);
    }
    function write() {
      const field = make("input", { type: "text", maxlength: "200", placeholder: "Name of the publisher", "aria-label": `Publisher of ${book.title}` });
      const box = make("form", { class: "belongs" }, field, make("button", {}, "Keep"), book.publisher ? button("None", () => say("-")) : null,
        book.publisher_from === "you" ? button("Take my choice back", () => say(null)) : null, button("Cancel", tell), said);
      field.value = book.publisher ?? "";
      box.addEventListener("submit", (event) => { event.preventDefault(); if (field.value.trim()) say(field.value.trim()); });
      place.replaceChildren(box);
      field.focus();
    }
    tell();
    return place;
  };
  groups.publishers = {
    sorts: { most: "Most books", read: "Most read", title: "Name" },
    async load() {},
    show(wanted) {
      const houses = new Map(), free = { ...wanted, words: [] };
      let without = 0;
      for (const book of books) {
        if (!["book", "audiobook"].includes(book.type) || !matches(book, free)) continue;
        const named = book.house && wanted.words.every((word) => plain(`${book.house} ${book.publisher}`).includes(word));
        if (!named && !matches(book, wanted)) continue;
        if (book.house) houses.set(book.house, [...(houses.get(book.house) ?? []), book]);
        else without += 1;
      }
      const fitting = [...houses].map(([name, some]) => ({ name, some, read: read(some) }));
      form.elements.show.replaceChildren(...Object.entries(SHOW).map(([value, [name, test]]) => make("option", { value }, `${name} (${fitting.filter(test).length})`)));
      form.elements.show.value = SHOW[wanted.show] ? wanted.show : "";
      const chosen = fitting.filter((SHOW[wanted.show] ?? SHOW[""])[1]).sort(ORDERS[wanted.sort] ?? ORDERS.most);
      found = chosen.flatMap((one) => one.some);
      $("#count").textContent = chosen.length ? `${many(chosen.length, "publisher")} with ${many(found.length, wordOf())}` : "No publishers found. Try fewer words or filters.";
      $("#groups-hint").textContent = `Different spellings of a publisher are counted together.${without ? ` The publisher of ${many(without, "more " + wordOf())} is not known.` : ""}`;
      $("#groups").replaceChildren(...chosen.slice(0, shown).map(({ name, some }) => {
        const first = some.find(coverOf) ?? some[0];
        return make("li", {}, make("a", { href: link(name) }, picture(coverOf(first)?.id, name), make("span", { class: "title" }, name), make("span", { class: "facts" }, facts(some))));
      }));
      return chosen.length;
    },
    find: (name) => { const some = books.filter((book) => book.house === name && ["book", "audiobook"].includes(book.type)); return some.length ? { name, some } : null; },
    page({ name, some }) {
      const here = some.filter((book) => !part || PARTS[part].holds(book)), rest = some.filter((book) => !here.includes(book));
      const unsure = here.filter((book) => book.publisher_from === "unsure").length;
      const spelled = [...new Set(some.map((book) => book.publisher))].filter((other) => other !== name).sort(compare);
      return [make("div", { class: "found" }, make("h2", {}, name), here.length ? groups.selectAll(here) : null), make("p", { class: "facts" }, facts(here)),
        spelled.length ? make("p", { class: "hint" }, `Also written: ${spelled.join("; ")}`) : null,
        unsure ? make("p", { class: "hint" }, `Unsure for ${many(unsure, "book")}: only another edition from the same year names this publisher. Each can be corrected under the book.`) : null, ...groups.byLanguage(here), ...groups.rest(rest)];
    },
  };
}
