"use strict";
{
  let all = null, sheet = true, form = null;
  const day = (text) => new Date(`${text}T12:00`).toLocaleDateString("en", { day: "numeric", month: "long", year: "numeric" });
  const inLanguages = (codes) => codes.map(languageName).join(", ");
  const there = (one) => Object.keys(one.next?.have ?? {}).length > 0;
  const ranges = (numbers) => haveName(numbers.map((number) => ({ number })));
  const heard = (one) => Object.values(one.next?.have ?? {}).some((each) => byId.has(each.book) && PARTS.audiobooks.holds(byId.get(each.book)));
  const FITS = { books: (one) => one.kind === "book", comics: (one) => one.kind === "comic", audiobooks: (one) => one.kind === "book" && heard(one) };
  const upcoming = (tab) => all.filter((one) => FITS[tab](one) && one.state === "next" && !one.aside);
  const SHOW = { "": ["Everything", () => true], here: ["In my library", there], away: ["Not in my library", (one) => !there(one)] };
  const SORTS = {
    "": ["Last read", (a, b) => compare(b.day ?? "", a.day ?? "") || compare(a.series, b.series)],
    title: ["Name", (a, b) => compare(a.series, b.series)],
    here: ["In my library first", (a, b) => there(b) - there(a) || compare(b.day ?? "", a.day ?? "")],
  };
  function volumeLink(language, one) {
    const book = byId.get(one.book), name = language ? languageName(language) : "Open";
    const comic = one.file && byFile.get(one.file);
    const href = one.chapters ? `#pages?file=${one.file}&whole=1` : one.file ? partLink(one) : book ? bookLink(book) : null;
    return href ? make("a", { href }, name, book && !comic && soundOnly(book) ? " (audiobook)" : "") : name;
  }
  function reached(one) {
    for (const each of Object.values(one.next?.have ?? {})) {
      if (each.file && begun(each.file)) return begun(each.file);
      const place = byId.get(each.book)?.files.map((file) => Places.known[file.id]).find(Boolean);
      if (place?.share > 0) return `You are at ${Math.max(1, Math.round(place.share * 100))}%`;
    }
    return null;
  }
  function seriesHref(one) {
    const id = one.links?.[one.language] ?? Object.values(one.links ?? {})[0];
    return id ? (one.kind === "comic" ? "#comics?" + new URLSearchParams({ series: id }) : window.Groups.link({ series: id })) : null;
  }
  const spoken = (one) => Object.entries(one.next?.have ?? {}).sort(([a], [b]) => (b === one.language) - (a === one.language) || compare(languageName(a), languageName(b)));
  const faceOf = (one) => spoken(one).map(([, each]) => (each.file ? each.file : coverOf(byId.get(each.book) ?? { files: [] })?.id)).find((id) => covers.has(id));
  const word = (one) => (one.chapters ? "Chapter" : one.kind === "comic" ? "Volume" : "Book");
  async function setAside(one, on, item, field = "aside") {
    const say = (on) => send("read-next", { id: one.id, on, done: field === "done" }), answer = await say(on);
    if (answer.problem) return void item.append(make("p", { role: "status" }, answer.problem));
    one[field] = on;
    const line = make("li", { class: "gone" }, `${one.series} is ${!on ? "back in the list" : field === "done" ? "finished. It comes back when a new volume is known" : "set aside. It stands at the end of this page"}. `, button("Undo", async () => {
      if ((await say(!on)).problem) return;
      one[field] = !on;
      line.replaceWith(row(one));
    }));
    item.replaceWith(line);
  }
  function wishButton(one) {
    const text = () => (one.wished ? "✓ On your wishlist" : "Add to wishlist");
    const wish = button(text(), async () => {
      const answer = await send("list-wish", { list: "next", key: one.id, on: !one.wished });
      if (answer.problem) return void (wish.textContent = answer.problem);
      one.wished = !one.wished;
      wish.textContent = text();
    });
    return wish;
  }
  function row(one) {
    const { next } = one, have = spoken(one), href = seriesHref(one), at = reached(one);
    const tongue = one.language ? languageName(one.language) : "", last = [one.state !== "again" && tongue ? `the last one in ${tongue}` : one.day ? "the last one" : "", one.day ? `on ${day(one.day)}` : ""].filter(Boolean).join(" ");
    const done = `You have read ${ranges(one.read)}${one.state === "again" && tongue ? ` in ${tongue}` : ""}${last ? `, ${last}` : ""}`;
    const item = make("li", { class: "find" }, picture(faceOf(one), have.length ? "" : next ? "Not in your library" : ""), make("div", {},
      make("span", { class: "title" }, href ? make("a", { href }, one.series) : one.series),
      make("span", { class: "facts" }, one.authors.join(", ")),
      next ? make("p", { class: "next" }, `${word(one)} ${next.number}${next.title && next.title !== one.series ? `: ${next.title}` : ""}`, next.also ? make("span", { class: "facts" }, next.also) : null) : null,
      !next ? null : have.length ? make("p", {}, "In your library: ", ...have.flatMap(([language, each], i) => [i ? ", " : "", volumeLink(language, each)])) : make("p", { class: "gap" }, "Not in your library"),
      at ? make("span", { class: "good" }, at) : null,
      make("span", { class: "facts" }, done),
      one.state === "again" && next.read_in.length ? make("span", { class: "facts" }, `You have read ${word(one).toLowerCase()} ${next.number} in ${inLanguages(next.read_in)}`) : null,
      one.before.length ? make("span", { class: "facts" }, `Earlier ones you have not read: ${ranges(one.before)}`) : null),
    make("div", { class: "tools" }, next && !have.length ? wishButton(one) : null, one.state === "unknown" && !one.aside ? button(one.done ? "Not finished after all" : "It is finished", () => setAside(one, !one.done, item, "done")) : null, one.done ? null : button(one.aside ? "Take it up again" : "Not now", () => setAside(one, !one.aside, item))));
    return item;
  }
  function show(body, query, tab) {
    const some = all.filter(FITS[tab]), active = some.filter((one) => !one.aside);
    const chosen = active.filter(SHOW[query.show]?.[1] ?? SHOW[""][1]).sort(SORTS[query.sort]?.[1] ?? SORTS[""][1]);
    const next = chosen.filter((one) => one.state === "next"), again = chosen.filter((one) => one.state === "again");
    const open = active.filter((one) => !one.next && !one.done).sort(SORTS[""][1]), aside = some.filter((one) => one.aside), done = active.filter((one) => one.done);
    const folded = (name, hint, list, open) => (list.length ? make("details", open ? { open: "" } : {}, make("summary", {}, `${name} (${list.length})`), hint ? make("p", { class: "hint" }, hint) : null, make("ul", { class: "finds" }, ...list.map(row))) : null);
    const waiting = next.length ? `${next.length} series to go on with, ${tab === "audiobooks" ? "each with the next book here as an audiobook" : `${next.filter(there).length} of them in your library`}` : "Nothing to go on with here.";
    body.replaceChildren(...[make("p", { role: "status" }, sheet ? waiting : "Your reading sheet is not here yet, so it is not known what you have read."), make("ul", { class: "finds" }, ...next.map(row)),
      folded("Read already in another language", "Here you stopped in one language and have read the next one in another.", again, true),
      query.show === "away" ? null : folded("Not known whether there is more", "You have read all that is known here. It can be finished, or nobody has written down what came after. Say 'It is finished' to take a series out of here.", open),
      folded("Set aside", "", aside), folded("Finished", "", done)].filter(Boolean));
  }
  window.ReadNext = {
    async load(again) {
      if (all && !again) return;
      const answer = await fetch("read-next.json");
      if (!answer.ok) throw new Error(answer.status);
      ({ series: all, log: sheet } = await answer.json());
      await Promise.all([loadSeries(), Places.load(), fetch("comic-places.json").then(async (now) => { places = await now.json(); })]);
    },
    count: (tab) => upcoming(tab).length,
    strip: (tab, most) => upcoming(tab).filter(there).sort(SORTS[""][1]).slice(0, most).map((one) => {
      const at = reached(one), href = volumeLink(...spoken(one)[0]).getAttribute?.("href");
      const inside = [picture(faceOf(one), one.series), make("span", { class: "title" }, one.series), make("span", { class: "facts" }, `${word(one)} ${one.next.number}`), at ? make("span", { class: "read" }, at) : null];
      return make("li", {}, href ? make("a", { href }, ...inside) : make("div", {}, ...inside));
    }),
    begun: () => all.filter((one) => one.state === "next" && !one.aside).flatMap((one) => Object.values(one.links ?? {})),
    page(place, query, change, tab) {
      const body = make("div", { id: "next-body" }), fields = [["show", "Show", Object.entries(SHOW).map(([value, [name]]) => [value, name])], ["sort", "Sort by", Object.entries(SORTS).filter(([value]) => value !== "here" || tab !== "audiobooks").map(([value, [name]]) => [value, name])]];
      form = make("form", { class: "row" }, ...fields.slice(tab === "audiobooks" ? 1 : 0).map(([name, text, options]) => make("label", {}, `${text} `, make("select", { name }, ...options.map(([value, each]) => make("option", { value }, each))))));
      for (const field of form.elements) {
        field.value = query[field.name] ?? "";
        if (field.selectedIndex < 0) field.value = "";
      }
      form.addEventListener("input", () => {
        const wanted = Object.fromEntries([...new FormData(form)].filter(([, value]) => value));
        change(wanted);
        show(body, wanted, tab);
      });
      form.addEventListener("submit", (event) => event.preventDefault());
      place.append(make("p", { class: "hint" }, `The next ${tab === "comics" ? "volume" : "book"} of each series you have begun, from your reading sheet. What you have read in any language counts as read.`), form, body);
      show(body, query, tab);
    },
  };
}
