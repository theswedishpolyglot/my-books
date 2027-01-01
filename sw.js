"use strict";
const VERSION = "ee7be008", FILES = ["app.js?v=ee7be008", "articles.js?v=ee7be008", "audiobooks.js?v=ee7be008", "audiodiscover.js?v=ee7be008", "authors.js?v=ee7be008", "bookaudio.js?v=ee7be008", "bookdiscover.js?v=ee7be008", "bookseries.js?v=ee7be008", "comics.js?v=ee7be008", "comicseries.js?v=ee7be008", "comictitles.js?v=ee7be008", "comicviews.js?v=ee7be008", "completion.js?v=ee7be008", "discover.js?v=ee7be008", "franchises.js?v=ee7be008", "listen.js?v=ee7be008", "lists.js?v=ee7be008", "log.js?v=ee7be008", "many.js?v=ee7be008", "marks.js?v=ee7be008", "menu.js?v=ee7be008", "myarticles.js?v=ee7be008", "narrators.js?v=ee7be008", "pages.js?v=ee7be008", "phone.js?v=ee7be008", "places.js?v=ee7be008", "publishers.js?v=ee7be008", "reading.js?v=ee7be008", "readnext.js?v=ee7be008", "restart.js?v=ee7be008", "review.js?v=ee7be008", "reviewing.js?v=ee7be008", "shell.css?v=ee7be008", "shell.js?v=ee7be008", "style.css?v=ee7be008", "voices.js?v=ee7be008"];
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
