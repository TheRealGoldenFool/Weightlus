/* Foods said by pointing at the log: "the same pizza as earlier, but just the crust (3 slices)", "same breakfast as yesterday without the toast". The rules, without the screen.
   point() finds what is meant and puts a stand-in word in its place, the ordinary reading does the rest, back() puts the food from the log where the stand-in was. Nothing in the log changes. Tests: tests/test_say.mjs */
import { quantity, tokens } from "./words.js";
import { part } from "./vague.js";
import { shift } from "./core.js";
import { MEALS, mealOf } from "./extra.js";
export const IT = "qqsame";
const MEAL = "breakfast|lunch|dinner|supper|snacks?", DAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"], HAD = "(?:i|we)(?:'d| had| ate| made| got| drank| have)+";
const WHEN = `(?:earl(?:ier|y|yer)|ealier|before|(?:this|that) (?:morning|afternoon|evening)|(?:the )?last time|the other day|always|usual|(?:(?:on|last) )?(?:${DAYS.join("|")})|(?:(?:yesterday|last night|today)(?:'?s)? |my |the |for |at )*(?:${MEAL})|yesterday|last night|today)(?: (?:today|yesterday|this morning|last night|morning|afternoon|evening|night))*`;
const AS = `(?:as|like|from|that|which|${HAD})(?: (?:the )?(?:one|ones|what|that))?(?: (?:from|${HAD}))?(?: (?:for|at|in|from))?`, WHAT = "([a-z][a-z' -]*?)", THE = "(?:(?:the|that|this|my|those|these|a|an|some)\\s+)?";
const END = `(?=\\s*(?:$|[,.;:!(]|(?:but|with|and|just|only|minus|without|plus|no|for|at|today|tonight|yesterday|this|last|instead|except)\\b))`;
const SAME = new RegExp(`${THE}\\bsame\\s+(?:exact\\s+|(?:kind|type|sort) of\\s+)?(?:${WHAT}\\s+)??(?:${AS}\\s+${WHEN}|(?:earlier|before))\\b(?:\\s+again)?`), SAME2 = new RegExp(`${THE}\\bsame\\s+(?:exact\\s+|(?:kind|type|sort) of\\s+)?${WHAT}(?:\\s+again)?${END}`), BARE = new RegExp(`^\\W*(?:${HAD}\\s+)?(?:the\\s+)?same(?:\\s+again)?${END}`);
const FROM = new RegExp(`(?:\\b(?:the|that|my|those|these)\\s+|\\b(?=left ?-?over\\s))((?:(?!\\b(?:of|and|with|from|same|the|that|my|or)\\b)[a-z' -])+?)\\s+(?:${HAD} )?from\\s+${WHEN}\\b`);
const ALL = /^(?:(?:exact|whole|entire)\s+)*(?:thing|things|stuff|food|foods|meal|one|ones|order)$/, AMOUNT = /^(?:\d|a\b(?! )|(?:a |an )?(?:half|quarter|third|couple|few|bit|little|one|two|three|four|five|six|seven|eight|nine|ten|some|slice|piece|bite)\b)/;
const many = s => s.split(/\s*(?:,|\band\b|\bor\b|\bnor\b)\s*(?:the |a |any |my )?/).map(x => x.trim()).filter(Boolean);
function like(what, e) {                                     // how well a logged food fits the word that was said. 0 = it doesn't
  const w = tokens(quantity(what).name.replace(/\b(left ?-?over|cold|reheated|homemade|rest|other)s?\b/g, " ")), head = tokens(what.split(/\b(?:from|with|at|in)\b/)[0]).pop(); if (!head) return 0;
  const said = tokens(e.said || ""), first = tokens((e.food || "").split(",")[0]), all = new Set([...said, ...tokens(e.food || "")]); const k = tokens(quantity(e.said || "").name.split(",")[0]).pop() === head ? 3 : said.includes(head) ? 2 : first.includes(head) ? 1 : 0; return k && k + w.filter(x => all.has(x)).length / w.length;
}
/* days = the whole log, D = the day being looked at -> null (nothing pointed at) | {none: what} | {text, hits: [foods from the log], ...} */
export function point(text, days, D) {
  let t = text.toLowerCase().replace(/[’`´]/g, "'").replace(/\s+/g, " "), m = SAME.exec(t), from = false; if (m && /\band\b.*\d/.test(m[1] || "")) m = null;
  if (!m) m = SAME2.exec(t); if (m && /^(?:as|like|time|day|way|amount|size|problem|calories|brand)\b/.test(m[1] || "")) m = null; if (m?.[1] === "again") m = null; if (!m && (m = BARE.exec(t))) m[1] = "";
  if (!m && !/\b(forg[oe]t|add|log|missed|missing)\b/.test(t)) { m = FROM.exec(t); from = !!m; if (from && /^(?:left ?-?overs?|food|stuff|rest|other|same)$/.test(m[1])) m = null; } if (!m) return null;
  const what = (m[1] || "").trim(), all = what ? m[0].slice(m[0].lastIndexOf(what) + what.length) : m[0], list = [];
  for (const d of Object.keys(days).filter(d => d <= D).sort().reverse().slice(0, 60)) for (const e of [...days[d]].reverse()) if (e.x && e.g > 0) list.push({ e, d, meal: mealOf(e) });
  const meal = new RegExp(`\\b(${MEAL})\\b`).exec(what || all) || new RegExp(`\\b(${MEAL})\\b`).exec(all), tag = meal ? meal[1] === "supper" ? "dinner" : meal[1].replace(/s$/, "") : /morning/.test(all) ? "breakfast" : /last night|evening/.test(all) ? "dinner" : null, wd = DAYS.findIndex(x => all.includes(x));
  const day = /yesterday|last night/.test(all) ? shift(D, -1) : wd >= 0 ? [1, 2, 3, 4, 5, 6, 7].map(n => shift(D, -n)).find(d => new Date(`${d}T12:00`).getDay() === wd) : null, on = l => { const a = day ? l.filter(x => x.d === day) : l, b = tag ? a.filter(x => x.meal === tag) : a; return b.length ? b : null; };
  let hits; const plate = !what || ALL.test(what) || new RegExp(`^(?:${MEAL})$`).test(what);
  if (plate) { const l = (day ? on(list) : tag ? on(list) : list) || [], f = l[0]; hits = f ? l.filter(x => x.d === f.d && x.meal === f.meal).map(x => x.e).reverse() : []; if (!hits.length) return { none: what && !ALL.test(what) ? what : tag || "meal" }; }
  else {
    const best = w => { for (const l of [on(list), day && list.filter(x => x.d === day), list]) { let b = null, s = 0; for (const x of l || []) { const k = like(w, x.e); if (k > s) { s = k; b = x.e; } } if (b) return b; } return null; };
    const one = best(what), more = !one || /\band\b/.test(what) ? many(what).map(best) : []; hits = more.length > 1 && more.every(Boolean) ? [...new Set(more)] : one ? [one] : []; if (!hits.length) return from ? null : { text: t.replace(m[0], what), hits };
  }
  let pre = t.slice(0, m.index), post = ` ${t.slice(m.index + m[0].length)} `.replace(/\(([^()]*)\)/g, ", $1, ").replace(/\b(?:but|except that|only that|though)\b(?!\s+for\b)/g, ", ").replace(/\b(?:this time|i think|i guess|i only|i just)\b/g, x => /only|just/.test(x) ? "just" : " ").replace(/\b(just|only) (?:had|ate|did|got) /g, "$1 "), f = 1, guess = false; const r = { hits, note: null }, out = y => { const l = hits.filter(e => like(y, e)); if (l.length && l.length < r.hits.length) { r.hits = r.hits.filter(e => !l.includes(e)); return true; } return false; }, E2 = "(?=\\s*(?:$|[,.;]|(?:but|with|plus)\\b))";
  post = post.replace(new RegExp(`[, ]*(?:\\b(?:and|with|had|just|only)\\s+)*\\b([a-z0-9][a-z0-9' /]*?)\\s+(?:instead of|rather than|in place of)\\s+(?:the |a |an |my )?([a-z0-9][a-z' ]*?)(?=\\s*(?:$|[,.;]|(?:but|with|plus|and)\\b))`, "g"), (a, y, z) => {
    if (/^(?:\d+|one|two|three|four|five|six)$/.test(z)) { if (r.hits.length > 1) out(y); else if (like(y, r.hits[0] || {})) r.hits = [], r.text = y; return `, ${y}, `; }
    if (r.hits.length > 1 && out(z)) return `, ${y}, `; const e = r.hits[0], s = new RegExp(`\\b${z.replace(/^\d+ /, "")}\\b`, "i"); if (r.hits.length === 1 && s.test(e.said)) { if (/^\d+(\.\d+)?$|^(one|two|three|four|five|six)$/.test(y)) return `, ${y}, `; r.said = e.said.toLowerCase().replace(s, y.replace(/^(?:a|an|the) /, "")); return " "; } return /^\d+(\.\d+)?$|^(one|two|three|four|five|six)$/.test(y) ? `, ${y}, ` : `, ${y}, `; });
  post = post.replace(new RegExp(`[, ]*(?:\\band\\s+)?\\b(?:without|w/o|no|minus|not|skip(?:ped|ping)?|hold|except(?: for)?|left out|did ?n'?t (?:have|eat))\\s+(?:the |any |a |my )?([a-z][a-z' ]*?(?:\\s*(?:\\bor\\b|\\band\\b(?= the\\b))\\s*[a-z' ]+?)*)(?=\\s*(?:$|[,.;]|(?:but|with|plus|and)\\b))`, "g"), (a, y) => { for (const x of many(y)) if (!out(x)) { r.note = `${x} not taken off`; guess = true; } return " , "; });
  post = post.replace(new RegExp(`[, ]*\\b(?:just|only)\\s+(?:the |a |an |my |some )?([a-z][a-z' ]*?(?:\\s+and\\s+(?:the )?[a-z' ]+?)*)(?:\\s+(?:of|from|off|part)(?: (?:it|them|that))?)?${E2}`), (a, y) => {
    if (AMOUNT.test(y) || /^(?:small|big|bigger|smaller|large|larger|less|more|double|twice|as|for|at)\b/.test(y)) return a.replace(/\b(just|only)\b/, " "); const l = many(y), k = l.map(x => hits.filter(e => like(x, e))); if (hits.length > 1 && k.every(x => x.length)) { r.hits = [...new Set(k.flat())]; return " , "; } r.only = y; return " , "; });
  if (!r.only) post = post.replace(/[, ]*\b(?:just |only |with )?(?:the )?(\d+|one|two|three|four|five|six|seven|eight|a) (?:pizza )?crusts?\b/, (a, k) => { r.only = "crust"; return ` , ${k} slices `; });
  const N = /(?:^|[, ])\s*(?:about |like |maybe |from )?(\d+(?:\.\d+)?|one|two|three|four|five|six|seven|eight|a|an)\s*(?:slices?|pieces?)\b(?: worth)?(?: of)?\s*(?:it|them)?/;
  if (r.text) r.text = `${pre}${post}`;
  else if (r.only && /^(?:pizza )?crusts?$/.test(r.only)) {         // only the crust: the number of slices comes from what was said now, or from what was logged
    let n = N.exec(post), where = 1; if (!n) { n = N.exec(pre); where = 0; } const was = quantity(hits[0].said || ""); if (n) if (where) post = post.replace(n[0], " "); else pre = pre.replace(n[0], " "); const k = n ? n[1] : was.n && ["slice", "piece"].includes(was.unit) ? String(was.n) : null, pizza = hits.some(e => /pizza|calzone|stromboli/i.test(`${e.said} ${e.food}`));
    r.hits = []; r.text = `${pre}${k ? `${k} ` : ""}${pizza ? "pizza crust" : "bread crust"}${/^(1|a|an|one)$/.test(k) ? "" : "s"}${post}`;
  } else if (r.only) { const b = hits.some(e => /burger/i.test(`${e.said} ${e.food}`)), v = hits.some(e => /veg|garden|black bean|impossible|beyond|meatless/i.test(`${e.said} ${e.food}`)); if (b) r.only = r.only.replace(/^(?:burger |veggie )*patty$/, v ? "veggie burger patty" : "hamburger patty").replace(/^(?:burger )?bun$/, "hamburger bun"); r.hits = []; r.text = `${pre}${r.only}${post}`; } else if (r.said) { r.hits = []; r.text = `${pre}${r.said}${post}`; }
  else {
    post = post.replace(/(^|,)\s*(?:about |like |maybe |with )?(?:the )?(half|twice|double|triple|three times)(?: (?:of it|of that|as much|as many|the (?:amount|size|portion)|portion|size|that))?(?=\s*(?:$|[,.;]|(?:but|with|plus|and)\b))/, (a, b, x) => { f *= { half: .5, twice: 2, double: 2, triple: 3, "three times": 3 }[x]; return " "; })
      .replace(/(^|,)\s*(?:a |an )?(?:(?:little|bit|lot|much|slightly|way) )*(bigger|larger|more|smaller|less)(?: (?:of it|one|portion|amount|piece|slice|serving|size))*(?=\s*(?:$|[,.;]|(?:but|with|plus|and)\b))/, (a, b, x) => { f *= /small|less/.test(x) ? .65 : 1.4; guess = true; r.note = f < 1 ? "a smaller portion" : "a bigger portion"; return " "; });
    r.text = `${pre}${IT}${post}`;
  }
  r.text = r.text.replace(/\s*,(?:\s*,)+/g, ",").replace(/\s+/g, " ").replace(/^[\s,]+|[\s,]+$/g, ""); return { ...r, f, guess };
}
/* the stand-in as a food, so that "2 slices of it" and "half of it" are measured the ordinary way */
const plain = e => ({ ref: e.ref, name: e.food, brand: "", serv: e.serv, unit: e.unit, htext: e.htext || "", x: e.x, src: e.src });
export const learn = { [IT]: IT }, foodFor = (r, foodOf) => ref => ref !== IT ? foodOf(ref) : r.hits.length === 1 && (r.hits[0].src !== "survey" || foodOf(r.hits[0].ref)) ? plain(r.hits[0]) : { ref: "m", name: IT, brand: "", serv: null, unit: "", htext: "", x: r.hits[0].x, src: "own" };
const SCALE = { small: .65, miniature: .45, large: 1.4, "extra large": 1.8 };
export function back(items, r) {
  const hit = i => i.key === IT || (i.said || "").includes(IT); return items.flatMap(i => {
    if (!hit(i)) return [i]; const p = part(i.said || IT), q = quantity(p.text), f = (i.f ?? 1) * r.f * (SCALE[q.size] || 1), same = f === 1 && q.n === null && !q.unit, name = e => quantity(e.said || "").name || e.food;
    if (r.hits.length !== 1) { const k = f * (q.n ?? 1); return r.hits.map(e => ({ meal: i.meal, said: k === 1 ? e.said : name(e).toLowerCase(), key: e.key ?? null, name: name(e), food: plain(e), g: e.g * k, note: k === 1 ? e.note : `${+k.toFixed(2)} × last time`, ...(r.guess ? { guess: true } : {}) })); }
    const e = r.hits[0], w = quantity((e.said || "").toLowerCase()), weight = ["g", "kg", "oz", "lb", "ml", "l"], each = w.n && !weight.includes(w.unit) ? e.g / w.n : w.n === null && !w.unit && /s$/.test(w.name) ? null : e.g; let g;
    if (q.n === null && !q.unit) g = e.g * f; else if (q.n !== null && q.n < 1 && !q.unit) g = e.g * q.n * f; else if (q.unit === "serving" && w.unit !== "serving") g = e.g * (q.n ?? 1) * f; else if (each && (!q.unit || q.unit === w.unit)) g = each * (q.n ?? 1) * f; else g = i.g * r.f;
    return [{ meal: i.meal, said: same ? e.said : f !== 1 && q.n === null && !q.unit || q.n < 1 && !q.unit ? name(e).toLowerCase() : q.n !== null && !q.unit && w.unit && !weight.includes(w.unit) && w.n ? `${+q.n.toFixed(2)} ${w.unit}${q.n > 1 && !["tbsp", "tsp"].includes(w.unit) ? /s$/.test(w.unit) ? "es" : "s" : ""} of ${name(e).toLowerCase()}` : p.text.replace(IT, name(e).toLowerCase()).replace(/\b(the|of) (?:the )?(?=\1\b)/g, ""), key: e.key ?? null, name: name(e), food: plain(e), g, note: r.note || (same ? e.note : q.n !== null && q.n < 1 && !q.unit ? `${+(f * q.n).toFixed(2)} × last time` : f !== 1 && q.n === null ? `${+f.toFixed(2)} × last time` : null), ...(r.guess ? { guess: true } : {}) }]; });
}
