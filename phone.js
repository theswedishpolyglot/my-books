"use strict";
{
  let state = { marked: [], sent: [], problem: "" }, looking = false;
  const those = (ids) => [...new Set(ids.map((id) => byFile.get(id)).filter(Boolean))];
  const chosen = () => [...selected].filter((book) => book.files.length);
  const button = (name, show, text) => { $(name).hidden = !show; $(name).textContent = text; };
  function show() {
    const marked = those(state.marked), sent = those(state.sent), some = chosen(), read = sent.filter((book) => book.read === "yes");
    const loose = some.filter((book) => !marked.includes(book)), known = some.filter((book) => marked.includes(book));
    if (!looking) $("#phone-state").textContent = `${many(marked.length, "book")} marked for your phone, ${many(sent.length, "book")} already there.`;
    button("#phone-select", marked.some((book) => !selected.has(book)), `Select the ${many(marked.length, "marked book")}`);
    button("#phone-mark", loose.length, `Mark ${many(loose.length, "selected book")} for the phone`);
    button("#phone-unmark", known.length, `Take ${many(known.length, "selected book")} off the marks`);
    button("#phone-sent", known.length, `${many(known.length, "selected book")} ${known.length === 1 ? "is" : "are"} on the phone now`);
    for (const each of document.querySelectorAll("#phone button")) each.disabled = looking;
    $("#phone-read").hidden = !read.length;
    $("#phone-read summary").textContent = `You have read ${many(read.length, "book")} that ${read.length === 1 ? "is" : "are"} on your phone`;
    $("#phone-read ul").replaceChildren(...read.map((book) => make("li", {}, book.title)));
    button("#phone-gone", read.length, "I have deleted them from the phone");
    $("#phone-problem").textContent = state.problem || "";
  }
  async function look(what, books) {
    if (looking) return;
    looking = true;
    $("#phone-state").textContent = what ? "Saving…" : "Looking up your marks…";
    show();
    let answer;
    if (what) answer = await send("phone", { what, books: books.map((book) => book.id) });
    else try { answer = await (await fetch("phone.json")).json(); } catch { answer = { problem: "This could not be fetched. Check the connection and try again. What is new in the app comes here when the laptop has sent it." }; }
    state = { ...state, ...answer };
    looking = false;
    show();
  }
  const marks = () => those(state.marked), known = () => chosen().filter((book) => marks().includes(book));
  $("#phone-select").addEventListener("click", () => { select(marks(), true); selection(); });
  $("#phone-mark").addEventListener("click", () => look("mark", chosen().filter((book) => !marks().includes(book))));
  $("#phone-unmark").addEventListener("click", () => look("unmark", known()));
  $("#phone-sent").addEventListener("click", () => look("sent", known()));
  $("#phone-gone").addEventListener("click", () => look("gone", those(state.sent).filter((book) => book.read === "yes")));
  document.addEventListener("selection", show);
  addEventListener("hashchange", () => { if (location.hash === "#selection") look(); });
  document.addEventListener("library", () => look());
}
