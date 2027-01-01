"use strict";
{
  const HERE = new URL("./", location.href), API = "https://api.github.com/repos/", real = window.fetch.bind(window);
  const OWNER = location.hostname.endsWith(".github.io") ? location.hostname.split(".")[0] : location.hostname === "127.0.0.1" ? "someone" : null, REPO = `${OWNER}/library-marks`;
  const INDEX = "library.view", FILES = "library-view", AWAY = "This works only on the laptop.", PAGE = 40, DAY = 86400000;
  const GONE = "This part is not on the phone yet. Open the library on the laptop, and look again a while later.";
  const $ = (selector) => document.querySelector(selector), wait = (ms) => new Promise((done) => setTimeout(done, ms));
  const kept = (name) => { try { return localStorage[name]; } catch { return undefined; } };
  let key = kept("library.key") || null, index = null, open, opened = new Promise((done) => { open = done; });
  async function ask(path) {
    try { return await real(`${API}${REPO}/${path}`, { cache: "no-store", headers: { Accept: "application/vnd.github.raw+json", Authorization: `Bearer ${key}`, "X-GitHub-Api-Version": "2022-11-28" } }); }
    catch { return { ok: false, status: 0 }; }
  }
  const unpacked = (answer) => new Response(answer.body.pipeThrough(new DecompressionStream("gzip"))).json();
  async function file(sha) {
    const place = new URL(`view/${sha}`, HERE).href, store = await caches.open(FILES).catch(() => null), there = await store?.match(place);
    if (there) return unpacked(there);
    const answer = await ask(`git/blobs/${sha}`);
    if (!answer.ok) throw new Error(answer.status);
    const bytes = await answer.arrayBuffer();
    await store?.put(place, new Response(bytes)).catch(() => {});
    return unpacked(new Response(bytes));
  }
  async function tidy() {
    const now = new Set(Object.values(index.files).flatMap((one) => one.packs ?? [one.sha]).map((sha) => new URL(`view/${sha}`, HERE).href)), store = await caches.open(FILES);
    for (const one of await store.keys()) if (!now.has(one.url)) await store.delete(one);
  }
  async function ahead() {
    await wait(3000);
    const now = index, store = await caches.open(FILES);
    for (const sha of Object.values(now.files).flatMap((one) => one.packs ?? [one.sha])) {
      if (index !== now) return;
      const place = new URL(`view/${sha}`, HERE).href;
      if (await store.match(place)) continue;
      const answer = await ask(`git/blobs/${sha}`);
      if (!answer.ok) return;
      await store.put(place, new Response(await answer.arrayBuffer()));
    }
  }
  function packOf(id, packs) {
    let number = 2166136261;
    for (const byte of new TextEncoder().encode(id)) number = Math.imul(number ^ byte, 16777619) >>> 0;
    return number % packs;
  }
  async function load(name, id) {
    const one = index.files[name];
    if (!one) throw new Error(GONE);
    if (!one.packs) return file(one.sha);
    return (await file(one.packs[packOf(id, one.packs.length)]))[id];
  }
  const said = {}, tell = (who, text) => { said[who] = text; note(); };
  const marksOf = (name) => new Marks({ repo: REPO, key: () => key, file: name, changed() { still = null; }, status: (text) => { still = null; tell(name, text); } });
  const marks = marksOf("marks"), reviews = marksOf("reviews"), requests = marksOf("requests"), corrections = marksOf("corrections");
  let still = null;
  function waiting() {
    const all = { ...join(requests.books, requests.unsaved), ...join(corrections.books, corrections.unsaved) };
    return still ??= Object.entries(all).filter(([about, one]) => one.q && one.qt > (index?.done[about] ?? 0)).map(([, one]) => [one.q.path, one.q.body]);
  }
  const asked = (path, fits) => waiting().filter(([name, body]) => name === path && fits(body)).at(-1)?.[1];
  const QUEUE = {
    "book-wish": (b) => b.key, "book-choice": (b) => `${b.kind}|${b.key ?? b.id}`, "comic-wish": (b) => b.id, "comic-choice": (b) => `${b.what}|${b.id}`,
    follow: (b) => b.id, title: (b) => `${b.id}|${b.key}`, "read-next": (b) => `${b.id}|${b.done ? "done" : "aside"}`, "list-wish": (b) => `${b.list}|${b.key}`,
    "article-wish": (b) => b.id, "article-choice": (b) => b.id, "article-follow": (b) => b.id, "author-choice": (b) => b.id, "journal-choice": (b) => b.id,
    publisher: (b) => b.id, subtype: (b) => b.id, answer: (b) => b.keys.join("|"), wish: (b) => b.text.toLowerCase(), change: (b) => b.id,
  };
  const queue = (about, q, where = requests) => { where.change({ [about]: q }, "q"); still = null; };
  const SAYS = {
    publisher: (one, name, houses) => { const said = name === "-" ? null : name; return { publisher: said, publisher_from: "you", house: said && (houses[said] ?? said) }; },
    subtype: (one, kind) => ({ subtype: kind === "-" ? null : kind, subtype_from: "you" }),
  };
  const housesOf = (some) => Object.fromEntries(some.filter((one) => one.house).map((one) => [one.publisher, one.house]));
  async function choose(path, body) {
    if (path in SAYS) {
      const some = await load("books.json"), one = some.find((each) => each.id === body.id), said = body.name ?? body.subtype;
      if (!one) return { problem: AWAY };
      queue(`${path}|${body.id}`, said == null && one[`${path}_from`] !== "you" ? null : { path, body }, corrections);
      return said == null ? { [path]: one[path], [`${path}_from`]: one[`${path}_from`] === "you" ? null : one[`${path}_from`], ...(path === "publisher" ? { house: one.house } : {}) } : SAYS[path](one, said, housesOf(some));
    }
    if (path === "wish") {
      const lines = body.text.split("\n").map((line) => line.trim()).filter(Boolean);
      for (const text of lines) queue(`wish|${QUEUE.wish({ text })}`, { path, body: body.list ? { text, list: body.list } : { text } });
      return { added: lines.length, there: 0 };
    }
    if (path === "change") {
      if (!body.remove) return { problem: AWAY };
      const mine = lines().find((one) => one.id === body.id);
      if (mine) return queue(`wish|${QUEUE.wish({ text: mine.line })}`, null), {};
    }
    if (path.startsWith("book-") && ["books", "series"].includes(body.kind ?? "books")) {
      const name = (await numbers())[body.kind ?? "books"][body.id];
      if (!name) return { problem: AWAY };
      body = { ...body, key: name };
    }
    queue(`${path}|${QUEUE[path](body)}`, { path, body });
    return {};
  }
  let known = null;
  async function numbers() {
    if (known) return known;
    known = { books: {}, series: {} };
    for (const name of Object.keys(index.files).filter((one) => one.startsWith("book-discover-"))) {
      const { keys } = await load(name);
      for (const kind of ["books", "series"]) Object.assign(known[kind], keys[kind]);
    }
    return known;
  }
  const lines = () => waiting().filter(([path]) => path === "wish").map(([, body], i) => ({ id: 1e9 + i, line: body.text, state: "waiting", language: "", asin: null, lists: [body.list || "manual"], book: {}, options: [] }));
  const LATER = {
    "books.json"(now) {
      const some = waiting().filter(([path, body]) => path in SAYS && (body.name ?? body.subtype) != null);
      if (!some.length) return;
      const by = new Map(now.map((one) => [one.id, one])), houses = housesOf(now);
      for (const [path, body] of some) if (by.has(body.id)) Object.assign(by.get(body.id), SAYS[path](by.get(body.id), body.name ?? body.subtype, houses));
    },
    "wishes.json"(now) {
      const gone = new Set(waiting().filter(([path]) => path === "change").map(([, body]) => body.id));
      now.books = [...lines().reverse(), ...now.books.filter((one) => !gone.has(one.id))];
    },
    "authors.json"(now) { for (const one of now.authors) one.follow = asked("follow", (body) => body.id === one.id)?.on ?? one.follow; },
    "author.json"(now, id) {
      for (const one of [...now.works, ...now.aside, ...now.perhaps]) { const body = one.key && asked("title", (each) => each.id === id && each.key === one.key); if (body) one.mark = body.mark; }
    },
    "read-next.json"(now) {
      for (const one of now.series) {
        for (const field of ["aside", "done"]) one[field] = asked("read-next", (body) => body.id === one.id && Boolean(body.done) === (field === "done"))?.on ?? one[field];
        const wish = asked("list-wish", (body) => body.list === "next" && body.key === one.id);
        if (wish) one.wished = wish.on;
      }
    },
    "list.json"(now, id) { for (const one of now.items ?? []) one.wished = asked("list-wish", (body) => body.list === id && body.key === one.key)?.on ?? one.wished; },
    "new-volumes.json"(now) { for (const one of now.series ?? []) one.quiet = asked("comic-choice", (body) => body.what === "quiet" && body.id === one.id)?.on ?? one.quiet; },
    "audible.json"(now) {
      const done = waiting().filter(([path, body]) => path === "answer" && body.answer !== null).flatMap(([, body]) => body.keys);
      now.differences = now.differences.filter((one) => !done.some((each) => each.startsWith(`${one.asin} `)));
    },
    "book-audio.json"(now) { for (const one of now.editions ?? []) one.hidden = asked("book-choice", (body) => body.kind === "audio-books" && body.id === one.id)?.on ?? one.hidden; },
    "audio-discover.json"(now) {
      for (const [path, body] of waiting()) if (path === "book-choice" && body.kind.startsWith("audio-")) {
        const kind = body.kind.slice(6), one = kind === "titles" ? now.titles?.find((each) => each.asin === body.id) : now.groups?.[kind]?.[body.id];
        if (one) one.hidden = body.on;
      }
    },
  };
  for (const name of ["articles.json", "find-journals.json", "find-authors.json"]) LATER[name] = (now) => {
    const kind = { "articles.json": "article-choice", "find-journals.json": "journal-choice", "find-authors.json": "author-choice" }[name], part = now.articles ? "articles" : now.journals ? "journals" : "authors";
    for (const one of now[part]) {
      one.wished = asked("article-wish", (body) => body.id === one.id)?.on ?? one.wished;
      one.following = asked("article-follow", (body) => body.id === one.id)?.on ?? one.following;
    }
    now[part] = now[part].filter((one) => !asked(kind, (body) => body.id === one.id)?.on);
  };
  const fold = (text) => String(text ?? "").normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase();
  const OWN_WORDS = (one) => fold([one.title, one.subtitle, one.native, one.name, one.authors, one.series?.name, ...(one.also ?? []), ...(Array.isArray(one.series) ? one.series.map((each) => each.title) : []), ...(one.volumes?.map?.((each) => each.title) ?? []),
    ...(one.parts ?? []).flatMap((part) => part.volumes.map((each) => each.title)), ...(one.books ?? []).map((each) => each.title)].filter(Boolean).join(" "));
  async function suggestions(name, wanted) {
    const comics = name === "discover.json", view = wanted.get("view") ?? "", { rows, orders, keys } = await load(`${name.replace(".json", "")}-${view || "titles"}.json`);
    const has = (word) => wanted.get(word) ?? "", FIXED = comics ? ["show", "sort", "language"] : ["show", "sort", "fiction", "audio"];
    const fits = (one) => Object.entries(one.ask).every(([word, value]) => has(word) === value), points = (one) => Object.keys(one.ask).reduce((sum, word) => sum + { show: 100, audio: 50, sort: 10, language: 1, fiction: 1 }[word], 0);
    const list = orders.filter(fits).sort((a, b) => points(b) - points(a))[0], known = new Set(Object.keys(list.ask));
    const answer = structuredClone(list.answer), show = has("show"), left = FIXED.filter((word) => has(word) && !known.has(word));
    const words = fold(has("q")).split(/\s+/).filter(Boolean), number = (word) => Number(has(word)) || 0, all = (word) => wanted.getAll(word);
    const same = (body, one, kind) => (keys?.[kind]?.[one.id] ? body.key === keys[kind][one.id] : body.id === one.id);
    const refused = (one) => asked(comics ? "comic-choice" : "book-choice", (body) => (comics ? body.what === (view || "hidden") : body.kind === (view || "books")) && same(body, one, view || "books"))?.on;
    const wish = (one) => { if (one) one.wished = asked(comics ? "comic-wish" : "book-wish", (body) => same(body, one, "books"))?.on ?? one.wished; };
    const good = (one) => words.every((word) => (one.words ??= OWN_WORDS(one)).includes(word))
      && all("genre").every((each) => one.genres?.includes(each)) && all("tag").every((each) => one.tags?.includes(each)) && !all("without").some((each) => one.genres?.includes(each)) && all("subject").every((each) => one.subjects?.includes(each))
      && (!has("rating") || (one.rating ?? 0) >= number("rating")) && (!has("raters") || (one.raters ?? 0) >= number("raters")) && (!has("from") || (one.year ?? 0) >= number("from"))
      && (!has("status") || one.status === has("status")) && (!has("role") || one.role === has("role")) && (!has("language") || known.has("language") || has("language") === "any" || view || (one.language || "en").startsWith(has("language")))
      && (!has("franchise") || one.of?.includes(has("franchise"))) && (!has("creator") || one.by?.includes(has("creator")));
    let found = list.ids.map((id) => rows[id]);
    if (comics && !view && (has("franchise") || has("creator"))) {
      const kind = has("franchise") ? "franchises" : "creators", id = has("franchise") || has("creator"), group = (await load(`discover-${kind}.json`)).rows[id], theirs = new Set(group?.series.map((one) => one.id));
      found = Object.values(rows).filter((one) => theirs.has(one.id)).map((one) => ({ ...one, of: [id], by: [id] }));
      Object.assign(answer, { of: group?.name ?? "", also: group?.also ?? [] });
    }
    const before = found.length;
    found = found.filter(good);
    const fitting = found.length;
    found = found.filter((one) => show === "hidden" ? refused(one) !== false : !refused(one));
    const top = !view && number("top");
    if (top && comics) { const most = new Set([...found].sort((a, b) => b.raters - a.raters).slice(0, top)); found = found.filter((one) => most.has(one)); }
    const narrower = fitting < before || top || left.length > 0 || has("franchise") || has("creator"), at = number("at"), some = found.slice(at, at + PAGE);
    const counted = (field) => { const n = new Map(); for (const one of found) for (const each of one[field] ?? []) n.set(each, (n.get(each) ?? 0) + 1); return [...n].sort((a, b) => b[1] - a[1]); };
    for (const one of some) {
      delete one.words;
      for (const each of comics ? [one, ...(view ? one.series : [])] : [one, one.next, ...(one.books ?? [])]) wish(each);
      one.hidden = show === "hidden";
    }
    const total = narrower || at || found.length <= PAGE ? found.length : list.answer.total - (fitting - found.length);
    const spoken = new Map(); for (const one of found) if (one.language) spoken.set(one.language.slice(0, 2), (spoken.get(one.language.slice(0, 2)) ?? 0) + 1);
    return { ...answer, total, [comics && !view ? "series" : "found"]: some, genres: counted("genres"), tags: counted("tags"), subjects: counted("subjects"), languages: [...spoken] };
  }
  const theirs = () => join(marks.books, marks.unsaved);
  function state() {
    const all = Object.entries(theirs());
    return { marked: all.filter(([, one]) => one.m).map(([id]) => id), sent: all.filter(([, one]) => one.s).map(([id]) => id), problem: "" };
  }
  async function mark({ what, books }) {
    const own = await load("own.json"), now = theirs(), wanted = new Set(books), chosen = [];
    for (const [id, files] of Object.entries(own)) {
      if (!wanted.has(id) && !files.some((each) => wanted.has(each))) continue;
      const known = files.filter((each) => now[each]);
      chosen.push(...(what === "mark" ? (known.length ? known : files).slice(0, 1) : known));
    }
    const today = new Date(), day = [today.getFullYear(), today.getMonth() + 1, today.getDate()].map((n) => String(n).padStart(2, "0")).join("-"), all = (value) => Object.fromEntries(chosen.map((id) => [id, value]));
    if (chosen.length && what !== "gone") marks.change(all(what === "mark" ? 1 : 0), "m");
    if (chosen.length && ["sent", "gone"].includes(what)) marks.change(all(what === "sent" ? day : 0), "s");
    return state();
  }
  const STILL = {
    "updating.json": { run: "phone", renewed: false }, "copying.json": { running: false, folder: "" }, "checking.json": { running: false, command: "", step: "", problem: "" }, "import.json": { files: [] },
    "selections.json": {}, "voices.json": { voices: [], lists: {} }, "comics-update.json": { running: false, step: "", problem: "" }, "aloud-state.json": { state: "" },
    "contents.json": { problem: "Books can be opened only on the laptop." }, "comic.json": { problem: "Comics can be opened only on the laptop." }, "listen.json": { problem: "Audiobooks can be played only on the laptop." }, "aloud.json": { problem: "Books are read aloud only on the laptop." },
  };
  const NONE = { "article-names.json": { people: [], problem: AWAY }, "list-choices.json": { titles: [] } };
  async function answer(name, wanted) {
    if (name in STILL) return STILL[name];
    if (name in NONE) return NONE[name];
    if (name === "phone.json") return state();
    if (name === "reviews.json") {
      const now = await load(name), all = Object.entries(join(reviews.books, reviews.unsaved));
      return { ...now, answers: Object.fromEntries(all.filter(([, one]) => one.v != null).map(([id, one]) => [id, one.v])) };
    }
    if (["discover.json", "book-discover.json"].includes(name)) return suggestions(name, wanted);
    const id = wanted.get("id") ?? wanted.get("list");
    let from = name, only = "";
    if (["articles.json", "find-journals.json", "find-authors.json"].includes(name)) {
      const view = wanted.get("view");
      from = name === "articles.json" && view !== "follow" ? name : `${name}?view=${view}`;
      only = view === "follow" && wanted.get("author");
      if (name === "articles.json" && !["follow", null].includes(view) || wanted.get("q")) return { total: 0, articles: [], journals: [], authors: [], subjects: [], away: {}, since: 0, problem: "New searches for articles work only on the laptop. The suggestions and the authors you follow are here." };
      if (Number(wanted.get("page")) > 1) return { total: 0, articles: [], problem: "" };
    }
    const now = await load(from, id);
    if (now === undefined) throw new Error(GONE);
    if (only) { const who = new Set((await load("article-people.json")).people.find((one) => one.id === only)?.ids); now.articles = now.articles.filter((one) => one.people.some((each) => who.has(each))); now.total = now.articles.length; }
    if (name === "author.json" && !wanted.has("missing") && !(await load("authors.json")).authors.find((one) => one.id === id)?.read) Object.assign(now, { works: now.works.filter((one) => one.books.length || one.read.length), aside: now.aside.filter((one) => one.books.length || one.read.length), perhaps: [] });
    LATER[name]?.(now, id);
    return now;
  }
  async function post(name, body) {
    if (name === "phone") return mark(body);
    if (name === "review") {
      reviews.change(body.answers, "v");
      await reviews.sync();
      return { github: !reviews.waiting() };
    }
    if (name in QUEUE) return choose(name, body);
    say(AWAY);
    return { problem: AWAY };
  }
  window.fetch = async (input, options = {}) => {
    const url = new URL(input.url ?? input, location.href), name = url.pathname.startsWith(HERE.pathname) ? url.pathname.slice(HERE.pathname.length) : "";
    if (url.origin !== HERE.origin || options.method !== "POST" && !name.endsWith(".json")) return real(input, options);
    await opened;
    const now = options.method === "POST" ? await post(name, JSON.parse(options.body)) : await answer(name, url.searchParams);
    return { ok: true, status: 200, json: async () => now, headers: new Headers({ "Content-Type": "application/json" }) };
  };
  const WRONG = { 401: "GitHub does not accept this key. It may be mistyped, expired or removed.", 403: "This key cannot open the library. Check that it has access to the right repository." };
  async function newest() {
    const answer = await ask("contents/view.json?ref=phone-view");
    if (!answer.ok) return answer.status;
    const now = await answer.json();
    return now.format === 1 ? now : 404;
  }
  function take(now) {
    index = now;
    still = null;
    try { localStorage[INDEX] = JSON.stringify(now); } catch { /* the phone may be full */ }
  }
  async function pictures() {
    try {
      const store = await caches.open("library-key");
      await store.put(new URL("key", HERE).href, new Response(key));
      await navigator.serviceWorker.register("sw.js");
      if (!navigator.serviceWorker.controller) await Promise.race([new Promise((done) => navigator.serviceWorker.addEventListener("controllerchange", done, { once: true })), wait(4000)]);
    } catch { /* the page works without pictures */ }
  }
  async function start() {
    let before = null;
    try { before = JSON.parse(kept(INDEX) ?? "null"); } catch { /* as if it was not there */ }
    const asking = newest(), now = await (before ? Promise.race([asking, wait(2500)]) : asking);
    if (typeof now === "object") take(now);
    else if (WRONG[now] || !before) return now || "none";
    else index = before;
    if (now === undefined) asking.then((later) => { if (typeof later === "object" && later.made !== index.made) renewed(later); });
    await Promise.all([pictures(), Promise.race([Promise.all([marks.sync(), reviews.sync(), requests.sync(), corrections.sync()]), wait(2500)])]);
    looked = Date.now();
    open();
    note();
    refused().catch(() => {});
    tidy().then(ahead).catch(() => {});
    navigator.storage?.persist?.().catch(() => {});
    return "";
  }
  function renewed(later) {
    const line = $("#phone-renewed");
    line.replaceChildren("The laptop has sent newer data. ", Object.assign(document.createElement("button"), { type: "button", textContent: "Show it", onclick: () => { take(later); location.reload(); } }));
    line.hidden = false;
  }
  const ABOUT = { publisher: "Publisher", subtype: "Sub-type", wish: "Wish", change: "Wish", "book-wish": "Wish", "comic-wish": "Wish", "article-wish": "Wish", "list-wish": "Wish", follow: "Follow", "article-follow": "Follow" }, SEEN = "library.refused";
  async function refused() {
    const box = $("#phone-refused"), all = { ...requests.books, ...corrections.books }, now = index.refused ?? {};
    let seen = {};
    try { seen = JSON.parse(kept(SEEN) ?? "{}"); } catch { /* as if nothing was seen */ }
    const some = Object.entries(now).filter(([about, one]) => seen[about] !== one.at && !(all[about]?.qt > one.at));
    if (!some.length) return void (box.hidden = true);
    const titles = new Map((await load("books.json").catch(() => [])).map((one) => [one.id, one.title]));
    const told = ([about, one]) => {
      const body = all[about]?.q?.body ?? {}, what = body.text ?? titles.get(body.id) ?? body.key?.split("|").at(-1);
      return Object.assign(document.createElement("li"), { textContent: `${ABOUT[about.split("|")[0]] ?? "Choice"}${what ? `, ${what}` : ""}: ${one.problem}` });
    };
    const list = document.createElement("ul"), ok = Object.assign(document.createElement("button"), { type: "button", textContent: "OK" });
    list.append(...some.map(told));
    ok.addEventListener("click", () => {
      try { localStorage[SEEN] = JSON.stringify(Object.fromEntries(Object.entries(now).map(([about, one]) => [about, one.at]))); } catch { /* the phone may be full */ }
      box.hidden = true;
    });
    box.replaceChildren(Object.assign(document.createElement("p"), { textContent: some.length === 1 ? "The laptop could not do one thing you chose here:" : `The laptop could not do ${some.length} things you chose here:` }), list, ok);
    box.hidden = false;
  }
  let looked = 0;
  async function look() {
    if (document.hidden || !index) return;
    for (const one of [marks, reviews, requests, corrections]) one.sync();
    if (Date.now() - looked < 60000) return;
    looked = Date.now();
    const later = await newest();
    if (typeof later === "object" && later.made !== index.made) renewed(later);
  }
  function note() {
    const place = $("#phone-note");
    if (!place || !index) return;
    const n = waiting().length, unsaved = Object.values(said).find((text) => text !== "Saved"), made = new Date(index.made), days = Math.floor((Date.now() - index.made) / DAY);
    place.textContent = [`As the laptop sent it on ${made.toLocaleString("en-GB", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" })}${days > 6 ? `, ${days} days ago` : ""}.`,
      n ? `${n} ${n === 1 ? "choice waits" : "choices wait"} for the laptop: it takes them over when the library is open there.` : "", unsaved ?? ""].filter(Boolean).join(" ");
  }
  function say(text) {
    const box = $("#phone-said");
    box.textContent = text;
    box.hidden = false;
    clearTimeout(say.timer);
    say.timer = setTimeout(() => { box.hidden = true; }, 4000);
  }
  async function forget() {
    for (const name of ["library-key", "library-pictures", FILES, "library-covers"]) await caches.delete(name).catch(() => {});
    for (const name of Object.keys(localStorage)) if (name.startsWith("library.")) localStorage.removeItem(name);
    location.reload();
  }
  document.addEventListener("DOMContentLoaded", async () => {
    document.documentElement.classList.add("phone");
    const setup = $("#phone-setup"), bad = $("#phone-bad"), drop = $("#phone-forget");
    const problem = (what) => {
      setup.hidden = false;
      document.body.classList.add("closed");
      bad.textContent = WRONG[what] ?? (what === 404 ? "The laptop has not sent the library yet, or this key does not have the access it needs. Open the library on the laptop and look again a while later. Until then, your books to mark are below." : "GitHub cannot be reached. Check the connection and try again.");
    };
    drop.addEventListener("click", () => {
      if (drop.dataset.sure) return void forget();
      drop.dataset.sure = "1";
      drop.textContent = [marks, reviews, requests, corrections].some((one) => one.waiting()) ? "Some choices are not saved yet. Tap again to remove the key anyway" : "Tap again to remove the key";
    });
    setup.addEventListener("submit", async (event) => {
      event.preventDefault();
      const field = $("#phone-key"), before = key;
      key = field.value.trim() || key;
      bad.textContent = "";
      if (!key) return;
      const what = await start();
      if (what) { problem(what); if (WRONG[what]) key = before; else localStorage["library.key"] = key; return; }
      localStorage["library.key"] = key;
      field.value = "";
      setup.hidden = true;
      document.body.classList.remove("closed");
    });
    document.addEventListener("click", (event) => {
      const link = event.target.closest?.('a[href^="#pages"], a[href^="#listen?"], a[href*="file?id="], a[href^="#book?"][href*="from="]');
      if (!link || link.dataset.tab) return;
      const query = new URLSearchParams(link.hash.split("?")[1]);
      if (link.hash.startsWith("#listen") && !query.has("id") && !query.has("book")) return;
      event.preventDefault();
      say("Books, comics and audiobooks can be opened only on the laptop.");
    }, true);
    for (const form of document.querySelectorAll('main form[id$="filters"]')) {
      const row = form.querySelector(".row");
      if (!row || row.children.length < 4) continue;
      const fold = Object.assign(document.createElement("button"), { type: "button", className: "phone-fold" });
      const count = () => setTimeout(() => {
        const set = [...row.querySelectorAll("select, input[type=number], details.many")].filter((one) => !one.closest("[hidden]") && (one.matches("select") ? one.selectedIndex > 0 : one.matches("details") ? one.classList.contains("on") : one.value)).length;
        fold.textContent = `${form.classList.contains("folded") ? "▸" : "▾"} Filters and order${set ? ` (${set} set)` : ""}`;
        fold.setAttribute("aria-expanded", !form.classList.contains("folded"));
      }, 0);
      form.classList.add("folded");
      row.before(fold);
      fold.addEventListener("click", () => { form.classList.toggle("folded"); count(); });
      for (const what of ["change", "reset"]) form.addEventListener(what, count);
      addEventListener("hashchange", () => setTimeout(count, 200));
      opened.then(() => setTimeout(count, 500));
      count();
    }
    if (!OWNER) return void problem(0);
    if (!key) { setup.hidden = false; document.body.classList.add("closed"); return; }
    const what = await start();
    if (what) problem(what);
  });
  document.addEventListener("visibilitychange", look);
  addEventListener("online", look);
}
