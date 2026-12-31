"use strict";
const VERSION = "dda3d744", FILES = ["app.js?v=dda3d744", "articles.js?v=dda3d744", "audiobooks.js?v=dda3d744", "audiodiscover.js?v=dda3d744", "authors.js?v=dda3d744", "bookdiscover.js?v=dda3d744", "bookseries.js?v=dda3d744", "comics.js?v=dda3d744", "comicseries.js?v=dda3d744", "comictitles.js?v=dda3d744", "comicviews.js?v=dda3d744", "completion.js?v=dda3d744", "discover.js?v=dda3d744", "franchises.js?v=dda3d744", "listen.js?v=dda3d744", "lists.js?v=dda3d744", "log.js?v=dda3d744", "many.js?v=dda3d744", "marks.js?v=dda3d744", "menu.js?v=dda3d744", "myarticles.js?v=dda3d744", "narrators.js?v=dda3d744", "pages.js?v=dda3d744", "phone.js?v=dda3d744", "places.js?v=dda3d744", "publishers.js?v=dda3d744", "reading.js?v=dda3d744", "readnext.js?v=dda3d744", "restart.js?v=dda3d744", "review.js?v=dda3d744", "reviewing.js?v=dda3d744", "shell.css?v=dda3d744", "shell.js?v=dda3d744", "style.css?v=dda3d744", "voices.js?v=dda3d744"];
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
