"use strict";
window.ComicSeries = {};
{
  const page = window.ComicSeries, VOLUMES = "Volumes", OTHER = "Without a number", CHAPTERS = "Single chapters";
  const until = (first, last) => Array.from({ length: Math.max(0, last - first + 1) }, (_, i) => first + i);
  const inSpans = (spans) => spans.flatMap(([first, last]) => until(first, last));
  const numbersOf = ({ number, last }) => (Number.isInteger(number) && Number.isInteger(last) ? until(number, last) : [number]);
  const highest = (items) => Math.max(0, ...items.map((item) => item.last ?? item.number));
  const readIn = (key) => Object.entries(comicsRead[key] ?? {});
  function copyOf(one, item) {
    const { parts } = item, file = (parts ?? [item]).find((part) => covers.has(part.file))?.file ?? (parts?.[0] ?? item).file;
    const line = (text, kind = "facts") => (text ? make("span", { class: kind }, text) : null), reached = parts?.filter((part) => begun(part.file)).sort((a, b) => places[b.file].read - places[a.file].read)[0];
    return {
      language: one.language ?? "", title: item.number == null ? looseName(item) : item.title ?? "", link: parts ? `#pages?file=${parts[0].file}&whole=1` : partLink(item),
      picture: Object.assign((title) => picture(file, title), { covered: covers.has(file) }),
      lines: [item.last ? line(`${numberName(item)} in one`) : null, ...(parts ? [line(`Chapters ${haveName(parts)}`), item.missing.length ? line(`Without ${spansName(item.missing)}`, "gap") : null, reached ? line(`In chapter ${numberName(reached)}`) : null]
        : [line(begun(item.file)), item.more ? line(many(item.more.length + 1, "file")) : null])].filter(Boolean),
    };
  }
  function itemsOf(some, key, code) {
    const kinds = { volume: new Map(), chapter: new Map() };
    const at = (kind, number) => {
      if (!kinds[kind].has(number)) kinds[kind].set(number, { number, title: `${kind === "volume" ? "Volume" : "Chapter"} ${number}`, section: kind === "volume" ? VOLUMES : CHAPTERS, covers: {}, blank: true, languages: code ? { [code]: "" } : {}, have: [], read: [], ...(kind === "chapter" ? { small: String(number) } : {}) });
      return kinds[kind].get(number);
    };
    const reads = (item, language) => { if (language && !item.read.includes(language)) item.read.push(language); };
    for (const one of some) for (const [kind, items] of [["volume", volumesOf(one)], ["chapter", one.chapters]]) for (const item of items) for (const number of numbersOf(item)) {
      const entry = at(kind, number);
      entry.have.push(copyOf(one, item));
      if (item.read) reads(entry, one.language);
    }
    for (const [language, numbers] of readIn(key)) if (!code || code === language) for (const number of numbers) reads(at("volume", number), language);
    const unit = kinds.volume.size ? "volume" : kinds.chapter.size ? "chapter" : "title", expect = (kind, numbers) => { for (const number of numbers) at(kind, number); };
    for (const one of some) {
      expect("volume", inSpans(one.missing));
      if (code || unit === "chapter") expect("chapter", inSpans(one.missing_chapters));
      const after = afterLast(one), kind = one.known?.chapters ? "chapter" : "volume";
      if (after?.here) expect(kind, inSpans([after.here]));
      if (!code && unit === kind && one.known?.original) expect(kind, until(1, one.known.original));
    }
    if (!code) expect("volume", until(1, Math.floor(highest(some.flatMap(volumesOf)))));
    const inOrder = (kind) => [...kinds[kind].values()].sort((a, b) => a.number - b.number).map((item) => ({ ...item, extra: unit !== kind || !Number.isInteger(item.number) }));
    const other = some.flatMap((one) => one.other.map((item) => ({ title: looseName(item), section: OTHER, covers: {}, languages: {}, have: [{ ...copyOf(one, item), title: "" }], read: item.read && one.language ? [one.language] : [], extra: unit !== "title" })));
    return { unit, items: [...inOrder("volume"), ...other, ...inOrder("chapter")] };
  }
  function about(one, counted) {
    const after = afterLast(one), kind = one.known?.chapters ? "chapters" : "volumes", newer = after?.here && !one.known.chapters ? partSpans(one, [after.here]) : { not: after?.here ? [after.here] : [], read: [] }, gap = (...text) => make("span", { class: "gap" }, ...text), fact = (...text) => make("span", { class: "facts" }, ...text);
    return [make("p", { class: "facts" }, [one.also, one.writers.length || one.artists.length ? null : one.author, holds(one)].filter(Boolean).join(" · ")), make("p", { class: "comic-missing" }, ...missingLines(one).filter(Boolean),
      ...(newer.not.length ? [gap(`Newer ${kind} in this language: ${spansName(newer.not)}`)] : []), ...(newer.read.length ? [fact(`Newer ones that you have read: ${spansName(newer.read)}`)] : []),
      ...(one.known?.edition && !one.missing.length ? [fact(`Complete, if it is the ${editionName(one)}`)] : []),
      ...(after?.original ? [fact(`The original edition has ${kind} ${spanName(after.original)} too${counted ? "" : ", not counted here"}`)] : []),
      ...(!after && (volumesOf(one).length || one.chapters.length) ? [fact("Whether more came out is not known")] : []))];
  }
  page.show = (same, language) => {
    const key = keyOf(same[0]), [first] = [...same].sort(COMIC_ORDER.most), address = new URLSearchParams(location.hash.split("?")[1]);
    if (address.get("series") !== key) {
      address.set("series", key);
      if (language && same.some((one) => one.language === language)) address.set("l", language);
      history.replaceState(null, "", `#comics?${address}`);
      $("#back").href = location.hash;
    }
    $("#comic-list").hidden = true;
    $("#comic-one").hidden = false;
    $("#comics-back").href = comicsBefore || `#comics${comicFrom ? "?" + comicFrom : ""}`;
    $("#comics-back").textContent = comicsBefore ? "← Back to Read" : new URLSearchParams(comicFrom).has("of") ? `← ${$("#comic-group-title").textContent}` : "← All comics";
    $("#comic-title").textContent = first.series;
    showOrigin(same);
    const tabs = new Map(), tab = (code) => { if (!tabs.has(code)) tabs.set(code, itemsOf(code ? same.filter((one) => one.language === code) : same, key, code)); return tabs.get(code); };
    const above = (code) => {
      const some = code ? same.filter((one) => one.language === code) : same;
      window.ComicGroups.tell(some[0] ?? first, Boolean(code && some.length));
      $("#comic-list-choice").replaceChildren(window.Lists.ofComic(some[0] ?? first));
      chooseAll(some);
      if (code) return some.flatMap((one) => about(one, false));
      return same.length === 1 ? about(first, true) : [];
    };
    $("#comic-volumes").replaceChildren(window.Completion.show(tab("").items, { inTab: (code) => tab(code).items, word: (code) => tab(code).unit, order: [VOLUMES, OTHER, CHAPTERS], above }),
      make("p", { class: "hint" }, tab("").unit === "title" ? "" : "\"Any\" counts what is known of the original and of all your languages. The tab of a language counts only what is known to be out in it, and the gaps between what you have. Another edition can be divided differently."));
  };
  function chooseAll(some) {
    const button = $("#comic-select"), mine = [...new Set(some.flatMap(partsOf).map((item) => byId.get(item.book)).filter(Boolean))];
    const choose = () => {
      const all = mine.every((book) => selected.has(book));
      button.textContent = `${all ? "Unselect" : "Select"} all ${short(mine.length)}`;
      return all;
    };
    button.hidden = !mine.length;
    button.onclick = () => { select(mine, !choose()); choose(); };
    choose();
  }
  function showOrigin(same) {
    const origin = $("#comic-origin"), said = $("#comic-origin-said"), [one] = same;
    origin.replaceChildren(...[...Object.entries(COMIC_ORIGINS), ["", "Not known"]].map(([value, name]) => make("option", { value }, name)));
    origin.value = one.origin;
    said.textContent = "";
    origin.onchange = async () => {
      const wanted = origin.value;
      said.textContent = "";
      if (!(await send("comic-origin", { id: one.id, origin: wanted }).catch(() => ({}))).kept) { origin.value = one.origin; return void (said.textContent = "This could not be saved. Close the library and open it again."); }
      for (const other of same) other.origin = wanted;
    };
  }
}
