"use strict";
{
  const form = $("#heard-filters"), fields = form.elements, list = $("#heard-list");
  const KINDS = { series: "series", franchises: "franchise", authors: "author", narrators: "narrator", translators: "translator" };
  const isNew = (one) => !one.read && !one.here;
  const SHOW = {
    "": { "": ["New to me", (one) => isNew(one)], here: ["In my library, not read", (one) => one.here && !one.read], read: ["Read, perhaps in another language", (one) => one.read], all: ["The whole wishlist", () => true], hidden: ["Not for me", null] },
    others: { "": ["All", () => true], new: ["New to me", (group) => !group.read], known: ["Known to me", (group) => group.read > 0], hidden: ["Not for me", null] },
  };
  const stars = (one) => (one.readers ? `★ ${one.readers.toFixed(1)} (${many(one.raters, "rating")})` : null);
  const drawn = (one) => ((one.readers ?? 0) * (one.raters ?? 0) + 4.5 * 20) / ((one.raters ?? 0) + 20);
  const best = (some) => some.map((one) => one.points).sort((a, b) => b - a).slice(0, 3).reduce((sum, points, i) => sum + points * [1, 0.6, 0.4][i], 0);
  const fit = (group) => (group.voice ? 0.5 * best(group.fresh) + 0.15 * Math.min(group.read, 10) : best(group.fresh));
  const SORTS = {
    "": {
      "": ["Suggested for you", (a, b) => b.points - a.points], rating: ["Best rated", (a, b) => drawn(b) - drawn(a) || (b.raters ?? 0) - (a.raters ?? 0)], popular: ["Most rated", (a, b) => (b.raters ?? 0) - (a.raters ?? 0)],
      added: ["Last added", (a, b) => b.id - a.id], short: ["Shortest", (a, b) => (a.minutes ?? 1e6) - (b.minutes ?? 1e6)], long: ["Longest", (a, b) => (b.minutes ?? 0) - (a.minutes ?? 0)], title: ["Title", (a, b) => compare(a.title, b.title)],
    },
    others: { "": ["Suggested for you", (a, b) => fit(b) - fit(a)], most: ["Most titles", (a, b) => b.fresh.length - a.fresh.length || best(b.fresh) - best(a.fresh)], read: ["Most read by me", (a, b) => b.read - a.read || best(b.fresh) - best(a.fresh)], title: ["Name", (a, b) => compare(a.name, b.name)] },
  };
  const STEPS = 40;
  let now = null, shown = STEPS, asked = 0;
  const say = (text) => { $("#heard-problem").textContent = text; };
  const viewNow = () => fields.view.value;
  const wantedNow = () => new URLSearchParams([...new FormData(form)].filter(([, value]) => value));
  const address = (what) => { const query = new URLSearchParams(Object.entries(what).filter(([, value]) => value)).toString(); return query ? `#audio-discover?${query}` : "#audio-discover"; };
  const atAudible = (words) => outside(`https://www.audible.com/search?keywords=${encodeURIComponent(words)}`, "Search at Audible");
  const linked = (kind, ids) => ids.flatMap((id, i) => [i ? ", " : "", make("a", { href: address({ view: kind, q: now.groups[kind][id].name }) }, now.groups[kind][id].name)]);
  const spoken = (codes) => codes.filter((code) => code !== "?").map(languageName).join(", ");
  function state(one) {
    if (one.read) return `✓ Read${spoken(one.read_in) ? ` in ${spoken(one.read_in)}` : ""}`;
    if (one.here) return `✓ In your library${spoken(one.here_in) ? ` in ${spoken(one.here_in)}` : ""}`;
    return "";
  }
  function notForMe(kind, id, one, name, item, again) {
    const choose = (on) => send("book-choice", { kind: `audio-${kind}`, id, on });
    return button(one.hidden ? "Show it again" : "Not for me", async () => {
      const answer = await choose(!one.hidden);
      if (answer.problem) return say(answer.problem);
      one.hidden = !one.hidden;
      const undo = make("li", { class: "gone" }, `${name} is ${one.hidden ? "not shown any more" : "shown again"}. `, button("Undo", async () => {
        if ((await choose(!one.hidden)).problem) return;
        one.hidden = !one.hidden;
        undo.replaceWith(again());
      }));
      item().replaceWith(undo);
    });
  }
  function titleRow(one) {
    const [series] = one.series, [franchise] = one.franchises;
    const facts = [languageName(one.language), one.minutes ? window.roughTime(one.minutes * 60) : null, one.abridged ? "abridged" : null, one.category, one.price ? `price ${one.price}` : null].filter(Boolean).join(" · ");
    const item = make("li", { class: "find plain" }, make("div", {},
      make("span", { class: "title" }, one.title), one.subtitle ? make("span", { class: "facts" }, one.subtitle) : null,
      one.authors.length ? make("span", { class: "facts" }, ...linked("authors", one.authors)) : null,
      series ? make("span", { class: "facts" }, one.number ? `volume ${one.number} of ` : "part of ", make("a", { href: address({ view: "series", q: now.groups.series[series].name }) }, one.called)) : null,
      franchise ? make("span", { class: "facts" }, "from ", ...linked("franchises", [franchise])) : null,
      make("span", { class: "facts" }, facts),
      one.narrators.length ? make("span", { class: "facts" }, "read by ", ...linked("narrators", one.narrators.slice(0, 6)), one.narrators.length > 6 ? ` and ${one.narrators.length - 6} more` : "") : null,
      one.translators.length ? make("span", { class: "facts" }, "translated by ", ...linked("translators", one.translators)) : null,
      stars(one) ? make("span", { class: "facts" }, stars(one)) : null,
      state(one) ? make("span", { class: "good facts" }, state(one)) : null,
      !one.read && one.perhaps.length ? make("span", { class: "facts" }, `Perhaps read: ${one.perhaps.join(", ")}`) : null,
      ...(isNew(one) ? one.why.map((text) => make("p", { class: "why" }, text)) : [])),
    make("div", { class: "tools" }, outside(one.link, "Open at Audible"), notForMe("titles", one.asin, one, one.title, () => item, () => titleRow(one))));
    return item;
  }
  const spans = (numbers) => numbers.reduce((some, n) => (some.at(-1)?.[1] === n - 1 ? some.at(-1)[1] = n : some.push([n, n]), some), []).map(([from, to]) => (from === to ? from : `${from}–${to}`)).join(", ");
  function known(kind, group) {
    if (!group.read) return group.here ? `${many(group.here, kind === "narrators" || kind === "translators" ? "audiobook" : "book")} in your library, none read yet` : null;
    const rated = group.rating && kind !== "narrators" && kind !== "translators" ? `, which you gave ${group.rating} on average` : "";
    if (kind === "series") return group.volumes.length ? `You have read volume${group.volumes.length === 1 ? "" : "s"} ${spans(group.volumes)}` : `You have read ${many(group.read, "book")} of it`;
    return { franchises: `You have read ${many(group.read, "book")} of it`, authors: `You have read ${many(group.read, "book")} by them`, narrators: `You have read ${many(group.read, "audiobook")} with this voice`, translators: `You have read ${many(group.read, "audiobook")} translated by them` }[kind] + rated;
  }
  function groupRow(kind, group) {
    const some = [...group.some].sort((a, b) => (kind === "series" ? compare(a.language, b.language) || compare(a.number || "999", b.number || "999") : isNew(b) - isNew(a) || b.points - a.points));
    const line = (one) => make("li", {}, make("span", {}, `${kind === "series" && one.number ? `${one.number}. ` : ""}${one.title}`,
      make("span", { class: "facts" }, [languageName(one.language), one.minutes ? window.roughTime(one.minutes * 60) : null, kind === "authors" ? null : one.authors.map((id) => now.groups.authors[id].name).join(", "), stars(one)].filter(Boolean).join(" · ")),
      state(one) ? make("span", { class: "good" }, state(one)) : null), outside(one.link, "Audible"));
    const lines = some.map(line), told = known(kind, group), many_ = [...new Set(some.map((one) => one.language))].map(languageName);
    const writers = kind === "series" || kind === "franchises" ? [...new Set(some.flatMap((one) => one.authors))].slice(0, 4) : [];
    const own = { franchises: "franchise", narrators: "narrator", translators: "translator", authors: "author" }[kind];
    const item = make("li", { class: "find plain" }, make("div", {},
      make("span", { class: "title" }, group.name), writers.length ? make("span", { class: "facts" }, ...linked("authors", writers)) : null,
      make("span", { class: "facts" }, `${many(group.fresh.length, "new title")} on your wishlist${some.length > group.fresh.length ? ` and ${some.length - group.fresh.length} you have or have read` : ""} · ${many_.join(", ")}`),
      told ? make("p", { class: "why" }, told) : null,
      make("ul", { class: "volumes wishes" }, ...lines.slice(0, 6)),
      lines.length > 6 ? make("details", {}, make("summary", { class: "facts" }, `${lines.length - 6} more`), make("ul", { class: "volumes wishes" }, ...lines.slice(6))) : null),
    make("div", { class: "tools" }, own && (group.read || group.here) ? make("a", { href: `#group?${new URLSearchParams({ [own]: group.id, in: "audiobooks" })}` }, "What you have") : null, atAudible(group.name),
      notForMe(kind, group.id, now.groups[kind][group.id], group.name, () => item, () => groupRow(kind, group))));
    return item;
  }
  function fits(one, wanted, words, except) {
    const [from, to] = (wanted.get("length") ?? "").split("-"), hours = (one.minutes ?? 0) / 60, languages = wanted.getAll("l");
    return (except === "l" || !languages.length || languages.includes(one.language || NONE)) && (!wanted.get("fiction") || one.fiction === wanted.get("fiction"))
      && (except === "category" || !wanted.get("category") || one.category === wanted.get("category")) && (!wanted.get("rating") || one.readers >= Number(wanted.get("rating")))
      && (!wanted.get("length") || one.minutes && hours >= Number(from) && (!to || hours < Number(to))) && words.every((word) => one.text.includes(word));
  }
  function show() {
    const wanted = wantedNow(), view = viewNow(), words = plain(wanted.get("q") ?? "").split(/\s+/).filter(Boolean), show_ = wanted.get("show") ?? "", hiding = show_ === "hidden";
    const test = SHOW[view ? "others" : ""][show_]?.[1], order = (SORTS[view ? "others" : ""][wanted.get("sort") ?? ""] ?? SORTS[view ? "others" : ""][""])[1];
    const seen = (one) => (view ? !one.hidden : hiding ? one.hidden : !one.hidden && test(one));
    const offer = (name, key, text = (value) => value) => {
      const counts = new Map();
      for (const one of now.titles) if (one[key] && seen(one) && (!view || isNew(one)) && fits(one, wanted, view ? [] : words, name)) counts.set(one[key], (counts.get(one[key]) ?? 0) + 1);
      return [...counts].sort((a, b) => b[1] - a[1]).map(([value, n]) => [value, `${text(value)} (${n})`]);
    };
    const languages = offer("l", "language", languageName), chosen = wanted.getAll("l");
    for (const code of chosen) if (!languages.some(([value]) => value === code)) languages.push([code, `${languageName(code)} (0)`]);
    fillMany(form.querySelector("[data-name=l]"), languages, chosen);
    const subjects = offer("category", "category"), subject = wanted.get("category") ?? "";
    if (subject && !subjects.some(([value]) => value === subject)) subjects.push([subject, `${subject} (0)`]);
    fields.category.replaceChildren(...[["", "Any"], ...subjects].map(([value, text]) => make("option", { value }, text)));
    fields.category.value = subject;
    let found, count;
    if (!view) {
      found = now.titles.filter((one) => seen(one) && fits(one, wanted, words)).sort(order);
      const n = many(found.length, "title");
      count = { "": `${n} on your wishlist that you have not read and do not have in any language`, here: `${n} that ${found.length === 1 ? "is" : "are"} in your library, perhaps in another language`, read: `${n} that you have read, perhaps in another language`, all: `${n} on your wishlist`, hidden: `${n} not for you` }[show_];
    } else {
      const groups = new Map();
      for (const one of now.titles) if (!one.hidden && fits(one, wanted, [])) for (const id of one[view]) groups.get(id)?.push(one) ?? groups.set(id, [one]);
      found = [...groups].map(([id, some]) => {
        const about = now.groups[view][id], named = words.every((word) => plain(about.name).includes(word)), kept = named ? some : some.filter((one) => words.every((word) => one.text.includes(word)));
        return { ...about, id, named, voice: view === "narrators" || view === "translators", some: kept, fresh: kept.filter(isNew) };
      }).filter((group) => (hiding ? group.hidden && group.some.length : !group.hidden && group.fresh.length && test(group)));
      found.sort((a, b) => (words.length ? b.named - a.named : 0) || order(a, b) || compare(a.name, b.name));
      const what = view === "series" ? "series" : KINDS[view] + (found.length === 1 ? "" : "s");
      count = `${found.length.toLocaleString("en")} ${what} ${hiding ? "not for you" : `with new titles on your wishlist${{ new: ", of which you have read nothing", known: ", which you know" }[show_] ?? ""}`}`;
    }
    $("#heard-count").textContent = found.length ? count : "Nothing found. Try fewer words or filters.";
    $("#heard-hint").textContent = view === "translators" ? "Only Audible names translators, and only of some audiobooks." : view || show_ || wanted.get("sort") ? ""
      : "The first ones fit what you rated highest: the next volumes of your series, your authors and franchises, and what readers of your favourites liked.";
    list.replaceChildren(...found.slice(0, shown).map((one) => (view ? groupRow(view, one) : titleRow(one))));
    $("#heard-more").hidden = found.length <= shown;
  }
  async function load() {
    const mine = ++asked;
    if (!now) $("#heard-count").textContent = "Comparing your wishlist with what you have read…";
    let answer;
    try {
      const sent = await fetch("audio-discover.json");
      if (!sent.ok) throw new Error(sent.status);
      answer = await sent.json();
    } catch { return void ($("#heard-count").textContent = "This could not be fetched. Check the connection and try again. What is new in the app comes here when the laptop has sent it."); }
    if (mine !== asked) return;
    form.hidden = !answer.ready;
    if (!answer.ready) {
      now = null;
      $("#heard-new").hidden = false;
      return void ($("#heard-count").textContent = "Your Audible wishlist is not here yet.");
    }
    for (const one of answer.titles) {
      const names = Object.keys(KINDS).flatMap((kind) => one[kind].map((id) => answer.groups[kind][id].name));
      one.text = plain([one.title, one.subtitle, one.category, one.called, ...names].filter(Boolean).join(" "));
    }
    now = answer;
    $("#heard-from").textContent = `${many(now.titles.length, "title")} from your Audible wishlist, loaded on ${listedDay(now.day)}`;
    show();
  }
  form.addEventListener("submit", (event) => event.preventDefault());
  form.addEventListener("input", () => {
    history.replaceState(null, "", "#audio-discover?" + wantedNow());
    shown = STEPS;
    if (now) show();
  });
  form.addEventListener("reset", (event) => { event.preventDefault(); location.hash = address({ view: viewNow() }); });
  $("#heard-more").addEventListener("click", () => { shown += STEPS; show(); });
  $("#heard-update").addEventListener("click", () => { $("#heard-new").hidden = !$("#heard-new").hidden; });
  $("#heard-file").addEventListener("change", async () => {
    const file = $("#heard-file").files[0];
    if (!file) return;
    const text = await file.text();
    let answer = await send("audible-wishlist", { text });
    if (answer.fewer && confirm(`This file has ${many(answer.titles, "title")}, and the wishlist here has ${answer.before.toLocaleString("en")}. Use it anyway?`)) answer = await send("audible-wishlist", { text, fewer: true });
    $("#heard-file").value = "";
    if (answer.fewer) return;
    if (answer.problem) return say(answer.problem);
    $("#heard-new").hidden = true;
    await load();
    say(`${many(answer.titles, "title")} loaded: ${answer.added.toLocaleString("en")} new${answer.gone ? `, and ${answer.gone.toLocaleString("en")} that ${answer.gone === 1 ? "is" : "are"} no longer on it, which stay${answer.gone === 1 ? "s" : ""} in "Wishlist" until you remove ${answer.gone === 1 ? "it" : "them"} there` : ""}.`);
  });
  window.openAudioDiscover = (query) => {
    const wanted = new URLSearchParams(query), view = KINDS[wanted.get("view")] ? wanted.get("view") : "", kind = view ? "others" : "", options = (some) => Object.entries(some).map(([value, [text]]) => make("option", { value }, text));
    fields.show.replaceChildren(...options(SHOW[kind]));
    fields.sort.replaceChildren(...options(SORTS[kind]));
    const chosen = wanted.getAll("l"), subject = wanted.get("category") ?? "";
    fillMany(form.querySelector("[data-name=l]"), chosen.map((code) => [code, languageName(code)]), chosen);
    fields.category.replaceChildren(...["", ...(subject ? [subject] : [])].map((value) => make("option", { value }, value || "Any")));
    for (const field of fields) if (field.name && field.type !== "checkbox") {
      field.value = field.name === "view" ? view : wanted.get(field.name) ?? "";
      if (field.selectedIndex < 0) field.value = "";
    }
    fields.q.placeholder = view ? `Name of ${view === "series" ? "the series" : view === "franchises" ? "the franchise" : `the ${KINDS[view]}`}, or a title` : "Title, author, series, narrator or subject";
    say("");
    shown = STEPS;
    if (now) show();
    load();
  };
}
