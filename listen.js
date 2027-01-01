"use strict";
(() => {
const bar = $("#player"), page = $("#listen-text");
const SPEEDS = [0.6, 0.75, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2, 2.5, 3];
const JUMP = 15, KEEP = 10;
const LETTERS = 15.5;
let all = [], open = null, player = null, sentences = [], starts = [], track = null, spans = new Map(), shownChapter = -1, now = -1, word = -1;
let following = true, kept = -1, keptAt = 0, size = Number(localStorage.getItem("listening size")) || 20;
const clock = (seconds) => {
  const s = Math.max(0, Math.floor(seconds)), two = (n) => String(n).padStart(2, "0");
  return `${Math.floor(s / 3600)}:${two(Math.floor(s / 60) % 60)}:${two(s % 60)}`;
};
const roughly = window.roughTime = (seconds) => (seconds >= 3600 ? `${Math.floor(seconds / 3600)} h ${Math.round((seconds % 3600) / 60)} min` : `${Math.max(1, Math.round(seconds / 60))} min`);
const audiobooks = window.loadMade = async () => {
  const answered = await Places.load();
  all = Places.audiobooks;
  window.madeAudio = new Set(all.map((one) => byFile.get(one.book)).filter(Boolean));
  return answered;
};
function audiobookPlayer(id, start) {
  const sound = $("#sound");
  sound.src = `listen?id=${id}`;
  sound.currentTime = start;
  return {
    get time() { return sound.currentTime; },
    get at() { return Math.max(0, lastBegun(sentences, sound.currentTime + 0.02, (one) => one.start)); },
    get paused() { return sound.paused; },
    play: () => sound.play(),
    pause: () => sound.pause(),
    go(moment) { sound.currentTime = moment; },
    speed(rate) { sound.playbackRate = sound.defaultPlaybackRate = rate; },
    close: () => sound.pause(),
  };
}
function directPlayer(id, first) {
  let at = first, clip = new Audio(), next = new Audio(), going = false, rate = 1, turn = 0, there = false;
  const made = new Map();
  const address = (i) => new URLSearchParams({ id, chapter: sentences[i].chapter, sentence: sentences[i].number, voice: open.voice });
  const know = (i) => {
    if (!made.has(i)) {
      if (made.size > 40) made.delete(made.keys().next().value);
      made.set(i, fetch(`sentence.json?${address(i)}`).then((answer) => answer.json(), () => ({ problem: "This could not be fetched. Check the connection and try again. What is new in the app comes here when the laptop has sent it." })));
    }
    return made.get(i);
  };
  const load = (audio, i) => {
    if (audio.dataset.at !== `${i} ${open.voice}`) {
      audio.src = `sentence?${address(i)}`;
      audio.dataset.at = `${i} ${open.voice}`;
    }
    audio.playbackRate = audio.defaultPlaybackRate = rate;
  };
  const failed = (problem) => {
    going = there = false;
    made.delete(at);
    changed();
    $("#player-note").textContent = problem;
  };
  async function say() {
    const mine = ++turn, i = at;
    there = false;
    const since = Date.now();
    const waiting = setInterval(async () => {
      let state = "";
      try { ({ state } = await (await fetch("aloud-state.json")).json()); } catch { /* the sentence will say so */ }
      if (mine !== turn || there || !going) return clearInterval(waiting);
      const waited = Math.round((Date.now() - since) / 1000);
      $("#player-note").textContent = state === "ready" ? "One moment…" : waited < 20 ? "Starting the voice. This takes about 15 seconds…"
        : `Still starting the voice, ${waited} seconds so far. It takes longer while the computer is busy.`;
    }, 1000);
    const one = await know(i);
    clearInterval(waiting);
    if (mine !== turn || !going) return;
    if (!one.seconds) return failed(one.problem || "This sentence could not be read aloud.");
    $("#player-note").textContent = "";
    const { start } = sentences[i];
    Object.assign(sentences[i], { end: start + one.end, words: (one.words || []).map(([a, b, from, to]) => [a, b, start + from, start + to]) });
    if (clip.dataset.at !== `${i} ${open.voice}`) [clip, next] = [next, clip];
    next.pause();
    load(clip, i);
    clip.currentTime = 0;
    there = true;
    try { await clip.play(); } catch (error) { if (mine === turn && error.name !== "AbortError") return failed("The sound could not be played."); }
    if (mine !== turn || i + 1 >= sentences.length) return;
    const after = await know(i + 1);
    if (mine === turn && after.seconds) { load(next, i + 1); next.preload = "auto"; } else if (!after.seconds) made.delete(i + 1);
  }
  for (const audio of [clip, next]) {
    audio.addEventListener("ended", () => {
      if (audio !== clip || !going) return;
      if (at + 1 >= sentences.length) { going = false; there = false; return changed(); }
      at++;
      say();
    });
  }
  return {
    get time() { return sentences[at].start + (there ? clip.currentTime : 0); },
    get at() { return at; },
    get paused() { return !going; },
    play() {
      going = true;
      changed();
      if (there && !clip.ended) return clip.play();
      say();
    },
    pause() {
      going = false;
      clip.pause();
      if (!there) $("#player-note").textContent = "";
      changed();
    },
    go(moment) {
      const before = at, on = moment > this.time + 1;
      at = Math.max(0, lastBegun(sentences, moment + 0.02, (one) => one.start));
      if (on && at === before && at + 1 < sentences.length) at++;
      turn++;
      there = false;
      clip.pause();
      if (going) say();
    },
    speed(wanted) { rate = wanted; for (const audio of [clip, next]) audio.playbackRate = audio.defaultPlaybackRate = rate; },
    close() {
      going = false;
      turn++;
      for (const audio of [clip, next]) { audio.pause(); audio.removeAttribute("src"); }
    },
  };
}
const wantedNow = () => { const wanted = new URLSearchParams(location.hash.split("?")[1]); return wanted.get("id") ?? (wanted.get("book") ? `book ${wanted.get("book")}` : null); };
window.openListening = async () => {
  const id = wantedNow();
  $("#listen-shelf").hidden = Boolean(id);
  if (!id) {
    window.filterAudiobooks(new URLSearchParams(location.hash.split("?")[1]));
    $("#back").href = location.hash;
  }
  $("#reading").hidden = !id;
  if (id && open?.id === id) return comeBack(id);
  if (id) $("#listen-problem").textContent = "Opening…";
  const answered = await audiobooks();
  if (wantedNow() !== id || $("#listen").hidden) return;
  if (!answered) return void ($("#listen-problem").textContent = "This could not be fetched. Check the connection and try again. What is new in the app comes here when the laptop has sent it.");
  !id ? list() : id.startsWith("book ") ? openDirect(id) : openBook(id);
};
function list() {
  $("#listen-problem").textContent = "";
  const listed = new Set(all.map((one) => byFile.get(one.book)));
  const direct = Object.entries(Places.known).map(([file, place]) => ({ file, place, book: byFile.get(file) })).filter(({ book, place }) => book && place.listened && !listed.has(book))
    .sort((a, b) => b.place.heard - a.place.heard);
  $("#direct-list").replaceChildren(...direct.map(({ file, place, book }) => {
    const facts = [book.authors?.replaceAll("; ", ", "), languageName(book.language), `${Math.round(place.share * 100)}%`, open?.key === file && !player.paused ? "playing now" : ""];
    return make("li", {}, make("a", { class: "title", href: `#listen?book=${file}` }, book.title), make("span", { class: "facts" }, facts.filter(Boolean).join(" · ")),
      make("progress", { max: 1, value: place.share, "aria-label": `Heard of ${book.title}` }), resetButton(file, book.title));
  }));
  $("#direct").hidden = !direct.length;
  window.showAudiobooks(all, open && !open.guessed && !player.paused ? open.id : null);
  window.countDifferences();
}
const resetButton = window.resetListening = function (file, title, line = $("#listen-reset"), again = async () => { await audiobooks(); if (!$("#listen-shelf").hidden) list(); }) {
  const button = make("button", { type: "button", "aria-label": `Reset ${title}`, title: "Forget the place and start from the beginning next time" }, "Reset");
  button.addEventListener("click", async () => {
    const book = Places.keyOf(file), ids = Places.audiobooks.filter((one) => Places.keyOf(one.book) === book).map((one) => one.id);
    if (open?.key === book) {
      kept = player?.time ?? 0;
      player?.pause();
      close();
    }
    if (!(await send("listen-forget", { ids, book })).kept) return void (line.textContent = "This could not be reset. Close the library and open it again.");
    const undo = make("button", { type: "button" }, "Undo");
    undo.addEventListener("click", async () => {
      line.textContent = (await send("listen-forget", { book, undo: true })).kept ? "" : "This could not be undone.";
      again();
    });
    await again();
    line.replaceChildren(`${title} starts from the beginning again. `, undo);
    undo.focus();
  });
  return button;
};
const sentenceAt = (letter) => sentences[Math.max(0, lastBegun(starts, letter, (start) => start))];
const reached = () => (track.at === null ? null : sentenceAt(track.at));
async function comeBack(id) {
  follow();
  if (!player.paused || !(await audiobooks()) || open?.id !== id || !player.paused) return;
  const place = Places.known[open.key];
  if (!place || place.by !== "reading" || place.heard * 1000 <= keptAt) return;
  track = Places.follow(open.key, letters, open.language);
  kept = reached().start;
  go(kept);
  offer();
}
const offer = () => Places.ask($("#listen-other"), track, (letter) => { go(sentenceAt(letter).start); keep(); track.settle(); });
async function openBook(id) {
  const about = all.find((book) => book.id === id);
  close();
  if (!about) return void ($("#listen-problem").textContent = "This audiobook is not here any more.");
  let book;
  try { book = await (await fetch(`listen.json?id=${id}`)).json(); }
  catch { return void ($("#listen-problem").textContent = "The text of this audiobook could not be opened."); }
  if (wantedNow() !== id) return;
  take(book.chapters);
  const key = Places.keyOf(about.book);
  track = Places.follow(key, letters, about.language);
  const elsewhere = Places.known[key]?.heard > (about.heard ?? 0) + 1 ? reached() : null;
  const at = elsewhere?.start ?? about.at ?? 0;
  begin({ ...about, key, chapters: book.chapters }, about.length - at > 5 ? at : 0, (start) => audiobookPlayer(id, start));
}
async function openDirect(id) {
  const file = id.slice(5);
  close();
  let book;
  try { book = await (await fetch(`aloud.json?id=${file}`)).json(); } catch { book = { problem: "The text of this book could not be opened." }; }
  if (wantedNow() !== id) return;
  if (book.problem) return void ($("#listen-problem").textContent = book.problem);
  const slow = ["zh", "ja", "ko"].includes(book.language) ? 2.5 : 1;
  let start = 0;
  for (const chapter of book.chapters) {
    chapter.start = start;
    for (const one of chapter.sentences) {
      one.start = start;
      start += (one.text.length * slow) / LETTERS + 0.4;
      one.end = start;
    }
  }
  take(book.chapters);
  const about = byFile.get(file), key = Places.keyOf(file);
  track = Places.follow(key, letters, book.language);
  const liked = [voicesLiked[file], window.voiceFor?.(about ?? {})?.id].find((voice) => book.voices.some((one) => one.id === voice));
  const choices = (some) => some.map((voice) => make("option", { value: voice.id }));
  $("#direct-voice").replaceChildren(...(book.language ? choices(book.voices) : [make("option", { value: "" }, "Choose a voice in the book's language"),
    ...[...new Set(book.voices.map((voice) => voice.language))].map((language) => make("optgroup", { label: languageName(language) }, ...choices(book.voices.filter((voice) => voice.language === language))))]));
  $("#direct-voice").value = liked ?? (book.language ? book.voices[0]?.id ?? "" : "");
  $("#direct-voice").hidden = !book.voices.length;
  begin({ id, book: file, key, voices: book.voices, title: about?.title || book.title, language: book.language, length: start, chapters: book.chapters, voice: $("#direct-voice").value, guessed: true },
    (track.at === null || Places.known[key].share > 0.995 ? 0 : reached().start), (from) => directPlayer(file, Math.max(0, lastBegun(sentences, from + 0.02, (one) => one.start))));
  showDefault();
  if (!book.voices.length) $("#player-note").textContent = noVoice(book.language);
}
const noVoice = (language) => `There is no voice for ${languageName(language)} yet.`;
function showDefault() {
  const button = $("#voice-default"), now = open?.voices?.find((voice) => voice.id === open.voice);
  button.hidden = !now;
  for (const option of $("#direct-voice").querySelectorAll("option")) {
    const voice = open?.voices?.find((voice) => voice.id === option.value);
    if (voice) option.textContent = [voice.name, voice.gender, voice.note, voice.default && "default"].filter(Boolean).join(", ");
  }
  if (!now) return;
  button.disabled = now.default;
  button.textContent = now.default ? `Default for ${languageName(now.language)}` : `Make default for ${languageName(now.language)}`;
}
$("#voice-default").addEventListener("click", async () => {
  const book = open, now = book.voices.find((voice) => voice.id === book.voice);
  const done = await window.makeDefault(now.id);
  if (open !== book) return;
  if (!done) return void ($("#player-note").textContent = "This could not be saved. Close the library and open it again.");
  for (const voice of book.voices) if (voice.language === now.language) voice.default = voice === now;
  showDefault();
});
let voicesLiked = {};
try { voicesLiked = JSON.parse(localStorage.getItem("voices for books read aloud")) || {}; } catch { /* none yet */ }
$("#direct-voice").addEventListener("change", () => {
  const going = !player.paused, from = sentences[player.at].start;
  open.voice = voicesLiked[open.book] = $("#direct-voice").value;
  localStorage.setItem("voices for books read aloud", JSON.stringify(voicesLiked));
  showDefault();
  player.close();
  player = directPlayer(open.book, lastBegun(sentences, from + 0.02, (one) => one.start));
  player.speed(Number($("#speed").value));
  changed();
  if (going && open.voice) player.play();
});
let letters = "";
function take(chapters) {
  sentences = chapters.flatMap((chapter, i) => chapter.sentences.map((sentence, number) => ({ ...sentence, chapter: i, number })));
  const each = sentences.map((one) => lettersOf(one.text));
  let at = 0;
  starts = each.map((some) => (at += some.length) - some.length);
  letters = each.join("");
}
function begin(book, start, playerFrom) {
  open = book;
  $("#listen-problem").textContent = sentences.length ? "" : "This book has no text.";
  $("#listen-title").textContent = book.title;
  $("#listen-facts").textContent = [languageName(book.language), book.guessed ? "read aloud directly" : book.reader && `read by ${book.reader}`].filter(Boolean).join(" · ");
  const inLibrary = byFile.get(book.book);
  $("#listen-book").hidden = !inLibrary;
  if (inLibrary) $("#listen-book").href = bookLink(inLibrary);
  $("#listen-chapters").replaceChildren(...book.chapters.map((chapter, i) => {
    const link = make("a", { href: "#" }, chapter.title || `Part ${i + 1}`, make("small", {}, clock(chapter.start)));
    link.addEventListener("click", (event) => { event.preventDefault(); go(chapter.start); });
    return make("li", {}, link);
  }));
  page.lang = book.language ?? "";
  if (!sentences.length) return;
  bar.hidden = false;
  if (!book.guessed) $("#direct-voice").hidden = $("#voice-default").hidden = true;
  $("#place").max = book.length;
  kept = start;
  player = playerFrom(start);
  player.speed(Number($("#speed").value));
  if ("mediaSession" in navigator) navigator.mediaSession.metadata = new MediaMetadata({ title: book.title, artist: book.reader ?? "" });
  following = true;
  show(start);
  offer();
}
function close() {
  if (player) {
    keep();
    player.close();
  }
  open = player = null;
  changed();
  $("#player-note").textContent = "";
  sentences = [];
  shownChapter = now = -1;
  page.replaceChildren();
  $("#listen-chapters").replaceChildren();
  $("#listen-title").textContent = $("#listen-facts").textContent = "";
  bar.hidden = $("#listen-book").hidden = $("#listen-other").hidden = true;
}
function showChapter(i) {
  shownChapter = i;
  spans = new Map();
  const parts = [];
  let paragraph = null, part = null;
  for (let at = sentences.findIndex((one) => one.chapter === i); at >= 0 && sentences[at]?.chapter === i; at++) {
    const one = sentences[at];
    if (!part || one.paragraph !== paragraph) parts.push((part = make(one.heading ? "h3" : "p")));
    paragraph = one.paragraph;
    const span = make("span", { "data-at": at }, one.text);
    spans.set(at, span);
    part.append(span, ["zh", "ja"].includes(open.language) ? "" : " ");
  }
  page.replaceChildren(...parts);
  for (const [k, item] of [...$("#listen-chapters").children].entries())
    k === i ? item.firstChild.setAttribute("aria-current", "true") : item.firstChild.removeAttribute("aria-current");
}
function show(moment) {
  if (!player) return;
  const { at } = player;
  if (at !== now) {
    spans.get(now)?.classList.remove("now");
    now = at;
    word = -1;
    if (sentences[at].chapter !== shownChapter) showChapter(sentences[at].chapter);
    spans.get(at).classList.add("now");
    if (following) follow(!player.paused);
  }
  showWord(moment);
  $("#place").value = moment;
  const left = (open.length - moment) / Number($("#speed").value);
  $("#place").setAttribute("aria-valuetext", clock(moment));
  $("#clock").textContent = `${clock(moment)} of ${open.guessed ? "about " : ""}${clock(open.length)} · ${roughly(left)} left`;
}
function showWord(moment) {
  if (!CSS.highlights) return;
  const one = sentences[now], words = one.words || [];
  const at = moment < one.end ? lastBegun(words, moment + 0.02, (each) => each[2]) : -1;
  if (at === word) return;
  word = at;
  const text = spans.get(now)?.firstChild;
  if (at < 0 || !text) return void CSS.highlights.delete("word");
  const signs = Array.from(one.text), units = (n) => signs.slice(0, n).join("").length;
  const range = new Range();
  range.setStart(text, Math.min(units(words[at][0]), text.length));
  range.setEnd(text, Math.min(units(words[at][1]), text.length));
  CSS.highlights.set("word", new Highlight(range));
}
function follow(glides) {
  following = true;
  $("#follow").hidden = true;
  const span = spans.get(now);
  if (!span || $("#listen").hidden) return;
  const box = span.getBoundingClientRect(), bottom = innerHeight - bar.offsetHeight;
  if (box.top > 60 && box.bottom < bottom - bottom / 4) return;
  const far = box.top - bottom / 4, glide = glides === true && Math.abs(far) < innerHeight && !matchMedia("(prefers-reduced-motion: reduce)").matches;
  scrollTo({ top: scrollY + far, behavior: glide ? "smooth" : "auto" });
}
function letGo() {
  if (!open || $("#listen").hidden) return;
  following = false;
  $("#follow").hidden = false;
}
addEventListener("wheel", letGo, { passive: true });
addEventListener("touchmove", (event) => { if (!event.target.closest?.("#player")) letGo(); }, { passive: true });
function go(moment) {
  if (!player) return;
  player.go(Math.min(Math.max(0, moment), open.length));
  following = false;
  show(player.time);
  follow();
}
const step = (by) => {
  const back = by < 0 && player.time - sentences[now].start > 2 ? 0 : by;
  go(sentences[Math.min(Math.max(0, now + back), sentences.length - 1)].start);
};
async function play() {
  if (!player) return;
  if (!player.paused) return player.pause();
  if (open.guessed && !open.voice) return void ($("#player-note").textContent = $("#direct-voice").hidden ? noVoice(open.language) : "Choose a voice first.");
  if (open.length - player.time < 1) go(0);
  $("#player-note").textContent = "";
  try { await player.play(); } catch (error) {
    if (error.name !== "AbortError") $("#player-note").textContent = "The sound could not be played.";
  }
}
function keep() {
  if (!player || Math.abs(player.time - kept) < 1) return;
  kept = player.time;
  keptAt = Date.now();
  let text = "";
  for (let i = player.at; i < sentences.length && text.length < 240; i++) text += `${sentences[i].text} `;
  track.keep(starts[player.at], text, kept / open.length, "listening", open.guessed ? {} : { id: open.id, at: kept });
}
window.keepListening = () => keep();
window.playingNow = () => (player && !player.paused ? open.key : null);
$("#listen-book").addEventListener("click", () => { if (player && !player.paused) player.pause(); });
let running = false;
function frame() {
  if (!player || player.paused) return void (running = false);
  running = true;
  if (!$("#listen").hidden) show(player.time);
  requestAnimationFrame(frame);
}
function changed() {
  const going = Boolean(player) && !player.paused;
  $("#play").textContent = going ? "Pause" : "Play";
  if (going && !running) frame();
  if (!going) keep();
}
$("#sound").addEventListener("play", changed);
$("#sound").addEventListener("pause", changed);
$("#sound").addEventListener("seeked", () => { if (player && !open.guessed) { show(player.time); if (player.paused) keep(); } });
setInterval(() => { if (player && !player.paused && Date.now() - keptAt > KEEP * 1000) keep(); }, 2000);
window.quietBook = () => { if (player && !player.paused) player.pause(); };
addEventListener("pagehide", () => {
  keep();
  if (open?.guessed) fetch("quiet", { method: "POST", keepalive: true, headers: { "Content-Type": "application/json" }, body: "{}" }).catch(() => {});
});
page.addEventListener("click", (event) => {
  const span = event.target.closest("[data-at]");
  if (span && getSelection().isCollapsed) go(sentences[span.dataset.at].start);
});
$("#play").addEventListener("click", play);
$("#follow").addEventListener("click", follow);
$("#sentence-back").addEventListener("click", () => step(-1));
$("#sentence-on").addEventListener("click", () => step(1));
$("#seconds-back").addEventListener("click", () => go(player.time - JUMP));
$("#seconds-on").addEventListener("click", () => go(player.time + JUMP));
$("#place").addEventListener("input", () => go(Number($("#place").value)));
$("#speed").append(...SPEEDS.map((speed) => make("option", { value: speed }, `${speed}×`)));
$("#speed").value = localStorage.getItem("listening speed") || 1;
if (!$("#speed").value) $("#speed").value = 1;
$("#speed").addEventListener("change", () => {
  player?.speed(Number($("#speed").value));
  localStorage.setItem("listening speed", $("#speed").value);
  if (player) show(player.time);
});
function resize(by) {
  size = Math.min(40, Math.max(14, size + by));
  page.style.fontSize = `${size}px`;
  localStorage.setItem("listening size", size);
  if (by && following) follow();
}
resize(0);
$("#text-smaller").addEventListener("click", () => resize(-2));
$("#text-larger").addEventListener("click", () => resize(2));
addEventListener("keydown", (event) => {
  if (!player || $("#listen").hidden || $("#reading").hidden || event.ctrlKey || event.altKey || event.metaKey) return;
  if (event.target.closest?.("button, select, input, a")) return;
  const act = { " ": play, ArrowLeft: () => step(-1), ArrowRight: () => step(1) }[event.key];
  if (!act) return;
  event.preventDefault();
  act();
});
if ("mediaSession" in navigator) {
  const keys = { play, pause: play, seekbackward: () => go(player.time - JUMP), seekforward: () => go(player.time + JUMP), previoustrack: () => step(-1), nexttrack: () => step(1) };
  for (const [key, act] of Object.entries(keys)) navigator.mediaSession.setActionHandler(key, () => { if (player) act(); });
}
window.audiobooksOf = async (book) => {
  await audiobooks();
  return all.filter((one) => byFile.get(one.book) === book);
};
})();
