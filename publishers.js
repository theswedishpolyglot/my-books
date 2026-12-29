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
  };
  const facts = (some) => [many(some.length, wordOf()), read(some) ? `${short(read(some))} read` : null].filter(Boolean).join(", ");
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
      const spelled = [...new Set(some.map((book) => book.publisher))].filter((other) => other !== name).sort(compare);
      return [make("div", { class: "found" }, make("h2", {}, name), here.length ? groups.selectAll(here) : null), make("p", { class: "facts" }, facts(here)),
        spelled.length ? make("p", { class: "hint" }, `Also written: ${spelled.join("; ")}`) : null, ...groups.byLanguage(here), ...groups.rest(rest)];
    },
  };
}
