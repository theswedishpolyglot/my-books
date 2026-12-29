"use strict";
(() => {
const SPEED = 15.5;
const HOUR = 31e6;
const MAKING = 6, SLOWLY = 40;
const remembered = (name) => { try { return JSON.parse(localStorage.getItem(name)) || {}; } catch { return {}; } };
const picked = remembered("voices");
const player = new Audio(), openLanguages = new Set();
let voices = [], voicesOfLists = {}, playing = null;
const offered = (book) => (book.language ? voices.filter((voice) => voice.language === book.language) : voices);
const hoursOf = (book) => ((readable(book)?.letters || 0) * (["zh", "ja", "ko"].includes(book.language) ? 2.5 : 1)) / SPEED / 3600;
const voiceLabel = (voice) => [voice.name, [voice.gender, voice.note, voice.slow ? "slow to make" : ""].filter(Boolean).join(", ")].filter(Boolean).join(" · ");
const inHours = (hours) => (hours < 1 ? `${Math.max(1, Math.round(hours * 60))} min` : `${hours < 10 ? hours.toFixed(1) : Math.round(hours).toLocaleString("en")} hours`);
const estimate = (some) => {
  const hours = some.reduce((sum, book) => sum + hoursOf(book), 0);
  const making = some.reduce((sum, book) => sum + (hoursOf(book) * (voiceFor(book)?.slow ? SLOWLY : MAKING)) / 60, 0);
  if (!hours) return "";
  return `about ${inHours(hours)} of listening, ${bytes(hours * HOUR)}` + (some.every(voiceFor) ? `, ${inHours(making)} to make` : "");
};
function voiceFor(book) {
  const some = offered(book);
  return some.find((voice) => voice.id === picked[book.id]) || (book.language ? some[0] : undefined);
}
async function makeDefault(voice) {
  const { kept } = await send("voice-default", { voice });
  if (kept) await loadVoices();
  return Boolean(kept);
}
async function loadVoices() {
  try { ({ voices, lists: voicesOfLists } = await (await fetch("voices.json")).json()); } catch { return; }
  const before = Object.values(remembered("voices of languages"));
  if (before.length) {
    for (const voice of before) await send("voice-default", { voice, unless_chosen: true });
    localStorage.removeItem("voices of languages");
    return loadVoices();
  }
  showVoices();
}
function rememberVoices() {
  localStorage.setItem("voices", JSON.stringify(picked));
}
function takeVoices(name) {
  for (const [file, voice] of Object.entries(voicesOfLists[name] || {})) if (byFile.has(file)) picked[byFile.get(file).id] = voice;
  rememberVoices();
}
function silent() {
  player.pause();
  if (playing) playing.textContent = "Listen";
  playing = null;
}
player.addEventListener("ended", silent);
function listenTo(voice) {
  const say = make("button", { type: "button", }, "Listen");
  say.ready = () => {
    say.disabled = !voice()?.sample;
    say.title = say.disabled && voice() ? "There is no sample of this voice yet" : "";
    say.setAttribute("aria-label", `Listen to ${voice()?.name ?? "the voice"}`);
  };
  say.ready();
  say.addEventListener("click", async () => {
    const again = playing === say;
    silent();
    if (again) return;
    window.quietBook?.();
    playing = say;
    say.textContent = "Stop";
    $("#voice-problem").textContent = "";
    player.src = "voice?" + new URLSearchParams({ id: voice().id });
    try { await player.play(); } catch (error) {
      if (error.name === "AbortError" || playing !== say) return;
      silent();
      $("#voice-problem").textContent = "This sample could not be played.";
    }
  });
  return say;
}
const option = (voice) => make("option", { value: voice.id }, voiceLabel(voice));
function voiceLine(book) {
  const some = offered(book);
  if (!readable(book)) return make("div", { class: "voice hint" }, "No audiobook possible yet: no text");
  if (!some.length) return make("div", { class: "voice hint" }, `No voice for ${languageName(book.language)} yet`);
  const list = make("select", { "aria-label": `Voice for ${book.title}` });
  if (book.language) list.append(...some.map(option));
  else {
    list.append(make("option", { value: "" }, "Choose a voice in the book's language"));
    for (const code of new Set(some.map((voice) => voice.language)))
      list.append(make("optgroup", { label: languageName(code) }, ...some.filter((voice) => voice.language === code).map(option)));
  }
  list.value = voiceFor(book)?.id ?? "";
  const say = listenTo(() => voiceFor(book));
  list.addEventListener("change", (event) => {
    event.stopPropagation();
    if (playing === say) silent();
    picked[book.id] = list.value;
    rememberVoices();
    say.ready();
    say.length();
    showLanguages();
  });
  const long = make("span");
  say.length = () => (long.textContent = estimate([book]));
  say.length();
  return make("div", { class: "voice" }, "Voice", list, say, long);
}
function showLanguages() {
  if (playing && $("#voice-languages").contains(playing)) silent();
  const groups = new Map();
  for (const book of selected) if (readable(book)) groups.set(book.language, [...(groups.get(book.language) || []), book]);
  const items = [...groups].sort((a, b) => b[1].length - a[1].length).map(([language, some]) => {
    const choices = language ? offered(some[0]) : [], used = new Map();
    for (const book of some) if (voiceFor(book)) used.set(voiceFor(book), (used.get(voiceFor(book)) || 0) + 1);
    const summary = used.size > 1 ? [...used].map(([voice, n]) => `${voice.name} (${n})`).join(", ") : [...used.keys()][0]?.name;
    const facts = [many(some.length, "book"), estimate(some)].filter(Boolean).join(", ");
    const cells = [make("span", {}, make("strong", {}, languageName(language)), make("small", {}, facts))];
    if (!choices.length) return make("div", { class: "language" }, ...cells, make("span", { class: "hint" }, language ? "No voice for this language yet" : "Choose a voice for each book below"));
    const item = make("details", {}, make("summary", { class: "language" }, ...cells, make("span", {}, summary, make("small", {}, choices.length > 1 ? `Change or listen to ${choices.length} voices` : "Listen"))),
      make("ul", {}, ...choices.map((voice) => {
        const all = used.size === 1 && used.has(voice);
        const use = make("button", { type: "button" }, all ? "Reads all of them" : some.length > 1 ? `Use for all ${some.length}` : "Use");
        use.disabled = all;
        use.title = `It also becomes the default for ${languageName(language)}`;
        use.addEventListener("click", async () => {
          if (!(await makeDefault(voice.id))) return void ($("#voice-problem").textContent = "This voice could not be chosen. Is this the newest version of the library program?");
          for (const book of some) delete picked[book.id];
          rememberVoices();
          showVoices();
        });
        return make("li", {}, listenTo(() => voice), make("span", {}, voiceLabel(voice), voice.default ? make("small", {}, "default") : null), use);
      })));
    item.open = openLanguages.has(language);
    item.addEventListener("toggle", () => (item.open ? openLanguages.add(language) : openLanguages.delete(language)));
    return item;
  });
  $("#voice-languages").replaceChildren(...items);
  const able = [...selected].filter((book) => readable(book) && voiceFor(book)), left = selected.size - able.length;
  $("#voice-total").textContent = [able.length ? `${many(able.length, "book")} can be read aloud: ${estimate(able)}.` : "",
    left ? `${many(left, "book")} can't yet, because they have no text or no voice.` : ""].filter(Boolean).join(" ");
}
function showVoices() {
  silent();
  $("#voices").hidden = !voices.length || !selected.size;
  for (const line of document.querySelectorAll("#basket .voice")) line.remove();
  if ($("#voices").hidden) return;
  const lines = $("#basket").children;
  for (const [i, book] of [...selected].slice(0, lines.length).entries()) if (lines[i].querySelector("details")) lines[i].append(voiceLine(book));
  showLanguages();
}
document.addEventListener("selection", () => {
  showVoices();
  loadVoices();
});
$("#basket").addEventListener("change", showLanguages);
addEventListener("hashchange", silent);
Object.assign(window, { voiceFor, takeVoices, makeDefault });
})();
