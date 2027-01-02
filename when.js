/* When something was eaten: the time typed along with the food ("eggs at 8am", "an hour ago"), and the time of an entry. The rules, without the screen. Tests: food/tests/test_when.mjs
   e.t = the moment of an entry. It is only its time when it falls inside the day it is logged on: a food typed today for last Tuesday has no known time. e.at = the planned time of a food in S.ahead */
import { date, day, shift } from "./core.js";
import { MEALS, part } from "./extra.js";
export const SLACK = 15 * 60e3;                              // "at 7" typed at 6:50 is now, not a plan
export const known = (e, d) => d[0] === "+" ? !!e.at : !!e.t && day(e.t) === d, timeOf = (e, d) => !known(e, d) ? null : d[0] === "+" ? e.at : e.t;
export const say = t => new Date(t).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }).replace(/\u202f/g, " ");
export const box = t => { if (!t) return ""; const x = new Date(t); return `${String(x.getHours()).padStart(2, "0")}:${String(x.getMinutes()).padStart(2, "0")}`; };
export const at = (d, h, m = 0) => { const x = date(h < 4 ? shift(d, 1) : d); x.setHours(h, m, 0, 0); return +x; };      // the app's day runs from 4 AM to 4 AM: 1:30 AM belongs to the night before
export const fromBox = (d, v) => { const m = /^(\d\d):(\d\d)/.exec(v || ""); return m ? at(d, +m[1], +m[2]) : null; };
export const sorted = (l, d) => l.map((e, i) => [known(e, d) ? timeOf(e, d) : Infinity, i, e]).sort((a, b) => a[0] === b[0] ? a[1] - b[1] : a[0] - b[0]).map(x => x[2]);

const AMPM = "(a\\.?m\\.?|p\\.?m\\.?)(?![a-z])", LATER = "(?:\\s*o'?clock)?(\\s+(?:in the (?:morning|afternoon|evening)|at night|this morning|this afternoon|this evening))?", NEXT = "(?=\\s*(?:$|[,.;!?]|(?:and|then|plus|for|today|yesterday|this|last|tonight|i|we|with my)\\b))";
const N = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, "a couple": 2, "a couple of": 2, "a few": 3, half: .5, "half an": .5, "a half": .5 };
const RE = new RegExp(`\\b(?:about |around |maybe )?(\\d+(?:\\.\\d+)?|half an|a half|a couple of|a couple|a few|an|a|one|two|three|four|five) (hours?|hrs?|minutes?|mins?) ago\\b|(?:\\b(?:at|around|about|by)\\s+|@\\s*)?\\b(\\d{1,2})(?::([0-5]\\d))?\\s*${AMPM}|(?:\\b(?:at|around|about|by)\\s+|@\\s*)?\\b(\\d{1,2}):([0-5]\\d)\\b${LATER}|(?:\\bat\\s+|@\\s*)(\\d{1,2})${LATER}${NEXT}|\\b(?:at|around|about|by)\\s+(noon|midnight)\\b`, "gi");
const word = s => /morning/i.test(s || "") ? "am" : /afternoon|evening|night/i.test(s || "") ? "pm" : null;
function read(m, text) {                                     // one match -> {ago} in ms, or {h, m, ap}. null = not a time
  if (m[1]) { const n = N[m[1].toLowerCase()] ?? +m[1], ms = n * (/^h/i.test(m[2]) ? 3600e3 : 60e3); return ms <= 20 * 3600e3 ? { ago: ms } : null; }
  if (m[11]) return /noon/i.test(m[11]) ? { h: 12, m: 0, ap: "pm" } : { h: 12, m: 0, ap: "am" };
  const h = +(m[3] ?? m[6] ?? m[9]), min = +(m[4] ?? m[7] ?? 0); if (m[5]) return h >= 1 && h <= 12 ? { h, m: min, ap: m[5][0].toLowerCase() + "m" } : null;
  if (h > 23 || h === 0 && m[9]) return null; if (h > 12 || h === 0) return { h, m: min, ap: "24" }; return { h, m: min, ap: word(m[8] || m[10]) || word(/\b(this morning|last night|tonight|this evening|this afternoon)\b/i.exec(text)?.[0]) };
}
const tidy = s => s.replace(/\s+/g, " ").replace(/^[\s,.;:&+]*(?:(?:and|then|plus|also)\b[\s,]*)*/i, "").replace(/[\s,;:&+]*(?:\b(?:and|then|plus|at)\s*)*$/i, "").trim();
export function clocks(text) {                               // "eggs at 8am and pizza at noon" -> [{text: "eggs", c}, {text: "pizza", c}]. [] = no time in it
  const t = text.replace(/[’`]/g, "'"), l = []; let m; RE.lastIndex = 0; while (m = RE.exec(t)) { const c = read(m, t); if (c) l.push({ c, from: m.index, to: m.index + m[0].length }); } if (!l.length) return [];
  const has = s => /[a-z]{2}/i.test(s.replace(/\b(i|we|had|ate|drank|have|got|a|an|the|some|and|then|for|my|was|yesterday|today|last night|tonight|breakfast|lunch|dinner|snack)\b/gi, "")), lead = !has(t.slice(0, l[0].from)), day = /\b(yesterday|last night)\b/i.exec(t)?.[0];
  if (l.length > 1) { const s = l.map((x, i) => lead ? t.slice(x.to, l[i + 1]?.from) : t.slice(i ? l[i - 1].to : 0, x.from) + (i === l.length - 1 ? t.slice(x.to) : "")); if (s.every(has)) return s.map((x, i) => ({ text: tidy(x) + (day && !x.includes(day) ? ` ${day}` : ""), c: l[i].c })); }
  const rest = tidy(t.slice(0, l[0].from) + " " + t.slice(l[0].to)); return has(rest) ? [{ text: rest, c: l[0].c }] : [];
}
/* the clock time on a day -> {d, t, ahead}. Without am or pm: the meal decides, else the last time it was that hour today */
export function place(c, d, { now = Date.now(), meal = null, plan = false, past = false } = {}) {
  const today = day(now); if (c.ago !== undefined) return { d: day(now - c.ago), t: now - c.ago, ahead: false };
  const hours = c.ap === "24" ? [c.h] : c.ap ? [c.h % 12 + (c.ap === "pm" ? 12 : 0)] : [c.h % 12, c.h % 12 + 12]; let l = hours.map(h => at(d, h, c.m)).sort((a, b) => a - b), t = l.length < 2 ? l[0] : null;
  if (t === null && meal && meal !== "snack") t = l.find(x => part(x) === meal) ?? null; if (t === null && d === today) t = plan ? l.find(x => x > now) : [...l].reverse().find(x => x <= now + SLACK) ?? l[0]; if (t == null) t = l[c.h >= 7 && c.h < 12 ? 0 : 1] ?? l[0]; if (c.h >= 7 && c.h < 12 && !c.ap && d !== today && !meal) t = l.find(x => new Date(x).getHours() === c.h) ?? t;
  if (past && d === today && t > now + SLACK) { const y = shift(d, -1), x = new Date(t), h = x.getHours(); return { d: y, t: at(y, h, c.m), ahead: false }; }
  return { d, t, ahead: d > today || t > now + SLACK };
}
export const PAST = /\b(had|ate|eaten|drank|finished|yesterday|last night|this morning)\b/i;
export const mealAt = (e, t) => MEALS.includes(e.meal) ? e.meal : part(t);
