"use strict";
window.Completion = {};
{
  const OPEN_LIBRARY = "https://covers.openlibrary.org/b/id/";
  const ASIDE = {
    piece: "Stories and other pieces, which are often in the books above",
    stranger: "By others, whom you have nothing from here",
    unknown: "Little known, or not certain to be out",
  };
  Completion.cover = (number) => `${OPEN_LIBRARY}${number}-M.jpg`;
  const base = (code) => (code ?? "").slice(0, 2);
  const inTab = (code) => (some) => !code || some.language === code;
  const copies = (item, code) => item.have.filter(inTab(code));
  const whole = (item, code) => {
    const some = copies(item, code), parts = new Map();
    for (const { language, part } of some) if (part) parts.set(`${language}/${part[1]}`, new Set([...(parts.get(`${language}/${part[1]}`) ?? []), part[0]]));
    return some.some((copy) => !copy.part && copy.within !== "some") || [...parts].some(([key, there]) => there.size >= Number(key.split("/")[1]));
  };
  const wasRead = (item, code) => (code ? item.read.includes(code) : item.read.length > 0);
  const touched = (item, code) => copies(item, code).length > 0 || wasRead(item, code);
  const done = (item, code) => whole(item, code) || wasRead(item, code);
  const exists = (item, code) => !code || touched(item, code) || code in item.languages || base(code) in item.languages;
  const counts = (item, code) => (!item.aside || touched(item, code)) && exists(item, code);
  function image(address, title) {
    const empty = () => make("span", { class: "cover" }, title);
    if (!address) return empty();
    const made = make("img", { class: "cover", src: address, alt: "", loading: "lazy", decoding: "async", referrerpolicy: "no-referrer" });
    made.addEventListener("error", () => made.replaceWith(empty()), { once: true });
    return made;
  }
  function coverOfItem(item, code, title) {
    const some = copies(item, code), own = some.find((copy) => copy.picture.covered) ?? null;
    if (own) return own.picture(title);
    const order = code ? [code, base(code)] : [...new Set([...item.have.map((copy) => copy.language), ...item.read, "en", "sv", "de", ...Object.keys(item.covers)])];
    const address = order.map((each) => item.covers[each]).find(Boolean) ?? (code ? null : Object.values(item.covers)[0]);
    return address ? image(address, title) : some[0]?.picture(title) ?? image(null, item.blank ? "" : title);
  }
  const link = (address, ...inside) => (address ? make("a", { href: address }, ...inside) : make("span", { class: "plain" }, ...inside));
  function copyLines(some) {
    const line = (before, copies, name) => make("span", { class: "facts" }, before, ...copies.flatMap((copy, i) => [i ? ", " : "", make("a", { href: copy.link }, name(copy, i))]));
    const plain = some.filter((copy) => !copy.part && !copy.note), sets = new Map(), kinds = new Map();
    for (const copy of plain) kinds.set(copy.kind, [...(kinds.get(copy.kind) ?? []), copy]);
    for (const copy of some) if (copy.part) sets.set(copy.part[1], [...(sets.get(copy.part[1]) ?? []), copy]);
    const complete = some.some((copy) => !copy.part) || [...sets].some(([count, copies]) => new Set(copies.map((copy) => copy.part[0])).size >= count);
    const named = (copy) => { const same = kinds.get(copy.kind); return `${copy.kind ?? "copy"}${same.length > 1 ? ` ${same.indexOf(copy) + 1}` : ""}`; };
    return [plain.length ? line("", [...kinds.values()].flat(), named) : null,
      ...[...sets].sort((a, b) => a[0] - b[0]).flatMap(([count, copies]) => { const gone = count - new Set(copies.map((copy) => copy.part[0])).size;
        const each = new Map([...copies].sort((a, b) => a.part[0] - b.part[0]).map((copy) => [copy.part[0], copies.filter((other) => other.part[0] === copy.part[0])]));
        return [line(`In ${count} volumes: `, [...each.values()].map(([copy]) => copy), (copy) => `${copy.part[0]}${each.get(copy.part[0]).length > 1 ? ` (${each.get(copy.part[0]).length} copies)` : ""}`), gone ? make("span", { class: complete ? "facts" : "gap" }, `${many(gone, "volume")} missing`) : null]; }),
      some.some((copy) => copy.note) ? line("", some.filter((copy) => copy.note), (copy) => copy.note.toLowerCase()) : null];
  }
  function tile(item, code, seriesName, foot) {
    const some = copies(item, code), there = touched(item, code), title = code ? item.languages[code] || item.languages[base(code)] || (some.length === 1 && !some[0].part && !some[0].note ? some[0].title : "") || item.title : item.title;
    const number = seriesName(item), first = some.find((copy) => !copy.part) ?? some[0];
    const by = new Map();
    for (const copy of some) by.set(copy.language, [...(by.get(copy.language) ?? []), copy]);
    const volumesOf = (each) => { const parts = [...new Set(each.filter((copy) => copy.part).map((copy) => copy.part[0]))], one = each.find((copy) => copy.part); return !one || each.some((copy) => !copy.part) || parts.length >= one.part[1] ? "" : ` (${parts.length} of ${one.part[1]} volumes)`; };
    const holding = code || some.some((copy) => copy.within) ? [] : [...by].flatMap(([language, each], i) => [i ? ", " : "", make("a", { href: each[0].link }, languageName(language)), volumesOf(each)]);
    const lines = [
      number ? make("span", { class: "facts" }, number) : null,
      code && title !== item.title ? make("span", { class: "facts" }, item.title) : null,
      make("span", { class: "facts" }, [item.year, item.size, item.aside === "stranger" ? item.by : null].filter(Boolean).join(" · ")),
      holding.length ? make("span", { class: "facts" }, ...holding) : null,
      ...(code && some.length > 1 && !some.some((copy) => copy.within) ? copyLines(some) : code && first?.part ? [make("span", { class: "gap" }, `Volume ${first.part[0]} of ${first.part[1]}`)] : code && first?.note ? [make("span", { class: "facts" }, first.note)] : []),
      ...(some.some((copy) => copy.within) ? [make("span", { class: "facts" }, some.some((copy) => copy.within === "some") ? "Only parts of it:" : "In parts:"), ...some.filter((copy) => copy.within).map((copy) => make("span", { class: "facts" }, make("a", { href: copy.link }, copy.title)))] : []),
      ...(code ? some : []).flatMap((copy) => (copy.within ? [] : copy.lines ?? [])),
      wasRead(item, code) ? make("span", { class: "facts read" }, code ? "✓ Read" : `✓ Read in ${item.read.map(languageName).join(", ")}`) : null,
      some.length ? null : make("span", { class: there ? "facts" : "gap" }, item.elsewhere?.(code) || (there ? "Not in your library" : "Missing")),
      there ? null : foot(item),
    ];
    return make("li", there ? {} : { class: "missing" }, link(first?.link, coverOfItem(item, code, title), make("span", { class: "title" }, title)), ...lines);
  }
  function numbers(some, code) {
    const spans = [];
    for (const item of some) {
      const there = touched(item, code), first = copies(item, code)[0], before = spans.at(-1);
      if (before && before.there === there && (there ? first && before.link === first.link : true)) before.to = item.small; else spans.push({ from: item.small, to: item.small, there, link: first?.link, item });
    }
    return make("ul", { class: "numbers" }, ...spans.map(({ from, to, there, link: address, item }) => {
      const name = from === to ? from : `${from}–${to}`;
      return make("li", there ? {} : { class: "empty" }, address ? make("a", { href: address, ...(wasRead(item, code) ? { class: "done" } : {}) }, name) : there ? `${name} read` : `${name} missing`);
    }));
  }
  const extra = (item, code) => item.extra && !(code && item.extra === "any");
  const share = (items, code) => { const some = items.filter((item) => counts(item, code)); return [some.filter((item) => done(item, code)).length, some.length]; };
  Completion.share = (items, code) => share(items.filter((item) => !extra(item, code)), code);
  Completion.missing = (items, code) => items.filter((item) => !extra(item, code) && counts(item, code) && !done(item, code));
  function progress(items, code, word) {
    const some = items.filter((item) => counts(item, code)), have = some.filter((item) => whole(item, code)).length, read = some.filter((item) => wasRead(item, code)).length, gone = some.filter((item) => !touched(item, code)).length;
    return `Of ${many(some.length, word)}${code ? ` in ${languageName(code)}` : ""} you have ${short(have)}${read ? ` and have read ${short(read)}` : ""}.${gone ? ` ${short(gone)} missing.` : ""}`;
  }
  Completion.show = (items, { name = "l", word = "title", series = {}, order = [], more = () => [], above = () => [], open = () => null, inTab: itemsIn = null, alone = false, few = Infinity, state = {}, foot = () => null }) => {
    const place = make("div", { class: "completion" }), address = () => new URLSearchParams(location.hash.split("?")[1]);
    const uses = new Map();
    for (const item of items) for (const code of new Set([...item.have.map((copy) => copy.language), ...item.read])) if (code) uses.set(code, (uses.get(code) ?? 0) + 1);
    const tabs = ["", ...[...uses.keys()].sort((a, b) => uses.get(b) - uses.get(a) || compare(languageName(a), languageName(b)))];
    const itemsOf = (code) => (code && itemsIn ? itemsIn(code) : items), counted = (code) => itemsOf(code).filter((item) => !extra(item, code)), wordIn = (code) => (typeof word === "function" ? word(code) : word);
    const nameOf = (id, code) => (typeof series[id] === "string" ? series[id] : series[id]?.[code] ?? series[id]?.en ?? Object.values(series[id] ?? {})[0]);
    const sizes = new Map(), numbered = (item, id) => Boolean(item.of?.[id]);
    const seriesIn = (item) => Object.keys(item.of ?? {}).filter((id) => nameOf(id));
    for (const item of items) if (counts(item, "")) for (const id of seriesIn(item)) sizes.set(id, (sizes.get(id) ?? 0) + 1);
    const inOrder = new Map([...sizes.keys()].map((id) => [id, items.filter((item) => counts(item, "") && numbered(item, id)).length * 2 > sizes.get(id)]));
    const first = (item) => seriesIn(item).filter((id) => sizes.get(id) > 1 && (numbered(item, id) || !inOrder.get(id))).sort((a, b) => numbered(item, b) - numbered(item, a) || sizes.get(b) - sizes.get(a))[0];
    const kept = new Map(items.map((item) => [item, first(item)])), members = new Map();
    for (const [item, id] of kept) if (counts(item, "")) members.set(nameOf(id), (members.get(nameOf(id)) ?? 0) + 1);
    for (const [item, id] of kept) if (id && members.get(nameOf(id)) < 2) kept.set(item, undefined);
    const placed = { get: (item) => (kept.has(item) ? kept.get(item) : seriesIn(item)[0]) };
    let code = tabs.includes(address().get(name)) ? address().get(name) : "";
    function go(to) {
      const query = address(), page = location.hash.split("?")[0], before = location.hash;
      if (to) query.set(name, to); else query.delete(name);
      history.replaceState(null, "", `${page}?${query}`);
      for (const back of document.querySelectorAll("#back, #comics-back")) if (back.hash === before) back.href = location.hash;
      code = to;
      draw();
      place.querySelector("[aria-pressed=true]")?.focus();
    }
    function button(text, on, run) {
      const made = make("button", { type: "button", "aria-pressed": String(on) }, text);
      made.addEventListener("click", run);
      return made;
    }
    function folded(title, some, list) {
      return some.length ? [make("details", {}, make("summary", {}, `${title} (${short(some.length)})`), list(some))] : [];
    }
    const told = (some) => make("ul", { class: "others" }, ...some.map((item) => make("li", {}, item.site ? make("a", { href: item.site, target: "_blank", rel: "noopener noreferrer" }, item.title) : item.title,
      make("span", { class: "facts" }, [item.year, item.aside === "stranger" ? item.by : null].filter(Boolean).join(" · ")), item.read.length ? make("span", { class: "read" }, ` ✓ Read in ${item.read.map(languageName).join(", ")}`) : null)));
    function draw() {
      const some = itemsOf(code).filter((item) => counts(item, code)), sections = new Map();
      for (const item of some) { const id = placed.get(item), key = (extra(item, code) || order.length ? item.section : item.extra ? "" : item.section) ?? (id ? nameOf(id) : ""); sections.set(key, [...(sections.get(key) ?? []), item]); }
      const sure = new Set([...sections].filter(([, those]) => those.filter((item) => item.of?.[placed.get(item)]).length * 2 > those.length).map(([key]) => key));
      const label = (item) => { const id = placed.get(item); return id && item.of[id] && sure.has(nameOf(id)) ? `Number ${item.of[id]}` : null; };
      const extras = (those) => !order.length && those.every((item) => extra(item, code));
      const ordered = [...sections].sort((a, b) => extras(a[1]) - extras(b[1]) || !a[0] - !b[0] || order.indexOf(a[0]) - order.indexOf(b[0]));
      const last = (item) => [Number(item.aside === "piece"), Number(item.year ?? 9999), Number.parseFloat(item.of?.[placed.get(item)]) || 999];
      for (const [key, those] of ordered) if (key && !order.length) those.sort((a, b) => { const [one, other] = [last(a), last(b)]; return one[0] - other[0] || one[1] - other[1] || one[2] - other[2]; });
      const heading = (key, those) => { const id = placed.get(those[0]), to = id && open(id, code), named = id ? (alone ? "" : nameOf(id, code)) : ordered.length > 1 ? key || (those.every((item) => extra(item, code)) ? "Belongs to it, not counted" : "Other titles") : ""; return named ? make("h3", {}, to ? make("a", { href: to }, named) : named, those.every((item) => extra(item, code)) ? null : make("span", { class: "facts" }, share(those, code).join(" of "))) : null; };
      const loose = (sections.get("") ?? []).filter((item) => !touched(item, code)), known = new Set(state.all || loose.length <= few + 3 ? loose : [...loose].sort((a, b) => (b.rank ?? 0) - (a.rank ?? 0)).slice(0, few));
      const list = (those) => (those[0].small ? numbers(those, code) : make("ul", { class: "cards small" }, ...those.map((item) => tile(item, code, label, foot))));
      const chosen = (key, those) => (key || known.size === loose.length ? [list(those)] : [make("p", { class: "facts" }, `Of the ${short(loose.length)} missing ones, the ${short(few)} best known are shown.`), list(those.filter((item) => touched(item, code) || known.has(item))),
        button(`Show all ${short(loose.length)} missing`, false, () => { state.all = true; draw(); })]);
      const strange = code ? itemsOf(code).filter((item) => !item.aside && !exists(item, code)) : [];
      const [have, all] = share(counted(code), code), track = make("progress", { value: have, max: all || 1, "aria-hidden": "true" });
      place.replaceChildren(
        make("div", { class: "tabs", role: "group", "aria-label": "Language" }, ...tabs.map((tab) => button(`${tab ? languageName(tab) : "Any"} ${share(counted(tab), tab).join(" of ")}`, tab === code, () => go(tab)))),
        make("p", { class: "facts" }, progress(counted(code), code, wordIn(code))), track, ...above(code),
        ...ordered.flatMap(([key, those]) => [heading(key, those), ...chosen(key, those)]).filter(Boolean),
        ...folded(`No ${languageName(code)} edition known, not counted`, strange, told),
        ...(code ? [] : Object.entries(ASIDE).flatMap(([kind, title]) => folded(title, items.filter((item) => item.aside === kind && !touched(item)), told))),
        ...more(code));
    }
    draw();
    return place;
  };
}
