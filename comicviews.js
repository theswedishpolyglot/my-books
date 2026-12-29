"use strict";
window.ComicGroups = {};
{
  const groups = window.ComicGroups;
  const link = (view, id) => "#comics?" + new URLSearchParams({ view, of: id });
  const works = (some) => new Set(some.map(keyOf)).size;
  const readOf = (one) => [...volumesOf(one), ...one.chapters, ...one.other].some((item) => item.read);
  const readIn = (some) => works(some.filter(readOf));
  const volumes = (some) => some.reduce((sum, one) => sum + volumesOf(one).length, 0);
  const chapters = (some) => some.reduce((sum, one) => sum + one.chapters.length, 0);
  const facts = (some) => [make("span", { class: "facts" }, [`${short(works(some))} series`, volumes(some) ? many(volumes(some), "volume") : chapters(some) ? many(chapters(some), "chapter") : null].filter(Boolean).join(", ")),
    readIn(some) ? make("span", { class: "facts" }, `Read from ${readIn(some) === works(some) ? (works(some) === 1 ? "it" : "all") : `${short(readIn(some))} of them`}`) : null];
  const byFamily = (name) => name.split(" ").at(-1);
  const KINDS = {
    franchises: { word: "franchise", of: (one) => (one.franchise_id ? [{ id: one.franchise_id, name: one.franchise }] : []), none: "no franchise",
      hint: "Series that take place in the same world, spin-offs too. This comes from Wikidata and MangaBaka, which do not know every world. You can change it on the page of a series." },
    creators: { word: "creator", of: (one) => [...new Map([...one.writers, ...one.artists].map((who) => [who.id, who])).values()], none: "no creator", hint: "Who wrote and who drew the comics, often the same person. The role goes by the series you have." },
    publishers: { word: "publisher", of: (one) => one.publishers, none: "no publisher",
      hint: "The publisher of the original, and those that published a translation in the language of your files. Your files do not say which edition they are. Imprints stand under their publisher." },
  };
  const ROLES = { both: "Writes and draws", writes: "Only writes", draws: "Only draws" };
  let roles = new Map();
  function findRoles() {
    const does = (role) => new Set(series.flatMap((one) => one[role].map((who) => who.id))), writes = does("writers"), draws = does("artists");
    roles = new Map([...writes, ...draws].map((id) => [id, writes.has(id) && draws.has(id) ? "both" : writes.has(id) ? "writes" : "draws"]));
  }
  const SORTS = { most: "Most series", read: "Most read", title: "Name" };
  const ORDERS = {
    title: (a, b) => compare(a.sorted, b.sorted) || compare(a.name, b.name),
    most: (a, b) => works(b.some) - works(a.some) || volumes(b.some) - volumes(a.some) || ORDERS.title(a, b),
    read: (a, b) => readIn(b.some) - readIn(a.some) || ORDERS.most(a, b),
  };
  groups.is = (view) => Object.hasOwn(KINDS, view ?? "");
  groups.sorts = SORTS;
  function collect(view, from) {
    const found = new Map();
    for (const one of from) for (const { id, name } of KINDS[view].of(one)) {
      const group = found.get(id) ?? { id, name, sorted: view === "creators" ? byFamily(name) : name, some: [] };
      if (!group.some.includes(one)) group.some.push(one);
      found.set(id, group);
    }
    return [...found.values()];
  }
  groups.show = (wanted, some, words) => {
    const kind = KINDS[wanted.view], chosen = [];
    for (const group of collect(wanted.view, some)) {
      const name = plain(group.name), own = (one) => plain(kind.of(one).filter((each) => each.id === group.id).map((each) => each.own ?? "").join(" "));
      const left = words.every((word) => name.includes(word)) ? group.some : group.some.filter((one) => words.every((word) => name.includes(word) || own(one).includes(word) || one.titles.includes(word)));
      if (left.length) chosen.push({ ...group, some: left });
    }
    const role = comicForm.elements.role, people = wanted.view === "creators";
    role.parentElement.hidden = !people;
    if (people) {
      findRoles();
      const count = (name) => chosen.filter((group) => !name || roles.get(group.id) === name).length;
      role.replaceChildren(...Object.entries({ "": "Everybody", ...ROLES }).map(([value, name]) => make("option", { value }, `${name} (${count(value)})`)));
      role.value = ROLES[wanted.role] ? wanted.role : "";
      if (role.value) chosen.splice(0, Infinity, ...chosen.filter((group) => roles.get(group.id) === role.value));
    }
    chosen.sort(ORDERS[wanted.sort] ?? ORDERS.most);
    const without = works(some.filter((one) => !kind.of(one).length));
    $("#comic-count").textContent = chosen.length ? many(chosen.length, kind.word) : "Nothing found. Try fewer words or filters.";
    $("#comic-hint").textContent = kind.hint + (without && !words.length ? ` Without them: ${short(without)} series, for which ${kind.none} is known.` : "");
    $("#comic-cards").replaceChildren(...chosen.slice(0, comicsShown).map((group) => {
      const file = coverIn(group.some);
      return make("li", {}, make("a", { href: link(wanted.view, group.id) }, picture(file, group.name), make("span", { class: "title" }, group.name), people ? make("span", { class: "facts" }, ROLES[roles.get(group.id)]) : null, ...facts(group.some)));
    }));
    $("#comic-more").hidden = chosen.length <= comicsShown;
  };
  function coverIn(some) {
    const most = [...some].sort(COMIC_ORDER.most).flatMap(partsOf);
    return (most.find((item) => covers.has(item.file)) ?? most[0]).file;
  }
  const cards = (name, some) => (some.length ? [name ? make("h3", {}, `${name} (${short(works(some))})`) : null, make("ul", { class: "cards" }, ...bySeries([...some].sort(COMIC_ORDER.title)).map(seriesCard))].filter(Boolean) : []);
  const has = (one, role, id) => one[role].some((each) => each.id === id);
  groups.page = (view, id) => {
    const some = series.filter((one) => KINDS[view].of(one).some((each) => each.id === id));
    if (!some.length) return false;
    const { name } = KINDS[view].of(some[0]).find((each) => each.id === id);
    const parts = [], lines = [];
    if (view === "creators") {
      findRoles();
      parts.push(groups.by(id, some));
      lines.push(make("a", { href: "#comics?" + new URLSearchParams({ view: "discover", creator: id }) }, `Look for more by ${name}`));
    } else if (view === "publishers") {
      const own = (one, original) => one.publishers.filter((each) => each.id === id && each.original === original).map((each) => each.own);
      const originals = some.filter((one) => own(one, true).length), imprints = [...new Set(originals.flatMap((one) => own(one, true)))].sort(compare);
      const translated = some.filter((one) => !originals.includes(one));
      if (imprints.length > 1) for (const imprint of imprints) parts.push(...cards(imprint, originals.filter((one) => own(one, true).includes(imprint))));
      else parts.push(...cards(imprints.length && imprints[0] !== name ? imprints[0] : translated.length ? "The original" : "", originals));
      parts.push(...cards("Published in translation", translated));
      if (translated.length) lines.push("Your files do not say which edition they are, so a translation can be from somebody else.");
    } else {
      const unsure = some.filter((one) => one.franchise_from === "unsure"), there = books.filter((book) => book.franchise_id === id && book.type !== "comic").length;
      parts.push(groups.world(id, some));
      if (unsure.length) lines.push(`It is not certain that ${unsure.length === 1 ? `${unsure[0].series} belongs` : `${unsure.length} series belong`} to it, which can be confirmed or changed on the page of the series.`);
      if (/^(Q|mb:)/.test(id)) lines.push(make("a", { href: "#comics?" + new URLSearchParams({ view: "discover", franchise: id }) }, "Look for more comics in this world"));
      if (there) lines.push(make("a", { href: "#group?" + new URLSearchParams({ franchise: id }) }, `${many(there, "book")} in the same world`));
    }
    $("#comic-group-back").href = comicsBefore || "#comics?" + (new URLSearchParams(comicQuery).get("view") === view ? comicQuery : new URLSearchParams({ view }));
    $("#comic-group-back").textContent = comicsBefore ? "← Back to Read" : `← All ${KINDS[view].word}s`;
    $("#comic-group-title").textContent = name;
    $("#comic-group-facts").replaceChildren(...[view === "creators" ? make("span", {}, ROLES[roles.get(id)]) : null, ...facts(some)].filter(Boolean).flatMap((fact, i) => [i ? " · " : "", fact.textContent]));
    $("#comic-group-lines").replaceChildren(...lines.map((line) => make("span", {}, line)));
    $("#comic-group-series").replaceChildren(...parts);
    return true;
  };
  const KNOWN = 300;
  const SECTIONS = ["Series", "Single titles"];
  const DOES = { both: "Wrote and drew", wrote: "Wrote", drew: "Drew" };
  groups.world = (id, some, titled) => all("franchise-comics.json", id, some, titled);
  groups.by = (id, some) => all("creator-comics.json", id, some, false, (one, mine) => one?.does ?? (mine.some((each) => has(each, "writers", id)) ? (mine.some((each) => has(each, "artists", id)) ? "both" : "wrote") : "drew"));
  function all(address, id, some, titled, does) {
    const place = make("div", {}, make("p", { class: "hint", role: "status" }, "Reading…")), heading = () => (titled ? [make("h3", {}, "Comics")] : []);
    const copy = (one) => { const first = partsOf(one).find((item) => covers.has(item.file)) ?? partsOf(one)[0]; return { language: one.language ?? "", title: one.series, link: seriesLink(one), picture: Object.assign((title) => picture(first.file, title), { covered: covers.has(first.file) }), lines: [make("span", { class: "facts" }, holds(one)), ...missingLines(one)] }; };
    const readHere = (ones) => ones.filter((one) => readOf(one) && one.language).map((one) => one.language);
    fetch(`${address}?` + new URLSearchParams({ id })).then((answer) => { if (!answer.ok) throw new Error(answer.status); return answer.json(); }).then((got) => {
      const section = (single, mine) => SECTIONS[Number(single && mine.every((each) => volumesOf(each).length < 2))];
      const size = (one) => { const volumes = Math.max(one.volumes ?? 0, ...Object.values(one.seen)); return volumes ? many(volumes, "volume") : one.chapters ? many(one.chapters, "chapter") : null; };
      const left = new Map(some.map((one) => [one.id, one])), items = got.series.map((one) => {
        const known = (ids) => (ids ?? []).map((each) => left.get(each)).filter(Boolean), inside = known(one.inside), mine = [...known([...one.entries, ...(one.same ?? [])]), ...inside], all = Boolean(one.volumes) && inside.reduce((sum, each) => sum + volumesOf(each).length, 0) >= one.volumes, raw = one.language.slice(0, 2);
        for (const each of mine) left.delete(each.id);
        return { title: one.title, section: section(one.single, mine), does: does?.(one, mine), size: size(one), year: one.year, covers: one.cover ? { [raw]: one.cover.replace("{width}", "180").replace("{format}", "jpg") } : {}, languages: Object.fromEntries([raw, ...Object.keys(one.seen).map((code) => code.slice(0, 2))].filter(Boolean).map((code) => [code, code === raw && raw !== "en" ? one.native ?? "" : ""])),
          have: mine.map((each) => ({ ...copy(each), within: inside.includes(each) ? (all ? "all" : "some") : null })), read: [...new Set([...one.read, ...readHere(mine)])].sort(), aside: one.raters >= KNOWN ? null : "unknown", site: one.link };
      });
      const alone = new Map();
      for (const one of left.values()) alone.set(keyOf(one), [...(alone.get(keyOf(one)) ?? []), one]);
      for (const ones of alone.values()) items.push({ title: ones[0].series, section: section(ones.every((one) => partsOf(one).length === 1), ones), does: does?.(null, ones), covers: {}, languages: {}, have: ones.map(copy), read: [...new Set(readHere(ones))].sort() });
      const apart = new Set(items.filter((item) => !item.aside || item.have.length).map((item) => item.does)).size > 1;
      if (apart) for (const item of items) {
        if (item.section === SECTIONS[0]) item.section = DOES[item.does];
        else item.size = [item.size, DOES[item.does]].filter(Boolean).join(" · ");
      }
      place.replaceChildren(...heading(), Completion.show(items, { name: "c", word: "comic", order: apart ? [...Object.values(DOES), SECTIONS[1]] : SECTIONS }), make("p", { class: "hint" }, got.ready ? "In the order in which they began. A comic of one volume or a few chapters is a single title. The list of all series comes from MangaBaka. It counts the languages it has seen, so a translation can exist that is not told of here."
        : "Only your own comics, because the list of all series is not on this computer yet. Get it under Comics, Discover."));
    }).catch(() => place.replaceChildren(...heading(), ...cards("", some)));
    return place;
  }
  const links = (view, some) => some.flatMap(({ id, name }, i) => [i ? ", " : "", make("a", { href: link(view, id) }, name)]);
  groups.tell = (one, translated) => {
    const row = (name, ...what) => [make("dt", {}, name), make("dd", {}, ...what)];
    const same = one.writers.length === one.artists.length && one.writers.every(({ id }) => has(one, "artists", id));
    const houses = (original) => one.publishers.filter((each) => each.original === original).flatMap((each, i) => [i ? ", " : "", make("a", { href: link("publishers", each.id) }, each.own), each.own !== each.name ? ` (${each.name})` : ""]);
    $("#comic-made").replaceChildren(
      ...(!one.writers.length && !one.artists.length ? [] : same ? row("Written and drawn by", ...links("creators", one.writers))
        : [...(one.writers.length ? row("Written by", ...links("creators", one.writers)) : []), ...(one.artists.length ? row("Drawn by", ...links("creators", one.artists)) : [])]),
      ...(houses(true).length ? row("Publisher", ...houses(true)) : []), ...(translated && houses(false).length ? row(`In ${languageName(one.language)}`, ...houses(false)) : []), ...row("Franchise", franchiseOf(one)));
  };
  function franchiseOf(one) {
    const place = make("span", {}), said = make("span", { class: "hint", role: "status" });
    const button = (name, run) => { const made = make("button", { type: "button" }, name); made.addEventListener("click", run); return made; };
    async function say(name) {
      const answer = await send("comic-franchise", { id: one.id, name }).catch(() => ({ problem: "This could not be saved. Close the library and open it again." }));
      if (!answer.series) return void (said.textContent = ` ${answer.problem ?? "This could not be saved. Close the library and open it again."}`);
      for (const other of series) Object.assign(other, { franchise_from: undefined }, answer.series[other.id]);
      tell();
    }
    function tell() {
      said.textContent = "";
      place.replaceChildren(one.franchise ? make("a", { href: link("franchises", one.franchise_id) }, one.franchise) : "None", make("span", { class: "hint" }, { you: " chosen by you ", unsure: " not certain " }[one.franchise_from] ?? " "),
        ...(one.franchise_from === "unsure" ? [button("That is right", () => say(one.franchise)), " "] : []), button("Change", write), said);
    }
    async function write() {
      const known = await fetch("franchises.json").then((answer) => answer.json()).then((got) => [...got.franchises.map((each) => each.name), ...got.names]).catch(() => []);
      const field = make("input", { type: "text", list: "comic-franchise-names", maxlength: "100", placeholder: "Name of the franchise", "aria-label": `Franchise of ${one.series}` });
      const names = [...new Set([...series.map((other) => other.franchise).filter(Boolean), ...known])].sort(compare);
      const box = make("form", { class: "belongs" }, field, make("button", {}, "Keep"), one.franchise ? button("None", () => say("-")) : null, one.franchise_from === "you" ? button("Take my choice back", () => say(null)) : null,
        button("Cancel", tell), make("datalist", { id: "comic-franchise-names" }, ...names.map((value) => make("option", { value }))), said);
      field.value = one.franchise ?? "";
      box.addEventListener("submit", (event) => { event.preventDefault(); if (field.value.trim()) say(field.value.trim()); });
      place.replaceChildren(box);
      field.focus();
    }
    tell();
    return place;
  }
}
