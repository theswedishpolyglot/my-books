"use strict";
{
  const KEEP = "scrolled", press = $("#restart"), line = $("#renewed");
  let going = false;
  const about = async () => (await fetch("updating.json")).json();
  const say = (text, problem = false) => { line.textContent = text; line.hidden = !text; line.classList.toggle("problem", problem); };
  async function look() {
    if (going || document.hidden) return;
    try {
      const { renewed } = await about();
      if (going) return;
      press.classList.toggle("ready", renewed);
      if (renewed && line.hidden) say("There is a new version of the library. Press Restart when it suits you; the list of books takes a little while to come back.");
      else if (!renewed && !line.classList.contains("problem")) say("");
    } catch { /* closed; what you do next says so */ }
  }
  press.addEventListener("click", async () => {
    going = press.disabled = true;
    say("Starting again…");
    const stop = (text) => { say(text, true); going = press.disabled = false; };
    try {
      const { run } = await about(), { problem } = await send("restart", {});
      if (problem) return stop(problem);
      for (let left = 120; left; left--) {
        await new Promise((done) => setTimeout(done, 500));
        const now = await about().catch(() => null);
        if (!now || now.run === run) continue;
        sessionStorage.setItem(KEEP, JSON.stringify([location.hash, scrollY]));
        return location.reload();
      }
    } catch { /* below */ }
    stop("The library does not answer. Look at its black window, or close that and open it again.");
  });
  document.addEventListener("visibilitychange", look);
  setInterval(look, 30000);
  look();
  const [hash, place] = JSON.parse(sessionStorage.getItem(KEEP) ?? "[]");
  sessionStorage.removeItem(KEEP);
  if (place && hash === location.hash) {
    const until = Date.now() + 90000, back = setInterval(() => {
      if (document.documentElement.scrollHeight >= place + innerHeight) scrollTo(0, place);
      else if (Date.now() < until) return;
      clearInterval(back);
    }, 200);
    for (const what of ["wheel", "touchmove", "keydown", "pointerdown"]) addEventListener(what, () => clearInterval(back), { once: true, passive: true });
  }
}
