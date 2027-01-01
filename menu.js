"use strict";
window.Menu = {};
{
  const menu = window.Menu, KEEP = "menu";
  const TABS = {
    search: { browse: [["#search", "Titles"], ["#series", "Series"], ["#authors", "Authors"], ["#publishers", "Publishers"], ["#inside", "Text inside the books"]] },
    books: {
      browse: [["#books", "Titles"], ["#series?in=books", "Series"], ["#franchises?in=books", "Franchises"], ["#authors?in=books", "Authors"], ["#publishers?in=books", "Publishers"], ["#translators?in=books", "Translators"]],
      read: [["#reads?in=books", "Now"], ["#reads?in=books&view=next", "Read next"], ["#reads?in=books&view=titles", "Titles"], ["#reads?in=books&view=series", "Series"], ["#reads?in=books&view=franchises", "Franchises"], ["#reads?in=books&view=authors", "Authors"]],
      discover: [["#discover", "Books"], ["#discover?view=series", "Series"], ["#discover?view=franchises", "Franchises"], ["#discover?view=authors", "Authors"]],
    },
    comics: {
      browse: [["#comics?view=titles", "Titles"], ["#comics", "Series"], ["#comics?view=franchises", "Franchises"], ["#comics?view=creators", "Creators"], ["#comics?view=publishers", "Publishers"], ["#comics?view=missing", "What is missing"]],
      read: [["#reads?in=comics", "Now"], ["#reads?in=comics&view=next", "Read next"], ["#reads?in=comics&view=titles", "Titles"], ["#reads?in=comics&view=series", "Series"], ["#reads?in=comics&view=franchises", "Franchises"], ["#reads?in=comics&view=creators", "Creators"]],
      discover: [["#comics?view=new", "Volumes"], ["#comics?view=discover", "Series"], ["#comics?view=find-franchises", "Franchises"], ["#comics?view=find-creators", "Creators"]],
    },
    audiobooks: {
      browse: [["#listen", "Titles"], ["#series?in=audiobooks", "Series"], ["#franchises?in=audiobooks", "Franchises"], ["#authors?in=audiobooks", "Authors"], ["#publishers?in=audiobooks", "Publishers"], ["#narrators?in=audiobooks", "Narrators"], ["#translators?in=audiobooks", "Translators"], ["#audible", "Compared with your sheet"]],
      read: [["#reads?in=audiobooks", "Now"], ["#reads?in=audiobooks&view=next", "Listen next"], ["#reads?in=audiobooks&view=titles", "Titles"], ["#reads?in=audiobooks&view=series", "Series"], ["#reads?in=audiobooks&view=franchises", "Franchises"], ["#reads?in=audiobooks&view=authors", "Authors"], ["#reads?in=audiobooks&view=narrators", "Narrators"]],
      discover: [["#audio-discover", "Titles"], ["#book-audio", "Of my books"], ["#audio-discover?view=series", "Series"], ["#audio-discover?view=franchises", "Franchises"], ["#audio-discover?view=authors", "Authors"], ["#audio-discover?view=narrators", "Narrators"], ["#audio-discover?view=translators", "Translators"], ["#discover?in=audiobooks", "Books that are also audiobooks"]],
    },
    articles: {
      browse: [["#articles", "Titles"], ["#articles?view=authors", "Authors"], ["#articles?view=journals", "Journals"]],
      read: [["#reads?in=articles", "Now"], ["#articles?read=yes&sort=read", "Titles"], ["#articles?view=authors&read=yes&sort=read", "Authors"], ["#articles?view=journals&read=yes&sort=read", "Journals"]],
      discover: [["#article-discover", "Titles"], ["#article-discover?view=authors", "Authors"], ["#article-discover?view=journals", "Journals"]],
    },
  };
  const SIDES = { browse: "Browse", read: "Read", discover: "Discover" }, nameOf = (side, tab) => (side === "read" && tab === "audiobooks" ? "Listen" : SIDES[side]);
  const COUNTS = { "#audible": "differ", "#comics?view=new": "fresh" };
  const read = (store) => { try { return JSON.parse(store.getItem(KEEP)) ?? {}; } catch { return {}; } };
  const now = read(sessionStorage), before = read(localStorage);
  let fresh = "", counted = false;
  function placeOf(hash) {
    const [page, text] = hash.slice(1).split("?"), query = new URLSearchParams(text), has = (...names) => names.some((name) => query.get(name)), view = query.get("view");
    const viewed = view ? `#${page}?view=${view}` : `#${page}`, within = query.get("in");
    if (page === "comics") return { tab: "comics", side: COMIC_FINDS.includes(view) ? "discover" : "browse", view: viewed, list: !has("series", "of") };
    if (page === "discover") return within === "audiobooks" ? { tab: "audiobooks", side: "discover", view: "#discover?in=audiobooks", list: true } : { tab: "books", side: "discover", view: viewed, list: true };
    if (page === "book-audio") return { tab: "audiobooks", side: "discover", view: "#book-audio", list: true };
    if (page === "audio-discover") return { tab: "audiobooks", side: "discover", view: viewed, list: true };
    if (page === "reads") return { tab: TABS[within]?.read ? within : "books", side: "read", view: `#reads?in=${within}${view ? `&view=${view}` : ""}`, list: true };
    if (page === "articles" && has("read")) {
      const kind = has("author") ? "authors" : has("journal") ? "journals" : view;
      return { tab: "articles", side: "read", view: `#articles?${kind ? `view=${kind}&` : ""}read=yes&sort=read`, list: !has("author", "journal") };
    }
    if (page === "articles") return { tab: "articles", side: "browse", view: has("author") ? "#articles?view=authors" : has("journal") ? "#articles?view=journals" : viewed, list: !has("author", "journal") };
    if (page === "article-discover") return { tab: "articles", side: "discover", view: ["authors", "journals"].includes(view) ? viewed : "#article-discover", list: !has("id", "name") };
    if (page === "books") return { tab: "books", side: "browse", view: "#books", list: true };
    if (["listen", "audible"].includes(page)) return { tab: "audiobooks", side: "browse", view: `#${page}`, list: !has("id", "book") };
    if ([...GROUP_VIEWS, "group"].includes(page)) {
      if (Object.hasOwn(PARTS, within ?? "")) return { tab: within, side: "browse", view: `#${page}?in=${within}`, list: page !== "group" };
      return page === "franchises" || has("franchise") ? { tab: "franchises" } : { tab: "search", side: "browse", view: `#${page}`, list: page !== "group" };
    }
    if (["search", "inside"].includes(page)) return { tab: "search", side: "browse", view: `#${page}`, list: true };
    return { tab: page };
  }
  function remember(hash) {
    const { tab, side, list } = placeOf(hash);
    if (!list || !TABS[tab].discover) return;
    const [page, text] = hash.split("?"), query = new URLSearchParams(text);
    now[`${tab} ${side}`] = hash;
    for (const name of ["q", "franchise", "creator"]) query.delete(name);
    before[`${tab} ${side}`] = page + (query.size ? `?${query}` : "");
    try {
      sessionStorage.setItem(KEEP, JSON.stringify(now));
      localStorage.setItem(KEEP, JSON.stringify(before));
    } catch { /* the tabs work without it */ }
  }
  function last(tab, side = "browse") {
    const known = now[`${tab} ${side}`] ?? before[`${tab} ${side}`], place = known && placeOf(known);
    return place && place.tab === tab && place.side === side && TABS[tab][side].some(([to]) => to === place.view) ? known : TABS[tab][side][0][0];
  }
  function withFilters(to, tab) {
    const [page, more] = to.slice(1).split("?"), query = new URLSearchParams(placeOf(location.hash || "#search").list ? location.hash.split("?")[1] : "");
    const words = query.get(page === "inside" ? "text" : "q")?.trim() || query.get(page === "inside" ? "q" : "text")?.trim();
    for (const name of ["q", "text", "sort", "in", "view", "role", "kind", "heard", ...(tab === "audiobooks" ? ["spoken"] : [])]) query.delete(name);
    if (tab !== "comics") query.delete("show");
    if (words) query.set(page === "inside" ? "text" : "q", page === "inside" ? words : words.replace(/["*]/g, ""));
    for (const [name, value] of new URLSearchParams(more)) query.set(name, value);
    return `#${page}${query.size && page !== "audible" ? `?${query}` : ""}`;
  }
  const counts = (to) => (COUNTS[to] ? make("span", { class: COUNTS[to] }, COUNTS[to] === "fresh" ? fresh : differing) : null);
  menu.show = (hash) => {
    const here = placeOf(hash || "#search"), { tab, side } = here, sides = TABS[tab], one = here.list === false && ["#listen", "#comics"].includes(here.view);
    for (const link of document.querySelectorAll("nav a")) {
      if (link.dataset.tab) link.href = last(link.dataset.tab);
      (link.dataset.tab ?? link.hash.slice(1)) === tab ? link.setAttribute("aria-current", "page") : link.removeAttribute("aria-current");
    }
    $("#rest").classList.toggle("on", Boolean($("#rest a[aria-current]:not([hidden])")));
    $("#rest").open = false;
    $("#menu").hidden = !sides || one;
    if ($("#menu").hidden) return;
    $("#menu-sides").hidden = !sides.discover;
    $("#menu-sides").replaceChildren(...(sides.discover ? Object.keys(SIDES) : []).map((name) =>
      make("a", { href: last(tab, name), "data-tab": tab, "data-side": name, ...(name === side ? { "aria-current": "true" } : {}) }, nameOf(name, tab), name === "discover" && tab === "comics" && side !== "discover" ? counts("#comics?view=new") : null)));
    $("#menu-views").replaceChildren(...sides[side].map(([to, name]) => make("a", { href: to, "data-carry": side === "browse" && tab !== "articles" ? tab : "", ...(to === here.view ? { "aria-current": "page" } : {}) }, name, counts(to))));
    if (tab === "audiobooks" && !counted) {
      counted = true;
      window.countDifferences();
    }
  };
  menu.newVolumes = (n) => {
    fresh = n ? ` (${n})` : "";
    for (const place of document.querySelectorAll("#menu .fresh")) place.textContent = fresh;
  };
  for (const what of ["pointerdown", "click"]) document.addEventListener(what, (event) => {
    const link = event.target.closest?.("a");
    if (!link) return;
    remember(location.hash);
    if (link.dataset.tab) link.href = last(link.dataset.tab, link.dataset.side);
    else if (link.dataset.carry) link.href = link.hasAttribute("aria-current") && location.hash ? location.hash : withFilters(link.dataset.to ??= link.getAttribute("href"), link.dataset.carry);
  }, true);
  addEventListener("hashchange", (event) => remember(new URL(event.oldURL).hash));
  addEventListener("pagehide", () => remember(location.hash));
  document.addEventListener("click", (event) => { if (!event.target.closest?.("#rest")) $("#rest").open = false; });
  document.addEventListener("keydown", (event) => { if (event.key === "Escape" && $("#rest").open) { $("#rest").open = false; $("#rest summary").focus(); } });
}
