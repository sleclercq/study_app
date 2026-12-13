/*
 * ui.js - What every screen is built with: DOM helpers, screen switching and the
 * phone's back gesture. Shared by app.js and create.js.
 */

const root = document.getElementById("app");

// ---------------------------------------------------------------------------
// Small DOM helpers
// ---------------------------------------------------------------------------

const PROPS = new Set(["checked", "disabled", "value", "hidden", "open", "readOnly", "indeterminate"]);

/** h("button", {class: "btn", onclick: fn}, "Texte") - text is always inserted as text. */
export function h(tag, props, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props ?? {})) {
    if (value === null || value === undefined || value === false) continue;
    if (key === "class") el.className = value;
    else if (key === "style") for (const [k, v] of Object.entries(value)) el.style.setProperty(k, v);
    else if (key.startsWith("on") && typeof value === "function") el.addEventListener(key.slice(2), value);
    else if (PROPS.has(key)) el[key] = value;
    else el.setAttribute(key, value === true ? "" : String(value));
  }
  for (const child of children.flat(Infinity)) {
    if (child === null || child === undefined || child === false) continue;
    el.append(child instanceof Node ? child : String(child));
  }
  return el;
}

export function toast(message) {
  document.querySelector(".toast")?.remove();
  const el = h("div", { class: "toast", role: "status" }, message);
  document.body.append(el);
  setTimeout(() => el.classList.add("leaving"), 4000);
  setTimeout(() => el.remove(), 4500);
}

// ---------------------------------------------------------------------------
// Screen switching, and the phone's back gesture
// ---------------------------------------------------------------------------
//
// The back button / swipe of the phone does what the "Retour" of the current
// screen does, instead of leaving the site. One spare history entry is kept
// for that ("back trap"); on the first screen there is none, so back leaves.

let screenId = 0;
let backAction = null;
let leaveScreen = null;
let trapArmed = false;
let ignoreNextPop = false;

export function show(node, { back = null, onLeave = null } = {}) {
  if (leaveScreen) leaveScreen();
  leaveScreen = onLeave;
  backAction = back;
  screenId++;
  root.replaceChildren(node);
  window.scrollTo(0, 0);
  if (back && !trapArmed) {
    history.pushState({ revisions: true }, "");
    trapArmed = true;
  } else if (!back && trapArmed) {
    // First screen reached through a button: drop the spare entry, so that
    // the next back gesture leaves the site instead of doing nothing.
    trapArmed = false;
    ignoreNextPop = true;
    history.back();
  }
}

window.addEventListener("popstate", () => {
  trapArmed = false;
  if (ignoreNextPop) {
    ignoreNextPop = false;
    return;
  }
  if (!backAction) return;
  const before = screenId;
  backAction();
  if (screenId === before && backAction) {   // stayed (e.g. "keep playing"): re-arm
    history.pushState({ revisions: true }, "");
    trapArmed = true;
  }
});

export function topBar({ title, back, right }) {
  return h("header", { class: "topbar" },
    back
      ? h("button", { class: "icon-btn", type: "button", "aria-label": "Retour", onclick: back }, "←")
      : h("span", { class: "icon-spacer" }),
    h("h1", { class: "topbar-title" }, title),
    right ?? h("span", { class: "icon-spacer" }));
}
