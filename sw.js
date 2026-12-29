"use strict";
const VERSION = "bc1eb5e6", FILES = ["app.js?v=bc1eb5e6", "articles.js?v=bc1eb5e6", "audiobooks.js?v=bc1eb5e6", "audiodiscover.js?v=bc1eb5e6", "authors.js?v=bc1eb5e6", "bookdiscover.js?v=bc1eb5e6", "bookseries.js?v=bc1eb5e6", "comics.js?v=bc1eb5e6", "comicseries.js?v=bc1eb5e6", "comictitles.js?v=bc1eb5e6", "comicviews.js?v=bc1eb5e6", "completion.js?v=bc1eb5e6", "discover.js?v=bc1eb5e6", "franchises.js?v=bc1eb5e6", "listen.js?v=bc1eb5e6", "lists.js?v=bc1eb5e6", "log.js?v=bc1eb5e6", "many.js?v=bc1eb5e6", "marks.js?v=bc1eb5e6", "menu.js?v=bc1eb5e6", "myarticles.js?v=bc1eb5e6", "narrators.js?v=bc1eb5e6", "pages.js?v=bc1eb5e6", "phone.js?v=bc1eb5e6", "places.js?v=bc1eb5e6", "publishers.js?v=bc1eb5e6", "reading.js?v=bc1eb5e6", "readnext.js?v=bc1eb5e6", "restart.js?v=bc1eb5e6", "review.js?v=bc1eb5e6", "reviewing.js?v=bc1eb5e6", "shell.css?v=bc1eb5e6", "shell.js?v=bc1eb5e6", "style.css?v=bc1eb5e6", "voices.js?v=bc1eb5e6"];
const PAGE = `library-page-${VERSION}`, PICTURES = "library-pictures", KEY = "library-key";
const HERE = new URL("./", location.href), OWNER = HERE.hostname.endsWith(".github.io") ? HERE.hostname.split(".")[0] : "someone";
addEventListener("install", (event) => event.waitUntil(caches.open(PAGE).then((store) => store.addAll(["./", ...FILES])).then(() => skipWaiting())));
addEventListener("activate", (event) => event.waitUntil((async () => {
  for (const name of await caches.keys()) if (name.startsWith("library-page-") && name !== PAGE) await caches.delete(name);
  await clients.claim();
})()));
const none = (status) => new Response(null, { status });
async function picture(path) {
  const store = await caches.open(PICTURES), place = new URL(path, HERE).href, kept = await store.match(place);
  if (kept) return kept;
  const key = await (await (await caches.open(KEY)).match(new URL("key", HERE).href))?.text();
  if (!key) return none(404);
  let answer;
  try {
    answer = await fetch(`https://api.github.com/repos/${OWNER}/library-marks/contents/${path}?ref=phone-view`, { cache: "no-store",
      headers: { Accept: "application/vnd.github.raw+json", Authorization: `Bearer ${key}`, "X-GitHub-Api-Version": "2022-11-28" } });
  } catch { return none(504); }
  if (!answer.ok) return none(answer.status);
  const made = new Response(await answer.arrayBuffer(), { headers: { "Content-Type": "image/webp" } });
  await store.put(place, made.clone()).catch(() => {});
  return made;
}
async function page(request) {
  const kept = await (await caches.open(PAGE)).match(HERE.href), newest = fetch(request);
  if (!kept) return newest;
  newest.catch(() => {});
  return Promise.race([newest.catch(() => kept), new Promise((done) => setTimeout(() => done(kept.clone()), 3000))]);
}
addEventListener("fetch", (event) => {
  const { request } = event, url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== HERE.origin || !url.pathname.startsWith(HERE.pathname)) return;
  const name = url.pathname.slice(HERE.pathname.length), id = url.searchParams.get("id") ?? "";
  if (name === "cover") return event.respondWith(/^[0-9a-f]{12}$/.test(id) ? picture(`covers/${id.slice(0, 2)}/${id}.webp`) : none(404));
  if (name === "author-picture") return event.respondWith(/^[\w-]+$/.test(id) ? picture(`faces/${id}.webp`) : none(404));
  if (!name || name === "index.html") return event.respondWith(page(request));
  if (FILES.includes(name + url.search)) event.respondWith(caches.open(PAGE).then((store) => store.match(request)).then((kept) => kept ?? fetch(request)));
});
