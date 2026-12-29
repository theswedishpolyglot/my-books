"use strict";
{
  const groups = window.Groups, NOBODY = /^(?:full cast|cast|various.*|diverse|div\.?|n\/a|not specified|uncredited|anonymous|unknown|virtual voice)$/i;
  const same = (name) => plain(name.replace(/^([\u3040-\u9fff].*?)\s*\(.*\)$/, "$1")).replace(/[^\p{L}\p{N}]/gu, "");
  const read = (some) => some.filter((book) => book.read === "yes").length;
  function written(name) {
    const [first, ...others] = new Set(name.split(/\s+[-–—]\s+/));
    return others.length && /[\u3040-\u9fff]/.test(first) ? `${first} (${others.join(", ")})` : name;
  }
  groups.peopleIn = (names) => (names ?? "").split(/\s*[;,]\s+/).map((name) => written(name.trim())).filter((name) => name && !NOBODY.test(name));
  groups.linked = (kind, names) => names.flatMap((name, i) => [i ? ", " : "", make("a", { href: groups.link({ [kind]: same(name) }) }, name)]);
  function add(view, kind, namesOf, hint) {
    function sorted(some) {
      const people = new Map();
      for (const book of some) for (const name of new Set(namesOf(book))) {
        const id = same(name), one = people.get(id) ?? { id, spelled: new Map(), some: new Set() };
        one.spelled.set(name, (one.spelled.get(name) ?? 0) + 1);
        one.some.add(book);
        people.set(id, one);
      }
      return [...people.values()].map((one) => ({ id: one.id, name: [...one.spelled].sort((a, b) => b[1] - a[1])[0][0], some: [...one.some] }));
    }
    const minutes = (some) => some.reduce((sum, book) => sum + (book.audio.find((one) => one.minutes)?.minutes ?? book.files.find(isAudio)?.minutes ?? 0), 0);
    const facts = (some) => [many(some.length, "audiobook"), read(some) ? `${short(read(some))} read` : null, minutes(some) >= 60 ? many(Math.round(minutes(some) / 60), "hour") : null].filter(Boolean).join(", ");
    const last = (one) => one.name.split(" ").at(-1), ORDERS = {
      title: (a, b) => compare(last(a), last(b)) || compare(a.name, b.name),
      most: (a, b) => b.some.length - a.some.length || ORDERS.title(a, b),
      read: (a, b) => read(b.some) - read(a.some) || ORDERS.most(a, b),
    };
    const SHOW = { "": ["Everybody", () => true], several: ["With several audiobooks", (one) => one.some.length > 1], read: ["Read something of", (one) => read(one.some) > 0] };
    groups[view] = {
      sorts: { most: "Most audiobooks", read: "Most read", title: "Last name" },
      async load() {},
      show(wanted) {
        const free = { ...wanted, words: [] }, named = (one) => wanted.words.every((word) => plain(one.name).includes(word));
        const fitting = sorted(books.filter((book) => namesOf(book).length && matches(book, free))).map((one) => (named(one) ? one : { ...one, some: one.some.filter((book) => matches(book, wanted)) })).filter((one) => one.some.length);
        form.elements.show.replaceChildren(...Object.entries(SHOW).map(([value, [name, test]]) => make("option", { value }, `${name} (${fitting.filter(test).length})`)));
        form.elements.show.value = SHOW[wanted.show] ? wanted.show : "";
        const chosen = fitting.filter((SHOW[wanted.show] ?? SHOW[""])[1]).sort((a, b) => (wanted.words.length ? named(b) - named(a) : 0) || (ORDERS[wanted.sort] ?? ORDERS.most)(a, b));
        found = [...new Set(chosen.flatMap((one) => one.some))];
        $("#count").textContent = chosen.length ? `${many(chosen.length, kind)} of ${many(found.length, "audiobook")}` : `No ${kind}s found. Try fewer words or filters.`;
        $("#groups-hint").textContent = hint;
        $("#groups").replaceChildren(...chosen.slice(0, shown).map((one) => {
          const first = one.some.find(coverOf) ?? one.some[0];
          return make("li", {}, make("a", { href: groups.link({ [kind]: one.id }) }, picture(coverOf(first)?.id, first.title), make("span", { class: "title" }, one.name), make("span", { class: "facts" }, facts(one.some))));
        }));
        return chosen.length;
      },
      find: (id) => sorted(books).find((one) => one.id === same(id)),
      page: ({ name, some }) => [make("div", { class: "found" }, make("h2", {}, name), groups.selectAll(some)), make("p", { class: "facts" }, facts(some)), ...groups.byLanguage(some)],
    };
  }
  add("narrators", "narrator", (book) => [...book.audio, ...book.files].flatMap((one) => groups.peopleIn(one.narrators)), "Who reads your audiobooks, as Audible or the sound files say.");
  add("translators", "translator", (book) => book.audio.flatMap((one) => groups.peopleIn(one.translators)), "A trial: only Audible names translators, and only of some audiobooks.");
}
