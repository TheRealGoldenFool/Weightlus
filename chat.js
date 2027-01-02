/* The Chat page, without the screen (Android app of the owner only: the app carries a message to the server, the server asks Claude). What goes along is the text about() makes: food, activity, notes, weight and goal.
   Never: the mood page, name, age, height, the health question, links, passwords. What comes back is only offered: the button under it adds, changes or removes. Every entry Claude may change goes along with a short name (f3, a1, n2); names() knows which entry that is. Tests: tests/test_chat.mjs */
import * as C from "./core.js";
import { goal, HABIT } from "./plan.js";
import { mealOf, mealKcal, MEALS } from "./extra.js";
import { nameOf, line, counts, week, wish } from "./exercise.js";
import { known, say, fromBox, SLACK } from "./when.js";
import { told } from "./active.js";
export const KEEP = 40, SEND = 16, BACK = 14;                // messages kept on the phone, messages sent, and how many days back something can be logged
const r0 = v => Math.round(v || 0), lb = kg => (kg / C.LB).toFixed(1), four = l => { const s = C.total(l).sum; return `${r0(s.kcal)} cal, protein ${r0(s.protein)} g, carbs ${r0(s.carbs)} g, fat ${r0(s.fat)} g`; };
const wd = d => C.words(d, { weekday: "long" }), one = (e, d, id = "") => `- ${id && `[${id}] `}${mealOf(e)}${known(e, d) ? ` ${say(d[0] === "+" ? e.at : e.t)}` : ""}: ${e.said}${e.food.toLowerCase() !== e.said.toLowerCase() ? ` (counted as ${e.food})` : ""}, ${r0(C.kcal(e))} cal, P ${r0((e.x[1] || 0) * e.g / 100)} C ${r0((e.x[2] || 0) * e.g / 100)} F ${r0((e.x[3] || 0) * e.g / 100)}`;
/* the entries of the last days, each with its short name: {f1: {kind: "food", d, id}, ...} */
export function names(S, now = Date.now()) {
  const d = C.day(now), out = {}; for (const [c, kind, box, n] of [["f", "food", "days", 8], ["a", "activity", "moves", BACK], ["n", "note", "notes", BACK]]) { let k = 0; for (let i = 0; i < n; i++) { const x = C.shift(d, -i); for (const e of S[box]?.[x] || []) if (e.id) out[c + ++k] = { kind, d: x, id: e.id }; } } return out;
}
export function about(S, now = Date.now()) {
  const by = Object.fromEntries(Object.entries(names(S, now)).map(([k, r]) => [r.kind + r.d + r.id, k])), tag = (kind, x, e) => by[kind + x + e.id] || "";
  const d = C.day(now), g = goal(S, d), k = C.total(S.days[d] || []).sum.kcal || 0, out = [`Now: ${wd(d)}, ${d}, ${say(now)}.`], w = C.weights(S), put = (t, l) => { if (l.length) out.push("", t, ...l); };
  out.push(g ? `Calorie target today: ${r0(g)}. Eaten: ${r0(k)}. ${g >= k ? `Left: ${r0(g - k)}` : `Over by: ${r0(k - g)}`}.` : "No calorie target is set.");
  if (S.me.need) out.push(`Estimated use a day: ${r0(S.me.need)}.`); if (S.me.pace != null) out.push(S.me.pace > 0 ? `Goal: lose ${S.me.pace} lb a week.` : "Goal: keep the weight."); if (S.me.sex) out.push(`Daily minimum, never suggest less: ${C.FLOOR[S.me.sex]} calories.`);
  if (S.me.diet) out.push(S.me.diet === "veg" ? "They are vegetarian." : "They eat everything."); const hb = S.plan?.habit && HABIT[S.plan.habit.id]; if (hb) out.push(`Habit they are working on: ${hb.name || hb.title || S.plan.habit.id}.`);
  put("Weigh-ins in lb, newest last:", w.slice(-12).map(x => `- ${x.d}: ${lb(x.kg)}`));
  for (let i = 0; i < 8; i++) { const x = C.shift(d, -i), l = S.days[x] || []; put(`${i ? i === 1 ? "Yesterday" : wd(x) : "Today"} ${x}, food: ${l.length ? four(l) : "nothing logged"}${i && l.length && goal(S, x) ? `, target ${r0(goal(S, x))}` : ""}`, l.length ? l.map(e => one(e, x, tag("food", x, e))) : [""]); }
  put("Older days, totals:", C.logged(S, C.shift(d, -30), C.shift(d, -8)).reverse().map(x => `- ${x}: ${four(S.days[x])}`));
  put("Planned, not eaten yet:", Object.keys(S.ahead || {}).filter(x => x >= d).sort().flatMap(x => S.ahead[x].map(e => `${one(e, "+" + x)} (${x})`)));
  const n = C.logged(S, C.shift(d, -7), C.shift(d, -1)).length ? C.average(S, C.shift(d, -7), C.shift(d, -1)) : null; if (n) put("Average of the 7 days before today, only logged days:", [["fiber", "g"], ["added_sugar", "g"], ["satfat", "g"], ["sodium", "mg"], ["potassium", "mg"], ["calcium", "mg"], ["iron", "mg"]].filter(([c]) => n.sum[c] != null).map(([c, u]) => `- ${c.replace("_", " ").replace("satfat", "saturated fat")}: ${Math.round(n.sum[c] * 10) / 10} ${u}`));
  const back = f => Array.from({ length: BACK }, (_, i) => C.shift(d, -i)).flatMap(x => f(x).map(([id, t]) => `- ${id && `[${id}] `}${x}: ${t}`)); const k7 = week(S, d); if (wish(S)) put("Exercise goal:", [`${wish(S)} days a week, Monday to Sunday. This week so far: ${k7.days}.`]); put("Exercise and activity, last 2 weeks:", back(x => (S.moves[x] || []).map(e => [tag("activity", x, e), `${nameOf(e)}, ${line(e)}${counts(e) ? "" : " (not counted as exercise)"}`]))); put("Notes, last 2 weeks:", back(x => (S.notes[x] || []).map(e => [tag("note", x, e), e.text])));
  put("Saved meals:", Object.values(S.meals || {}).slice(0, 30).map(m => `- ${m.name}: ${r0(mealKcal(m))} cal (${m.items.map(e => e.said).join(", ")})`)); return out.join("\n").slice(0, 80000);
}
const offered = m => m.log?.length ? `\n(offered: ${m.log.map(x => x.type === "remove" ? `remove ${x.was}` : x.type === "change" ? `change ${x.was} to ${x.text}, ${x.day}` : `log ${x.text}, ${x.day}`).join("; ")}${m.done ? ", and they confirmed it" : ", not confirmed"})` : "";
/* picture = base64 of a JPEG, only with the message it was taken for; later messages only say that there was one */
export const question = (S, talk, now, picture = null) => { const l = talk.slice(-SEND); return JSON.stringify({ talk: l.map((m, i) => ({ me: !!m.me, text: m.me ? `${m.pic ? i === l.length - 1 && picture ? "(with the picture) " : "(with a picture, no longer here) " : ""}${m.text}` : m.text + offered(m) })), about: about(S, now), ...(picture && { picture }) }); };
const num = (v, max) => typeof v === "number" && v >= 0 && v <= max ? v : null;
/* what Claude sent -> only what can be logged, in a shape the app knows. Anything odd is left out. refs = names() from the moment of the question */
export const LABEL = { satfat: 200, sodium: 20000, fiber: 300, added_sugar: 1000, calcium: 10000, iron: 500, potassium: 20000 };
export function clean(log, today, S = null, refs = {}, now = Date.now()) {
  const seen = new Set();
  return (Array.isArray(log) ? log : []).slice(0, 20).map(x => {
    const change = x?.type === "change", remove = x?.type === "remove", r = (change || remove) && Object.hasOwn(refs, x.id) ? refs[x.id] : null, kind = r ? r.kind : x?.type, text = String(x?.text || "").replace(/\s+/g, " ").trim().slice(0, kind === "note" ? 400 : 80), fits = /^\d{4}-\d\d-\d\d$/.test(x?.day) && x.day <= today && x.day >= C.shift(today, -BACK), meal = MEALS.includes(x?.meal) ? x.meal : null;
    const time = d => { const t = fromBox(d, /^([01]\d|2[0-3]):[0-5]\d$/.test(x.time) ? x.time : ""); return t && t <= now + SLACK ? t : null; }, food = () => { const k = num(x.kcal, 10000); return k === null ? null : { kcal: k, protein: num(x.protein, 1000), carbs: num(x.carbs, 2000), fat: num(x.fat, 1000), ...(x.label === true && { label: Object.fromEntries(Object.entries(LABEL).map(([c, m]) => [c, num(x[c], m)]).filter(y => y[1] !== null)) }) }; };
    if (change || remove) {
      const e = r && entryOf(S, r); if (!e || seen.has(r.id)) return null; const was = kind === "food" ? e.said : kind === "note" ? e.text : `${nameOf(e)}, ${line(e)}`, base = { type: x.type, kind, d: r.d, id: r.id, was, ...(kind === "food" && { kwas: C.kcal(e) }) }; seen.add(r.id); if (remove) return { ...base, text: was, day: r.d };
      const day = fits ? x.day : r.d, out = { ...base, day, text: text || was }; let differs = day !== r.d;
      if (kind === "food") { const s = num(x.scale, 50), f = food(), t = time(day); if (s > 0 && Math.abs(s - 1) > .001) { out.scale = s; differs = true; } else if (f && s === null && (f.label || Math.abs(f.kcal - C.kcal(e)) > 1 || out.text.toLowerCase() !== was.toLowerCase())) { Object.assign(out, f); differs = true; } else out.text = was; if (meal && meal !== mealOf(e)) { out.meal = meal; differs = true; } if (t && Math.abs(t - e.t) >= 60e3) { out.time = t; differs = true; } }
      else if (kind === "note") differs ||= out.text !== was;
      else { const m = num(x.minutes, 1440), ex = typeof x.exercise === "boolean" ? x.exercise : counts(e); out.text = text || nameOf(e); if (m >= 1 && Math.round(m) !== Math.round(e.s / 60)) { out.minutes = Math.round(m); differs = true; } if (ex !== counts(e)) { out.exercise = ex; differs = true; } if (out.text.toLowerCase() !== nameOf(e).toLowerCase()) { out.name = true; differs = true; } }
      return differs ? out : null;
    }
    if (!text) return null; const day = fits ? x.day : today;
    if (x.type === "food") { const f = food(), t = time(day); return f && { type: "food", text, day, meal, ...f, ...(t && { time: t }) }; }
    if (x.type === "activity") { const m = num(x.minutes, 1440); return { type: "activity", text, day, minutes: m >= 1 ? Math.round(m) : null, exercise: x.exercise === true }; } return x.type === "note" ? { type: "note", text, day } : null;
  }).filter(Boolean);
}
const BOX = { food: "days", activity: "moves", note: "notes" }, entryOf = (S, r) => (S?.[BOX[r.kind]]?.[r.d] || []).find(e => e.id === r.id) || null;
/* does one offered change or removal. f = foodFrom() when it became another food. -> how to take it back, or null when the entry is no longer there */
export function apply(S, x, f = null, entry = null) {
  const b = S[BOX[x.kind]], was = entryOf(S, x); if (!was) return null; const at = b[x.d].indexOf(was), nd = x.type === "remove" ? x.d : x.day, out = d => { b[d] = (b[d] || []).filter(e => e.id !== x.id); if (!b[d].length) delete b[d]; }; let n = null;
  if (x.type === "change") {
    n = { ...was }; if (x.kind === "note") n.text = x.text;
    else if (x.kind === "activity") { if (x.minutes) { n.s = x.minutes * 60; delete n.mi; } if (x.name) { const k = moveFrom({ text: x.text, minutes: 10, exercise: counts(was) }); n.kind = k.kind; delete n.what; if (k.what) n.what = k.what; else delete n.ex; if (n.kind === "other" || n.kind === "elliptical") delete n.mi; } if (x.exercise === true) delete n.ex; if (x.exercise === false) { if (n.kind !== "other") { n.what = nameOf(n); n.kind = "other"; delete n.mi; } n.ex = false; } if (nd !== x.d) n.t = C.date(nd).getTime(); }
    else { if (x.scale) Object.assign(n, { g: was.g * x.scale, said: x.text, note: was.src === "own" || /closest match/.test(was.note || "") ? was.note : null }); else if (f) { n = { ...entry(f.food, f.g, x.text, f.key, f.note), id: was.id, t: was.t }; if (was.meal) n.meal = was.meal; } if (x.meal) n.meal = x.meal; if (x.time) n.t = x.time; else if (nd !== x.d) { n.t = 0; n.meal = x.meal || mealOf(was); } }
  }
  out(x.d); if (n) { const l = b[nd] ||= []; l.splice(nd === x.d ? at : l.length, 0, n); if (x.kind === "activity") l.sort((a, c) => a.t - c.t); }
  return () => { if (n) out(nd); const l = b[x.d] ||= []; l.splice(Math.min(at, l.length), 0, was); };
}
/* one food -> {food, g, note, list}: the app's own food list when it knows it and agrees within a third, so vitamins and salt are counted too; else Claude's numbers, marked */
export function foodFrom(x, read) {
  if (x.label) return { food: { ref: "m", name: x.text, brand: "", serv: null, unit: "g", htext: "", x: C.COLS.map((c, n) => n < 4 ? [x.kcal, x.protein, x.carbs, x.fat][n] : x.label[c] ?? null), src: "own" }, g: 100, key: null, note: "from the label", list: false };
  let r = null; try { r = read(x.text); } catch { /* not in the list */ } const i = r?.items?.length === 1 && !r.weight && !r.code ? r.items[0] : null, k = i?.food && !i.guess ? i.food.x[0] * i.g / 100 : null;
  if (k !== null && Math.abs(k - x.kcal) <= Math.max(25, x.kcal * .33)) return { food: i.food, g: i.g, key: i.key, note: i.note || null, list: true };
  return { food: { ref: "m", name: x.text, brand: "", serv: null, unit: "g", htext: "", x: C.COLS.map((_, n) => n < 4 ? [x.kcal, x.protein, x.carbs, x.fat][n] : null), src: "own" }, g: 100, key: null, note: "Claude's guess", list: false };
}
export function moveFrom(x) {                                 // "Walk" is the walk of the exercise page, anything else keeps its name
  const t = told(`${x.text} for ${x.minutes} minutes`)?.list[0], known = t && t.kind !== "other"; return { kind: known ? t.kind : "other", s: x.minutes * 60, about: true, ...(!known && { what: x.text.slice(0, 48).replace(/^./, c => c.toUpperCase()), ...(!x.exercise && { ex: false }) }) };
}
