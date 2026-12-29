"use strict";
const VERSION = "5019f962", FILES = ["app.js?v=5019f962", "articles.js?v=5019f962", "audiobooks.js?v=5019f962", "audiodiscover.js?v=5019f962", "authors.js?v=5019f962", "bookdiscover.js?v=5019f962", "bookseries.js?v=5019f962", "comics.js?v=5019f962", "comicseries.js?v=5019f962", "comictitles.js?v=5019f962", "comicviews.js?v=5019f962", "completion.js?v=5019f962", "discover.js?v=5019f962", "franchises.js?v=5019f962", "listen.js?v=5019f962", "lists.js?v=5019f962", "log.js?v=5019f962", "many.js?v=5019f962", "marks.js?v=5019f962", "menu.js?v=5019f962", "myarticles.js?v=5019f962", "narrators.js?v=5019f962", "pages.js?v=5019f962", "phone.js?v=5019f962", "places.js?v=5019f962", "publishers.js?v=5019f962", "reading.js?v=5019f962", "readnext.js?v=5019f962", "restart.js?v=5019f962", "review.js?v=5019f962", "reviewing.js?v=5019f962", "shell.css?v=5019f962", "shell.js?v=5019f962", "style.css?v=5019f962", "voices.js?v=5019f962"];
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
