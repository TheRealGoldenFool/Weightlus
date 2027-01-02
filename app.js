import { Words, norm, quantity } from "./words.js";
import * as C from "./core.js";
import * as P from "./plan.js";
import * as X from "./extra.js";
import { Menus, chain } from "./menus.js";
import { OUT } from "./vague.js";
import * as R from "./recipe.js";
import * as G from "./suggest.js";
import * as M from "./mood.js";
import * as N from "./notes.js";
import * as E from "./exercise.js";
import * as I from "./ideas.js";
import * as H from "./when.js";
import * as Y from "./say.js";
import * as A from "./active.js";
import * as T from "./chat.js";
const { c0, LB } = C;

/* ---------------------------------------------------------------- storage: one database on this phone */
const db = new Promise((ok, no) => { const r = indexedDB.open("weightlus", 1); r.onupgradeneeded = () => r.result.createObjectStore("kv"); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const get = async k => { const s = (await db).transaction("kv").objectStore("kv").get(k); return new Promise((ok, no) => { s.onsuccess = () => ok(s.result); s.onerror = () => no(s.error); }); };
const put = async (k, v) => { const t = (await db).transaction("kv", "readwrite"); t.objectStore("kv").put(v, k); return new Promise((ok, no) => { t.oncomplete = ok; t.onerror = t.onabort = () => no(t.error); }); };
const { fresh } = C, BUILD = "f1bc800e56", BUILT = "2027-01-02";                          // publish.py puts the version in
/* Inside the Android app (phone-apps/src/weightlus) the app gives the pages this: GPS, files, updates. null on the web page */
const APP = window.WeightlusApp || null, appState = () => APP ? JSON.parse(APP.state()) : {};
let S = fresh(), B = {}, W, more = null, menus = null, view = "today", cur = C.day(), span = 7;          // B = this phone's backup state: key, salt, at, fileAt (never leaves the phone)
async function save() {
  S.changed = Date.now(); if (S.me.target && S.days[C.day()]?.length) S.goal[C.day()] = S.me.target;      // later target changes don't rewrite old days
  try { await put("log", S); } catch { toast("Not saved: this phone is out of storage or blocks it."); return; }
  toWidget(); if (!save.asked && navigator.storage?.persist) { save.asked = true; navigator.storage.persist().catch(() => {}); }
}

/* the widget on the home screen (Android app): today's numbers, and the target of the next day for after 4 AM */
function toWidget() {
  if (!APP?.widget) return; const d = C.day(), s = C.total(S.days[d] || []).sum, r = v => Math.round(v || 0), goal = P.goal(S, d), t = JSON.stringify({ day: d, kcal: r(s.kcal), goal: goal ? r(goal) : 0, next: goal ? r(P.goal(S, C.shift(d, 1)) || goal) : 0, protein: r(s.protein), want: r(I.proteinGoal(S)) }); if (t !== toWidget.was) { toWidget.was = t; APP.widget(t); }
}
const typeNow = () => { if (!$("dock")) return; document.querySelectorAll("dialog[open]").forEach(d => d.close()); if (view !== "today" || cur !== C.day()) go("today"); document.querySelector("input[name=food]")?.focus(); APP?.keyboard?.(); };      // the widget's button: straight to the typing line

/* ---------------------------------------------------------------- small helpers for the screen */
const NS = "http://www.w3.org/2000/svg", SVG = new Set(["svg", "g", "path", "rect", "circle", "line", "text", "clipPath", "polyline"]);
function h(tag, p, ...kids) {
  const e = SVG.has(tag) ? document.createElementNS(NS, tag) : document.createElement(tag);
  for (const [k, v] of Object.entries(p || {})) { if (v == null || v === false) continue; if (k.startsWith("on")) e.addEventListener(k.slice(2), v); else if (k === "value") e.value = v; else if (k === "checked") e.checked = v; else e.setAttribute(k, v === true ? "" : v); }
  e.append(...kids.flat(9).filter(k => k != null && k !== false)); return e;
}
const $ = id => document.getElementById(id), g1 = v => (v || 0) < 9.95 ? String(+(v || 0).toFixed(1)) : c0(v), lb = kg => (kg / LB).toFixed(1);
const plural = (n, w) => `${c0(n)} ${w}${n === 1 ? "" : "s"}`;
let toastEnd;
function toast(text, action, run) { const t = $("toast"); t.replaceChildren(h("span", null, text), action ? h("button", { onclick: () => { t.hidden = true; run(); } }, action) : ""); t.hidden = false; clearTimeout(toastEnd); toastEnd = setTimeout(() => t.hidden = true, action ? 7000 : 4500); }
function sheet(title, ...body) {
  const head = h("div", { class: "head" }, h("h2", null, title), h("button", { "aria-label": "Close", onclick: () => d.close() }, "✕")), d = h("dialog", { "aria-label": title }, head, body); pullDown(d, head);
  d.addEventListener("close", () => { d.remove(); d.done?.(); }); d.addEventListener("click", e => { if (e.target === d) d.close(); });
  document.body.append(d); d.showModal(); return d;
}
/* ---- gestures: everything they do also has a button, and every removal can be undone */
const TRASH = () => h("svg", { viewBox: "0 0 24 24", width: 24, height: 24, fill: "none", stroke: "currentColor", "stroke-width": 1.9, "stroke-linecap": "round", "stroke-linejoin": "round", "aria-hidden": "true" }, h("path", { d: "M4 7h16M10 11v6M14 11v6M6 7l1 12a1.5 1.5 0 0 0 1.5 1.4h7A1.5 1.5 0 0 0 17 19l1-12M9 7V4.6h6V7" }));
let openRow = null; document.addEventListener("pointerdown", e => { if (openRow && !openRow.row.contains(e.target)) openRow.close(); }, true);
function swipe(tag, front, name, del, again, word = "Again") {               // left: a trash can. Right: once more. Nothing happens until that is pressed
  const row = h(tag, { class: "sw" }, front), W0 = 76, me = { row, close: () => { front.classList.remove("drag"); move(0); if (openRow === me) openRow = null; setTimeout(() => { if (!at && !drag) row.querySelectorAll(".act").forEach(b => b.remove()); }, 200); } };
  let id = null, x = 0, y = 0, base = 0, at = 0, drag = false, skip = false; front.classList.add("front"); const move = v => { at = v; front.style.transform = v ? `translateX(${v}px)` : ""; };
  front.addEventListener("pointerdown", e => { if (e.button) return; id = e.pointerId; x = e.clientX; y = e.clientY; base = at; drag = skip = false; });
  front.addEventListener("pointermove", e => {
    if (id !== e.pointerId) return; const dx = e.clientX - x, dy = e.clientY - y;
    if (!drag) { if (Math.abs(dx) < 10 || Math.abs(dx) < Math.abs(dy) * 1.3) return; drag = true; openRow = me; try { front.setPointerCapture(id); } catch { /* already let go */ } front.classList.add("drag");
      if (!row.querySelector(".act")) row.append(h("button", { class: "act del", "aria-label": `Remove ${name}`, onclick: () => { me.close(); del(); } }, TRASH()), again ? h("button", { class: "act more", onclick: () => { me.close(); again(); } }, word) : ""); }
    move(Math.max(-W0 - 12, Math.min(again ? W0 + 12 : 0, base + dx)));
  });
  const end = () => { id = null; if (!drag) return; drag = false; skip = true; front.classList.remove("drag"); if (at < -W0 / 2) move(-W0); else if (at > W0 / 2) move(W0); else me.close(); if (at && !B.swiped) { B.swiped = true; put("backup", B).catch(() => {}); } };
  front.addEventListener("pointerup", end); front.addEventListener("pointercancel", end);
  row.addEventListener("click", e => { if (!front.contains(e.target) || !skip && !at) return; e.stopPropagation(); e.preventDefault(); if (!skip) me.close(); skip = false; }, true); return row;
}
function noClick() {                                         // the tap that may still follow a gesture counts for nothing, a later one does
  const no = c => { c.stopImmediatePropagation(); c.preventDefault(); }, off = () => setTimeout(() => removeEventListener("click", no, true), 60); addEventListener("click", no, true); return off;
}
function sideways(el, go) {                                  // a swipe over the top of a page: another day
  let p = null; el.addEventListener("pointerdown", e => { p = e.button ? null : { x: e.clientX, y: e.clientY }; }); el.addEventListener("pointercancel", () => { p = null; });
  el.addEventListener("pointerup", e => { if (!p) return; const dx = e.clientX - p.x, dy = e.clientY - p.y; p = null; if (Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy) * 1.8) { noClick()(); go(dx < 0 ? 1 : -1); } }); el.classList.add("side"); return el;
}
function hold(el, run) {                                     // press and hold
  let t, p; const stop = () => clearTimeout(t); el.addEventListener("pointerdown", e => { p = [e.clientX, e.clientY]; stop(); t = setTimeout(() => { const off = noClick(), up = () => { for (const n of ["pointerup", "pointercancel"]) removeEventListener(n, up, true); off(); }; for (const n of ["pointerup", "pointercancel"]) addEventListener(n, up, true); run(); }, 450); });
  el.addEventListener("pointermove", e => { if (p && Math.hypot(e.clientX - p[0], e.clientY - p[1]) > 9) stop(); }); for (const n of ["pointerup", "pointercancel", "pointerleave"]) el.addEventListener(n, stop); el.addEventListener("contextmenu", e => e.preventDefault()); return el;
}
function pullDown(d, head) {                                 // pull a sheet down by its title to close it
  let y = null, dy = 0; head.addEventListener("pointerdown", e => { if (e.button || e.target.closest("button")) return; y = e.clientY; dy = 0; head.setPointerCapture(e.pointerId); d.classList.add("drag"); });
  head.addEventListener("pointermove", e => { if (y === null) return; dy = Math.max(0, e.clientY - y); d.style.transform = dy ? `translateY(${dy}px)` : ""; }); const end = e => { if (y === null) return; y = null; d.classList.remove("drag"); d.style.transform = ""; if (e.type === "pointerup" && dy > 90) d.close(); }; head.addEventListener("pointerup", end); head.addEventListener("pointercancel", end);
}
const field = (name, input) => h("label", null, h("span", null, name), input);
const select = (options, value) => { const s = h("select", null, options.map(([v, t]) => h("option", { value: v }, t))); s.value = value ?? options[0][0]; return s; };
const online = async (url, o = {}) => { const r = await fetch(url, { signal: AbortSignal.timeout(20000), referrerPolicy: "no-referrer", ...o }); if (!r.ok) throw Object.assign(new Error("http"), { status: r.status }); return r; };
const why = e => e.status === 404 || e.status === 401 ? "The Discord link no longer works. A new one is needed." : e.status === 429 ? "Discord is busy. Try again in a minute." : e.status ? "Discord didn't take it. Try again later." : "No connection. Try again later.";
const clock = t => new Date(t).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
const dayName = d => { const n = C.between(d, C.day()); return n === 0 ? "Today" : n === 1 ? "Yesterday" : C.words(d, { weekday: "short", month: "short", day: "numeric" }); };

const APPLE = "M512 330 C446 270 214 266 214 520 C214 700 330 850 430 850 C470 850 486 832 512 832 C538 832 554 850 594 850 C694 850 810 700 810 520 C810 266 578 270 512 330 Z";
function face(part, mood) {                                  // the apple fills up with the day's calories
  const top = 850 - 570 * Math.min(1, Math.max(0, part)), eyes = mood === "sleep" ? [350, 578].map(x => h("rect", { x, y: 510, width: 96, height: 26 })) : [350, 578].map(x => h("rect", { x, y: 462, width: 96, height: 96 }));
  const mouth = { smile: "M416 624 V696 H608 V624", flat: "M416 672 H608", sleep: "M456 672 H568" }[mood];
  return h("svg", { viewBox: "170 130 684 760", "aria-hidden": "true" }, h("clipPath", { id: "ap" }, h("path", { d: APPLE })), h("rect", { x: 200, y: top, width: 624, height: 600, fill: "#45454f", "clip-path": "url(#ap)" }),
    h("g", { fill: "none", stroke: "#f4f4f5", "stroke-width": 44, "stroke-linejoin": "round", "stroke-linecap": "round" }, h("path", { d: APPLE }), h("path", { d: "M512 322 C512 258 536 204 590 176" })), h("g", { fill: "#f4f4f5" }, eyes), h("path", { d: mouth, fill: "none", stroke: "#f4f4f5", "stroke-width": 42 }));
}

/* ---------------------------------------------------------------- foods */
const foodOf = ref => S.foods[ref] || (ref[0] === "r" && R.recipeFood(S, ref.slice(1))) || (ref[0] === "s" && W?.foods.has(+ref.slice(1)) ? C.fromSurvey(W.foods.get(+ref.slice(1))) : null);
const remember = f => { if (f.src !== "survey" && f.src !== "recipe") S.foods[f.ref] = f; };
const entry = (f, g, said, key, note) => ({ id: crypto.randomUUID(), t: Date.now(), said, food: C.nice(f), ref: f.ref, key, g, note, x: f.x, src: f.src, serv: f.serv, unit: f.unit, htext: f.htext });
const asFood = e => foodOf(e.ref) || { ref: e.ref, name: e.food, brand: "", serv: e.serv, unit: e.unit, htext: e.htext, x: e.x, src: e.src };
const pieces = n => `${+n.toFixed(2)} ${Math.abs(n - 1) < .01 ? "piece" : "pieces"}`;
/* a day, or "+" and a day: food that is only planned for it */
const box = d => d[0] === "+" ? [S.ahead, d.slice(1)] : [S.days, d], listOf = d => { const [b, k] = box(d); return b[k] || []; };
const add = (d, list) => { const [b, k] = box(d); (b[k] ||= []).push(...list); };
const drop = (d, ids) => { const [b, k] = box(d); b[k] = (b[k] || []).filter(e => !ids.includes(e.id)); if (!b[k].length) delete b[k]; };
const removeFood = async (d, e) => { const at = listOf(d).findIndex(x => x.id === e.id); drop(d, [e.id]); await save(); draw(); toast(`Removed ${e.said}`, "Undo", async () => { add(d, [e]); const l = listOf(d); l.splice(at < 0 ? l.length : at, 0, l.pop()); await save(); draw(); }); }, onceMore = (d, e) => logged(d, X.copyOf([d === C.day() ? { ...e, t: null, meal: undefined } : e]));      // today: the meal of this moment
const how = e => e.src === "recipe" ? `${pieces(e.g / e.serv)}, your recipe` : [e.src === "own" ? e.note || "your own number" : e.src === "menu" ? (Math.abs(e.g - 100) > 1 ? `${+(e.g / 100).toFixed(2)} ×` : "2018 menu") : e.unit === "ml" ? `${c0(e.g)} ml` : `${e.g < 10 ? +e.g.toFixed(1) : c0(e.g)} g`, e.src !== "own" && e.note].filter(Boolean).join(", ");
/* the line under a food: short, but a guess stays visible. The rest is in the window that a tap opens */
function brief(e) {
  const n = e.note || "", size = e.src === "recipe" ? pieces(e.g / e.serv) : e.src === "own" ? "" : e.src === "menu" ? (Math.abs(e.g - 100) > 1 ? `${+(e.g / 100).toFixed(2)} ×` : "") : e.unit === "ml" ? `${c0(e.g)} ml` : `${e.g < 10 ? +e.g.toFixed(1) : c0(e.g)} g`;
  return [size, n.includes("closest match") ? `closest match: ${e.food}` : e.src === "own" ? n || "your own number" : e.src === "menu" ? "2018 menu" : /^usual/.test(n) ? n : /guess| as \d/.test(n) ? "guess" : ""];
}
async function ate(d, e) {                                   // a planned food was eaten: now it counts
  const day = d.slice(1), now = day === C.day(); drop(d, [e.id]); const { at, ...r } = e, x = at && at <= Date.now() ? { ...r, t: at } : now ? { ...r, t: Date.now() } : { ...r, t: Date.now(), meal: e.meal || "dinner" }; add(day, [x]); await save(); draw();
  toast(`Added ${e.said}${now ? "" : ` to ${dayName(day).toLowerCase()}`}, ${c0(C.kcal(e))} cal`, "Undo", async () => { drop(day, [x.id]); add(d, [e]); await save(); draw(); });
}
async function logged(d, list, text, change) { add(d, list); await save(); draw(); const k = list.reduce((a, e) => a + C.kcal(e), 0); const w = list[0] && (d[0] === "+" ? list[0].at : d !== cur || Math.abs(Date.now() - list[0].t) > 9e4) && H.timeOf(list[0], d); toast(text || `${d[0] === "+" ? d.slice(1) === C.day() ? "Planned" : "Planned for tomorrow:" : "Added"} ${list.length === 1 ? list[0].said : plural(list.length, "food")}${d[0] !== "+" && d !== cur ? ` to ${dayName(d).toLowerCase()}` : ""}, ${c0(k)} cal${w ? `, ${H.say(w)}` : ""}`, change ? "Change" : "Undo", change || (async () => { drop(d, list.map(e => e.id)); await save(); draw(); })); }

const MEAL = { breakfast: "Breakfast", lunch: "Lunch", dinner: "Dinner", snack: "Snacks" }, tagged = (e, meal) => meal ? { ...e, meal } : e, basic = (i, meal) => tagged(entry(i.food, i.g, i.said, null, i.note), meal);
/* ---- notes: kept with the day, never part of the numbers */
async function keepNote(d, text) { const n = { id: crypto.randomUUID(), t: Date.now(), text }; (S.notes[d] ||= []).push(n); await save(); draw(); toast("Kept as a note. It doesn't change the numbers.", "Undo", () => dropNote(d, n, true)); }
async function dropNote(d, n, quiet) { const at = (S.notes[d] || []).findIndex(x => x.id === n.id); if (at < 0) return; S.notes[d].splice(at, 1); if (!S.notes[d].length) delete S.notes[d]; await save(); draw(); if (!quiet) toast("Removed the note", "Undo", async () => { (S.notes[d] ||= []).splice(at, 0, n); await save(); draw(); }); }
function noteSheet(d, n) {
  const i = h("textarea", { rows: 4, maxlength: 400, autocomplete: "off" }); i.value = n.text; const live = () => (S.notes[d] || []).find(x => x.id === n.id);
  const s = sheet("Note", field("Your words", i), h("button", { class: "main wide", onclick: async () => { const x = live(), v = i.value.trim(); if (x && v) x.text = v; s.close(); await save(); draw(); } }, "Save"), h("div", { class: "row gap" }, h("button", { onclick: async () => { s.close(); await dropNote(d, live() || n, true); await take(i.value.trim() || n.text, d, true); } }, "It was food"), h("button", { onclick: () => { s.close(); dropNote(d, live() || n); } }, "Remove")));
}
async function tell(text, D, w = null) {                               // "salt on my breakfast", "I slept badly" -> true when it was something like that
  const a = N.added(W, text, S.days[D] || [], foodOf, more), n = a ? null : N.note(text), d = (a || n)?.day && D === C.day() ? C.shift(D, -1) : D; if (n) { await keepNote(d, n.text); return true; } if (!a) return false;
  const list = a.things.filter(x => x.food).map(x => basic(x, a.meal)), lost = a.things.filter(x => !x.food); let plate = []; if (a.plate) try { plate = (C.read(W, a.plate, S.learned, foodOf, { more }).items || []).filter(i => i.food).map(i => tagged(entry(i.food, i.g, i.said, i.key, i.note), a.meal)); } catch { /* only what was added then */ }
  const all = timed([...plate, ...list], w, d), na = list.reduce((s, e) => s + N.salty(e), 0), where = plate.length ? ` and ${a.plate}` : a.on ? ` to ${a.on}` : "", k = all.reduce((s, e) => s + C.kcal(e), 0);
  await logged(d, all, `Added ${a.things.filter(x => x.food).map(x => a.on && !a.meal || x.said.endsWith(` on ${a.on}`) ? x.said.replace(` on ${a.on}`, "") : x.said).join(" and ")}${where}, about ${k < 5 && na ? `${c0(na)} mg sodium` : `${c0(k)} cal`}`, list.length === 1 && !plate.length && a.things[0].guess ? () => edit(all.at(-1), d) : null);
  for (const x of lost) await ask({ said: x.said, name: x.said, ask: W.closest(x.said), far: true }, d); return true;
}
async function active(text, D) {                            // "I was moving furniture for an hour or two" -> the exercise log, or a note while that page is off. true when it was that
  const cs = H.clocks(text), one = cs.length === 1, a = A.told(one ? cs[0].text : text); if (!a) return false; let d = a.day && D === C.day() ? C.shift(D, -1) : D; const food = c => { try { return !N.note(c) && (C.read(W, c, S.learned, foodOf, { more }).items || []).some(i => i.food && !i.guess); } catch { return false; } }; a.rest = [...(a.maybe || []).filter(food), a.rest].filter(Boolean).join(", "); if (a.rest) await take(a.rest + (a.day && d !== D ? " yesterday" : ""), D);
  if (!shows("moves")) { await keepNote(d, text.trim()); return true; }
  let t = d === C.day() ? Date.now() : C.date(d).getTime(); if (one) { const z = H.place(cs[0].c, d, { past: true }); if (!z.ahead) { d = z.d; t = z.t; } }
  const list = a.list.filter(e => e.s).map((e, i) => ({ id: crypto.randomUUID(), ...e, t: t + i })), name = e => e.kind === "other" ? e.what : E.kindName(e.kind); for (const e of list) E.add(S, d, e);
  if (list.length) { await movesSaved(); const l = list.length === 1; toast(`Logged${d === C.day() ? "" : ` for ${dayName(d).toLowerCase()}`}: ${list.map(e => `${name(e)}, ${E.line(e)}`).join(" + ")}`, l ? "Change" : "Undo", l ? () => moveSheet(d, list[0]) : async () => { for (const e of list) E.remove(S, d, e); await movesSaved(); }); }
  for (const e of a.list.filter(e => !e.s)) await new Promise(ok => { moveSheet(d, null, false, false, { ...e, t, text: text.trim() }).done = ok; }); return true;
}
const timed = (l, w, d) => w ? l.map((e, i) => d[0] === "+" ? { ...e, at: w } : { ...e, t: w + i }) : l;      // w = the time it was eaten, when that was typed or chosen
async function take(text, D = cur, food = false, w = null) {  // what was typed. D = the day, or "+" and the day for a plan. food = it isn't a note
  let typed = text; const q = w || D[0] === "+" ? null : I.asking(text); if (q) return fitsSheet(q.meal);
  if (!w && !food && D[0] !== "+" && !Object.hasOwn(S.meals, X.mealKey(text)) && await active(text, D)) return;
  const f = D === C.day() && !X.same(text) && G.future(text); if (f) { if (!f.text) return aheadSheet(); text = f.text; D = "+" + C.shift(C.day(), f.add); }
  const cs = w || !food && N.note(typed) ? [] : H.clocks(text); if (cs.length) {      // "eggs at 8am": once for each time in it
    const plan = D[0] === "+", now = C.day(), day = plan ? D.slice(1) : D; for (const x of cs) { const back = !plan && day === now && /\b(yesterday|last night)\b/i.test(x.text), z = H.place(x.c, back ? C.shift(day, -1) : day, { meal: N.meals(x.text)[0]?.meal, plan, past: H.PAST.test(typed) }); await take(x.text, z.ahead || plan && !x.c.ago ? "+" + z.d : z.d, food, z.t); } return;
  }
  const rep = X.same(text); if (rep) { const d = C.shift(C.day(), -1), l = (S.days[d] || []).filter(e => !rep.part || X.mealOf(e) === rep.part); return l.length ? logged(D, timed(X.copyOf(l), w, D), D[0] === "+" ? null : `Added ${plural(l.length, "food")} from yesterday`) : toast(rep.part ? `No ${rep.part} was logged yesterday.` : "Nothing was logged yesterday."); }
  const base = D[0] === "+" ? C.day() : D; let ref = null; try { ref = Y.point(text, S.days, base); } catch { /* read it the ordinary way */ }      // "the same pizza as earlier, but just the crust"
  const mk = X.mealKey(text), mine = Object.hasOwn(S.meals, mk) && S.meals[mk]; if (mine) return addMeal(mine, D, w);
  if (ref?.none) return toast(`No ${ref.none} like that in your log. Type what it was.`); if (ref) { text = ref.text; if (f) typed = Y.point(typed, S.days, base)?.text || text; }
  if (D[0] !== "+" && !food && !ref && !N.meals(text).some(x => chain(x.text)) && await tell(text, D, w)) return;
  const split = N.meals(f ? typed : text), parts = !f ? split : split.length > 1 ? split.map(p => ({ ...p, text: G.future(p.text)?.text || p.text })) : [{ text, meal: split[0]?.meal || null }]; if (parts.length === 1) text = parts[0].text; const meal = parts[0]?.meal;
  const own = R.typed(S, text); if (own) { const f = foodOf("r" + own), a = C.amount(W, f, quantity(text.toLowerCase()).n === null ? "1" : text) || { g: f.serv }; return logged(D, timed([tagged(entry(f, a.g, text, null, null), meal)], w, D)); }
  if (!menus && chain(text)) try { menus = new Menus(new TextDecoder().decode(await C.gunzip(new Uint8Array(await (await fetch("data/menus.bin")).arrayBuffer())))); } catch { /* without the list the food is guessed the ordinary way */ }
  const look = text => C.read(W, text, !ref?.hits.length && (chain(text) || OUT.test(text.toLowerCase())) ? S.learned : { ...S.learned, ...R.recipeNames(S, W, more), ...(ref?.hits.length ? Y.learn : {}) }, ref?.hits.length ? Y.foodFor(ref, foodOf) : foodOf, { more, menus, target: P.goal(S, cur) });
  let r; try { if (parts.length < 2) { r = look(text); for (const i of r.items || []) i.meal = meal; } else { const l = parts.map(p => [look(p.text), p.meal]); r = { back: l.some(([x]) => x.back) ? 1 : 0, items: l.flatMap(([x, m]) => (x.items || []).map(i => ({ ...i, meal: m }))) }; } } catch { return ownNumbers(D, text.slice(0, 80), "", w); }      // never lose what was typed
  if (ref?.hits.length && r.items) r.items = Y.back(r.items, ref);
  if (r.weight && D[0] !== "+") return weighIn(r.weight);
  if (r.code) return D[0] === "+" ? toast("Scan or type a barcode when you eat it.") : found(r.code);
  if (!r.items?.length) return toast("Type a food, like 2 eggs and toast.");
  const plans = D[0] === "+", d = r.back && !plans ? C.shift(C.day(), -1) : D, list = timed(r.items.filter(i => i.food).map(i => tagged(entry(i.food, i.g, i.said, i.key, i.note), i.meal)), w, d); for (const e of list) delete S.hide[e.said.toLowerCase()];
  const near = r.items.filter(i => i.guess).length, kc = c0(list.reduce((a, e) => a + C.kcal(e), 0));
  if (list.length === 1 && near) await logged(d, list, r.items[0].rough ? `${plans ? "Planned. " : ""}Rough guess: ${kc} cal` : `${plans ? "Planned as" : "Counted as"} “${list[0].food}”, ${kc} cal`, () => edit(list[0], d));
  else if (list.length) await logged(d, list, r.back && !plans && cur !== d && !w ? `Added to ${dayName(d).toLowerCase()}` : near ? `${plans ? "Planned" : "Added"} ${plural(list.length, "food")}, ${kc} cal. Check “closest match”.` : null);
  for (const i of r.items.filter(i => i.ask)) await ask(i, d, w);
}
function ask(i, d, w = null) {                                         // unsure: a short list, remembered for next time
  return new Promise(ok => {
    const choose = async f => { const q = quantity(i.said), a = f.src === "survey" ? W.grams(+f.ref.slice(1), q, i.name.endsWith("s")) : C.amount(W, f, i.said) || { g: f.serv || 100 }; remember(f); if (i.key) S.learned[i.key] = f.ref; s.close(); await logged(d, timed([tagged(entry(f, a.g, i.said, i.key, a.note), i.meal)], w, d)); };
    const s = sheet(!i.far ? `Which one is “${i.said}”?` : `“${i.said}” isn't in the list${i.ask.length ? ". Closest:" : ""}`, choices(i.name, i.ask, choose), h("button", { class: "wide", onclick: () => { s.close(); ownNumbers(d, i.said, "", w); } }, "Type the calories instead"), d[0] === "+" ? null : h("button", { class: "wide", onclick: () => { s.close(); keepNote(d, i.said); } }, "It isn't food, keep it as a note"));
    s.done = ok;
  });
}
function choices(name, ids, choose) {
  const row = f => h("button", { onclick: () => choose(f) }, h("span", null, C.nice(f)), h("span", { class: "soft num small" }, `${c0(f.x[0])} cal${f.src === "menu" ? "" : ` / 100 ${f.unit || "g"}`}`));
  const list = h("div", { class: "pick" }, ids.map(id => row(foodOf("s" + id)))), box = h("input", { value: name, "aria-label": "Search for a food", enterkeyhint: "search" }), more = h("div", { class: "pick" });
  const local = () => { const near = W.find(box.value, 8).filter(m => m.score > .4).map(m => m.id), l = near.length ? near : W.closest(box.value); list.replaceChildren(...l.map(id => row(foodOf("s" + id)))); if (!l.length) list.append(h("p", { class: "soft gap" }, "Nothing in the USDA list.")); };
  box.addEventListener("input", local);
  const web = h("button", { class: "wide", onclick: async () => {
    web.disabled = true; more.replaceChildren(h("p", { class: "soft gap" }, "Searching…"));
    try {
      const r = await (await online(`https://world.openfoodfacts.org/cgi/search.pl?search_terms=${encodeURIComponent(box.value)}&search_simple=1&action=process&json=1&page_size=12&fields=code,product_name,brands,serving_quantity,serving_size,nutriments`)).json();
      const l = (r.products || []).map(p => C.fromOff(p, p.code)).filter(f => f && !C.odd(f.x)).slice(0, 8);
      more.replaceChildren(h("p", { class: "soft small gap" }, l.length ? "From Open Food Facts, written by its visitors. Check it against the label." : "Nothing found there."), ...l.map(row));
    } catch { more.replaceChildren(h("p", { class: "soft gap" }, "Open Food Facts didn't answer. Scan the barcode or type the calories.")); }
    web.disabled = false;
  } }, "Search packaged foods online");
  return [h("div", { class: "gap" }, box), list, web, more];
}
function ownNumbers(d, name = "", code = "", w = null) {               // from a label or a menu
  const f = { name: h("input", { value: name, maxlength: 80 }) }, n = () => h("input", { inputmode: "decimal", autocomplete: "off" }), val = i => i.value.trim() === "" ? null : +i.value.replace(",", ".");
  for (const k of ["kcal", "protein", "carbs", "fat", "serv"]) f[k] = n();
  const s = sheet(code ? "New barcode" : "Your own numbers", h("p", { class: "soft" }, code ? "This one isn't in either list. Copy the label once and it is known from then on." : "Only the calories are needed."), field("Name", f.name), field(code ? "Calories in 1 serving" : "Calories", f.kcal),
    h("div", { class: "row" }, field("Protein g", f.protein), field("Carbs g", f.carbs), field("Fat g", f.fat)), code && field("Serving size in g or ml, if listed", f.serv),
    h("button", { class: "main wide", onclick: async () => {
      const k = val(f.kcal), all = ["kcal", "protein", "carbs", "fat", "serv"].map(x => val(f[x]));
      if (k === null || !(k >= 0 && k <= 10000) || all.some(v => v !== null && !(v >= 0 && v <= 10000))) return toast("Fill in the calories with a number.");
      const g = code && all[4] > 0 ? all[4] : 100, food = { ref: code ? "c" + code : "m", name: f.name.value.trim() || "Food", brand: "", serv: g, unit: "g", htext: "", x: C.COLS.map((_, i) => i < 4 && all[i] !== null ? all[i] * 100 / g : null), src: code && all[4] > 0 ? "label" : "own" };
      if (code) S.foods[food.ref] = food;
      s.close(); await logged(d, timed([entry(food, g, food.name, null, "")], w, d));
    } }, "Add"));
}
async function found(raw) {                                  // a barcode, scanned or typed -> one tap to add
  const code = C.gtin(raw); if (!code) return toast("That barcode number isn't complete. Check the digits.");
  let f = S.foods["c" + code], offline = false;
  if (!f) try { const r = await fetch(`data/codes/${String(Number(BigInt(code) % 64n)).padStart(2, "0")}.bin`); if (!r.ok) throw 0; f = C.fromCodes(new TextDecoder().decode(await C.gunzip(new Uint8Array(await r.arrayBuffer()))), code); } catch { offline = true; }
  if (!f || C.odd(f.x)) try { const r = await (await online(`https://world.openfoodfacts.org/api/v2/product/${code.padStart(13, "0")}.json?fields=product_name,brands,serving_quantity,serving_size,nutriments`)).json(), o = C.fromOff(r.product, code); if (o && (!f || !C.odd(o.x))) f = o; } catch (e) { if (e.status !== 404) offline ||= !f; }
  if (!f) { if (offline) toast("No connection, so this barcode couldn't be looked up. The label works too."); return ownNumbers(cur, "", code); }
  const bad = C.odd(f.x), one = f.serv || 100, box = h("input", { value: f.serv ? "1" : "100 g", autocomplete: "off", onfocus: e => e.target.select() }), out = h("p", { class: "big num gap" }), mac = h("p", { class: "soft num" });
  const grams = () => C.amount(W, f, box.value), show = () => { const a = grams(), k = v => (v || 0) * a.g / 100; out.textContent = a ? `${c0(k(f.x[0]))} cal` : "–"; mac.textContent = a ? `Protein ${g1(k(f.x[1]))} g, carbs ${g1(k(f.x[2]))} g, fat ${g1(k(f.x[3]))} g` : "Type servings, like 2, or a weight, like 40 g."; };
  box.addEventListener("input", show);
  const s = sheet(C.nice(f), h("p", { class: "soft" }, f.serv ? `1 serving = ${f.htext ? f.htext + ", " : ""}${c0(one)} ${f.unit}` : "No serving size listed."), bad && h("p", { class: "over gap" }, `Check the label: ${bad} in the list.`), out, mac, field("Servings, or a weight like 40 g", box),
    h("div", { class: "row gap" }, ["½", "1", "2", "3"].map(t => h("button", { onclick: () => { box.value = t === "½" ? "0.5" : t; show(); } }, t))),
    h("button", { class: "main wide", onclick: async () => { const a = grams(); if (!a) return show(); remember(f); s.close(); await logged(cur, [entry(f, a.g, C.nice(f), null, f.serv ? `${+(a.g / one).toFixed(2)} × serving` : null)]); } }, "Add"),
    h("button", { class: "wide", onclick: () => { s.close(); ownNumbers(cur, C.nice(f), code); } }, "Numbers wrong? Copy the label"), f.src === "off" && h("p", { class: "soft small gap" }, "From Open Food Facts, written by its visitors."));
  show();
}
function edit(e, d) {
  const one = e.src === "menu" ? 100 : e.src === "recipe" ? e.serv : 0, f = one && e.src === "recipe" ? { ref: e.ref, name: e.food, brand: "", serv: e.serv, unit: "g", htext: e.htext, x: e.x, src: "recipe" } : asFood(e), box = h("input", { value: e.src === "own" ? c0(C.kcal(e)).replace(",", "") : one ? `${+(e.g / one).toFixed(2)}` : `${+e.g.toFixed(1)} ${e.unit || "g"}`, autocomplete: "off", onfocus: x => x.target.select() }), line = h("p", { class: "num gap" });
  let g = e.g, note = e.note;
  const show = () => { const k = i => (e.x[i] || 0) * g / 100; line.textContent = `${c0(k(0))} cal. Protein ${g1(k(1))} g, carbs ${g1(k(2))} g, fat ${g1(k(3))} g${N.salty({ ...e, g }) ? `, sodium ${c0(k(C.COLS.indexOf("sodium")))} mg` : ""}`; };
  const tags = h("div", { class: "tags", role: "group", "aria-label": "Meal" }, X.MEALS.map(m => h("button", { "aria-pressed": String(X.mealOf(e) === m), onclick: async v => { const x = listOf(d).find(y => y.id === e.id); if (!x) return; x.meal = e.meal = m; for (const b of tags.children) b.setAttribute("aria-pressed", String(b === v.currentTarget)); await save(); draw(); } }, m === "snack" ? "Snack" : MEAL[m])));
  const d0 = d.replace("+", ""), v0 = H.box(H.timeOf(e, d)), to = C.shift(C.day(), 1), days = [to, ...C.range(C.shift(C.day(), -14), C.day()).reverse()]; if (!days.includes(d0)) days.push(d0); const day = select(days.map(x => [x, x === to ? "Tomorrow" : dayName(x)]), d0), time = h("input", { type: "time", value: v0 });
  time.addEventListener("input", () => { if (!e.meal && time.value) { const m = X.part(H.fromBox(day.value, time.value)); [...tags.children].forEach((b, i) => b.setAttribute("aria-pressed", String(X.MEALS[i] === m))); } });
  const move = () => {                                       // another day or time. Later than now = planned, counts after "Ate it"
    if (day.value === d0 && time.value === v0) return null; const l = listOf(d), at = l.findIndex(y => y.id === e.id); if (at < 0) return null; const was = l[at], t = H.fromBox(day.value, time.value), ahead = t ? t > Date.now() + H.SLACK : day.value > C.day() || d[0] === "+" && day.value === d0, key = (ahead ? "+" : "") + day.value, { at: _, ...r } = was;
    const x = ahead ? { ...r, ...(t ? { at: t } : { meal: X.mealOf(was) }) } : t ? { ...r, t } : { ...r, t: d[0] !== "+" && day.value === d0 ? 0 : Date.now(), meal: X.mealOf(was) }; drop(d, [was.id]); add(key, [x]); if (key[0] !== "+" || d[0] !== "+") { const k = listOf(key); if (key === d) k.splice(at, 0, k.pop()); }
    return { text: ahead ? `Planned for ${day.value === C.day() ? "" : "tomorrow"}${t ? `${day.value === C.day() ? "" : ", "}${H.say(t)}` : day.value === C.day() ? "today" : ""}. It counts after “Ate it”.` : `Saved: ${dayName(day.value).toLowerCase()}${t ? `, ${H.say(t)}` : ""}`, undo: async () => { drop(key, [x.id]); add(d, [was]); const n = listOf(d); n.splice(Math.min(at, n.length - 1), 0, n.pop()); await save(); draw(); } };
  };
  box.addEventListener("input", () => { if (e.src === "own") { const k = +box.value; if (k >= 0 && k <= 10000 && box.value.trim()) { if (e.x[0]) g = k * 100 / e.x[0]; } } else { const a = N.grams(W, e, box.value) || C.amount(W, f, box.value); if (a) { g = a.g; note = a.note; } } show(); });
  const times = n => { g *= n; note = null; box.value = e.src === "own" ? Math.round((e.x[0] || 0) * g / 100) : one ? `${+(g / one).toFixed(2)}` : `${+g.toFixed(1)} ${e.unit || "g"}`; show(); };
  const s = sheet(e.said, e.food !== e.said && h("p", { class: "soft" }, e.src === "menu" ? `${e.food}, from the restaurant's 2018 menu` : e.src === "typical" ? `Typical for products called “${e.food}”` : e.food), e.note && e.src !== "own" ? h("p", { class: "soft small" }, `Counted as ${how(e)}`) : null, line, field(e.src === "own" ? "Calories" : e.src === "menu" ? "How many" : e.src === "recipe" ? "How many pieces" : "Amount, like 1 cup, 3 or 150 g", box), h("div", { class: "row" }, field(d[0] === "+" ? "Day planned" : "Day eaten", day), field("Time", time)), tags, h("div", { class: "row gap" }, h("button", { onclick: () => times(.5) }, "Half"), h("button", { onclick: () => times(2) }, "Double")),
    h("button", { class: "main wide", onclick: async () => { const x = listOf(d).find(y => y.id === e.id); if (x && Math.abs(g - e.g) > .01) { x.g = g; x.note = note; if (e.src !== "own") x.said = `${quantity(e.said).name || e.said}, ${box.value.trim()}`.slice(0, 90); } const m = move(); s.close(); await save(); draw(); if (m) toast(m.text, "Undo", m.undo); } }, "Save"),
    h("div", { class: "row gap" }, d[0] === "+" ? h("button", { onclick: () => { s.close(); ate(d, listOf(d).find(y => y.id === e.id) || e); } }, "Ate it") : h("button", { onclick: async () => { s.close(); await onceMore(C.day(), e); } }, "Eat again today"), h("button", { onclick: () => { s.close(); removeFood(d, e); } }, "Remove")),
    e.src !== "own" && h("button", { class: "wide", onclick: () => { s.close(); const q = quantity(e.said), name = q.name || e.said, t = sheet(`What was “${e.said}”?`, choices(name, W.find(name, 8).filter(m => "s" + m.id !== e.ref && m.score > .4).map(m => m.id), async n => {
      const a = n.src === "survey" ? W.grams(+n.ref.slice(1), q, name.endsWith("s")) : C.amount(W, n, e.said) || { g: n.serv || 100 }; remember(n); if (e.key) S.learned[e.key] = n.ref;
      const l = listOf(d), at = l.findIndex(y => y.id === e.id); if (at >= 0) l[at] = tagged({ ...entry(n, a.g, e.said, e.key, a.note), id: e.id, t: l[at].t, ...(l[at].at ? { at: l[at].at } : {}) }, l[at].meal); t.close(); await save(); draw(); toast(e.key ? "Changed. It is remembered for next time." : "Changed.");
    })); } }, "It was a different food"));
  show();
}
async function weighIn(kg, d = C.day()) {
  if (!(kg > 30 && kg < 350)) return toast("That weight doesn't look right. Type it like: weight 182");
  const old = S.weight[d]; S.weight[d] = Math.round(kg * 100) / 100; const r = C.retarget(S, C.day()), hit = S.plan ? P.reach(S, C.day()) : []; await save(); draw();
  toast(`${shows("num") ? `${lb(kg)} lb saved` : "Saved"}${hit.length ? `. Milestone: ${hit.pop().pc}% down` : ""}${r?.t ? `. Target: ${c0(r.t)}` : ""}`, "Undo", async () => { if (old) S.weight[d] = old; else delete S.weight[d]; for (const m of hit) delete S.plan.hit[m.pc]; C.retarget(S, C.day()); await save(); draw(); });
}

/* ---------------------------------------------------------------- meals: saved ones, and the same as another day */
const tickList = (list, on = true) => { const b = list.map(e => h("input", { type: "checkbox", checked: on })); return { el: list.map((e, i) => h("label", { class: "check" }, h("span", null, e.said), h("span", { class: "fit soft small num" }, c0(C.kcal(e))), b[i])), get: () => list.filter((_, i) => b[i].checked) }; };
function addMeal(m, d = cur, w = null) { if (d[0] !== "+") G.used(m); return logged(d, timed(X.copyOf(m.items, Date.now(), Object.keys(MEAL).find(x => new RegExp(`\\b${x}\\b`, "i").test(m.name)) || null), w, d), `${d[0] === "+" ? "Planned" : "Added"} ${m.name}, ${c0(X.mealKcal(m))} cal`); }
const removeMeal = async k => { const m = S.meals[k]; delete S.meals[k]; await save(); draw(); toast(`Deleted ${m.name}`, "Undo", async () => { S.meals[k] = m; await save(); draw(); }); }, removeRecipe = async k => { const r = S.recipes[k]; delete S.recipes[k]; await save(); draw(); toast(`Deleted ${r.name}. What you logged stays.`, "Undo", async () => { S.recipes[k] = r; await save(); draw(); }); };
function mealsSheet() {
  const recipes = Object.keys(S.recipes).map(k => [k, foodOf("r" + k)]).sort((a, b) => a[1].name.localeCompare(b[1].name));
  const saved = Object.entries(S.meals).sort((a, b) => a[1].name.localeCompare(b[1].name)), days = C.logged(S, C.shift(C.day(), -14), C.day()).filter(d => d !== cur).reverse(), here = S.days[cur] || [];
  const s = sheet("Meals", cur === C.day() && P.goal(S, cur) ? h("button", { class: "main wide", onclick: () => { s.close(); fitsSheet(); } }, "What should I eat?") : null, saved.length ? h("div", { class: "pick" }, saved.map(([k, m]) => swipe("div", h("button", { onclick: () => mealSheet(k, () => s.close()) }, h("span", null, m.name, h("small", null, m.items.map(e => e.said).join(", "))), h("span", { class: "soft num small" }, `${c0(X.mealKcal(m))} cal`)), m.name, () => { s.close(); removeMeal(k); }))) : recipes.length ? null : h("p", { class: "soft gap" }, "Save foods you often eat together, or a homemade recipe. Then one tap or typing the name adds it."),
    recipes.length ? h("div", { class: "pick" }, recipes.map(([k, f]) => swipe("div", h("button", { onclick: () => recipeSheet(k, () => s.close()) }, h("span", null, f.name, h("small", null, "Recipe")), h("span", { class: "soft num small" }, `${c0(f.x[0] * f.serv / 100)} cal a piece`)), f.name, () => { s.close(); removeRecipe(k); }))) : null,
    here.length ? h("button", { class: "wide", onclick: () => { s.close(); newMeal(here); } }, `Save foods from ${cur === C.day() ? "today" : dayName(cur)} as a meal`) : null, h("button", { class: "wide", onclick: () => { s.close(); newRecipe(); } }, "Add a homemade recipe"), h("button", { class: "wide", onclick: () => { s.close(); aheadSheet(); } }, "Plan ahead"), days.length ? h("button", { class: "wide", onclick: () => { s.close(); copySheet(days); } }, "Copy from another day") : null);
}
function mealSheet(k, up) {
  const m = S.meals[k], T = tickList(m.items), s = sheet(m.name, T.el, h("button", { class: "main wide", onclick: async () => { const l = T.get(); if (!l.length) return; s.close(); up?.(); G.used(m); await logged(cur, X.copyOf(l), `Added ${m.name}`); } }, "Add"), h("button", { class: "bare soft wide", onclick: () => { s.close(); up?.(); removeMeal(k); } }, "Delete this meal"));
}
function newMeal(list) {
  const name = h("input", { maxlength: 40, autocomplete: "off", placeholder: "Usual breakfast" }), T = tickList(list), msg = h("p", { class: "over gap", role: "alert" }), s = sheet("Save as a meal", field("Name", name), T.el, msg, h("button", { class: "main wide", onclick: async () => {
    const l = T.get(), k = X.mealKey(name.value); if (!name.value.trim() || !k) return msg.textContent = "Give it a name."; if (!l.length) return msg.textContent = "Tick at least one food."; if (S.meals[k] && msg.dataset.k !== k) { msg.dataset.k = k; return msg.textContent = "There is already a meal with that name. Press Save again to replace it."; }
    X.saveMeal(S, name.value, l); await save(); s.close(); draw(); toast(`Saved. Typing “${name.value.trim()}” adds it.`); } }, "Save"));
}
function copySheet(days, from = days[0]) {
  const day = select(days.map(d => [d, dayName(d)]), from), box = h("div", null); let T; const fill = () => { T = tickList(S.days[day.value] || []); box.replaceChildren(...T.el); }; day.addEventListener("change", fill); fill();
  const s = sheet("Copy from another day", field("Day", day), box, h("button", { class: "main wide", onclick: async () => { const l = T.get(); if (!l.length) return; s.close(); await logged(cur, X.copyOf(l), `Added ${plural(l.length, "food")}`); } }, `Add to ${dayName(cur).toLowerCase()}`));
}

/* ---- homemade recipes: the ingredients once, then by the piece */
let draft = null;                                            // what was typed stays when the sheet closes by accident
function newRecipe(was) {
  const old = was ? S.recipes[was] : draft, mine = { ...old?.mine }, name = h("input", { value: old?.name || "", maxlength: 40, autocomplete: "off", placeholder: "Gingerbread brownies" }), n = h("input", { value: old?.n || "", inputmode: "decimal", autocomplete: "off", placeholder: "12" }), text = h("textarea", { rows: 7, maxlength: 3000, autocomplete: "off", placeholder: "2 cups flour\n1 cup brown sugar\n1 stick butter\n2 eggs" }), out = h("div", { class: "pick" }), sum = h("p", { class: "gap num", role: "status" }), msg = h("p", { class: "over gap", role: "alert" });
  text.value = old?.text || ""; if (was) for (const i of old.items) { const now = R.ingredient(W, i.said, foodOf, more); if (now.food?.ref !== i.ref || Math.abs((now.g || 0) - i.g) > .5) mine[i.said] = { said: i.said, food: { ref: i.ref, name: i.food, brand: "", serv: null, unit: i.unit, htext: "", x: i.x, src: i.src }, g: i.g, note: i.note, guess: i.guess }; }
  let list = [], wait; const per = () => +n.value.replace(",", "."), good = () => per() > 0 && per() <= 500;
  const work = () => {
    clearTimeout(wait); msg.textContent = ""; list = R.lines(text.value).map(l => mine[l] || R.ingredient(W, l, foodOf, more)); if (!was) draft = { name: name.value, n: n.value, text: text.value, mine };
    const all = R.recipeKcal(list), none = list.filter(i => !i.food).length; sum.textContent = list.length ? `${c0(all)} calories in all${good() ? `, ${c0(all / per())} a piece` : ""}.${none ? ` ${none} not found, so not counted yet.` : ""}` : "";
    out.replaceChildren(...list.map(i => h("button", { type: "button", onclick: () => swap(i) }, h("span", null, i.said, h("small", null, i.food ? [C.nice(i.food), i.g ? `${c0(i.g)} g` : "", i.guess && !(i.note || "").includes("guess") ? "a guess" : "", i.note].filter(Boolean).join(", ") : "Not found. Tap to choose.")), h("span", { class: "num small " + (i.food ? "soft" : "over") }, i.food ? c0(i.food.x[0] * i.g / 100) : "–"))));
  };
  const swap = i => {
    const q = quantity(i.said.toLowerCase()), nm = q.name || i.said, g = h("input", { value: i.g ? c0(i.g).replace(",", "") : "", inputmode: "decimal", autocomplete: "off" }), k = h("input", { inputmode: "numeric", autocomplete: "off" }), num = x => +x.value.replace(",", ".");
    const t = sheet(i.said, i.food ? [field(`Grams of ${C.nice(i.food).toLowerCase()}`, g), h("button", { class: "main wide", onclick: () => { if (!(num(g) >= 0 && num(g) <= 20000)) return; mine[i.said] = { ...i, g: num(g), note: "your own amount", guess: false }; t.close(); work(); } }, "Save")] : null, h("h3", { class: "gap" }, i.food ? "Or another food" : "Choose the food"),
      choices(nm, W.find(nm, 8).filter(m => m.score > .4).map(m => m.id), f => { const a = f.src === "survey" ? W.grams(+f.ref.slice(1), q, nm.endsWith("s")) : C.amount(W, f, i.said) || { g: f.serv || 100 }; mine[i.said] = { said: i.said, food: f, g: i.g || a.g, note: a.note, guess: false }; t.close(); work(); }),
      field("Or the calories of this ingredient, from the package", k), h("button", { class: "wide", onclick: () => { if (!k.value.trim() || !(num(k) >= 0 && num(k) <= 20000)) return; mine[i.said] = { said: i.said, food: { ref: "m", name: i.said, brand: "", serv: null, unit: "g", htext: "", x: C.COLS.map((_, c) => c ? null : num(k) * 100 / (i.g || 100)), src: "own" }, g: i.g || 100, note: "your own number", guess: false }; t.close(); work(); } }, "Use these calories"));
  };
  for (const e of [text, n, name]) e.addEventListener("input", () => { clearTimeout(wait); wait = setTimeout(work, 350); });
  const s = sheet(was ? "Change the recipe" : "Homemade recipe", field("Name", name), field("How many pieces or servings it makes", n), field("Ingredients, one on each line", text), sum, out, msg, h("button", { class: "main wide", onclick: async () => {
    work(); const k = X.mealKey(name.value); if (!name.value.trim() || !k) return msg.textContent = "Give it a name."; if (!good()) return msg.textContent = "Fill in how many pieces it makes."; if (!list.some(i => i.food)) return msg.textContent = "Type at least one ingredient."; if (S.meals[k]) return msg.textContent = "There is already a saved meal with that name.";
    if (S.recipes[k] && k !== was && msg.dataset.k !== k) { msg.dataset.k = k; return msg.textContent = "There is already a recipe with that name. Press Save again to replace it."; }
    R.saveRecipe(S, name.value, per(), text.value, list, was); if (!was) draft = null; await save(); s.close(); draw(); const f = foodOf("r" + k); toast(`Saved. Typing “2 ${f.name.toLowerCase()}” works now.`); recipeSheet(k); } }, "Save"));
  work();
}
function recipeSheet(k, up) {
  const r = S.recipes[k], f = foodOf("r" + k); if (!f) return; const box = h("input", { value: "1", autocomplete: "off", onfocus: e => e.target.select() }), line = h("p", { class: "num gap" }), grams = () => C.amount(W, f, box.value), show = () => { const a = grams(), v = i => (f.x[i] || 0) * (a?.g || 0) / 100; line.textContent = a ? `${c0(v(0))} cal. Protein ${g1(v(1))} g, carbs ${g1(v(2))} g, fat ${g1(v(3))} g` : "Type how many pieces, like 2 or half."; }; box.addEventListener("input", show);
  const s = sheet(f.name, line, field(`How many pieces (the recipe makes ${+r.n})`, box), h("div", { class: "row gap" }, ["½", "1", "2", "3"].map(t => h("button", { onclick: () => { box.value = t === "½" ? "0.5" : t; show(); } }, t))), h("button", { class: "main wide", onclick: async () => { const a = grams(); if (!a) return show(); s.close(); up?.(); await logged(cur, [entry(f, a.g, f.name, null, null)]); } }, "Add"),
    h("div", { class: "row gap" }, h("button", { onclick: () => { s.close(); up?.(); newRecipe(k); } }, "Change"), h("button", { onclick: () => { s.close(); up?.(); removeRecipe(k); } }, "Delete"))); show();
}
function planRows(d, tag = "") {                             // what is planned for a day, not counted yet
  return listOf("+" + d).map(e => { const k = "+" + d; return swipe("li", h("div", { class: "planned" }, hold(h("button", { onclick: () => edit(e, k) }, h("span", null, e.said, h("small", null, `${tag}${e.at ? `${H.say(e.at)}, ` : ""}${e.meal ? `${e.meal}, ` : ""}${c0(C.kcal(e))} cal`))), () => edit(e, k)), h("button", { class: "fit", onclick: () => ate(k, e) }, "Ate it")), e.said, () => removeFood(k, e), () => ate(k, e), "Ate it"); });
}
function aheadSheet() {
  const i = h("input", { autocomplete: "off", maxlength: 400, placeholder: "Lasagna and a salad", enterkeyhint: "done" }), day = select([["0", "Today"], ["1", "Tomorrow"]]), to = C.shift(C.day(), 1), next = listOf("+" + to);
  const s = sheet("Plan ahead", h("p", { class: "soft" }, "Today then shows what is left for the rest of the day. It counts once you press “Ate it”."), h("form", { onsubmit: async e => { e.preventDefault(); const v = i.value.trim(); if (!v) return; s.close(); const f = G.future(v); await take(f?.text || v, "+" + C.shift(C.day(), f?.add || +day.value)); } }, field("What will you have?", i), field("When", day), h("button", { class: "main wide" }, "Plan it")), next.length ? [h("h3", { class: "gap" }, "Planned for tomorrow"), h("ul", { class: "log" }, next.map(e => h("li", { class: "planned" }, h("button", { onclick: () => { s.close(); edit(e, "+" + to); } }, h("span", null, e.said, h("small", null, `${c0(C.kcal(e))} cal`))))))] : null);
}
/* ---- what should I eat: own foods and ready ideas for what is left (rules in ideas.js and suggest.js) */
function fitsSheet(meal = null) {
  const goal = P.goal(S, C.day()); if (!goal) return toast("Set a calorie target first, under Settings."); if (!W) return toast("The food list is still loading. Try again in a moment.");
  let m = meal || X.part(Date.now()), from = 0; const d = C.day(), box = h("div"), s = sheet("What should I eat?", box), seg = (name, l, now, on) => h("div", { class: "seg tight", role: "group", "aria-label": name }, l.map(([v, n]) => h("button", { "aria-pressed": String(now === v), onclick: () => on(v) }, n)));
  const show = () => {
    const veg = S.me.diet === "veg", r = I.ideas(W, S, d, goal, { meal: m, veg }), all = r.list, list = all.slice(from, from + 5), own = from || !S.me.diet ? [] : G.fits(S, d, goal - G.planned(S, d), Date.now(), m).list.filter(x => x.kcal > r.want * .4 && x.kcal < r.want * 1.4 && !(veg && (I.hasMeat(x.name) || x.items.some(e => I.hasMeat(e.food))))).slice(0, 3), need = Object.entries(r.need).map(([k, v]) => `${c0(v)} g ${k}`).join(" and ");
    const diet = seg("What you eat", [["veg", "Vegetarian"], ["all", "I eat everything"]], S.me.diet, async v => { S.me.diet = v; from = 0; await save(); show(); });
    box.replaceChildren(...[S.me.diet ? null : h("h3", null, "First: what do you eat?"), S.me.diet ? null : diet, S.me.diet ? [seg("Meal", X.MEALS.map(x => [x, x === "snack" ? "Snack" : MEAL[x]]), m, v => { m = v; from = 0; show(); }),
      h("p", null, r.left >= 100 ? `About ${c0(r.left)} calories left today${G.planned(S, d) ? " after your plan" : ""}.${need ? ` Still to get: ${need}.` : ""}` : "Today's calories are about used up. Still hungry? Have something small, one day doesn't decide anything."), r.full.length ? h("p", { class: "soft small gap" }, r.full.join(". ") + ".") : null,
      own.length ? [h("h3", { class: "gap" }, "From your own foods"), h("div", { class: "pick" }, own.map(x => h("button", { onclick: async () => { s.close(); if (x.meal) return addMeal(x.meal, d); if (x.recipe) return recipeSheet(x.recipe); await logged(d, X.copyOf(x.items, Date.now(), m)); } }, h("span", null, x.name, x.why ? h("small", null, x.why) : null), h("span", { class: "soft num small" }, `${c0(x.kcal)} cal`)))), h("h3", { class: "gap" }, "Ideas")] : null,
      h("div", { class: "pick" }, list.map(x => h("button", { onclick: () => ideaSheet(x, m, () => s.close()) }, h("span", null, x.name, h("small", null, `${c0(x.sum.protein)} g protein, ${c0(x.sum.carbs)} g carbs, ${c0(x.sum.fat)} g fat${x.over ? `. Brings ${x.over}` : ""}`)), h("span", { class: "soft num small" }, `${c0(x.kcal)} cal`)))),
      all.length > 5 ? h("button", { class: "wide", onclick: () => { from = from + 5 < all.length ? from + 5 : 0; show(); s.scrollTop = 0; } }, from + 5 < all.length ? "Other ideas" : "Back to the first ones") : null, h("h3", { class: "gap" }, "What you eat"), diet] : null].flat(9).filter(Boolean));
  };
  show();
}
function ideaSheet(x, meal, up) {                            // what goes in it, then eat it now or plan it
  const d = C.day(), l = x.items.map(i => tagged(entry(i.food, i.g, i.said, null, ""), meal)), T = tickList(l), line = h("p", { class: "num" }), now = () => { const k = T.get().reduce((a, e) => { for (let i = 0; i < 4; i++) a[i] += (e.x[i] || 0) * e.g / 100; return a; }, [0, 0, 0, 0]); line.textContent = `${c0(k[0])} cal. Protein ${c0(k[1])} g, carbs ${c0(k[2])} g, fat ${c0(k[3])} g`; };
  const go = to => async () => { const g = T.get(); if (!g.length) return; s.close(); up(); await logged(to, g.map(e => ({ ...e, t: Date.now() })), `${to === d ? "Added" : "Planned"} ${x.name}, ${c0(g.reduce((a, e) => a + C.kcal(e), 0))} cal`); }, s = sheet(x.name, line, T.el, h("p", { class: "soft small gap" }, "Untick what you leave out. Amounts can be changed after adding."), h("button", { class: "main wide", onclick: go(d) }, "Add, I'm eating this"), h("button", { class: "wide", onclick: go("+" + d) }, "Plan it, I still have to make it"));
  for (const e of T.el) e.addEventListener("change", now); now();
}

/* ---------------------------------------------------------------- live scanner: nothing is photographed or kept */
let reader;
async function scan() {
  if (scan.on) return; scan.on = true;
  const video = h("video", { playsinline: true, muted: true, autoplay: true }), say = h("p", { role: "status" }, "Starting the camera…"), box = h("div", { class: "view" }, video, h("i")), typed = h("input", { inputmode: "numeric", autocomplete: "off", placeholder: "Or type the number", "aria-label": "Barcode number" });
  video.muted = true;
  const use = c => { s.close(); found(c); };
  const s = sheet("Scan a barcode", box, say, h("form", { class: "row gap", onsubmit: e => { e.preventDefault(); C.gtin(typed.value) ? use(typed.value) : say.textContent = "That number isn't complete. Type every digit under the barcode."; } }, typed, h("button", { class: "fit" }, "Look up")));
  let stream, open = true, last = "", same = 0;
  const stop = () => { open = false; stream?.getTracks().forEach(t => t.stop()); scan.on = false; document.removeEventListener("visibilitychange", hide); }, hide = () => { if (document.hidden) s.close(); };
  s.done = stop; document.addEventListener("visibilitychange", hide);
  reader ||= import("./lib/zxing.js").then(m => { m.prepareZXingModule({ overrides: { locateFile: () => new URL("lib/zxing_reader.wasm", document.baseURI).href } }); return m; });
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1080 } } }); }
  catch (e) { box.hidden = true; say.textContent = e.name === "NotAllowedError" ? "The camera is blocked. Allow it for this app in the phone's settings, or type the number." : "No camera found. Type the number instead."; return; }
  if (!open) return stream.getTracks().forEach(t => t.stop());
  video.srcObject = stream; await video.play().catch(() => {});
  const t = stream.getVideoTracks()[0]; if (t.getCapabilities?.().focusMode?.includes("continuous")) t.applyConstraints({ advanced: [{ focusMode: "continuous" }] }).catch(() => {});
  say.textContent = "Point the camera at a barcode.";
  const canvas = document.createElement("canvas"), ctx = canvas.getContext("2d", { willReadFrequently: true });
  while (open) {
    if (video.videoWidth) {
      const r = box.getBoundingClientRect(), k = Math.max(r.width / video.videoWidth, r.height / video.videoHeight), w = Math.min(video.videoWidth, r.width / k), hh = Math.min(video.videoHeight, r.height * .5 / k), z = Math.min(1, 1280 / w);
      canvas.width = w * z; canvas.height = hh * z; ctx.drawImage(video, (video.videoWidth - w) / 2, (video.videoHeight - hh) / 2, w, hh, 0, 0, canvas.width, canvas.height);
      try {
        const [b] = await (await reader).readBarcodes(ctx.getImageData(0, 0, canvas.width, canvas.height), { formats: ["EAN13", "EAN8", "UPCA", "UPCE"], maxNumberOfSymbols: 1, tryHarder: true }), c = b?.isValid && C.gtin(b.text) ? b.text : "";
        if (c && open) { same = c === last ? same + 1 : 1; last = c; if (same >= 2) { navigator.vibrate?.(60); return use(c); } }     // the same number twice in a row: no misreads
      } catch { reader = null; say.textContent = "The barcode reader didn't start. Type the number instead."; return; }
    }
    await new Promise(ok => setTimeout(ok, 90));
  }
}

/* ---------------------------------------------------------------- Discord: check-ins and backups */
const hook = ([id, token]) => `https://discord.com/api/v10/webhooks/${id}/${token}`;
function readLink(text) {                                    // the personal link (…#j=…), or null
  try { const j = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(/#j=([\w-]+)/.exec(text)[1].replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0)))); const ok = (a, n) => Array.isArray(a) && a.length === n && /^\d{15,22}$/.test(a[0]) && /^[\w-]{50,100}$/.test(a[1]) && a.slice(2).every(x => /^\d{15,22}$/.test(x)); return ok(j.s, 2) && ok(j.b, 4) ? { n: String(j.n || "").slice(0, 30), s: j.s, b: j.b } : null; } catch { return null; }
}
const post = text => online(hook(S.link.s), { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ content: text, flags: 4096, allowed_mentions: { parse: [] } }) });
async function checkIn() {                                   // the chosen check-in for the last finished day or week, once
  const s = S.share, today = C.day(); if (s.every === "off" || !S.link) return;
  const a = s.every === "day" ? C.shift(today, -1) : C.shift(C.monday(today), -7), b = s.every === "day" ? a : C.shift(a, 6), was = s.last; if (was >= b || !C.logged(S, a, b).length) return;
  const text = C.shareText(S, s.what, a, b); if (!text) return;
  s.last = b; await save(); try { await post(text); } catch { s.last = was; await save(); }
}
const pack = async () => C.lock({ ...S, link: S.link }, B.key, B.salt);
async function backup(now) {                                 // to Discord, locked. Two copies take turns by week, so a bad one never replaces the only one
  if (!B.key || !S.link || backup.busy || !now && (S.changed <= (B.at || 0) || Date.now() - (B.at || 0) < 20 * 3600e3)) return false;
  backup.busy = true;
  try {
    const at = Date.now(), f = new FormData(), slot = Math.floor(C.between("2024-01-01", C.day()) / 7) % 2;
    f.append("payload_json", JSON.stringify({ content: `Weightlus backup${S.me.name ? " of " + S.me.name.replace(/[^\p{L}\p{N} .'-]/gu, "") : ""}, <t:${Math.floor(at / 1000)}:f>. Locked with a password only they know.`, attachments: [], allowed_mentions: { parse: [] } }));
    f.append("files[0]", new Blob([await pack()], { type: "text/plain" }), `weightlus-${at}.txt`);
    await online(`${hook(S.link.b)}/messages/${S.link.b[2 + slot]}`, { method: "PATCH", body: f });
    B.at = at; B.failed = null; await put("backup", B); return true;
  } catch (e) { B.failed = why(e); await put("backup", B).catch(() => {}); if (now) throw e; return false; } finally { backup.busy = false; }
}
async function stored(link) {                                // the backups in Discord, newest first: [{at, url}]
  const l = await Promise.all(link.b.slice(2).map(async id => { const m = await (await online(`${hook(link.b)}/messages/${id}`)).json(), a = m.attachments?.[0]; return a && { at: +(/(\d{13})/.exec(a.filename) || [])[1] || 0, url: a.url }; }));
  return l.filter(Boolean).sort((a, b) => b.at - a.at);
}
async function restore(bytes, password) {
  const r = await C.unlock(bytes, password), link = S.link || r.S.link; S = { ...C.migrate(r.S), link }; B = r.key ? { key: r.key, salt: r.salt, at: Date.now(), build: BUILD } : { ...B, at: 0 }; S.changed = r.key ? 0 : Date.now();
  await put("log", S); await put("backup", B); cur = C.day(); view = "today";
}
const saveFile = (name, data) => { const bytes = typeof data === "string" ? new TextEncoder().encode(data) : new Uint8Array(data); let t = ""; for (let i = 0; i < bytes.length; i += 8192) t += String.fromCharCode(...bytes.subarray(i, i + 8192)); return APP.save(name, btoa(t)); };
async function toFile() {
  const bytes = await pack(), name = `weightlus-backup-${C.day()}.txt`, file = new File([bytes], name, { type: "text/plain" });
  if (/iPhone|iPad/.test(navigator.userAgent) && navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file] }); } catch { return; } }
  else if (APP) { if (!saveFile(name, bytes)) return toast("Saving didn't work. Try again."); }
  else { const u = URL.createObjectURL(file), a = h("a", { href: u, download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000); }
  B.fileAt = Date.now(); await put("backup", B); draw();
}
function setPassword(then) {
  const p = h("input", { type: "password", autocomplete: "new-password" }), q = h("input", { type: "password", autocomplete: "new-password" }), msg = h("p", { class: "over gap", role: "alert" }), change = !!B.key, go = h("button", { class: "main wide" }, change ? "Set the new password" : "Turn on backups");
  const s = sheet(change ? "New backup password" : "Backup password", change ? h("p", { class: "gap" }, "Your log stays as it is. A new backup is made right away with the new password. Older backups still need the old one.") : null, h("p", null, "Backups are locked with this password before they leave the phone. Four random words work well. Save it in a password manager or on paper: without it nobody can open a backup. As long as this phone works, you can set a new one."), field("Password, 12 characters or more", p), field("Once more", q), msg, go);
  go.onclick = async () => {
    if (p.value.length < 12) return msg.textContent = "Use 12 characters or more."; if (p.value !== q.value) return msg.textContent = "The two don't match.";
    go.disabled = true; msg.textContent = "";
    if (S.link && !B.at) try {                               // a new phone must not write over the old log
      const [b] = await stored(S.link); if (b && !setPassword.over) { go.disabled = false; msg.textContent = `There is already a backup from ${clock(b.at)}. To get that log back, close this and choose Restore. To replace it with this phone's log, press the button again.`; setPassword.over = true; return; }
    } catch (e) { go.disabled = false; return msg.textContent = why(e); }
    for (let i = 0; backup.busy && i < 100; i++) await new Promise(ok => setTimeout(ok, 200));      // one with the old password may be on its way
    const salt = crypto.getRandomValues(new Uint8Array(16)), key = await C.makeKey(p.value, salt); B.salt = salt; B.key = key; await put("backup", B);
    let text = "Password set."; if (S.link) try { await backup(true); text = "Backed up."; } catch (e) { text = why(e); }
    s.close(); draw(); toast(text); then?.();
  };
}
function restoreSheet() {
  const p = h("input", { type: "password", autocomplete: "current-password" }), file = h("input", { type: "file" }), msg = h("p", { class: "gap", role: "status" }), go = h("button", { class: "main wide" }, "Restore");
  const some = Object.keys(S.days).length || Object.keys(S.weight).length;
  const s = sheet("Restore a backup", S.link ? h("p", null, "The newest backup in Discord is used, unless you choose a file.") : h("p", null, "Choose a backup file. For the backups in Discord, open your personal link first or paste it under Settings."), some ? h("p", { class: "over gap" }, "This replaces the log on this phone.") : null, field(S.link ? "Backup file (optional)" : "Backup file", file), field("Backup password", p), msg, go);
  go.onclick = async () => {
    go.disabled = true; msg.textContent = "Opening…"; const bad = t => { msg.textContent = t; go.disabled = false; };
    let list; try { list = file.files[0] ? [new Uint8Array(await file.files[0].arrayBuffer())] : S.link ? (await stored(S.link)).map(b => b.url) : []; } catch (e) { return bad(why(e)); }
    if (!list.length) return bad(S.link ? "There is no backup in Discord yet." : "Choose a file first.");
    let last; for (const b of list) try { await restore(typeof b === "string" ? new Uint8Array(await (await online(b)).arrayBuffer()) : b, p.value); s.close(); draw(); return toast(`Restored: ${plural(Object.keys(S.days).length, "day")} of food.`); } catch (e) { last ||= e.message; }
    bad(last === "password" ? "That password doesn't open it." : last === "file" ? "That isn't a Weightlus backup." : "The backup didn't load. Check the connection. If it keeps failing: download the newest file from the backup channel in Discord and choose it here.");
  };
}

async function keepSafe(raw) { await put("safe", [{ at: Date.now(), build: B.build || "first", S: raw }, ...(await get("safe") || [])].slice(0, 4)); }      // the log as it was, before an update touches it
async function safeSheet() {
  const l = await get("safe") || [], s = sheet("Earlier copies", h("p", { class: "soft" }, l.length ? "Before each update and before starting over, the log is kept here as it was. Going back also keeps the current log here." : "Nothing here yet. The next update keeps a copy first."), h("div", { class: "pick" }, l.map(x => h("button", { onclick: async () => { const now = structuredClone(S); try { S = C.migrate(x.S); } catch (e) { return toast(e.message); } await keepSafe(now); await save(); s.close(); draw(); toast("Done. That log is back."); } }, h("span", null, clock(x.at)), h("span", { class: "soft small num" }, plural(Object.keys(x.S.days).length, "day"))))));
}

/* ---------------------------------------------------------------- the goal together: two small messages in the hidden backup channel, one per phone */
let mate = null, mateAt = 0;
async function teamConfig() {                                // where the two messages are: written by links.py into a message of this person's own backup webhook
  const w = await (await online(hook(S.link.b))).json(), id = (/ (\d{15,22})$/.exec(w.name || "") || [])[1]; if (!id) return null;
  const m = await (await online(`${hook(S.link.b)}/messages/${id}`)).json(), x = /^Together: (\d{15,22}) ([\w-]{50,100}) (\d{15,22}) (\d{15,22})$/.exec(m.content || ""); return x ? x.slice(1) : null;
}
const slot = (id, text) => online(`${hook(S.team.c)}/messages/${id}`, text === undefined ? {} : { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ content: text, allowed_mentions: { parse: [] } }) });
async function together(now) {                               // send which days are logged when that changed, look at the other one at most every 10 minutes
  const T = S.team; if (!T?.on || !T.c || !S.link || together.busy) return false; together.busy = true;
  try {
    const mine = X.teamText(S, C.day()); if (mine !== T.sent) { await slot(T.c[2], mine); T.sent = mine; await put("log", S); }
    if (now || Date.now() - mateAt > 6e5) { mate = X.readTeam((await (await slot(T.c[3])).json()).content); mateAt = Date.now(); const n = Object.keys(T.won || {}).length; X.teamWeek(S, C.day(), mate); if (Object.keys(T.won || {}).length !== n) await save(); }
    return true;
  } catch (e) { if (now) throw e; return false; } finally { together.busy = false; }
}
function teamPart() {
  if (!S.link) return null; const T = S.team, row = (n, b) => h("div", { class: "habit" }, h("div", { class: "row" }, h("span", null, n), h("span", { class: "fit soft small num" }, `${X.count(b)} of ${X.NEED} days`)), h("div", { class: "dots", role: "img", "aria-label": `${X.count(b)} days` }, [...b].map(x => h("i", { class: x === "1" ? "yes" : null }))));
  const on = async e => { e.target.disabled = true; try { const c = T?.c || await teamConfig(); if (!c) { e.target.disabled = false; return toast("The goal together isn't set up in Discord yet."); } S.team = { won: {}, ...T, c, on: true, sent: "" }; await save(); await together(true); draw(); } catch (x) { if (S.team) S.team.on = false; await save(); e.target.disabled = false; toast(why(x)); } };
  if (!T?.on) return [h("h2", null, "Together"), h("p", { class: "soft" }, `Both log ${X.NEED} days a week. The other person sees only which days you logged, never what you ate or weigh.`), h("button", { class: "wide", onclick: on }, "Turn on")];
  const v = X.teamWeek(S, C.day(), mate); return [h("h2", null, "Together"), h("p", null, v.both ? "You both made it this week." : `This week: both log ${X.NEED} days.`), row("You", v.mine), mate ? row(mate.name, v.other) : h("p", { class: "soft gap" }, mateAt ? "The other person hasn't turned it on yet." : "Looking…"), v.won ? h("p", { class: "soft small gap" }, `${plural(v.won, "week")} made together so far.`) : null,
    h("button", { class: "bare soft wide", onclick: async e => { e.target.disabled = true; try { await slot(T.c[2], "Weightlus together: off"); T.on = false; T.sent = ""; mate = null; mateAt = 0; await save(); draw(); toast("Off. The other phone no longer sees your days."); } catch (x) { e.target.disabled = false; toast(why(x)); } } }, "Turn off")];
}

/* ---------------------------------------------------------------- the plan (rules in plan.js) */
const SHOWS = { habit: "Habit of the moment", week: "The week as a whole", weigh: "Weigh-in day", check: "Check-in every 2 weeks", num: "Weight in numbers, not only the trend", look: "Look back at the end of a month", moves: "Exercise page: a timer for walk, treadmill, elliptical and bike (off at first)", mood: "Mood page (off at first)" }, hasChat = !!APP?.chat, shows = k => k === "chat" ? hasChat && S.show?.chat === true : k === "mood" || k === "moves" ? S.show?.[k] === true : S.show?.[k] !== false;
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"], NEWS = [[1, "New: a personal plan", "One weigh-in a week, one small habit at a time, and a check-in every 2 weeks. Your log is unchanged."]];
const habitName = x => { const H = P.HABIT[x.id]; return H ? x.goal ? `${H.name}: ${c0(x.goal)} g a day` : H.name : "Habit"; };
function weighSheet(d) { const i = h("input", { inputmode: "decimal", autocomplete: "off", value: d ? lb(S.weight[d]) : "" }), s = sheet(d ? `Weigh-in of ${C.words(d)}` : "Weigh-in", field("Weight in lb", i), h("button", { class: "main wide", onclick: () => { const n = +i.value.replace(",", "."); if (n > 0) { s.close(); weighIn(n * LB, d || C.day()); } } }, "Save"), d ? h("button", { class: "wide", onclick: () => { s.close(); removeWeight(d); } }, "Remove") : null); }
async function removeWeight(d) {
  if (Object.keys(S.weight).length < 2) return toast("This is the only weigh-in, and the target is worked out from it. Tap it to change it."); const kg = S.weight[d], hit = Object.entries(S.plan?.hit || {}).filter(x => x[1] === d); delete S.weight[d]; for (const [k] of hit) delete S.plan.hit[k]; C.retarget(S, C.day()); await save(); draw();
  toast("Weigh-in removed", "Undo", async () => { S.weight[d] = kg; for (const [k, v] of hit) S.plan.hit[k] = v; C.retarget(S, C.day()); await save(); draw(); });
}
function habitLine() {
  const p = S.plan, x = p?.habit; if (!x || !P.HABIT[x.id] || !shows("habit") || cur !== C.day() || cur > C.shift(x.start, P.STEP - 1)) return null;
  const H = P.HABIT[x.id], l = P.habitDays(S, cur), n = l.filter(d => d.state).length, now = H.now ? `${c0(H.now(S, cur))} of ${c0(x.goal)} ${H.unit}` : "", did = !!x.done[cur];
  return h("div", { class: "habit" }, h("div", { class: "row" }, h("span", null, H.name, h("small", null, `Day ${C.between(x.start, cur) + 1} of ${P.STEP}`)), H.hand ? h("button", { class: "fit", "aria-pressed": String(did), onclick: async () => { if (did) delete x.done[cur]; else x.done[cur] = true; await save(); draw(); } }, did ? "Done today" : "Did it") : h("span", { class: "fit soft small num" }, now)), h("div", { class: "dots", role: "img", "aria-label": `${n} of ${P.times(x)} days` }, l.map(d => h("i", { class: d.state ? "yes" : d.state === false ? "no" : null }))));
}
function weekLine() {
  const w = shows("week") && S.plan && cur === C.day() && P.week(S, cur); if (!w) return null;
  return h("p", { class: "soft small gap num" }, `This week: ${c0(w.avg)} a day so far. ${w.room ? `About ${c0(w.room)} a day still fits.` : w.over ? "Nothing to make up for, just eat your usual target." : "Right where it should be."}`);
}
function card() {                                            // at most one card at a time
  const now = C.day(), p = S.plan; if (cur !== now) return null; const box = (t, x, ...b) => h("div", { class: "note" }, h("h3", null, t), h("p", { class: "soft" }, x), h("div", { class: "row" }, b)), n = NEWS.find(x => x[0] > S.news);
  if (!p && S.me.sex && shows("check") && p === null) return box(n ? n[1] : "Make a plan", n ? n[2] : "One weigh-in a week, one small habit at a time, and a check-in every 2 weeks.", h("button", { class: "main", onclick: planSheet }, "Make my plan"), h("button", { onclick: async () => { S.plan = false; S.news = NEWS.at(-1)[0]; await save(); draw(); } }, "Not now"));
  if (p && P.resting(S, now)) return box("Break week", `Eat about ${c0(P.goal(S, now))} a day until ${C.words(P.resting(S, now).to, { weekday: "long" })}. Your weight is meant to stay the same.`);
  if (p && now >= p.next && shows("check")) return box("Your 2-week check-in", "Two short questions, then one suggestion.", h("button", { class: "main", onclick: checkSheet }, "Start"));
  if (p && shows("weigh") && P.weighDue(S, now)) return box("Weigh-in day", "Before breakfast works best. Then you're done for the week.", h("button", { class: "main", onclick: () => weighSheet() }, "Weigh in"), h("button", { onclick: async () => { p.skip = now; await save(); draw(); } }, "Skip this week"));
  const last = C.shift(now.slice(0, 7) + "-01", -1).slice(0, 7), rv = shows("look") && S.look !== last && +now.slice(8) <= 10 && X.review(S, last, shows("num"));
  if (rv) return box(`Your ${C.words(last + "-01", { month: "long" })}`, "A short look back at what went well.", h("button", { class: "main", onclick: async () => { S.look = last; await save(); lookSheet(last); draw(); } }, "Look back"), h("button", { onclick: async () => { S.look = last; await save(); draw(); } }, "Not now"));
  return null;
}
function lookSheet(m) {
  const all = X.months(S).filter(x => X.review(S, x)), v = X.review(S, m, shows("num")); if (!v) return; const pick = select(all.map(x => [x, C.words(x + "-01", { month: "long", year: "numeric" })]), m);
  const s = sheet(v.name, all.length > 1 ? field("Month", pick) : null, h("ul", null, v.lines.map(t => h("li", null, t))), h("p", { class: "gap num" }, `On average ${c0(v.kcal)} calories a day: protein ${c0(v.protein)} g, carbs ${c0(v.carbs)} g, fat ${c0(v.fat)} g.`), v.notes.length ? [h("h3", { class: "gap" }, "Good to know"), h("ul", null, v.notes.map(t => h("li", { class: "soft" }, t)))] : null); pick.addEventListener("change", () => { s.close(); lookSheet(pick.value); });
}
function planSheet() {
  const p = S.plan, day = select([...DAYS.map((d, i) => [String(i), d]), ["none", "No weigh-ins"]], p ? String(p.weigh ?? "none") : "3"), num = select([["yes", "Yes"], ["no", "No, only the trend"]], shows("num") ? "yes" : "no");
  const s = sheet(p ? "Weigh-in day" : "Your plan", p ? null : h("p", null, "The first 2 weeks are for getting used to logging. Nothing else changes. After that there is a short check-in every 2 weeks, with one suggestion you can take or leave."), field("Weigh-in day, once a week", day), field("Show your weight in numbers?", num),
    h("button", { class: "main wide", onclick: async () => { const w = day.value === "none" ? null : +day.value; if (p) p.weigh = w; else P.start(S, C.day(), w); S.show.num = num.value === "yes"; S.news = NEWS.at(-1)[0]; await save(); s.close(); if (!p) { view = "plan"; scrollTo(0, 0); } draw(); } }, p ? "Save" : "Start my plan"));
}
function habitSheet() {
  const now = C.day(), old = S.plan.habit, ideas = P.habitIdeas(S, now), go = async (id, g) => { if (old && id === old.id && g === undefined) { P.setHabit(S, now, id, old.goal); } else P.setHabit(S, now, id, g); await save(); s.close(); draw(); };
  const s = sheet("One habit for 2 weeks", h("p", { class: "soft" }, "The first one fits your log best."), h("div", { class: "pick" }, ideas.map(x => h("button", { onclick: () => go(x.id, x.goal) }, h("span", null, habitName(x), h("small", null, [x.note, P.HABIT[x.id].why].filter(Boolean).join(". "))))), h("button", { onclick: () => go(null) }, "No habit for now")));
}
function checkSheet() {
  const p = S.plan, now = C.day(), three = (a, b, c) => select([["", "Choose"], ["2", a], ["1", b], ["0", c]], ""), en = three("Good", "So-so", "Low"), sl = three("Good", "So-so", "Bad"), lastW = Object.keys(S.waist).sort().pop(), waist = !lastW || C.between(lastW, now) > 27 ? h("input", { inputmode: "decimal", autocomplete: "off" }) : null, msg = h("p", { class: "over gap", role: "alert" });
  const s = sheet("Check-in", field("Your energy in the last 2 weeks", en), field("Your sleep", sl), waist && field("Waist in inches, at the belly button (optional)", waist), msg, h("button", { class: "main wide", onclick: async () => {
    if (!en.value || !sl.value) return msg.textContent = "Answer both questions."; const n = waist ? +waist.value.replace(",", ".") : 0; if (n && !(n > 15 && n < 90)) return msg.textContent = "That waist size doesn't look right."; if (n) S.waist[now] = n;
    const feel = { energy: +en.value, sleep: +sl.value }, r = P.checkIn(S, now, feel), rec = { d: now, feel, kind: r.kind, title: r.title, days: r.days, kcal: Math.round(r.kcal), rate: r.trend ? +r.trend.rate.toFixed(2) : null, took: null }; p.checks.push(rec); p.next = C.shift(now, P.STEP); await save(); s.close();
    const end = async took => { rec.took = took; if (took) P.accept(S, now, r.act); await save(); t.close(); draw(); if (!(took && r.act?.habit)) habitSheet(); }, t = sheet(r.title, h("p", null, r.text), r.act ? [h("button", { class: "main wide", onclick: () => end(true) }, r.act.adj ? `Change my target by ${r.act.adj > 0 ? "+" : "−"}${Math.abs(r.act.adj)}` : r.act.rest ? "Start a break week" : `Make it my habit: ${P.HABIT[r.act.habit].name.toLowerCase()}`), h("button", { class: "wide", onclick: () => end(false) }, "No, leave it as it is")] : h("button", { class: "main wide", onclick: () => end(null) }, "Next: your habit")); draw();
  } }, "See my suggestion"));
}
function plan() {
  const p = S.plan, now = C.day();
  if (S.team?.on && Date.now() - mateAt > 6e5) together().then(ok => { if (ok && view === "plan" && !document.querySelector("dialog")) draw(); });
  if (!p) return [h("h1", null, "Plan"), h("p", { class: "gap" }, S.me.sex ? "One weigh-in a week, one small habit at a time, and a check-in every 2 weeks. Staying healthy comes first, losing weight second." : "The plan starts from your target. Answer those questions first."), h("button", { class: "main wide", onclick: () => S.me.sex ? planSheet() : setup() }, S.me.sex ? "Make my plan" : "Calculate my target"), teamPart()];
  const settle = C.between(p.start, now) < P.STEP, rest = P.resting(S, now), l = P.habitDays(S, now), n = l.filter(d => d.state).length, over = l.length && now > l.at(-1).d, ms = P.milestones(S), w = Object.keys(S.waist).sort(), nw = p.weigh != null && P.nextWeigh(S, now), diff = w.length > 1 ? S.waist[w.at(-1)] - S.waist[w[0]] : 0;
  return [h("h1", null, "Plan"), h("p", { class: "gap" }, rest ? `Break week until ${C.words(rest.to, { weekday: "long", month: "long", day: "numeric" })}: about ${c0(P.goal(S, now))} calories a day.` : settle ? "Getting used to it: just log. Nothing else changes yet." : "Log, one habit, one weigh-in a week."), h("p", { class: "soft" }, now >= p.next ? "Your check-in is ready." : `Next check-in: ${C.words(p.next, { weekday: "long", month: "long", day: "numeric" })}.`), now >= p.next ? h("button", { class: "main wide", onclick: checkSheet }, "Start the check-in") : null,
    h("h2", null, "Habit"), p.habit ? [h("p", null, habitName(p.habit)), h("p", { class: "soft num" }, `${n} of ${P.times(p.habit)} days${over ? ", finished" : ""}. ${P.HABIT[p.habit.id]?.why || ""}`)] : h("p", { class: "soft" }, "None at the moment."), h("button", { class: "wide", onclick: habitSheet }, p.habit ? "Choose another habit" : "Choose a habit"),
    h("h2", null, "Weight"), h("p", null, `Trend: ${P.trendWord(P.trend(S, now))}.`), h("p", { class: "soft" }, p.weigh == null ? "No weigh-ins planned." : nw ? `Next weigh-in: ${C.words(nw, { weekday: "long", month: "long", day: "numeric" })}.` : ""), h("button", { class: "wide", onclick: planSheet }, "Change the weigh-in day"), teamPart(),
    ms.length ? [h("h2", null, "Milestones"), h("ul", null, ms.map(m => h("li", { class: "meter" }, h("span", null, `${m.pc}% down${shows("num") ? `, ${m.lb.toFixed(0)} lb` : ""}`), h("span", { class: "soft" }, m.on ? `Reached ${C.words(m.on)}` : "Ahead")))), h("p", { class: "soft small" }, "3 to 5% already improves health, according to the US obesity guideline.")] : null,
    w.length ? [h("h2", null, "Waist"), h("p", null, w.length > 1 ? diff ? `${Math.abs(diff).toFixed(1)} in ${diff < 0 ? "smaller" : "bigger"} since ${C.words(w[0])}.` : "The same as at the start." : "First measurement saved. The check-in asks again in about a month.")] : null,
    S.me.need && S.me.pace > 0 ? [h("h2", null, "Break week"), h("p", { class: "soft" }, "For a holiday, a trip or a hard week: 7 days at maintenance. It is part of the plan, not a failure."), rest ? h("button", { class: "wide", onclick: async () => { P.endRest(S, now); await save(); draw(); } }, "End the break") : h("button", { class: "wide", onclick: async () => { P.rest(S, now); await save(); draw(); toast("Break week started.", "Undo", async () => { P.endRest(S, C.day()); await save(); draw(); }); } }, "Start a break week")] : null,
    p.checks.length ? [h("h2", null, "Past check-ins"), h("ul", null, [...p.checks].reverse().slice(0, 12).map(x => h("li", { class: "meter" }, h("span", null, x.title), h("span", { class: "soft" }, C.words(x.d, { month: "short", day: "numeric" })), h("span", { class: "soft small" }, `${x.days} days logged, ${c0(x.kcal)} a day${x.took ? ", taken" : x.took === false ? ", skipped" : ""}`))))] : null];
}

/* ---------------------------------------------------------------- Today */
const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1, installed = matchMedia("(display-mode: standalone)").matches || navigator.standalone === true || !!APP;
let install; addEventListener("beforeinstallprompt", e => { e.preventDefault(); install = e; if (view === "today") draw(); });
function banner() {
  if (APP && appState().update) return appUpdate();
  if (!installed && ios) return h("div", { class: "note" }, h("h3", null, "Put it on your Home Screen first"), h("p", { class: "soft" }, "In Safari: Share button, then Add to Home Screen, then open it from there. The app on the Home Screen keeps its own log, separate from this tab."));
  if (!installed && install) return h("div", { class: "note" }, h("h3", null, "Install the app"), h("p", { class: "soft" }, "It gets its own icon and the log is safer from cleanups."), h("button", { class: "main", onclick: async () => { const i = install; install = null; await i.prompt(); draw(); } }, "Install"));
  const n = Object.keys(S.days).length;
  if (!B.key && n >= 1 && !(B.later > C.day())) return h("div", { class: "note" }, h("h3", null, "Nothing is backed up yet"), h("p", { class: "soft" }, "If the phone breaks or the app is deleted, the log is gone."), h("div", { class: "row" }, h("button", { class: "main", onclick: () => setPassword() }, "Turn on backups"), h("button", { onclick: async () => { B.later = C.shift(C.day(), 3); await put("backup", B); draw(); } }, "Remind me in 3 days")));
  if (!B.key && B.later > C.day()) return;
  const at = Math.max(B.at || 0, B.fileAt || 0);
  if (n && S.changed > at && Date.now() - at > 7 * 864e5) return h("div", { class: "note" }, h("h3", null, `Last backup: ${at ? clock(at) : "never"}`), B.failed && h("p", { class: "soft" }, B.failed), h("button", { class: "main", onclick: () => S.link ? backup(true).then(() => { draw(); toast("Backed up."); }, e => toast(why(e))) : toFile() }, "Back up now"));
}
/* Android app: what was said to the voice assistant waits here, because anyone in the room could have said it. Add reads it like typed text, with the time it was said */
function spokenPart() {
  return (appState().spoken || []).map(x => h("div", { class: "note" }, h("h3", null, `“${x.text}”`), h("p", { class: "soft small" }, `By voice, ${x.where}, ${C.day(x.t) === C.day() ? "" : `${dayName(C.day(x.t)).toLowerCase()}, `}${H.say(x.t)}`), h("div", { class: "row" }, h("button", { class: "main", onclick: e => { e.target.disabled = true; addSpoken(x); } }, "Add"), h("button", { onclick: () => { APP.spokenDone(x.id); draw(); } }, "No"))));
}
async function addSpoken(x) {
  const was = S.changed, d = C.day(x.t), own = H.clocks(x.text).length || /\b(yesterday|last night)\b/i.test(x.text), end = () => { if (S.changed !== was) APP.spokenDone(x.id); draw(); };      // nothing was saved: it keeps waiting
  if (!await active(x.text, d)) await take(x.text, d, false, own ? null : x.t); const open = [...document.querySelectorAll("dialog[open]")].pop(); if (S.changed !== was || !open) return end(); const done = open.done; open.done = () => { done?.(); setTimeout(end, 600); };
}
function today() {
  const list = S.days[cur] || [], t = C.total(list), k = t.sum.kcal || 0, goal = P.goal(S, cur), left = goal ? goal - k : 0, over = goal && k > goal * 1.05, isNow = cur === C.day(), plan = G.planned(S, cur), rest = left - plan, yes = C.shift(cur, -1), rows = [...planRows(cur), ...(isNow ? planRows(yes, "yesterday, ") : [])];
  const other = n => { const d = C.shift(cur, n); if (d <= C.day()) { cur = d; draw(); } };
  return [sideways(h("div", null, h("div", { class: "days" }, h("button", { class: "bare", "aria-label": "Day before", onclick: () => { cur = C.shift(cur, -1); draw(); } }, "‹"), h("h1", null, dayName(cur)), h("button", { class: "bare", "aria-label": "Day after", disabled: isNow, onclick: () => { cur = C.shift(cur, 1); draw(); } }, "›")), isNow && new Date().getHours() < 4 ? h("p", { class: "soft small late" }, `Still ${C.words(cur, { weekday: "long" })}. The new day starts at 4 AM.`) : null,
    h("div", { class: "gauge" }, face(goal ? k / goal : k ? .5 : 0, !k ? "sleep" : over ? "flat" : "smile"), h("div", null, h("p", { class: "big num" }, c0(goal ? Math.abs(left) : k)), h("p", { class: over ? "over" : null }, goal ? left >= 0 ? "calories left" : "calories over" : "calories"), goal ? [h("p", { class: "soft small num" }, `${c0(k)} of ${c0(goal)}`), plan ? h("p", { class: "small num" }, rest >= 0 ? `${c0(rest)} left after your plan` : `${c0(-rest)} over with your plan`) : null] : h("button", { class: "bare small soft", onclick: () => go("you") }, "Set a target ›"))),
    h("div", { class: "macros num" }, [["Protein", "protein"], ["Carbs", "carbs"], ["Fat", "fat"]].map(([n, c]) => { const p = c === "protein" && I.proteinGoal(S); return h("div", null, h("b", null, `${c0(t.sum[c])} g`), h("span", { class: "soft small" }, p ? `${n} of ${c0(p)} g` : n), p ? h("i", null, fill((t.sum[c] || 0) / p)) : null); }))), other),
    isNow ? spokenPart() : null, habitLine(), weekLine(), banner() || card(), list.length ? [N.group(list).map(([m, l]) => [h("h3", { class: "mealhead" }, h("span", null, MEAL[m]), h("span", { class: "num" }, `${c0(l.reduce((a, e) => a + C.kcal(e), 0))} cal`)), h("ul", { class: "log" }, H.sorted(l, cur).map(e => swipe("li", hold(h("button", { onclick: () => edit(e, cur) }, h("span", null, e.said, h("small", null, [H.known(e, cur) && H.say(e.t), ...brief(e)].filter(Boolean).join(" · "))), N.salty(e) ? h("span", { class: "num soft small" }, `${c0(N.salty(e))} mg sodium`) : h("span", { class: "num" }, c0(C.kcal(e)))), () => edit(e, cur)), e.said, () => removeFood(cur, e), () => onceMore(cur, e))))]), B.swiped ? null : h("p", { class: "soft small hint" }, "Hold a food to change it or its time. Swipe left to remove it, right to add it again.")] : h("p", { class: "soft empty" }, isNow ? "Nothing logged yet. Type it the way you'd say it: 2 eggs, toast and a coffee. Also works: salt on my breakfast, or I slept badly." : "Nothing logged this day."),
    shows("moves") && S.moves[cur]?.length ? [h("h3", { class: "mealhead" }, "Active"), h("ul", { class: "log notes" }, S.moves[cur].map(e => swipe("li", h("button", { onclick: () => moveSheet(cur, e) }, h("span", null, E.nameOf(e), h("small", null, E.line(e)))), E.nameOf(e), () => dropMove(cur, e))))] : null,
    S.notes[cur]?.length ? [h("h3", { class: "mealhead" }, "Notes"), h("ul", { class: "log notes" }, S.notes[cur].map(n => swipe("li", hold(h("button", { onclick: () => noteSheet(cur, n) }, h("span", null, n.text)), () => noteSheet(cur, n)), "the note", () => dropNote(cur, n))))] : null,
    rows.length ? [h("h3", { class: "gap" }, "Planned"), h("ul", { class: "log" }, rows)] : null,
    list.length || Object.keys(S.meals).length || Object.keys(S.recipes).length || C.logged(S, C.shift(cur, -14), C.day()).length ? h("div", { class: "row gap" }, !list.length && S.days[C.shift(cur, -1)]?.length ? h("button", { onclick: () => logged(cur, X.copyOf(S.days[C.shift(cur, -1)]), "Added the same as the day before") }, "Same as the day before") : null, h("button", { class: "bare soft fit", onclick: mealsSheet }, "Meals"), isNow && goal ? h("button", { onclick: () => fitsSheet() }, "What should I eat?") : null) : isNow && goal ? h("button", { class: "wide", onclick: () => fitsSheet() }, "What should I eat?") : null,
    list.length ? [h("h2", null, isNow ? "Nutrition so far today" : "Nutrition this day"), nutrition(C.nutrients(S, cur, cur), isNow ? "So far today against" : "This day against"), h("button", { class: "bare soft wide", onclick: () => go("progress") }, "Averages of 7, 30 and 90 days ›")] : null];
}
/* The tabs: up to five in the bar; with more pages, the first four of the order and "More" for the rest. Press and hold one, then drag it. The order sits with the switches in S.show, so backups carry it */
const TABS = { today: "Today", plan: "Plan", progress: "Progress", moves: "Exercise", chat: "Chat", mood: "Mood", you: "Settings" };
const allTabs = () => { const k = Object.keys(TABS), o = Array.isArray(S.show?.tabs) ? [...new Set(S.show.tabs)].filter(x => k.includes(x)) : []; return [...o, ...k.filter(x => !o.includes(x))]; };
const tabs = () => allTabs().filter(v => !["moves", "chat", "mood"].includes(v) || shows(v));
const ICON = { today: ["M12 7.6C10.3 5.9 4.5 5.8 4.5 12.3c0 4.6 2.9 8.4 5.4 8.4 1 0 1.4-.5 2.1-.5s1.1.5 2.1.5c2.5 0 5.4-3.8 5.4-8.4 0-6.5-5.8-6.4-7.5-4.7zM12 7.4c0-1.700.6-3.100 2-3.900"], plan: ["M6 21V4M6 4.800h11.500l-2.600 3.700 2.600 3.700H6"], progress: ["M5 20v-6M12 20V9M19 20V4.500"], moves: ["M7 7.500v9M17 7.500v9M3.800 10v4M20.200 10v4M7 12h10"], chat: ["M5.500 5h13A1.500 1.500 0 0 1 20 6.500v8a1.500 1.500 0 0 1-1.500 1.500H11l-4.500 4v-4h-1A1.500 1.500 0 0 1 4 14.500v-8A1.500 1.500 0 0 1 5.500 5z"], mood: ["M12 3.800a8.200 8.200 0 1 0 0 16.400 8.200 8.200 0 0 0 0-16.400zM8.300 14c.9 1.400 2.200 2.100 3.700 2.100s2.800-.7 3.700-2.100M9.200 9.400v.8M14.800 9.400v.8"], you: ["M4 7h8.500M17.500 7H20M15 4.600v4.800M4 17h2.500M11.500 17H20M9 14.600v4.800"], more: ["M5.500 12h.01M12 12h.01M18.500 12h.01"] };
const icon = v => h("svg", { viewBox: "0 0 24 24", width: 23, height: 23, fill: "none", stroke: "currentColor", "stroke-width": v === "more" ? 3 : 1.8, "stroke-linecap": "round", "stroke-linejoin": "round", "aria-hidden": "true" }, h("path", { d: ICON[v][0] }));
const inBar = () => { const l = tabs(); return l.length > 5 ? l.slice(0, 4) : l; }, ABOUT = { today: "What you ate", plan: "Habit, weigh-ins and check-in", progress: "Averages, weight and nutrients", moves: "Timer and activity", chat: "Talk about your log", mood: "How your days feel", you: "Target, backups and what the app shows" };
function moreSheet() {
  const bar = inBar(), s = sheet("More", h("div", { class: "pick pages" }, tabs().filter(v => !bar.includes(v)).map(v => h("button", { "data-tab": v, "aria-current": view === v ? "page" : null, onclick: () => { s.close(); go(v); } }, icon(v), h("span", { class: "grow" }, TABS[v], h("small", null, ABOUT[v])), h("span", { class: "soft", "aria-hidden": "true" }, "›")))), h("button", { class: "bare soft wide", onclick: () => { s.close(); tabSheet(); } }, "Choose what is in the bar"));
}
async function setTabs(l) { let i = 0; S.show.tabs = allTabs().map(v => l.includes(v) ? l[i++] : v); await save(); draw(); }      // a page that is off keeps its place
function arrange(nav) {
  let b = null, id = null, x = 0, y = 0, t, on = false, from = 0, to = 0, w = 1, off; const all = [...nav.children].filter(x => x.dataset.tab), clear = () => { clearTimeout(t); all.forEach(e => { e.style.transform = ""; e.classList.remove("lift"); }); nav.classList.remove("moving"); b = null; on = false; };
  nav.addEventListener("pointerdown", e => {
    const el = e.target.closest("button"); if (!el?.dataset.tab || e.button || b) return; b = el; id = e.pointerId; x = e.clientX; y = e.clientY; from = to = all.indexOf(el); w = el.offsetWidth;
    t = setTimeout(() => { on = true; off = noClick(); try { b.setPointerCapture(id); } catch { /* already let go */ } b.classList.add("lift"); nav.classList.add("moving"); navigator.vibrate?.(15); }, 350);
  });
  nav.addEventListener("pointermove", e => {
    if (!b || e.pointerId !== id) return; const dx = e.clientX - x; if (!on) { if (Math.hypot(dx, e.clientY - y) > 9) clear(); return; }
    to = Math.max(0, Math.min(all.length - 1, from + Math.round(dx / w))); b.style.transform = `translateX(${Math.max(-from * w, Math.min((all.length - 1 - from) * w, dx))}px)`;
    all.forEach((el, i) => { if (el !== b) el.style.transform = i > from && i <= to ? `translateX(${-w}px)` : i < from && i >= to ? `translateX(${w}px)` : ""; });
  });
  const end = e => { if (!b || e.pointerId !== id) return; const was = on, l = all.map(x => x.dataset.tab); clear(); if (!was) return; off(); if (e.type === "pointerup" && to !== from) { l.splice(to, 0, l.splice(from, 1)[0]); setTabs(l); } };
  nav.addEventListener("pointerup", end); nav.addEventListener("pointercancel", end); nav.addEventListener("contextmenu", e => e.preventDefault()); return nav;
}
function tabSheet() {
  const box = h("div"), show = () => { const l = tabs(), move = (i, n) => async () => { const k = [...l]; [k[i], k[i + n]] = [k[i + n], k[i]]; await setTabs(k); show(); };
    const split = inBar().length < l.length ? inBar().length : 0; box.replaceChildren(...l.flatMap((v, i) => [split && !i ? h("h3", { class: "gap" }, "In the bar") : "", split && i === split ? h("h3", { class: "gap" }, "Under More") : "", h("div", { class: "check" }, h("span", null, TABS[v]), h("button", { class: "fit", "aria-label": `${TABS[v]} earlier`, disabled: !i, onclick: move(i, -1) }, "↑"), h("button", { class: "fit", "aria-label": `${TABS[v]} later`, disabled: i === l.length - 1, onclick: move(i, 1) }, "↓"))]).filter(Boolean)); };
  show(); sheet("Order of the tabs", h("p", { class: "soft" }, "Up to five pages fit in the bar. With more, the first four stay there. To swap those, press and hold one and drag it."), box, h("button", { class: "wide", onclick: async () => { delete S.show.tabs; await save(); draw(); show(); } }, "Back to the usual order"));
}
function dock() {
  const Q = G.picks(S, C.day(), Date.now(), cur === C.day()), box = h("input", { name: "food", "aria-label": "What did you eat?", placeholder: cur === C.day() ? "Food or a note" : `Add to ${dayName(cur)}`, autocomplete: "off", autocapitalize: "sentences", enterkeyhint: "send", maxlength: 400 });
  return h("div", { id: "dock" }, view === "today" && h("div", { class: "compose" }, Q.usual || Q.foods.length || Q.meals.length ? h("div", { class: "chips" }, Q.usual ? h("button", { class: "meal", onclick: () => logged(cur, X.copyOf(Q.usual.items), `Added ${Q.usual.items.map(e => e.said).join(", ")}`) }, Q.usual.name) : null, Q.meals.map(([, m]) => h("button", { class: "meal", onclick: () => addMeal(m) }, m.name)), Q.foods.map(e => hold(h("button", { onclick: () => onceMore(cur, e) }, e.said), () => { const s = sheet(e.said, h("p", { class: "soft" }, "Typing it again brings it back here. Your log doesn't change."), h("button", { class: "main wide", onclick: async () => { S.hide[e.said.toLowerCase()] = true; s.close(); await save(); draw(); toast(`Hidden: ${e.said}`, "Undo", async () => { delete S.hide[e.said.toLowerCase()]; await save(); draw(); }); } }, "Hide from quick picks")); }))) : null,
    h("form", { onsubmit: async e => { e.preventDefault(); const v = box.value.trim(); if (!v) return; box.value = ""; await take(v); } }, box, h("button", { class: "main" }, "Add"), h("button", { type: "button", onclick: scan }, "Scan"))),
    view === "chat" && chatLine(), arrange(h("nav", null, inBar().map(v => h("button", { "data-tab": v, "aria-current": view === v ? "page" : null, onclick: () => go(v) }, icon(v), TABS[v])), inBar().length < tabs().length ? h("button", { "aria-haspopup": "dialog", "aria-current": inBar().includes(view) ? null : "page", onclick: moreSheet }, icon("more"), "More") : null)));
}

/* ---------------------------------------------------------------- Progress */
const ends = (n, i) => i === 0 ? "start" : i === n - 1 ? "end" : "middle";
function bars(rows, goal, tip, max = 0, label = "Calories") {                             // rows = [{label, value or null, text}]
  const w = 360, H = 170, base = 146, R = 34, top = max || Math.max(goal * 1.15 || 0, ...rows.map(r => r.value || 0), 1), y = v => base - v / top * 130, step = (w - R) / rows.length, bw = Math.min(24, step - 2);
  const every = Math.ceil(rows.length / 7), say = r => { tip.textContent = r.text; };
  return h("svg", { viewBox: `0 0 ${w} ${H}`, class: "chart", role: "img", "aria-label": `${label}. The numbers are in the table below.` }, h("line", { x1: 0, x2: w, y1: base, y2: base, stroke: "#303038" }),
    rows.map((r, i) => { const x = i * step + (step - bw) / 2, t = y(r.value || 0), c = Math.min(4, bw / 2, base - t); return h("g", { onpointerenter: () => say(r), onclick: () => say(r) }, h("rect", { x: i * step, y: 0, width: step, height: H, fill: "transparent" }), r.value ? h("path", { d: `M${x} ${base}V${t + c}Q${x} ${t} ${x + c} ${t}H${x + bw - c}Q${x + bw} ${t} ${x + bw} ${t + c}V${base}Z`, fill: "#d4d4da" }) : null, i % every === 0 ? h("text", { x: i || step > 30 ? i * step + step / 2 : 0, y: H - 8, "text-anchor": i || step > 30 ? "middle" : "start" }, r.label) : null); }),
    goal ? [h("line", { x1: 0, x2: w - R, y1: y(goal), y2: y(goal), stroke: "#8b8b96", "stroke-width": 1.5, "stroke-dasharray": "4 4" }), h("text", { x: w, y: y(goal) + 4, "text-anchor": "end" }, c0(goal))] : null);
}
function weightLine(list, tip) {
  const w = 360, H = 160, v = list.map(r => r.kg / LB), lo = Math.min(...v), hi = Math.max(...v), pad = Math.max(1, (hi - lo) * .15), days = C.between(list[0].d, list[list.length - 1].d) || 1, x = r => 10 + C.between(list[0].d, r.d) / days * 340, y = p => 126 - (p - lo + pad) / (hi - lo + 2 * pad) * 104, many = list.length > 16;
  return h("svg", { viewBox: `0 0 ${w} ${H}`, class: "chart", role: "img", "aria-label": "Weight. The numbers are in the table below." }, h("line", { x1: 0, x2: w, y1: 134, y2: 134, stroke: "#303038" }), h("polyline", { points: list.map((r, i) => `${x(r)},${y(v[i])}`).join(" "), fill: "none", stroke: "#d4d4da", "stroke-width": 2, "stroke-linejoin": "round" }),
    list.map((r, i) => h("g", { onpointerenter: () => tip.textContent = `${C.words(r.d)}: ${lb(r.kg)} lb`, onclick: () => tip.textContent = `${C.words(r.d)}: ${lb(r.kg)} lb` }, h("circle", { cx: x(r), cy: y(v[i]), r: 14, fill: "transparent" }), !many || i === 0 || i === list.length - 1 ? h("circle", { cx: x(r), cy: y(v[i]), r: 4.5, fill: "#f4f4f5", stroke: "#111114", "stroke-width": 2 }) : null)),
    [0, list.length - 1].map((i, n) => [h("text", { x: n ? w - 4 : 4, y: y(v[i]) + (n && v[i] < v[i - 1] ? 19 : -11), "text-anchor": ends(2, n) }, v[i].toFixed(1)), h("text", { x: n ? w - 4 : 4, y: 152, "text-anchor": ends(2, n) }, C.words(list[i].d, { month: "short", day: "numeric" }))]));
}
const table = (heads, rows) => h("details", null, h("summary", null, "Show as a table"), h("table", { class: "num" }, h("tr", null, heads.map(t => h("th", { scope: "col" }, t))), rows.map(r => h("tr", null, r.map(c => h("td", null, c))))));
/* What a day, or the average day, has of what to stay under and what to get enough of */
const fill = (p, hi) => { const b = h("b", { class: hi ? "hi" : null }); b.style.width = Math.min(100, p * 100) + "%"; return b; };
const meter = r => h("div", { class: "meter" }, h("span", null, r.name), h("span", { class: "num " + (r.limit && r.known && r.share > 1 ? "over" : "soft") }, !r.known ? "not listed" : `${g1(r.value)} ${r.unit}, ${Math.round(r.share * 100)}%${r.limit && r.share > 1 ? " over" : ""}`), h("i", null, fill(r.known ? r.share : 0, r.limit && r.share > 1)), r.known && r.part < .85 ? h("span", { class: "soft small" }, `Known for ${Math.round(r.part * 100)}% of your calories`) : null);
const macros = nut => {                                      // grams, and the share of the calories that comes from each
  const k = nut.sum.kcal || 0, p = I.proteinGoal(S); return [h("h3", { class: "gap" }, "Macros"), [["Protein", "protein", 4], ["Carbs", "carbs", 4], ["Fat", "fat", 9]].map(([n, c, f]) => { const g = nut.sum[c] || 0, s = k ? Math.min(1, g * f / k) : 0, goal = c === "protein" && p; return h("div", { class: "meter" }, h("span", null, n), h("span", { class: "num soft" }, `${c0(g)}${goal ? ` of ${c0(goal)}` : ""} g, ${Math.round(s * 100)}% of calories`), h("i", null, fill(goal ? g / goal : s))); }), p ? h("p", { class: "soft small gap" }, `Protein: at least ${c0(p)} g a day, 1.2 g per kg of your weight. Carbs and fat have no goal of their own.`) : null];
};
let allNut = false; const lowest = nut => nut.reach.filter(r => r.known && r.part >= .5).sort((a, b) => a.share - b.share).slice(0, 4);      // only where enough of the foods list it
const nutrition = (nut, note) => [macros(nut), h("h3", { class: "gap" }, "Stay under"), nut.limit.map(meter), h("p", { class: "soft small gap" }, "Added sugar: the federal guidelines of 2026 are stricter than this label number. None is best, and at most 10 g in one meal."), h("h3", { class: "gap" }, "Get enough: the lowest"), lowest(nut).map(meter), h("details", { open: allNut, ontoggle: e => { allNut = e.target.open; } }, h("summary", null, `Show all ${nut.reach.length}`), nut.reach.map(meter)), h("p", { class: "soft small gap" }, `${note} the FDA Daily Values, general numbers for adults. “Known for 50%” means the other foods don't list it, so the real number is probably higher.`)];
function progress() {
  const now = C.day(), a = C.shift(now, 1 - span), v = C.average(S, a, now), goal = S.me.target, tip = h("p", { class: "tip soft small num" }, "Tap a bar for its number."), days = C.range(a, now), kc = d => S.days[d]?.length ? C.total(S.days[d]).sum.kcal || 0 : null;
  const rows = span < 90 ? days.map(d => { const k = kc(d); return { label: span === 7 ? C.words(d, { weekday: "short" }) : C.words(d, { month: "numeric", day: "numeric" }), value: k, text: `${C.words(d, { weekday: "short", month: "short", day: "numeric" })}: ${k === null ? "not logged" : c0(k) + " cal"}`, cells: [C.words(d, { month: "short", day: "numeric" }), k === null ? "–" : c0(k)] }; })
    : Array.from({ length: 13 }, (_, i) => { const e = C.shift(now, -7 * (12 - i)), b = C.shift(e, -6), x = C.average(S, b, e), n = `Week to ${C.words(e, { month: "short", day: "numeric" })}`; return { label: C.words(e, { month: "numeric", day: "numeric" }), value: x.days ? x.sum.kcal : null, text: `${n}: ${x.days ? c0(x.sum.kcal) + " cal a day" : "not logged"}`, cells: [n, x.days ? c0(x.sum.kcal) : "–"] }; });
  const w = C.weights(S, C.shift(now, -Math.max(span, 30))), wt = h("p", { class: "tip soft small num" }, ""), nut = C.nutrients(S, a, now), tips = C.tips(S, a, now), real = C.realNeed(S, now), top = C.topFoods(S, a, now), hit = days.filter(d => S.days[d]?.length && C.onTarget(S, d)).length;
  return [h("h1", null, "Progress"), h("div", { class: "seg" }, [7, 30, 90].map(n => h("button", { "aria-pressed": String(span === n), onclick: () => { span = n; draw(); } }, `${n} days`))),
    v.days ? [h("p", { class: "big num" }, c0(v.sum.kcal)), h("p", { class: "soft" }, `calories a day on average, ${plural(v.days, "day")} logged${goal ? `, ${hit} on target` : ""}`), h("p", { class: "num gap" }, `Protein ${c0(v.sum.protein)} g, carbs ${c0(v.sum.carbs)} g, fat ${c0(v.sum.fat)} g a day`), h("div", { class: "gap" }, bars(rows, goal, tip)), tip, table([span < 90 ? "Day" : "Week", "Calories"], rows.map(r => r.cells))] : h("p", { class: "soft empty" }, "Nothing logged in these days."),
    h("h2", null, "Weight"), !shows("num") ? h("p", null, `Trend: ${P.trendWord(P.trend(S, now))}. The numbers are hidden, change that under Settings.`) : w.length > 1 ? [weightLine(w, wt), wt, h("p", null, `${Math.abs((w[w.length - 1].kg - w[0].kg) / LB).toFixed(1)} lb ${w[w.length - 1].kg <= w[0].kg ? "down" : "up"} since ${C.words(w[0].d)}`), null] : h("p", { class: "soft" }, w.length ? `${lb(w[0].kg)} lb on ${C.words(w[0].d)}. The line starts with the second weigh-in.` : "No weigh-ins yet. Once or twice a week is enough."),
    shows("num") && w.length ? h("details", null, h("summary", null, "All weigh-ins"), h("ul", { class: "log" }, [...w].reverse().map(r => swipe("li", h("button", { onclick: () => weighSheet(r.d) }, h("span", null, C.words(r.d, { weekday: "short", month: "short", day: "numeric" })), h("span", { class: "num" }, `${lb(r.kg)} lb`)), `the weigh-in of ${C.words(r.d)}`, () => removeWeight(r.d))))) : null,
    h("button", { class: "wide", onclick: () => weighSheet() }, "Add a weigh-in"),
    real && S.me.need && !S.me.own && S.me.doc !== "yes" && Math.abs(real - S.me.need) > 100 ? h("div", { class: "note" }, h("h3", null, `Your own numbers say about ${c0(real)} a day`), h("p", { class: "soft" }, `That is what your body used in the last weeks, worked out from your food and weight. The formula says ${c0(S.me.need)}. Forgotten snacks push it down.`)) : null,
    (() => { const m = X.months(S).find(x => X.review(S, x)); return m ? [h("h2", null, "Look back"), h("p", { class: "soft" }, "What went well, month by month."), h("button", { class: "wide", onclick: () => lookSheet(m) }, C.words(m + "-01", { month: "long", year: "numeric" }))] : null; })(),
    G.summary(S, now, 90) ? [h("h2", null, "For a doctor"), h("p", { class: "soft" }, "One page with the averages, to print, save or send."), h("button", { class: "wide", onclick: doctorSheet }, "Make a summary")] : null,
    v.days ? [tips.length ? [h("h2", null, "Worth knowing"), h("ul", null, tips.map(t => h("li", null, t)))] : null, h("h2", null, "Most calories from"), h("ul", null, top.map(t => h("li", { class: "meter" }, h("span", null, t.name), h("span", { class: "soft num" }, `${c0(t.kcal)}, ${t.n}×`)))),
      h("h2", null, `Nutrition, average of ${span} days`), nutrition(nut, "Average a day against")] : null];
}

/* ---- one page for a doctor. It leaves the phone only with a tap here */
function doctorSheet() {
  const when = select([["30", "Last 30 days"], ["90", "Last 90 days"]], "30"), box = h("div", { class: "page" }), some = on => h("input", { type: "checkbox", checked: on, onchange: () => show() }), w = some(shows("num")), m = some(false), has = Object.keys(S.mood).length; let text = "";
  const show = () => { const n = +when.value, now = C.day(), l = G.summary(S, now, n, { weight: w.checked, mood: m.checked ? M.moodLines(S, C.shift(now, -n), C.shift(now, -1)) : null }); text = (l || []).map(([t, x]) => `${t}\n${x.join("\n")}`).join("\n\n"); box.replaceChildren(...(l ? l.map(([t, x]) => h("section", null, h("h3", null, t), x.map(y => h("p", null, y)))) : [h("p", { class: "soft" }, "Not enough days logged in this time.")])); };
  when.addEventListener("change", show);
  const s = sheet("For a doctor", h("div", { class: "hide" }, field("Which days", when), h("label", { class: "check" }, h("span", null, "With weight and waist"), w), has ? h("label", { class: "check" }, h("span", null, "With mood"), m) : null), box, h("div", { class: "hide" }, h("button", { class: "main wide", onclick: () => text && (APP ? APP.print() : print()) }, "Print or save as PDF"), navigator.share || APP ? h("button", { class: "wide", onclick: () => text && (APP ? APP.send(text) : navigator.share({ text }).catch(() => {})) }, "Send as text") : null, h("button", { class: "wide", onclick: async () => { try { if (APP) APP.copy(text); else await navigator.clipboard.writeText(text); toast("Copied."); } catch { toast("Copying didn't work on this phone."); } } }, "Copy as text"))); s.classList.add("print"); show();
}

/* ---------------------------------------------------------------- Mood: its own page, only when switched on under You */
let moodDay = null;
function mood() {
  const now = C.day(), d = moodDay && moodDay < now ? moodDay : now, r = S.mood[d] || {}, isNow = d === now, step = n => { moodDay = C.shift(d, n); draw(); }, pick = (k, l) => h("div", { class: "seg" }, l.map(([v, t]) => h("button", { "aria-pressed": String(r[k] === v), onclick: async () => { M.setMood(S, d, k, v); await save(); draw(); } }, t)));
  const days = C.range(C.shift(now, -27), now), some = days.some(x => S.mood[x]?.m), tip = h("p", { class: "tip soft small" }, "Tap a bar to see the day."), eat = v => (M.EATING.find(x => x[0] === v) || [0, "–"])[1], P1 = M.patterns(S, now, "m"), P2 = M.patterns(S, now, "e"), lines = [...(P1.lines || []), ...(P2.lines || [])], n = Math.max(P1.n, P2.n);
  return [sideways(h("div", { class: "days" }, h("button", { class: "bare", "aria-label": "Day before", onclick: () => step(-1) }, "‹"), h("h1", null, dayName(d)), h("button", { class: "bare", "aria-label": "Day after", disabled: isNow, onclick: () => step(1) }, "›")), n => n < 0 || !isNow ? step(n) : null),
    h("h2", null, isNow ? "How is today?" : "How was that day?"), pick("m", M.MOODS), r.t !== undefined ? h("p", { class: "soft small num" }, `From Thoughtlus: ${r.t} of 10`) : null, h("h2", null, `Do you feel good about your eating ${isNow ? "today" : "that day"}?`), pick("e", M.EATING), h("p", { class: "soft small" }, "Optional, and only for you. It is never posted or shared, only kept in your locked backup."),
    some ? [h("h2", null, "Last 4 weeks"), bars(days.map(x => ({ label: C.words(x, { month: "numeric", day: "numeric" }), value: S.mood[x]?.m || null, text: `${C.words(x, { weekday: "short", month: "short", day: "numeric" })}: ${M.moodWord(S.mood[x]?.m).toLowerCase()}${S.mood[x]?.e ? `, good about eating: ${eat(S.mood[x].e).toLowerCase()}` : ""}` })), 0, tip, 5.5, "Mood"), tip, table(["Day", "Mood", "Good about eating"], days.filter(x => S.mood[x]).map(x => [C.words(x, { month: "short", day: "numeric" }), M.moodWord(S.mood[x].m), eat(S.mood[x].e)]))] : null,
    h("h2", null, "What goes together"), P1.lines || P2.lines ? lines.length ? [h("ul", null, lines.map(t => h("li", null, t))), h("p", { class: "soft small gap" }, "This only shows what happened on the same days, not what caused it.")] : h("p", null, "No clear link between your food and your mood so far.") : h("p", { class: "soft" }, `Needs ${M.NEED} days with both a mood and a full food log. So far: ${n}.`)];
}

/* ---------------------------------------------------------------- Exercise (rules in exercise.js) */
let moveDay = null, ticking = 0;
async function tellMoves() {                                 // for Thoughtlus: the last two weeks, locked. Where: links.py moves puts the message's number into the webhook's name; a link without one sends nothing
  if (!S.link || tellMoves.busy || !shows("moves") && !B.movesTo) return; tellMoves.busy = true;
  try {
    const now = E.packet(S, C.day(), shows("moves")); if (now === B.movesSent) return;
    if (!B.movesTo) { if (!Object.keys(S.moves).length || Date.now() - (B.movesLook || 0) < 6e5) return; B.movesLook = Date.now(); B.movesTo = (/ E(\d{15,22}) /.exec((await (await online(hook(S.link.b))).json()).name || "") || [])[1] || null; await put("backup", B); if (!B.movesTo) return; }
    await online(`${hook(S.link.b)}/messages/${B.movesTo}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ content: await E.lock(now, S.link.b[1]), allowed_mentions: { parse: [] } }) });
    B.movesSent = now; await put("backup", B);
  } catch { /* tried again the next time the app opens */ } finally { tellMoves.busy = false; }
}
async function hearMood() {                                 // the mood from Thoughtlus, only for a link whose webhook name has such a message (links.py mood)
  if (!S.link || hearMood.busy || !shows("mood") || Date.now() - (hearMood.at || 0) < 3e4) return; hearMood.busy = true;
  try {
    if (!B.moodTo) { if (Date.now() - (B.moodLook || 0) < 6e5) return; B.moodLook = Date.now(); B.moodTo = (/ M(\d{15,22}) /.exec((await (await online(hook(S.link.b))).json()).name || "") || [])[1] || null; await put("backup", B); if (!B.moodTo) return; }
    const t = (await (await online(`${hook(S.link.b)}/messages/${B.moodTo}`)).json()).content; hearMood.at = Date.now(); if (t === B.moodGot) return;
    const o = await E.openMood(t, S.link.b[1]); if (o && M.takeMood(S, o)) { await save(); if (view === "mood" && !document.querySelector("dialog")) draw(); } B.moodGot = t; await put("backup", B);
  } catch { /* tried again the next time */ } finally { hearMood.busy = false; }
}
const movesSaved = async () => { await save(); draw(); tellMoves(); }, kgNow = () => C.weights(S).pop()?.kg || null;
/* Distance by GPS, only in the Android app and only for a walk or a ride. The app keeps the miles, never the route; the time is ours */
const usesGps = m => !!(APP && m && (m.kind === "walk" || m.kind === "bike") && S.show.gps !== false), gpsMiles = m => usesGps(m) ? +JSON.parse(APP.gpsState(String(m.t))).miles.toFixed(2) : 0;
const gpsOn = ask => { const m = S.moving; if (usesGps(m) && m.at) APP.gps(m.kind, String(m.t), String(Date.now() - E.seconds(m) * 1000), !!ask); };
function showGps(el) {
  const m = S.moving, g = JSON.parse(APP.gpsState(String(m.t))), e = { kind: m.kind, s: E.seconds(m), mi: +g.miles.toFixed(2) }, far = e.mi >= .02 ? [E.miles(e.mi), e.mi >= .1 && E.speed(e)].filter(Boolean).join(" · ") : "";
  const t = !m.at ? far : !g.switched ? "Location is switched off on this phone. The distance can be typed in after Stop." : !g.allowed ? "No permission for the precise location. The distance can be typed in after Stop." : g.quiet < 0 || !g.on ? [far, "Looking for GPS…"].filter(Boolean).join(" · ") : g.quiet > 30 ? [far, "no GPS signal right now"].filter(Boolean).join(" · ") : far || "GPS is on";
  if (el.dataset.t === t) return; el.dataset.t = t; el.replaceChildren(h("p", { class: "num" }, t), !g.allowed && m.at ? h("button", { class: "bare soft", onclick: () => APP.settings() }, "Open the app's permissions") : "");
}
function moves() {
  const now = C.day(), m = S.moving, d = moveDay && moveDay < now ? moveDay : now, isNow = d === now, w = E.week(S, now), list = S.moves[d] || [], step = n => { moveDay = C.shift(d, n); draw(); }, face = h("p", { class: "clock num", role: "timer" }, E.timer(E.seconds(m))), place = usesGps(m) ? h("div", { class: "gps" }) : null;
  clearInterval(ticking); if (m?.at) ticking = setInterval(() => { if (!face.isConnected || !S.moving) return clearInterval(ticking); face.textContent = E.timer(E.seconds(S.moving)); if (place) showGps(place); }, 500); if (place) showGps(place);
  return [m ? [h("h1", null, E.kindName(m.kind)), face, place, h("button", { class: "main wide tall", onclick: async () => { const long = E.seconds(S.moving) > E.LONG, mi = gpsMiles(m), e = E.stop(S); if (APP) APP.gpsStop(); if (e && mi >= .02) e.mi = mi; moveDay = null; if (e && C.day(e.t) !== now) moveDay = C.day(e.t); await movesSaved(); if (e) moveSheet(C.day(e.t), e, true, long); else toast("Under 30 seconds, not logged."); } }, "Stop"), h("button", { class: "wide", onclick: async () => { E.pause(S); if (S.moving.at) gpsOn(true); else if (APP) APP.gpsStop(); await save(); draw(); } }, m.at ? "Pause" : "Go on"), m.at ? null : h("p", { class: "soft gap" }, "Paused")]
    : [h("h1", null, "Exercise"), h("p", { class: "soft" }, "Tap one to start the timer."), h("div", { class: "kinds" }, E.KINDS.map(([k, t]) => h("button", { class: "main", onclick: async () => { E.start(S, k); gpsOn(true); await save(); draw(); } }, t))), h("button", { class: "wide", onclick: () => moveSheet(d, null, false, false, { kind: "other" }) }, "Other activity")],
    h("h2", null, "This week"), h("p", null, E.weekWords(S, now)), w.active ? h("p", { class: "soft" }, `Also active: ${E.length(w.active)}`) : null, h("div", { class: "dots", role: "img", "aria-label": `${plural(w.days, "day")} with exercise` }, w.dots.map(x => h("i", { class: x ? "yes" : null }))), h("button", { class: "bare soft wide", onclick: wishSheet }, E.wish(S) ? "Change the weekly goal" : "Set a weekly goal"),
    sideways(h("div", { class: "days gap" }, h("button", { class: "bare", "aria-label": "Day before", onclick: () => step(-1) }, "‹"), h("h2", null, dayName(d)), h("button", { class: "bare", "aria-label": "Day after", disabled: isNow, onclick: () => step(1) }, "›")), n => n < 0 || !isNow ? step(n) : null),
    list.length ? h("ul", { class: "log" }, list.map(e => swipe("li", h("button", { onclick: () => moveSheet(d, e) }, h("span", null, E.nameOf(e), h("small", null, [E.line(e), E.counts(e) ? "" : "not counted as exercise"].filter(Boolean).join(" · "))), h("span", { class: "num soft" }, E.burned(e, kgNow()) ? `~${c0(E.burned(e, kgNow()))} cal` : "")), E.nameOf(e), () => dropMove(d, e)))) : h("p", { class: "soft empty" }, "No exercise logged."),
    h("button", { class: "wide", onclick: () => moveSheet(d, null) }, "Add by hand"), h("p", { class: "soft small gap" }, "Calories burned are an estimate from your weight, the time and the speed. They don't change your target: it already counts how active you are.")];
}
function wishSheet() {
  const n = select([["0", "No goal"], ...Array.from({ length: 7 }, (_, i) => [String(i + 1), plural(i + 1, "day")])], String(E.wish(S) || 0)), s = sheet("Weekly goal", h("p", { class: "soft" }, "Days with exercise, Monday to Sunday. Being active without exercise doesn't count."), field("Days a week", n), h("button", { class: "main wide", onclick: async () => { if (+n.value) S.me.moves = +n.value; else delete S.me.moves; s.close(); await save(); draw(); } }, "Save"));
}
async function dropMove(d, e) { E.remove(S, d, e); await movesSaved(); toast(`Removed ${E.nameOf(e).toLowerCase()}`, "Undo", async () => { E.add(S, d, e); await movesSaved(); }); }
function moveSheet(d, e, fresh = false, long = false, pre = null) {      // distance, minutes and kind: after a stop, by hand, or to change one. pre = what was typed without its length, or the button Other
  const o = e || pre || {}, kind = select(E.ALL, o.kind), what = h("input", { maxlength: 60, autocomplete: "off", value: o.what || "", placeholder: "Moving furniture" }), real = h("input", { type: "checkbox", checked: o.ex !== undefined ? o.ex : e ? true : !!o.what }), min = h("input", { inputmode: "numeric", maxlength: 4, value: e ? String(Math.round(e.s / 60)) : "" }), mi = h("input", { inputmode: "decimal", maxlength: 6, value: o.mi ? String(o.mi) : "" });
  const own = h("div", null, field("What did you do?", what), h("label", { class: "check" }, h("span", null, "Counts as exercise"), real)), far = field("Distance in miles (optional)", mi), look = () => { own.hidden = kind.value !== "other"; far.hidden = !own.hidden; }; kind.addEventListener("change", look); look();
  let chosen = !!(e || o.what); real.addEventListener("change", () => { chosen = true; }); what.addEventListener("input", () => { if (!chosen) real.checked = A.told(`${what.value} for 10 minutes`)?.list[0].ex === undefined && !!A.told(`${what.value} for 10 minutes`); });      // "yoga" ticks it, "moving furniture" doesn't
  const s = sheet(fresh ? `${E.nameOf(e)}, ${E.length(e.s)}` : e ? "Change exercise" : pre?.what || pre?.text ? "How long was it?" : pre ? "Other activity" : "Add exercise", fresh ? h("p", { class: "soft" }, long ? "Logged. If the timer was forgotten, enter the real minutes." : e.mi ? `Logged. ${E.speed(e)}. The distance is from the GPS, change it if it's off.` : "Logged. The distance is optional.") : h("p", { class: "soft" }, dayName(d)),
    h("form", { onsubmit: async x => { x.preventDefault(); const other = kind.value === "other", m = Number(min.value), v = other ? 0 : Number(mi.value.replace(",", ".")), same = e && min.value === String(Math.round(e.s / 60)); if (other && !what.value.trim()) return toast("Type what you did."); if (!(m >= 1 && m <= 1440) && !same) return toast("Enter the minutes. A guess is fine."); if (!other && mi.value.trim() && !(v > 0 && v < 300)) return toast("Enter the distance in miles, like 1.8.");
      const n = { id: e?.id || crypto.randomUUID(), kind: kind.value, t: e?.t ?? pre?.t ?? (d === C.day() ? Date.now() : C.date(d).getTime()), s: same ? e.s : m * 60, ...(v ? { mi: v } : {}), ...(other && { what: what.value.trim(), ...(!real.checked && { ex: false }) }), ...(same && e.about && { about: true }) }; if (e) E.remove(S, d, e); E.add(S, d, n); s.close(); await movesSaved(); if (!e) toast(`Logged: ${E.nameOf(n)}, ${E.line(n)}`); } },
      fresh && !long ? field("Distance in miles", mi) : [field("Exercise", kind), own, field("Minutes", min), far], h("button", { class: "main wide" }, fresh ? "Done" : "Save")), e ? h("button", { type: "button", class: "bare soft wide", onclick: () => { s.close(); dropMove(d, e); } }, "Remove") : pre?.text ? h("button", { type: "button", class: "wide", onclick: () => { s.close(); keepNote(d, pre.text); } }, "Keep it as a note instead") : null); return s;
}

/* ---------------------------------------------------------------- Chat: only in the Android app that is connected to its server (rules and what is sent: chat.js) */
let chats = [], waiting = null, draftText = "";                  // the talk stays on this phone, outside the log and its backups
const keepChat = () => put("chat", chats = chats.slice(-T.KEEP)).catch(() => {}), toEnd = () => requestAnimationFrame(() => scrollTo(0, document.documentElement.scrollHeight)), chatDraw = () => { if (view === "chat" && $("dock")) { $("main").replaceChildren(...chat().flat(9).filter(Boolean)); const b = document.querySelector(".compose .main"); if (b) b.disabled = !!waiting; toEnd(); } };
let refs = {}, picture = null, sent = null;                    // refs: which entry each short name meant when it was asked. picture: waits in the line below, sent: went along with the last question. Both only in memory, {data, el}
function askClaude() { waiting = crypto.randomUUID(); const id = waiting; refs = T.names(S); chatDraw(); APP.chat(id, T.question(S, chats, Date.now(), chats.at(-1)?.pic ? sent?.data : null)); setTimeout(() => window.chatSays(id, JSON.stringify({ error: "No answer came back. Try again." })), 110000); }
if (hasChat) window.chatSays = async (id, text) => {
  if (id !== waiting) return; waiting = null; let o; try { o = JSON.parse(text); } catch { o = { error: "The answer couldn't be read. Try again." }; }
  if (!o.error) sent = null; const log = o.error ? [] : T.clean(o.log, C.day(), S, refs); chats.push(o.error ? { error: String(o.error).slice(0, 300) } : { text: String(o.say || "").trim() || (log.length ? "Is this right?" : "No answer."), ...(log.length && { log }) }); await keepChat(); chatDraw();
};
function chatLine() {
  const i = h("input", { name: "chat", "aria-label": "Message", placeholder: "Tell or ask", autocomplete: "off", autocapitalize: "sentences", enterkeyhint: "send", maxlength: 2000, value: draftText, oninput: e => { draftText = e.target.value; } });
  return h("div", { class: "compose" }, picture ? h("div", { class: "pic" }, picture.el, h("span", { class: "soft small" }, "Goes along with your message"), h("button", { class: "fit", "aria-label": "Remove the picture", onclick: () => { picture = null; redock(); } }, "✕")) : null,
    h("form", { onsubmit: async e => { e.preventDefault(); const v = i.value.trim() || (picture ? "Log this." : ""); if (!v || waiting) return; i.value = draftText = ""; const pic = !!picture; sent = picture; picture = null; chats = chats.filter(m => !m.error); chats.push({ me: true, text: v, ...(pic && { pic }) }); await keepChat(); if (pic) redock(); askClaude(); } }, i, h("button", { class: "main", disabled: !!waiting }, "Send"), h("button", { type: "button", onclick: snap }, "Photo")));
}
const redock = () => { if (view === "chat") $("dock")?.replaceWith(dock()); };
async function snap() {                                      // a label or a plate for the chat: made smaller here, which also takes the place and time out of it
  if (scan.on) return; scan.on = true; let stream, open = true, choosing = false; const video = h("video", { playsinline: true, muted: true, autoplay: true }), say = h("p", { role: "status" }, "Starting the camera…"), box = h("div", { class: "view whole" }, video), off = () => { stream?.getTracks().forEach(t => t.stop()); stream = null; }; video.muted = true;
  const use = (src, w, hh) => { const z = Math.min(1, 1568 / Math.max(w, hh)), c = h("canvas", { width: Math.round(w * z), height: Math.round(hh * z), role: "img", "aria-label": "Your picture" }); c.getContext("2d").drawImage(src, 0, 0, c.width, c.height); const jpg = q => c.toDataURL("image/jpeg", q).split(",")[1]; let data = jpg(.85); if (data.length > 2e6) data = jpg(.6); picture = { data, el: c }; s.close(); redock(); };
  const shot = h("button", { class: "main wide", disabled: true, onclick: () => use(video, video.videoWidth, video.videoHeight) }, "Take the picture"), file = h("input", { type: "file", accept: "image/*", hidden: true, "aria-label": "Picture", oncancel: () => s.close(), onchange: async () => { const f = file.files[0]; if (!f) return; try { const b = await createImageBitmap(f); use(b, b.width, b.height); b.close(); } catch { choosing = false; say.textContent = "That picture can't be read. Try another one."; } } });
  const s = sheet("Picture for the chat", box, say, shot, h("button", { class: "wide", onclick: () => { choosing = true; off(); box.hidden = shot.hidden = true; say.textContent = "Choose a picture."; file.click(); } }, "Choose a picture"), file, h("p", { class: "soft small gap" }, "A nutrition label or a plate. The calories of a plate are a rough guess. It goes to Claude with your message and isn't kept in the app or on your server.")), hide = () => { if (document.hidden && !choosing) s.close(); };
  s.done = () => { open = false; off(); scan.on = false; document.removeEventListener("visibilitychange", hide); }; document.addEventListener("visibilitychange", hide);
  try { const got = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1080 } } }); if (!open || choosing) return got.getTracks().forEach(t => t.stop()); stream = got; } catch (e) { if (!choosing) { box.hidden = shot.hidden = true; say.textContent = e.name === "NotAllowedError" ? "The camera is blocked. Allow it for this app in the phone's settings, or choose a picture." : "No camera found. Choose a picture instead."; } return; }
  video.srcObject = stream; await video.play().catch(() => {}); if (choosing || !open) return; say.textContent = "Get the whole label or plate in the picture."; shot.disabled = false;
}
const lookUp = text => C.read(W, text, S.learned, foodOf, { more });
/* one line of an offer: its words, what stands under them, and the calories at the right */
function offerLine(x, f) {
  const day = x.day === C.day() ? "" : dayName(x.day), cal = k => `${c0(k)} cal`, a = l => l.filter(Boolean).join(", ");
  if (x.type === "remove") return [`Remove ${x.was}`, day || "Today", x.kind === "food" ? `-${cal(x.kwas)}` : ""];
  if (x.type === "change" && x.kind === "food") { const k = x.scale ? x.kwas * x.scale : f ? f.food.x[0] * f.g / 100 : x.kwas, other = x.text !== x.was; return [x.text, a([(x.scale || f) && `was ${other ? `${x.was}, ` : ""}${cal(x.kwas)}`, x.meal && `to ${x.meal}`, x.time && `at ${H.say(x.time)}`, x.day !== x.d && `moved to ${dayName(x.day).toLowerCase()}`]), cal(k)]; }
  if (x.type === "change") return [x.text, a([x.minutes && `${E.length(x.minutes * 60)}`, x.exercise === true && "counted as exercise", x.exercise === false && "not counted as exercise", x.day !== x.d && `moved to ${dayName(x.day).toLowerCase()}`, `was ${x.was}`]), ""];
  if (f) return [x.text, a([day, x.meal, x.time && H.say(x.time), f.list ? "from the food list" : f.note]), cal(f.food.x[0] * f.g / 100)];
  return [x.text, a(x.type === "note" ? [day, "note"] : [day, x.minutes ? `about ${E.length(x.minutes * 60)}` : "say how long it was", !x.exercise && "not counted as exercise"]), ""];
}
function offered(m) {                                        // what could be logged, changed or removed, each with a tick, and one button
  const rows = m.log.map(x => { const f = x.kcal !== undefined && (x.type === "food" || x.type === "change") ? T.foodFrom(x, lookUp) : null, b = h("input", { type: "checkbox", checked: !!(x.type !== "activity" || x.minutes), disabled: !!m.done }), [words, sub, right] = offerLine(x, f);
    return { x, f, b, el: h("label", { class: "check" }, h("span", null, words, h("small", null, sub)), right ? h("span", { class: "fit soft num" }, right) : null, m.done ? null : b) }; });
  const kinds = new Set(m.log.map(x => ["change", "remove"].includes(x.type) ? x.type : "add")), one = kinds.size === 1 ? [...kinds][0] : "", word = { add: "Add", change: "Change", remove: "Remove" }[one] || "Save all ticked", did = { add: "Added", change: "Changed", remove: "Removed" }[one] || "Done";
  return h("div", { class: "offer" }, rows.map(r => r.el), m.done ? h("p", { class: "soft small gap" }, did) : h("button", { class: "main wide", onclick: async () => {
    const l = rows.filter(r => r.b.checked), no = l.find(r => r.x.type === "activity" && !r.x.minutes); if (!l.length) return toast("Tick at least one."); if (no) return toast(`How long was “${no.x.text}”? Tell it in the chat.`);
    const undo = [], t = Date.now(), at = d => d === C.day() ? t : C.date(d).getTime(); let gone = 0; l.forEach(({ x, f }, i) => {
      if (x.type === "change" || x.type === "remove") { const u = T.apply(S, x, f, entry); if (u) undo.push(u); else gone++; }
      else if (f) { const e = { ...tagged(entry(f.food, f.g, x.text, f.key, f.note), x.meal || (x.day === C.day() || x.time ? null : "snack")), t: x.time ? x.time + i : x.day === C.day() ? t + i : 0 }; add(x.day, [e]); undo.push(() => drop(x.day, [e.id])); }
      else if (x.type === "note") { const n = { id: crypto.randomUUID(), t: t + i, text: x.text }; (S.notes[x.day] ||= []).push(n); undo.push(() => { S.notes[x.day] = (S.notes[x.day] || []).filter(y => y.id !== n.id); if (!S.notes[x.day].length) delete S.notes[x.day]; }); }
      else { const e = { id: crypto.randomUUID(), ...T.moveFrom(x), t: at(x.day) + i }; E.add(S, x.day, e); undo.push(() => E.remove(S, x.day, e)); }
    });
    if (!undo.length) return toast("That is no longer in your log, so nothing was changed.");
    m.done = true; await save(); await keepChat(); chatDraw(); tellMoves(); toast(gone ? `${did}. ${plural(gone, "thing")} was no longer in your log.` : `${did}${one ? "" : ":"} ${l.length === 1 ? l[0].x.was || l[0].x.text : plural(l.length, "thing")}`, "Undo", async () => { undo.reverse().forEach(u => u()); delete m.done; await save(); await keepChat(); view === "chat" ? chatDraw() : draw(); tellMoves(); });
  } }, word)); 
}
function chat() {
  const last = chats.at(-1), again = !waiting && last && (last.me || last.error);
  return [h("h1", null, "Chat"), chats.length ? null : [h("p", { class: "gap" }, "Say what you ate or did, ask about your log, or fix it: “make that yogurt 1 cup”. Photo reads a label or a plate. Nothing changes until you press the button under the answer."), h("p", { class: "soft small gap" }, "Each message goes through your server to Claude, made by Anthropic, together with your food, activity, notes, weight and goal, and the picture if you add one. Not your mood page. Its numbers can be wrong.")],
    h("div", { class: "talk" }, chats.map(m => m.error ? h("p", { class: "over" }, m.error) : h("div", { class: m.me ? "me" : "it" }, h("p", null, m.text), m.pic ? h("p", { class: "soft small" }, "with a picture") : null, m.log ? offered(m) : null)), waiting ? h("p", { class: "soft", role: "status" }, "Thinking…") : null),
    again ? h("button", { onclick: () => { chats = chats.filter(m => !m.error); const l = chats.at(-1); if (l?.pic && !sent) { chats.pop(); draftText = l.text; keepChat(); redock(); chatDraw(); return toast("The picture is gone. Add it again."); } if (l?.me) askClaude(); else chatDraw(); } }, "Try again") : null,
    chats.length && !waiting ? h("button", { class: "bare soft wide", onclick: async () => { const old = chats; chats = []; await keepChat(); chatDraw(); toast("Chat cleared. Your log stays.", "Undo", async () => { chats = old; await keepChat(); chatDraw(); }); } }, "Clear the chat") : null];
}

/* ---------------------------------------------------------------- start over */
function restartSheet() {
  const what = select([["log", "The log and the plan"], ["all", "Everything, also my answers, meals and recipes"]]), say = h("p", { class: "soft gap" }), b = h("button", { class: "main wide" }, "Start over"); let sure = false;
  const show = () => { sure = false; b.textContent = "Start over"; say.textContent = what.value === "log" ? "Your target, saved meals, recipes, remembered foods and last weigh-in stay." : "The app asks for your answers again, like on the first day."; }; what.addEventListener("change", show); show();
  b.addEventListener("click", async () => { if (!sure) { sure = true; b.textContent = `Yes, clear ${plural(Object.keys(S.days).length, "day")}`; return; } const all = what.value === "all"; await keepSafe(structuredClone(S)); if (all && S.team?.on) await slot(S.team.c[2], "Weightlus together: off").catch(() => {}); S = X.restart(S, fresh, all); chats = []; await put("chat", chats); await save(); s.close(); cur = C.day(); view = "today"; draw(); scrollTo(0, 0); toast("Cleared. A copy is kept under Settings.", "Undo", async () => { const l = await get("safe"); S = C.migrate(l[0].S); await save(); draw(); }); });
  const s = sheet("Start over", field("What to clear", what), say, h("p", { class: "soft" }, "Discord and your backup password stay connected. A copy of the old log stays on this phone, under “Go back to an earlier copy”."), b);
}

/* ---------------------------------------------------------------- You */
const ACT = [["inactive", "Mostly sitting, only everyday tasks"], ["low", "Some: an hour of walking a day"], ["active", "Active: walking plus 1.5 hours of exercise a day"], ["very", "Very active: over 2 hours of exercise a day"]];
const PACE = [["0.5", "Lose half a pound a week"], ["1", "Lose 1 pound a week"], ["1.5", "Lose 1.5 pounds a week"], ["2", "Lose 2 pounds a week"], ["0", "Keep my weight"]];
function setup(then) {
  const m = S.me, inch = m.cm ? m.cm / 2.54 : 0, last = C.weights(S).pop(), num = (v, o) => h("input", { inputmode: "decimal", autocomplete: "off", value: v || "", ...o }), msg = h("p", { class: "over gap", role: "alert" });
  const f = { name: h("input", { value: m.name || S.link?.n || "", maxlength: 30, autocomplete: "given-name" }), sex: select([["", "Choose"], ["m", "Male"], ["f", "Female"]], m.sex || ""), age: num(m.age && C.age(S, C.day())), ft: num(inch && Math.floor((Math.round(inch * 2) / 2) / 12)), in: num(inch ? String(Math.round(inch * 2) / 2 % 12) : ""), lb: num(last && lb(last.kg)), act: select([["", "Choose"], ...ACT], m.act || ""), pace: select([["", "Choose"], ...PACE], m.pace == null ? "" : String(m.pace)), doc: select([["", "Choose"], ["no", "None of these"], ["yes", "At least one"]], m.doc || "") };
  const s = sheet("Your target", field("Name", f.name), h("div", { class: "row" }, field("Sex, for the formula", f.sex), field("Age", f.age)), h("div", { class: "row" }, field("Height, feet", f.ft), field("Inches", f.in)), field("Weight in lb", f.lb), field("A normal day (between two? pick the lower one)", f.act), field("Goal", f.pace), field("Pregnant, nursing, diabetes medicine, kidney disease or a past eating disorder?", f.doc), msg,
    h("button", { class: "main wide", onclick: async () => {
      const v = k => +f[k].value.replace(",", "."), age = v("age"), cm = (v("ft") * 12 + v("in")) * 2.54, kg = v("lb") * LB;
      if (!f.sex.value || !f.doc.value || !f.act.value || !f.pace.value || !(age >= 13 && age <= 110) || !(cm > 120 && cm < 230) || !(kg > 30 && kg < 350)) return msg.textContent = "Something is missing or doesn't look right. Check every box.";
      Object.assign(m, { name: f.name.value.trim(), sex: f.sex.value, age, ageSet: C.day(), cm, act: f.act.value, pace: +f.pace.value, doc: f.doc.value, own: false, adj: 0 }); S.weight[C.day()] = kg;
      const r = m.doc === "yes" ? (m.target = m.need = null, { t: null, notes: ["No target was calculated: get that number from your doctor and enter it under Settings. Logging works as usual."] }) : C.retarget(S, C.day()); m.notes = r.notes; if (m.doc === "yes") m.own = true;
      await save(); s.close(); draw(); then?.();
      const t = sheet(r.t ? `${c0(r.t)} calories a day` : "No target", r.t && h("p", null, `You use about ${c0(r.need)} a day. The target moves along with each weigh-in.`), r.notes.map(n => h("p", { class: "gap" }, n)), h("p", { class: "soft small gap" }, "An estimate for healthy adults, not medical advice."), h("button", { class: "main wide", onclick: () => { t.close(); if (!B.key) setPassword(); } }, B.key ? "Done" : "Next: backups"));
    } }, "Calculate"));
}
function worked() {                                          // what went in, and what the other activity levels would give
  const m = S.me, w = C.weights(S).pop(); if (!m.sex || m.own || !w || !m.target) return null; const inch = Math.round(m.cm / 1.27) / 2, a = C.age(S, C.day());
  return h("details", null, h("summary", null, "How it was worked out"), h("p", { class: "small" }, `${m.sex === "m" ? "Male" : "Female"}, ${a} years, ${Math.floor(inch / 12)} ft ${inch % 12} in, ${shows("num") ? `${lb(w.kg)} lb` : "your last weigh-in"}. Goal: ${(PACE.find(p => +p[0] === m.pace) || ["", ""])[1].toLowerCase()}.`), h("table", { class: "num gap" }, h("tr", null, ["A normal day", "Uses", "Target"].map(t => h("th", { scope: "col" }, t))),
    ACT.map(([k, t]) => { const r = C.target(m.sex, a, m.cm, w.kg, k, m.pace), b = x => k === m.act ? h("b", null, x) : x; return h("tr", null, h("td", null, b(t + (k === m.act ? " (yours)" : ""))), h("td", null, b(c0(r.need))), h("td", null, b(c0(r.t)))); })), m.adj ? h("p", { class: "small gap" }, `Your plan's own steps: ${m.adj > 0 ? "+" : "−"}${Math.abs(m.adj)}, so your target is ${c0(m.target)}.`) : null);
}
function ownTarget() {
  const i = h("input", { inputmode: "numeric", value: S.me.target || "" }), low = S.me.doc === "yes" ? 800 : C.FLOOR[S.me.sex] || 1200, msg = h("p", { class: "over gap", role: "alert" });
  const s = sheet("Your own target", field("Calories a day", i), msg, h("button", { class: "main wide", onclick: async () => { const n = Math.round(+i.value.replace(/,/g, "")); if (!(n >= low && n <= 6000)) return msg.textContent = `The lowest target here is ${c0(low)}. Going lower needs a doctor.`; S.me.own = true; S.me.target = n; S.me.notes = []; await save(); s.close(); draw(); } }, "Save"));
}
function shareNow() {
  const when = select([["day", "Today"], ["yes", "Yesterday"], ["week", "Last 7 days"]], "day"), pre = h("pre"), now = C.day(), text = () => { const b = when.value === "yes" ? C.shift(now, -1) : now; return C.shareText(S, S.share.what, when.value === "week" ? C.shift(now, -6) : b, b); }, show = () => { pre.textContent = text().replace(/\*\*|\\/g, "") || "Nothing is ticked, so there is nothing to share."; };
  when.addEventListener("change", show);
  const s = sheet("Share", field("Which days", when), pre, S.link && h("button", { class: "main wide", onclick: async e => { if (!text()) return; e.target.disabled = true; try { await post(text()); s.close(); toast("Posted in Discord."); } catch (x) { e.target.disabled = false; toast(why(x)); } } }, "Post in Discord"), (navigator.share || APP) && h("button", { class: "wide", onclick: () => text() && (APP ? APP.send(pre.textContent) : navigator.share({ text: pre.textContent }).catch(() => {})) }, "Send another way")); show();
}
function you() {
  const m = S.me, sh = S.share, tick = k => h("label", { class: "check" }, h("span", null, C.SHARE[k]), h("input", { type: "checkbox", checked: !!sh.what[k], onchange: async e => { sh.what[k] = e.target.checked; await save(); } }));
  const every = select([["off", "Never, only when I press Share"], ["day", "Every day, for the day before"], ["week", "Every week, for the week before"]], sh.every); every.setAttribute("aria-label", "Automatic check-in");
  every.addEventListener("change", async () => { sh.every = every.value; const now = C.day(); sh.last = every.value === "week" ? C.shift(C.monday(now), -1) : C.shift(now, -1); await save(); });
  const paste = h("input", { placeholder: "Paste your personal link", autocomplete: "off", "aria-label": "Personal link" });
  return [h("h1", null, "Settings"), m.name ? h("p", { class: "soft" }, m.name) : null, h("h2", null, "Target"), h("p", null, m.target ? `${c0(m.target)} calories a day${m.own ? ", set by you" : `, from a need of about ${c0(m.need)}`}` : "No target yet."), (m.notes || []).map(n => h("p", { class: "soft small gap" }, n)), worked(), h("div", { class: "row gap" }, h("button", { onclick: () => setup() }, m.sex ? "Change answers" : "Calculate it"), h("button", { onclick: ownTarget }, "Enter my own")),
    h("h2", null, "Backups"), B.key ? [h("p", null, S.link ? (B.at ? `Last one in Discord: ${clock(B.at)}` : "None in Discord yet.") : "Not connected to Discord, so only files."), B.failed ? h("p", { class: "over" }, `The last try didn't work: ${B.failed}`) : null, B.fileAt ? h("p", { class: "soft" }, `Last file: ${clock(B.fileAt)}`) : null, h("p", { class: "soft small gap" }, S.link ? "About once a day, when you open the app and something changed. Locked with your password." : "Locked with your password."),
      h("div", { class: "row gap" }, S.link ? h("button", { onclick: async e => { e.target.disabled = true; try { await backup(true); toast("Backed up."); } catch (x) { toast(why(x)); } draw(); } }, "Back up now") : null, h("button", { onclick: toFile }, "Save a file")), h("button", { class: "bare soft wide", onclick: () => setPassword() }, "Forgot the password? Set a new one")] : [h("p", null, "Off. If the phone breaks or the app is deleted, the log is gone."), h("button", { class: "main wide", onclick: () => setPassword() }, "Turn on backups")], h("button", { class: "wide", onclick: restoreSheet }, "Restore a backup"), h("button", { class: "bare soft wide", onclick: safeSheet }, "Go back to an earlier copy"),
    h("h2", null, "Discord"), S.link ? [h("p", { class: "soft" }, "Only what is ticked goes to your calories channel. Your weight itself is never posted."), Object.keys(C.SHARE).map(tick), h("div", { class: "gap" }, field("Automatic check-in", every)), h("button", { class: "main wide", onclick: shareNow }, "Share now")] : [h("p", { class: "soft" }, "Not connected. Your personal link adds check-ins and automatic backups."), h("form", { class: "row gap", onsubmit: async e => { e.preventDefault(); const l = readLink(paste.value); if (!l) return toast("That isn't a complete personal link."); S.link = l; await save(); draw(); toast("Connected."); } }, paste, h("button", { class: "fit" }, "Connect"))],
    h("h2", null, "Start over"), h("p", { class: "soft" }, "For a clean first day, after trying things out."), h("button", { class: "wide", onclick: restartSheet }, "Start over"),
    h("h2", null, "What the app shows"), h("p", { class: "soft" }, "Switching something off never deletes anything."), Object.entries({ ...SHOWS, ...(APP && { gps: "Distance of walks and bike rides by GPS" }), ...(hasChat && { chat: "Chat page: talk with Claude about your log (off at first)" }) }).map(([k, t]) => h("label", { class: "check" }, h("span", null, t), h("input", { type: "checkbox", checked: shows(k), onchange: async e => { S.show[k] = e.target.checked; await save(); if (k === "mood" || k === "moves" || k === "chat") draw(); } }))), h("button", { class: "wide", onclick: tabSheet }, "Order of the tabs"),
    h("h2", null, "Features"), h("p", { class: "soft" }, "Everything in one list: simple, sleek, stable and safe."), h("button", { class: "wide", onclick: featuresSheet }, "What it can do"), updates(),
    h("h2", null, "About"), h("p", { class: "soft small" }, `The log is only on this phone, plus your backups. Foods and ingredients: USDA FoodData Central; restaurant items: New York City health department (MenuStat), the chains' menus of 2018; then Open Food Facts for unknown barcodes and online searches; only the barcode or the search words are sent there. A day runs from 4 AM to 4 AM.`),
    h("p", { class: "soft small gap" }, "Target: ", h("a", { href: "https://nap.nationalacademies.org/resource/26818/DRIs_for_Energy_Highlights.pdf", target: "_blank", rel: "noopener noreferrer" }, "National Academies energy equations, 2023"), ". Pace and lowest target: ", h("a", { href: "https://www.nhlbi.nih.gov/files/docs/guidelines/prctgd_c.pdf", target: "_blank", rel: "noopener noreferrer" }, "NHLBI Practical Guide"), " and ", h("a", { href: "https://www.cdc.gov/healthy-weight-growth/losing-weight/index.html", target: "_blank", rel: "noopener noreferrer" }, "CDC"), ". Nutrients: ", h("a", { href: "https://www.fda.gov/food/nutrition-facts-label/daily-value-nutrition-and-supplement-facts-labels", target: "_blank", rel: "noopener noreferrer" }, "FDA Daily Values"), ". Protein and added sugar: ", h("a", { href: "https://realfood.gov/", target: "_blank", rel: "noopener noreferrer" }, "Dietary Guidelines for Americans, 2025 to 2030"), ". Movement and strength: ", h("a", { href: "https://www.cdc.gov/physical-activity-basics/guidelines/adults.html", target: "_blank", rel: "noopener noreferrer" }, "CDC"), ". Checked December 31, 2026. For healthy adults, not medical advice.")];
}

/* ---------------------------------------------------------------- updates: they install themselves while nothing is being done */
const CHANGES = [["January 2, 2027, goals and fixes", ["Exercise page: “Set a weekly goal” for the number of days. “This week” then shows it, like “2 of 5 days”.", "Android app, Chat page: it can also change or remove what is in your log, like “make that yogurt 1 cup”. It shows the old and the new, and nothing changes until you press the button.", "Android app, Chat page: “Photo” reads a nutrition label or a plate. The calories of a plate are a rough guess.", "Android app: a widget for the home screen with the calories left, the protein, and + for the typing line.", "Android app: food you tell a voice assistant on your own server waits under Today until you press Add."]], ["January 2, 2027, easier to read", ["Small pictures above the names in the bar at the bottom.", "Protein shows your goal, with a bar.", "The line under a food is shorter: time, amount and whether it is a guess. Tap the food for the rest. Salt shows its sodium instead of 0 calories.", "The habit says which day of the 14 it is.", "Nutrition shows the lowest vitamins and minerals first. “Show all” has the full list.", "After midnight, Today says that the day runs until 4 AM."]], ["January 2, 2027, tabs", ["With six pages or more, the bar at the bottom shows your first four and “More” for the rest. “Choose what is in the bar” is under More.", "Meals on the Today page have larger headings with a line under them."]], ["January 2, 2027, chat", ["The Android app has a new Chat page, off at first. You can tell it what you ate or did and ask about your log; it only logs something after you press Add.", "It needs Claude and a home server, so it is not on the web page. Nothing changes there, and your log still stays on your phone."]], ["January 2, 2027", ["Tell it what else you did, in the typing line: “no real exercise, but I was moving furniture for an hour or two”. With the exercise page on it goes into the exercise log, otherwise it is kept as a note.", "The exercise page has a button “Other activity” for anything that isn't a walk, the treadmill, the elliptical or the bike. You name it yourself and choose if it counts as exercise.", "“Walked for 30 minutes” and “yoga for an hour” are logged that way too. Without a length it asks how long it was.", "What you logged shows under Active on the Today page. None of it changes your calorie target."]], ["January 1, 2027, late night", ["Type it the way you would say it: “I had the same pizza as earlier, but just the crust (3 slices), with a marinara dip”. It looks up the pizza in your log.", "That works for any food or meal you logged: “same breakfast as yesterday without the toast”, “same pasta as last night but half”, “same lunch as yesterday but tea instead of coffee”.", "Pizza crusts count as crusts now, about 75 calories each. They were counted as whole pizzas or slices. It is a guess, so Change stays there.", "Dips are read as the sauce: “marinara dip” is marinara sauce, no longer a creamy dip."]], ["January 1, 2027, night", ["New: “What should I eat?” under Today. It looks at the calories, protein and fiber you have left and gives ideas. Choose vegetarian or everything the first time. Typing “dinner ideas” works too.", "Every food now shows the time you ate it. Type it along, like “eggs at 8am” or “toast an hour ago”, or change it later. A time later than now is kept as a plan.", "Press and hold a food to change it: amount, day, time or meal.", "Nutrition: protein, carbs and fat are now at the top of the list. They were always counted, but only shown under the apple.", "Meatless foods are read correctly: a veggie burger was counted as a hamburger, chana masala as chicken curry."]], ["January 1, 2027, evening", ["Forgot the backup password? Set a new one under Settings, Backups.", "New: an Android app with the same pages. It also measures the distance of walks and bike rides by GPS. The web page stays as it is."]], ["January 1, 2027, late afternoon", ["Opens faster: Today shows first, the food list loads right after.", "Today: scroll down for the nutrition of that day. The averages of 7, 30 and 90 days stay under Progress.", "The tabs at the bottom have dividers. Press and hold one, then drag it to another place.", "The page You is now called Settings."]], ["January 1, 2027, afternoon", ["New: an exercise page. One tap starts the timer for a walk, the treadmill, the elliptical or the bike. Switch it on under Settings, “What the app shows”."]], ["January 1, 2027", ["Tell it things in the same typing line: “I sprinkled some salt on my breakfast” counts the salt, “butter on my toast” the butter. The amount is a guess until you change it.", "Anything that isn't food, like “I slept badly”, is kept as a note with the day. Start with “note:” to keep any text.", "Foods are sorted into breakfast, lunch, dinner and snacks, by the clock or by what you type: “pizza for lunch”. Tap a food to move it."]], ["December 31, 2026, evening", ["Swipe a food left and press the trash can to remove it. Swipe right to add it again.", "The same swipe removes saved meals, recipes and weigh-ins. Every removal has an Undo.", "Swipe over the apple to go to another day.", "Pull a window down by its title to close it.", "Press and hold a quick pick to hide it.", "Settings: “What it can do” lists every feature.", "Plan ahead: type “plan lasagna for dinner” or “pizza tomorrow”. Today shows what is left after it.", "Checked against the newest health guidelines: the protein habit now aims for 1.2 g per kg of body weight, and there is a strength habit for twice a week."]], ["December 31, 2026", ["Updates install themselves when you open the app.", "Your usual foods for this time of day come first above the typing line.", "Meals: “What fits today?” picks from your own foods.", "Meals: homemade recipes. Type the ingredients once, then log by the piece.", "Progress: a one-page summary for a doctor.", "A mood page, if you want it. Switch it on under “What the app shows”."]]];
/* every feature in one line, sorted by what it is for. Keep it up to date with each change */
const FEATURES = [
  ["Simple", "Logging food takes seconds.", [["Type it your way", "“2 eggs and toast” or “a brownie my aunt made”. Guesses are marked, and Change fixes them."], ["Tell it things", "“I sprinkled some salt on my breakfast” counts the salt. “I slept badly” is kept as a note."], ["Point at your log", "“The same pizza as earlier, but just the crust (3 slices), with a marinara dip”. Also “same breakfast as yesterday without the toast”."], ["Meals of the day", "Breakfast, lunch, dinner and snacks, by the clock or as typed: “pizza for lunch”. Tap a food to move it."], ["Scan", "Point the camera at a barcode. No picture is kept."], ["Restaurants", "Name the place: “a whopper from burger king”. 96 chains, menus from 2018."], ["Quick picks", "What you usually eat at this hour is above the typing line."], ["Same as yesterday", "Type it, or copy any day under Meals."], ["Saved meals", "Foods you eat together, added with one tap or by name."], ["Homemade recipes", "Type the ingredients once, then log by the piece."], ["Nutrition of the day", "Scroll down on Today: protein, carbs, fat, sodium, fiber, vitamins and more, for that day."], ["Plan ahead", "“Plan lasagna for dinner” or “pizza tomorrow”. It counts once you press “Ate it”."], ["What should I eat?", "Ask it under Today or type it. Ideas for the calories, protein and fiber you have left, vegetarian if you choose that."], ["Time of each food", "Saved when you add it. Type “eggs at 8am” or “an hour ago”, or hold the food to change day and time."]]],
  ["Sleek", "Quick moves, no extra buttons.", [["Swipe a food left", "Shows a trash can. Press it to remove. Works on meals, recipes and weigh-ins too."], ["Swipe a food right", "Adds it once more."], ["Swipe over the apple", "Goes to the day before or after."], ["Pull a window down", "Closes it."], ["Press and hold a food", "Opens it to change the amount, the day, the time or the meal."], ["Press and hold a quick pick", "Hides it."], ["Press and hold a tab", "Then drag it to another place. Also under Settings, Order of the tabs."], ["More", "With six pages or more, four stay in the bar and the rest are under More. The order decides which."], ["Extra pages are optional", "Switch parts on or off under “What the app shows”, like the mood page or the exercise page."], ["Exercise page", "One tap starts a timer for a walk, the treadmill, the elliptical or the bike. Distance is optional; the Android app measures it by GPS. You can set a weekly goal."], ["Other activity", "Type “moving furniture for an hour or two”, or use the button on the exercise page. You choose if it counts as exercise."], ["Chat page", "Only in the Android app with its own server: talk with Claude about your food and your log, fix the log, or send a picture of a label or a plate. Nothing changes until you press the button."], ["Widget and voice", "Only in the Android app: calories left on the home screen, and food told to a voice assistant waits under Today until you press Add."]]],
  ["Stable", "Steady over time, without streaks or guilt.", [["Plan", "One weigh-in a week, one small habit, and a check-in every 2 weeks."], ["The week as a whole", "One big dinner doesn't ruin anything."], ["Break week", "7 days at maintenance, part of the plan."], ["Progress", "Calories, weight and nutrition over 7, 30 or 90 days."], ["Look back", "What went well, month by month."], ["Together", "You both log 5 days a week. Each sees only the other's logged days."], ["Mood page", "How the day was, and whether it goes together with your food."], ["Updates", "Install themselves, and only when they arrived complete."]]],
  ["Safe", "Your log, your health and your privacy.", [["Healthy target", "From official formulas. Cutting stops at 1,600 calories for men and 1,200 for women, unless a doctor says otherwise."], ["Only on your phone", "Nobody else can see the log. In Discord only what you tick is posted."], ["Locked backups", "About once a day, readable only with your password."], ["Undo", "Every removal can be taken back right away."], ["Earlier copies", "The log is copied before every update and before starting over."], ["Start over", "Clears the log, asks first and keeps a copy."], ["For a doctor", "One page with the averages, under Progress. You choose if and where it goes."]]]];
function featuresSheet() { sheet("What it can do", FEATURES.map(([t, why, l]) => [h("h2", null, t), h("p", { class: "soft" }, why), h("ul", { class: "features" }, l.map(([a, b]) => h("li", null, h("b", null, a), h("span", null, b))))])); }
let ready = false, touched = false, working = 0, asked = null; for (const t of ["pointerdown", "keydown", "input"]) addEventListener(t, () => touched = true, true);
const reload = by => { try { sessionStorage.setItem("updated", JSON.stringify({ view, by })); } catch { /* then it opens on Today */ } location.reload(); };
function useNew() { if (ready && !touched && !working && !document.hidden && !document.querySelector("dialog") && !document.querySelector(".compose input")?.value) { reload("self"); return true; } return false; }      // otherwise at the next opening
async function check(e) {
  if (APP) { APP.look(); return draw(); } const b = e.target, say = t => { b.textContent = t; b.disabled = false; }; if (ready) return reload("hand"); b.disabled = true; b.textContent = "Checking…";
  try { const r = await navigator.serviceWorker.getRegistration(); if (!r) return say("Close the app and open it again to check"); await r.update(); const w = r.installing || r.waiting; if (!w) return say("Up to date"); b.textContent = "Updating…"; asked = () => reload("hand"); w.addEventListener("statechange", () => { if (w.state === "redundant" && !ready) { asked = null; say("The update didn't arrive complete. Try again in a few minutes"); } }); } catch { say("No connection. Try again later"); }
}
function appUpdate(all) {                                    // only in the Android app: a waiting update, and under Settings the connection
  if (!APP) return null; const a = appState();
  return [a.update ? h("div", { class: "note" }, h("h3", null, `Update ${a.update} is ready`), a.note ? h("p", { class: "soft" }, a.note) : null, h("button", { class: "main", onclick: () => { APP.update(); setTimeout(draw, 400); } }, "Update"), a.failed ? h("button", { onclick: () => APP.updateFile() }, "Open the update file instead") : null) : null,
    all && a.status ? h("p", { class: "soft small gap" }, a.status) : null, all && a.unknownKey ? [h("p", { class: "soft" }, "Copy this app's key and send it to Claude. It only allows updates of this app."), h("button", { class: "wide", onclick: () => { APP.copyKey(); toast("Copied."); } }, "Copy key")] : null];
}
let said = ""; if (APP) { said = APP.state(); setInterval(() => {                 // something new from the app: show it, but never while something is typed or open
  if (document.hidden || !W) return; const now = APP.state(); if (now === said || document.querySelector("dialog") || document.querySelector(".compose input")?.value || document.activeElement?.matches("input, select, textarea")) return; said = now; takeLink(); if (view === "today" || view === "you" || document.querySelector(".start")) draw(); }, 2000);
  window.typeNow = typeNow; window.appSays = t => toast(t); window.goBack = () => { const d = [...document.querySelectorAll("dialog[open]")].pop(); if (d) { d.close(); return true; } if (view === "today" && cur === C.day() || !$("dock")) return false; go("today"); return true; }; }
function takeLink() { const l = appState().link; if (!l || S.link) return; const x = readLink("#j=" + btoa(l).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "")); if (x) { S.link = x; put("log", S).catch(() => {}); } }
function updates() { return [h("h2", null, "Updates"), h("p", { class: "soft" }, `${BUILT ? `Version of ${C.words(BUILT, { month: "long", day: "numeric", year: "numeric" })}. ` : ""}${APP ? "New versions arrive when your server can be reached. One tap installs them." : "New versions install themselves when you open the app."} Your log is copied first.`), appUpdate(true), h("details", null, h("summary", null, "What's new"), CHANGES.map(([d, l]) => [h("h3", { class: "gap" }, d), h("ul", { class: "dot" }, l.map(t => h("li", null, t)))])), h("button", { class: "wide", onclick: check }, "Check for updates"), h("p", { class: "soft small gap" }, `${APP ? `App ${appState().version}. ` : ""}Version code: ${BUILD}`)]; }

/* ---------------------------------------------------------------- start */
function appLink() {                                         // the first start of the Android app: the log comes over from the web page with a backup
  const a = appState(); return S.link ? h("p", { class: "soft" }, "Used Weightlus before? Restore a backup brings your log over. You need your backup password.") : a.unknownKey ? [h("p", { class: "soft" }, "Used Weightlus before? First connect the app: copy its key and send it to Claude."), h("button", { class: "wide", onclick: () => { APP.copyKey(); toast("Copied."); } }, "Copy key")] : h("p", { class: "soft" }, a.status || "Connecting…");
}
function welcome() { return h("div", { class: "start" }, face(.55, "smile"), h("h1", null, "Weightlus"), h("p", { class: "soft" }, "Type or scan what you eat. The log stays on this phone."), !installed && ios ? banner() : null, APP ? appLink() : null, h("button", { class: "main wide", onclick: () => setup() }, "Start"), h("button", { class: "wide", onclick: restoreSheet }, "Restore a backup"), h("button", { class: "bare soft wide", onclick: async () => { S.me.skip = true; await save(); draw(); } }, "Start without a target")); }
function draw() {
  const isNew = !S.me.sex && !S.me.skip && !Object.keys(S.days).length, m = $("main"); $("dock")?.remove();
  m.className = (view === "today" || view === "chat") && !isNew ? "" : "plain"; m.replaceChildren(...[isNew ? welcome() : { today, plan, progress, moves, chat, mood, you }[view]()].flat(9).filter(x => x != null && x !== false)); if (!isNew) document.body.append(dock());
}
function go(v) { view = v; moodDay = null; if (v === "moves") moveDay = null; if (v === "today") cur = C.day(); draw(); scrollTo(0, 0); if (v === "chat") toEnd(); if (v === "mood") hearMood(); }
const chores = async () => { working++; try { await checkIn(); const t = Promise.all([together(), tellMoves(), hearMood()]); if (await backup()) if (view === "you") draw(); await t; } finally { working--; useNew(); } };
async function wake() {                                      // back in the app: a new day may have started, or another tab wrote something
  if (document.hidden) return; if (APP && view === "moves" && !document.querySelector("dialog")) draw(); touched = false; if (useNew()) return; const was = wake.day; wake.day = C.day(); const s = await get("log"); let again = was !== wake.day; if (s && s.changed > S.changed) { S = C.migrate(s); again = true; } if (was !== wake.day && cur === was) cur = wake.day;
  toWidget(); if (again && !document.querySelector("dialog")) draw(); gpsOn(false); chores();
}
let raw;
/* The page shows before the food list (2 MB unpacked) is ready. A tap or Enter in that moment waits for it, nothing gets lost */
const early = []; for (const t of ["click", "submit"]) addEventListener(t, e => { if (W || !(e.target instanceof Element) || !e.target.closest("#dock, main, dialog") || e.target.closest("nav")) return; if (e.target.closest("a, summary, input, select, textarea") && t === "click") return; e.preventDefault(); e.stopImmediatePropagation(); if (!early.some(x => x[0] === t && x[1] === e.target)) early.push([t, e.target]); }, true);
const foodList = async () => { const r = await fetch("data/foods.bin"); return C.gunzip(new Uint8Array(await r.arrayBuffer())); };
try {
  const link = readLink(location.hash);
  if (!(ios && !installed && link)) { document.head.append(h("link", { rel: "manifest", href: "manifest.webmanifest" })); if (link) history.replaceState(null, "", location.pathname); }      // on an iPhone the Home Screen icon is made from this very address, so the link stays in it
  const [s, b, talk] = await Promise.all([get("log"), get("backup"), hasChat ? get("chat") : null]); if (Array.isArray(talk)) chats = talk;
  if (b) B = b; raw = s; const more0 = () => fetch("data/more.bin").then(async r => { more = C.parseMore(new TextDecoder().decode(await C.gunzip(new Uint8Array(await r.arrayBuffer())))); }).catch(() => {});
  if (s) { if (B.build !== BUILD) await keepSafe(s); S = C.migrate(s); if (S.v !== s.v) await put("log", S); } else S.news = NEWS.at(-1)[0];
  if (B.build !== BUILD) { B.build = BUILD; await put("backup", B); }
  if (link && JSON.stringify(link) !== JSON.stringify(S.link)) { S.link = link; await put("log", S); }
  let by = null; try { by = JSON.parse(sessionStorage.getItem("updated")); sessionStorage.removeItem("updated"); } catch { /* a normal start */ } if (by && ["plan", "progress", "moves", "mood", "you"].includes(by.view)) view = by.view;
  if (APP) takeLink();
  wake.day = C.day(); draw(); toWidget(); if (APP?.wants?.() === "type") typeNow(); if (by?.by === "hand") toast("Updated.");
  await Promise.race([new Promise(ok => requestAnimationFrame(() => setTimeout(ok))), new Promise(ok => setTimeout(ok, 200))]);      // first on the screen, then the work
  W = new Words(JSON.parse(new TextDecoder().decode(await foodList()))); more0(); gpsOn(false); for (const [t, el] of early.splice(0)) if (el.isConnected) t === "click" ? el.click() : el.requestSubmit?.();
  chores(); document.addEventListener("visibilitychange", wake);
} catch (e) { $("main").replaceChildren(...[h("h1", null, "Weightlus didn't start"), h("p", { class: "gap" }, "It needs a recent browser (iPhone: iOS 16.4 or newer) and doesn't work in a private tab. Close it fully and open it again."), h("p", { class: "soft small gap" }, String(e.message || e).slice(0, 200)), raw ? [h("p", { class: "gap" }, "Your log is still on this phone. Save a copy to be sure. It isn't locked, so keep it to yourself."), h("button", { class: "main wide", onclick: () => { if (APP) return saveFile(`weightlus-rescue-${C.day()}.txt`, JSON.stringify(raw)); const a = h("a", { href: URL.createObjectURL(new Blob([JSON.stringify(raw)], { type: "text/plain" })), download: `weightlus-rescue-${C.day()}.txt` }); document.body.append(a); a.click(); a.remove(); } }, "Save my log as a file")] : ""].flat()); }
if (navigator.serviceWorker && !APP) {                               // a new version is fetched in the background and used as soon as nothing is being done
  let had = navigator.serviceWorker.controller; navigator.serviceWorker.addEventListener("controllerchange", () => { if (had) { ready = true; asked ? asked() : useNew(); } had = true; });
  navigator.serviceWorker.register("sw.js").then(r => { const look = () => { if (!document.hidden) r.update().catch(() => {}); }; if (had) look(); document.addEventListener("visibilitychange", look); }).catch(() => {});      // look at once: browsers wait a while by themselves
}
