/* The log without the screen: targets, totals, reports, sharing, backups. Sources are in food/foodlog.py and on the You screen. */
import { quantity, stem, tokens, norm, WEIGHT, VOLUME } from "./words.js";
import * as V from "./vague.js";
import { Menus, NODATA, chain, favorite, asFood as dish } from "./menus.js";
export const COLS = ["kcal", "protein", "carbs", "fat", "fiber", "sugar", "added_sugar", "satfat", "transfat", "chol", "sodium", "potassium", "calcium", "iron", "magnesium", "zinc", "phosphorus", "copper", "selenium", "vit_a", "vit_c", "vit_d", "vit_e", "vit_k", "b1", "b2", "b3", "b6", "folate", "b12", "choline", "caffeine", "alcohol"];
const at = Object.fromEntries(COLS.map((c, i) => [c, i]));
export const REACH = { fiber: ["Fiber", "g", 28], potassium: ["Potassium", "mg", 4700], calcium: ["Calcium", "mg", 1300], iron: ["Iron", "mg", 18], magnesium: ["Magnesium", "mg", 420], zinc: ["Zinc", "mg", 11], phosphorus: ["Phosphorus", "mg", 1250], copper: ["Copper", "mg", .9], selenium: ["Selenium", "mcg", 55],
  vit_a: ["Vitamin A", "mcg", 900], vit_c: ["Vitamin C", "mg", 90], vit_d: ["Vitamin D", "mcg", 20], vit_e: ["Vitamin E", "mg", 15], vit_k: ["Vitamin K", "mcg", 120], b1: ["Thiamin (B1)", "mg", 1.2], b2: ["Riboflavin (B2)", "mg", 1.3], b3: ["Niacin (B3)", "mg", 16], b6: ["Vitamin B6", "mg", 1.7], folate: ["Folate", "mcg", 400], b12: ["Vitamin B12", "mcg", 2.4], choline: ["Choline", "mg", 550] };
export const LIMIT = { satfat: ["Saturated fat", "g", 20], added_sugar: ["Added sugar", "g", 50], sodium: ["Sodium", "mg", 2300], chol: ["Cholesterol", "mg", 300] };
const EER = { m: { inactive: [753.07, 10.83, 6.50, 14.10], low: [581.47, 10.83, 8.30, 14.94], active: [1004.82, 10.83, 6.52, 15.91], very: [-517.88, 10.83, 15.61, 19.11] },
  f: { inactive: [584.90, 7.01, 5.72, 11.71], low: [575.77, 7.01, 6.60, 12.14], active: [710.25, 7.01, 6.54, 12.34], very: [511.83, 7.01, 9.07, 12.56] } };
export const FLOOR = { m: 1600, f: 1200 }, LB = .45359237;

/* The log's own version. A new feature adds fields here and never renames or deletes old ones, so every older log keeps opening (tests/test_plan.mjs). */
export const DATA = 8;
export const fresh = () => ({ v: DATA, me: {}, days: {}, weight: {}, learned: {}, foods: {}, share: { every: "off", what: { logged: true }, last: "" }, link: null, changed: 0, goal: {}, plan: null, show: {}, waist: {}, news: 0, meals: {}, team: null, look: "", recipes: {}, mood: {}, hide: {}, ahead: {}, notes: {}, moves: {}, moving: null });
export const tally = s => { const l = Object.values(s.days || {}).flat(); return [Object.keys(s.days || {}).length, l.length, Object.keys(s.weight || {}).length, Math.round(l.reduce((a, e) => a + (e.x[0] || 0) * e.g / 100, 0)), s.me?.target ?? null].join(" "); };
export function migrate(old) {                               // an older log -> today's shape. Throws instead of losing anything
  const s = { ...fresh(), ...structuredClone(old) }; if (!(s.v >= DATA)) s.v = DATA;
  if (tally(s) !== tally(old)) throw new Error("The update would have changed your log, so it stopped."); return s;
}
export const c0 = v => Math.round(v || 0).toLocaleString("en-US");

export const need = (sex, age, cm, kg, act) => { const [a, b, c, d] = EER[sex][act]; return a - b * age + c * cm + d * kg; };
export function target(sex, age, cm, kg, act, pace) {        // pace = lb a week to lose
  if (age < 19) return { t: null, notes: ["These equations are for adults of 19 and older. A doctor can set a target for someone younger."] };
  const n = need(sex, age, cm, kg, act), notes = [], bmi = kg / (cm / 100) ** 2;
  let cut = Math.min(Math.max(pace, 0), 2) * 500;
  if (cut && bmi < 18.5) { cut = 0; notes.push("Your weight is below the healthy range (BMI under 18.5), so this target keeps your weight where it is."); }
  else if (cut > 250 && bmi < 25) { cut = 250; notes.push("Your weight is already in the healthy range (BMI under 25), so the pace is held to half a pound a week."); }
  let t = n - cut;
  if (cut && t < FLOOR[sex]) { t = Math.min(FLOOR[sex], n); notes.push(`Raised to ${c0(FLOOR[sex])}, the lowest target this app gives. Expect about ${Math.max(0, (n - t) / 500).toFixed(1)} lb a week. More walking speeds it up safely.`); }
  return { t: Math.round(t / 10) * 10, need: Math.round(n / 10) * 10, notes };
}

/* days run 4 AM to 4 AM, as YYYY-MM-DD in the phone's own time */
const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export const day = (ts = Date.now()) => iso(new Date(ts - 4 * 3600e3));
export const date = d => { const [y, m, x] = d.split("-").map(Number); return new Date(y, m - 1, x, 12); };
export const shift = (d, n) => { const x = date(d); x.setDate(x.getDate() + n); return iso(x); };
export const between = (a, b) => Math.round((date(b) - date(a)) / 864e5);
export const range = (a, b) => Array.from({ length: between(a, b) + 1 }, (_, i) => shift(a, i));
export const words = (d, o = { month: "long", day: "numeric" }) => date(d).toLocaleDateString("en-US", o);
export const monday = d => shift(d, -((date(d).getDay() + 6) % 7));

const check = c => { const s = [...c.padStart(14, "0")].map(Number), n = s.pop(); return (10 - s.reduce((a, x, i) => a + x * (i % 2 ? 1 : 3), 0) % 10) % 10 === n; };
export function gtin(code) {                                 // any way a barcode is written -> no zeros in front; short UPC-E written out; null = misread
  let c = String(code).replace(/\D/g, "");
  if (c.length === 8 && "01".includes(c[0]) && !check(c)) { const d = c.slice(1, 7), e = c[6]; c = c[0] + ("012".includes(e) ? d.slice(0, 2) + e + "0000" + d.slice(2, 5) : e === "3" ? d.slice(0, 3) + "00000" + d.slice(3, 5) : e === "4" ? d.slice(0, 4) + "00000" + d[4] : d.slice(0, 5) + "0000" + e) + c[7]; }
  return c.length >= 8 && c.length <= 14 && check(c) ? c.replace(/^0+/, "") : null;
}
export function odd(x) {                                     // do a label's numbers fit together? x = values per 100 g
  const [k, p, c, f] = x, sure = 4 * p + 4 * c + 9 * f + 7 * (x[at.alcohol] || 0);
  if (k == null) return "no calories listed";
  if (k > 905) return "more calories than pure fat has";
  if (p == null || c == null || f == null) return null;
  return Math.abs(sure - k) > Math.max(40, .3 * Math.max(sure, k)) && !(k < sure && (x[at.fiber] || 0) * 4 + 30 > sure - k) ? "calories and macros don't match" : null;
}
export const facts = s => { const a = s ? s.split(",") : []; return COLS.map((_, i) => a[i] === undefined || a[i] === "" ? null : +a[i]); };

/* one shape for every food: {ref, name, brand, serv, unit, htext, x (per 100 g), src} */
export const fromSurvey = f => ({ ref: "s" + f.id, name: f.name, brand: "", serv: null, unit: "g", htext: "", x: facts(f.facts), src: "survey" });
export function fromCodes(text, code) {
  const i = ("\n" + text).indexOf("\n" + code + "\t");
  if (i < 0) return null;
  const [c, name, brand, serv, unit, htext, x] = text.slice(i, (text + "\n").indexOf("\n", i)).split("\t");
  return { ref: "c" + c, name, brand, serv: +serv || null, unit, htext, x: facts(x), src: "usda" };
}
export function fromOff(p, code) {
  const n = p?.nutriments || {}, v = k => typeof n[k + "_100g"] === "number" ? n[k + "_100g"] : null, mg = k => v(k) === null ? null : v(k) * 1000;
  if (!p?.product_name || v("energy-kcal") === null) return null;
  const o = { kcal: v("energy-kcal"), protein: v("proteins"), carbs: v("carbohydrates"), fat: v("fat"), fiber: v("fiber"), sugar: v("sugars"), added_sugar: v("added-sugars"), satfat: v("saturated-fat"), transfat: v("trans-fat"), chol: mg("cholesterol"), sodium: mg("sodium"), potassium: mg("potassium"), calcium: mg("calcium"), iron: mg("iron"), magnesium: mg("magnesium"), zinc: mg("zinc"), vit_c: mg("vitamin-c") };
  return { ref: "c" + (gtin(code) || String(code)), name: String(p.product_name).slice(0, 90), brand: String(Array.isArray(p.brands) ? p.brands[0] || "" : p.brands || "").split(",")[0].slice(0, 40), serv: +p.serving_quantity || null, unit: "g", htext: String(p.serving_size || "").slice(0, 50), x: COLS.map(c => o[c] ?? null), src: "off" };
}
export function nice(f) {
  let n = f.name.replace(/,? \(?(NFS|NS as to [^,()]*)\)?/g, "").replace(/^[ ,]+|[ ,]+$/g, "");
  if (n === n.toUpperCase()) n = n[0] + n.slice(1).toLowerCase();
  if (n.length > 70) n = n.slice(0, 68).replace(/\s+\S*$/, "").replace(/[,;]+$/, "") + "…";
  const b = f.brand === f.brand.toUpperCase() ? f.brand.toLowerCase().replace(/(^|\s)\S/g, x => x.toUpperCase()) : f.brand;
  return b && !n.toLowerCase().includes(b.toLowerCase()) ? `${b}: ${n}` : n;
}
export function amount(W, f, text) {                         // "2 cups", "150 g", "3" -> {g, note} or null
  const q = quantity(text.trim().toLowerCase());
  if (q.n === null && !q.unit && !q.size || q.n !== null && !(q.n > 0 && q.n <= 5000)) return null;
  if (f.src === "survey") return W.grams(+f.ref.slice(1), q);
  if (f.src === "menu") return { g: 100 * (q.n ?? 1), note: null };
  const c = q.n ?? 1, m = /^\s*(\d+(?:\.\d+)?)\s+([a-z]+)/.exec((f.htext || "").toLowerCase());
  if (WEIGHT[q.unit] && !(q.unit === "oz" && f.unit === "ml")) return { g: c * WEIGHT[q.unit], note: null };
  if (VOLUME[q.unit] || q.unit === "oz") return { g: c * (VOLUME[q.unit] || 1) * 29.57, note: f.unit === "ml" ? null : "weight per cup is a guess" };
  if (!q.unit && q.name && m && f.serv && tokens(q.name).includes(stem(m[2]))) return { g: c * f.serv / m[1], note: null };
  return { g: c * (f.serv || 100), note: null };
}

const COMBO = [[/\bfish (and|&|n) chips\b/gi, "fried fish and french fries"], [/\b(an? )?avocado toast\b/gi, "toast and half an avocado"]], LAST = new Set(["light", "mix", "meal", "combo", "special", "kid", "hole", "kit", "side", "sauce"]);      // LAST: words that say too little on their own

/* What a typed line means -> {weight} | {code} | {items: [{said, food, g, note} | {said, ask: [ids]} | {said, none}], back: 0 or 1 day} */
const own = (name, k, note, rest = {}) => ({ said: name, food: { ref: "m", name, brand: "", serv: null, unit: "", htext: "", x: COLS.map(c => c === "kcal" ? k : rest[c] ?? null), src: "own" }, g: 100, note });
export function parseMore(text) { const m = new Map(); for (const l of text.split("\n")) { const [k, serv, unit, cat, x] = l.split("\t"); m.set(k, { serv: +serv, unit, cat, x }); } return m; }
const typical = (k, m) => ({ ref: "w" + k, name: k, brand: "", serv: m.serv, unit: m.unit, htext: "", x: facts(m.x), src: "typical" });
const OUTSIDE = 1.5, SCALE = { small: .65, miniature: .45, large: 1.4, "extra large": 1.8 };
/* grams of a food for what was said. Sizes that the list doesn't have ("a small casserole") become a part of the usual portion */
function portion(W, f, q, plural, said) {
  let r; if (f.src === "survey") {
    const id = +f.ref.slice(1), own = W.foods.get(id).portions, head = stem(q.name.split(" ").pop()), fit = p => p.replace(/^1 /, "").toLowerCase();
    const fun = /\bfun\b/.test(q.as || "") && own.find(p => /fun/.test(p[0])), king = /\bking\b/.test(q.as || "") && own.find(p => /king/.test(p[0])); if (fun || king) return { g: (q.n ?? 1) * (fun || king)[1], note: fun ? "fun size" : "king size" };
    if (!q.unit && (q.n !== null || !plural) && !W.each.has(f.name.toLowerCase())) { const one = own.find(p => { const x = fit(p[0]); return x === q.name.replace(/s$/, "") || x === head + ", any size" && head !== "wing"; }); if (one && one[1] <= 300) return { g: (q.n ?? 1) * one[1] * (SCALE[q.size] || 1), note: q.size && q.size !== "medium" ? "by size" : null }; }
    const bit = q.n >= 2 && !q.unit && !q.size && own.find(p => p[1] <= 12 && /^1 (nut|kernel|chip|berry|kiss|cracker|pretzel|bean|seed|almond|cashew|peanut|pecan|walnut|pistachio|raisin|grape|piece)s?\b/.test(p[0])); if (bit) return { g: q.n * bit[1], note: "pieces" };
    r = W.grams(id, q, plural);
    const usual = (own.find(p => p[0].startsWith("Quantity not")) || [])[1]; if (usual && !q.unit && !q.whole && !/whole/.test(r.note || "") && !W.each.has(f.name.toLowerCase())) {      // no amount given: stay near the USDA's own portion for that
      const k = (SCALE[q.size] || 1) * (q.n ?? 1), low = q.n === null && !plural ? .6 : 0; if ((q.n === null || q.n === 1) && (r.g > 2.5 * usual * k || r.g < low * usual * k)) r = { g: usual * k, note: "usual portion" }; }
    if ((q.n === null && plural && !q.unit || q.unit === "bowl") && !q.size && r.g < 120) { const cup = own.find(p => p[0] === "1 cup"), k = cup && cup[1] * f.x[0] / 100; if (cup && cup[1] > r.g && k <= 130 && f.x[0] < 100) r = { g: cup[1] * (q.n ?? 1), note: "1 cup" }; }
     if (q.size && SCALE[q.size] && Math.abs(r.g - W.grams(id, { ...q, size: null }, plural).g) < .01) r = { g: r.g * SCALE[q.size], note: q.size === "small" || q.size === "miniature" ? "a small portion" : "a big portion" }; }
  else if (f.src === "menu") r = { g: 100 * (q.n ?? 1), note: null };
  else r = (q.n !== null || q.unit) && amount(W, f, said) || { g: (f.serv || 100) * (q.size && f.src !== "menu" ? SCALE[q.size] || 1 : 1), note: null };
  return r;
}
/* more = data/more.bin, menus = data/menus.bin (loaded when a restaurant is named), target = the day's calories, saved = saved meals */
export function read(W, text, learned = {}, foodOf = () => null, { more = null, menus = null, target = null, saved = {} } = {}) {
  const low = text.trim().toLowerCase().replace(/[ .!?]+$/, ""); let m;
  if (m = /^(?:(?:my )?weight|weigh(?:ed|ing)?(?: in)?|i weigh(?:ed)?|scale)\D{0,14}(\d{2,3}(?:\.\d+)?)\s*(kgs?|lbs?|pounds?)?$|^(\d{2,3}(?:\.\d+)?)\s*(kgs?|lbs?|pounds?)$/.exec(low)) return { weight: +(m[1] || m[3]) * ((m[2] || m[4] || "lb")[0] === "k" ? 1 : LB) };
  if (/^[\d\s-]{8,18}$/.test(low)) return { code: low.replace(/\D/g, "") };
  const back = /\b(yesterday|last night)\b/.test(low) ? 1 : 0, whole = Object.hasOwn(saved, low) && saved[low]; if (whole) return { items: [], meal: whole, back };
  const place = menus && chain(text), other = !place && NODATA.exec(low.replace(/’/g, "'")), eat = V.clean(place?.rest ?? (other ? low.replace(/’/g, "'").replace(NODATA, " ") : text), W, more); let use = eat; for (const [a, b] of COMBO) use = use.replace(a, b);
  const items = [];
  const parts = W.split(use).slice(0, 15);
  if (place) for (let i = 0; i + 1 < parts.length; i++) { const both = `${parts[i]} ${parts[i + 1]}`, l = !/\d/.test(parts[i + 1]) && menus.find(place.chain, quantity(both).name); if (l && l[0]?.score > .88 && !/\b(meal|combo|kids|w\/.*w\/)/i.test(l[0].item.name)) parts.splice(i, 2, both); }      // "sausage and egg mcmuffin"
  for (let said of parts) {
    if (m = /(\d+)\s*(?:k?cals?|calories|kcal)\b/.exec(said)) {
      let rest = (said.slice(0, m.index) + said.slice(m.index + m[0].length)).replace(/^[ ,\-:()]+|[ ,\-:()]+$/g, "").replace(/^of\b|\b(of|for)$/, ""); const x = {};
      for (const [k, w] of [["protein", "protein"], ["carbs", "carbs?"], ["fat", "fat"]]) { const g = new RegExp(`(\\d+)\\s*g?\\s*(?:of )?${w}\\b`).exec(rest); if (g) { x[k] = +g[1]; rest = rest.replace(g[0], ""); } }
      items.push(own(rest.replace(/^[ ,]+|[ ,]+$/g, "") || "Food", +m[1], "your own number", x)); continue;
    }
    if (place && V.junk(said)) continue; const prev = items[items.length - 1], count = V.again(said);
    if (count !== null && prev?.food) { const q = quantity(`${/slice|piece|bowl|plate|cup|serving|helping|tbsp|tsp|handful|glass|can|bottle/.test(said) ? said.replace(/\b(of|them|those|these|it|that|em|or so|total)\b/g, " ").trim() : count} ${prev.name}`), half = quantity(`${count} x`).n; if (half < 1 && prev.f !== undefined) prev.g *= half; else if (prev.food.src !== "own") if (prev.each && !q.unit) prev.g = prev.each * q.n; else { q.size = prev.size; Object.assign(prev, portion(W, prev.food, q, true, `${count} ${prev.name}`)); } prev.said = `${count} ${prev.name}`; continue; }
    if (V.junk(said) && !(learned[norm(said)])) continue;
    const as = prev?.food && prev.food.src === "survey" && V.sized(said); if (as) { const q = quantity(`${as} ${prev.name}`); Object.assign(prev, portion(W, prev.food, q, false, said)); prev.said = `${prev.said}, ${as}`; continue; }
    const A = V.part(said), q = quantity(A.text); q.as = A.text; q.name = q.name.replace(/\b(fun|king) ?-?sized? ?/, ""); if (q.n === 0) continue;                       // "0 oreos"
    if (!q.name || V.junk(q.name) && !learned[norm(q.name)]) { if (q.name || !q.unit) continue; }
    const key = norm(q.name) || q.name, plural = q.name.endsWith("s"), usual = Object.hasOwn(learned, key) && foodOf(learned[key]);
    if (q.n !== null && !(q.n > 0 && q.n <= 5000)) q.n = null;
    const put = (food, extra = {}) => {
      const a = portion(W, food, q, plural, A.text); let { g, note } = a;
      if (A.bites) { g = Math.min(g, 20 * A.bites); note = plur(A.bites, "bite") + " as 20 g each"; } else if (A.f !== 1) { g *= A.f; note = A.f > 1 ? "a big portion" : "part of a portion"; }
      items.push({ said: said.replace(/\bricebowl\b/, "rice bowl"), key, name: q.name, food, g, note: extra.guess ? "closest match" : note, f: A.f, size: q.size, ...extra });
    };
    if (usual) { put(usual); continue; }
    if (V.isMeal(A.text) || (place?.named || other) && /^(?:(?:\d+|a|the|one|two|three) )*(?:piece|box|tray|combo|basket|plate|bowl)?(?: (?:combo|meal|box|dinner|special|basket))*$/.test(A.text.trim())) { const big = V.meal(said, target) || V.meal("meal", target); items.push({ ...own(place?.named || other ? `${big.name} from ${place?.chain || other[1]}` : big.name, big.kcal, "a rough guess"), guess: true, rough: true }); continue; }
    if (place && !/pizza|^(black |hot )?coffee$/.test(q.name) && !W.alias.has(norm(place.chain.split(" ")[0] + " " + q.name)) && !W.alias.has(norm(place.chain.replace(/-/g, " ") + " " + q.name))) {
      const foot = /\bfootlong\b/.test(q.name), nm = q.name.replace(/\bfootlong\b/, "").trim(), best = favorite(menus, place.chain, key), l = best ? [{ item: best, score: 1 }] : menus.find(place.chain, nm, q.size, q.n);
      if (l[0]?.score >= (place.named ? .62 : .75)) { const one = Menus.count(l[0].item); if (q.unit && !/serving/.test(q.unit) && !(one > 1)) q.unit = null; q.unit = null; if (one > 1 && q.n > 1) q.n = q.n / one; else if (one > 1) q.n = null; A.f = foot && /\b6 in/.test(l[0].item.name) ? 2 : 1; put(dish(l[0].item, COLS), A.f > 1 ? { footlong: true } : {}); continue; }
    }
    if (!q.unit && /\b(half|whole|entire)\b[^,]*\bpizzas?$/.test(said) && !/slice/.test(said)) { q.size ||= "medium"; q.whole = true; }
    if (q.n === null && ["slice", "piece", "strip"].includes(q.unit) && /\b(slices|pieces|strips)$/.test(A.text)) q.unit = null;
    if (V.WINGS.test(q.name) && q.n === null && !q.unit) q.n = 6;
    const ph = !W.alias.has(norm(q.name)) && V.phrase(W, q.name); if (ph) { put(fromSurvey(W.foods.get(ph.id)), ph.sure ? {} : { guess: true }); if (ph.g && !q.unit && q.n === null) items[items.length - 1].g = ph.g * A.f; continue; }
    const alt = V.better(q.name); if (alt?.name) { put(fromSurvey(W.foods.get(W.names.get(alt.name.toLowerCase()))), { guess: true }); continue; }
    const D = V.DISH[norm(q.name)] || V.DISH["~" + norm(q.name)] || alt && V.DISH[alt.dish], near0 = !V.DISH[norm(q.name)]; if (D) {
      const at = items.length, c = q.n ?? (plural && D[1] && D[1] <= 30 ? 3 : 1), one = q.n !== null && D[4] || D[1]; put(fromSurvey(W.foods.get(W.names.get(D[0].toLowerCase()))), near0 ? { guess: true } : {});
      if (one && !q.unit) { items[at].each = one; items[at].g = one * c * (SCALE[q.size] || 1) * A.f; if (A.bites) items[at].g = Math.min(items[at].g, 20 * A.bites); }
      if (D[2] && !/dressing|dry|undressed|ranch|vinaigrette|vinegar|\boil\b/i.test(text)) { const s = fromSurvey(W.foods.get(W.names.get(D[2].toLowerCase()))); items.push({ said: s.name.toLowerCase(), key: norm(s.name), name: s.name.toLowerCase(), food: s, g: D[3] * c * A.f, note: "usual amount", f: 1 }); }
      continue;
    }
    if (/\bfootlong\b/.test(q.name)) { q.name = q.name.replace(/\s*\bfootlong\b\s*/, " ").trim(); if (!/sandwich|sub/.test(q.name)) q.name += " sandwich"; A.f = 1.9; }
    const known = W.knows(q.name), found = W.find(q.name, 14).filter(m => !/^Topping from|, for use (on|with)|as ingredient in/.test(W.foods.get(m.id).name)), head = stem(q.name.split(" ").pop()), top = found.length && W.docs.get(found[0].id), sure = found.length && found[0].score >= .7 && (W.alias.has(norm(q.name)) || !(head in V.KIND) || top.body.has(head) || top.alt.has(head)) ? fromSurvey(W.foods.get(found[0].id)) : null;
    if (sure && (known || found[0].score >= 1.1)) { put(sure); continue; }
    const near = V.rough(W, q.name, more);
    if (near?.more && !known) { put(typical(near.more, more.get(near.more)), { guess: true }); continue; }
    if (sure) { put(sure); continue; }
    if (near) { put(near.more ? typical(near.more, more.get(near.more)) : fromSurvey(W.foods.get(near.id)), { guess: true }); continue; }
    const big = V.meal(said, target); if (big) { items.push({ ...own(big.name, big.kcal, "a rough guess"), guess: true, rough: true }); continue; }
    if (found[0]?.score > .55) { put(fromSurvey(W.foods.get(found[0].id)), { guess: true }); continue; }
    const ask = found.filter(f => f.score > .45).slice(0, 5).map(f => f.id);
    items.push(ask.length ? { said, key, name: q.name, ask } : { said, key, name: q.name, ask: W.closest(q.name), far: true });
  }
  if (other || place?.named || V.OUT.test(low)) for (const i of items) {             // eating out: bigger than the USDA's home portions
    if (i.food?.src !== "survey" || i.note === "your own number" || i.food.x[0] * i.g / 100 < 90) continue; const q = quantity(i.said), f = W.foods.get(+i.food.ref.slice(1)), n = f.name.toLowerCase();
    if (q.unit && !["plate", "bowl", "serving"].includes(q.unit) || /pizza|soft drink|juice|beer|wine|vodka|whiskey|cocktail|coffee|tea,|milk|cake|cookie|pie,|ice cream|doughnut|candy|chocolate|egg roll|sushi roll|hard seltzer|cola|wing/.test(n)) continue;
    i.g *= OUTSIDE; if (!i.guess) i.note = "a restaurant portion"; i.out = true;
  }
  if (!items.length) { const big = V.meal(low, target) || (place?.named || other || /something|whatever|stuff/.test(low) ? V.meal("meal", target) : null); if (big) items.push({ ...own(place?.named || other ? `${big.name} from ${place?.chain || other[1]}` : big.name, big.kcal, "a rough guess"), guess: true, rough: true }); }
  return { items, back };
}
const plur = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;

/* the log: S.days = {day: [entry]}; an entry keeps its food's values per 100 g (x) and its grams (g) */
export const kcal = e => (e.x[0] || 0) * e.g / 100;
export function total(list = []) {                           // -> {sum: {nutrient}, seen: {nutrient: calories from foods that list it}}
  const sum = {}, seen = {};
  for (const e of list) COLS.forEach((c, i) => { if (e.x[i] != null) { sum[c] = (sum[c] || 0) + e.x[i] * e.g / 100; seen[c] = (seen[c] || 0) + kcal(e); } });
  return { sum, seen };
}
export const logged = (S, a, b) => Object.keys(S.days).filter(d => d >= a && d <= b && S.days[d].length).sort();
export function average(S, a, b) {
  const ds = logged(S, a, b), sum = {}, seen = {};
  for (const d of ds) { const t = total(S.days[d]); for (const c of COLS) { sum[c] = (sum[c] || 0) + (t.sum[c] || 0) / ds.length; seen[c] = (seen[c] || 0) + (t.seen[c] || 0) / ds.length; } }
  return { days: ds.length, sum, part: c => (seen[c] || 0) / (sum.kcal || 1) };
}
export const onTarget = (S, d) => { const k = total(S.days[d]).sum.kcal || 0; const g = (S.plan?.breaks || []).some(b => d >= b.from && d <= b.to) && S.me.need || (S.goal?.[d] ?? S.me.target); return !!g && k >= .75 * g && k <= 1.05 * g; };
export function nutrients(S, a, b) {
  const v = average(S, a, b), row = ([k, [name, unit, dv]], limit) => ({ key: k, name, unit, dv, limit, part: v.part(k), value: v.sum[k] || 0, share: (v.sum[k] || 0) / dv, known: v.part(k) >= .05 });
  return { days: v.days, sum: v.sum, reach: Object.entries(REACH).map(e => row(e, false)), limit: Object.entries(LIMIT).map(e => row(e, true)) };
}
export function tips(S, a, b) {
  const n = nutrients(S, a, b); if (n.days < 3) return [];
  return [...n.limit.filter(r => r.part >= .5 && r.share > 1.1).map(r => `${r.name} is high: ${Math.round(r.share * 100)}% of the Daily Value`), ...n.reach.filter(r => r.part >= .85 && r.share < .6).map(r => `${r.name} is low: ${Math.round(r.share * 100)}% of the Daily Value`)].slice(0, 5);
}
export function topFoods(S, a, b) {
  const t = new Map();
  for (const d of logged(S, a, b)) for (const e of S.days[d]) { const k = e.food || e.said, r = t.get(k) || [0, 0]; t.set(k, [r[0] + kcal(e), r[1] + 1]); }
  return [...t].sort((x, y) => y[1][0] - x[1][0]).slice(0, 5).map(([name, [k, n]]) => ({ name, kcal: k, n }));
}
export const weights = (S, a = "0", b = "9") => Object.keys(S.weight).filter(d => d >= a && d <= b).sort().map(d => ({ d, kg: S.weight[d] }));
export const age = (S, today) => S.me.age + Math.floor(between(S.me.ageSet, today) / 365.25);
export function retarget(S, today) {                         // after a new weight or new answers
  const w = weights(S).pop(); if (!S.me.sex || !w || S.me.own) return null;
  const r = target(S.me.sex, age(S, today), S.me.cm, w.kg, S.me.act, S.me.pace);
  if (r.t && S.me.adj) r.t = Math.round(Math.min(r.need + 300, Math.max(Math.min(FLOOR[S.me.sex], r.need), r.t + S.me.adj)) / 10) * 10;      // the plan's own steps
  S.me.target = r.t; S.me.need = r.need ?? null; return r;
}
export function realNeed(S, last) {                          // what the body really uses, from food and weight. Needs 3 weeks: 80% of days logged, 5 weigh-ins (8 weeks back, for weekly weigh-ins)
  const w = weights(S, shift(last, -55), last); if (w.length < 5) return null;
  const x = w.map(r => between(w[0].d, r.d)), span = x[x.length - 1]; if (span < 20) return null;
  const food = logged(S, w[0].d, w[w.length - 1].d).map(d => total(S.days[d]).sum.kcal || 0).filter(k => k > 500); if (food.length < .8 * span) return null;
  const avg = l => l.reduce((a, b) => a + b, 0) / l.length, mx = avg(x), my = avg(w.map(r => r.kg));
  const slope = x.reduce((s, v, i) => s + (v - mx) * (w[i].kg - my), 0) / x.reduce((s, v) => s + (v - mx) ** 2, 0);
  return Math.round((avg(food) - slope / LB * 3500) / 10) * 10;
}
export function streak(S, today) { let n = 0, d = S.days[today]?.length ? today : shift(today, -1); while (S.days[d]?.length) { n++; d = shift(d, -1); } return n; }

/* sharing: only what is switched on, never the weight itself */
export const SHARE = { logged: "Days logged", target: "Whether you were on target", calories: "Calories", macros: "Protein, carbs and fat", foods: "What you ate", weight: "Weight change, not your weight" };
export function shareText(S, what, a, b) {
  const v = average(S, a, b), one = a === b, out = [], n = between(a, b) + 1, esc = t => t.replace(/([*_~`|>#\[\]@<\\])/g, "\\$1");
  if (what.logged) out.push(one ? (v.days ? "Logged" : "Nothing logged") : `Logged ${v.days} of ${n} days`);
  if (what.target && S.me.target && v.days) out.push(one ? (onTarget(S, a) ? "On target" : "Not on target") : `On target ${logged(S, a, b).filter(d => onTarget(S, d)).length} days`);
  if (what.calories && v.days) out.push(`${c0(v.sum.kcal)} calories${one ? "" : " a day"}`);
  if (what.macros && v.days) out.push(`Protein ${c0(v.sum.protein)} g, carbs ${c0(v.sum.carbs)} g, fat ${c0(v.sum.fat)} g`);
  if (what.foods && v.days) out.push(one ? S.days[a].map(e => esc(e.said)).join(", ") : "Most calories from: " + topFoods(S, a, b).slice(0, 3).map(t => esc(t.name)).join("; "));
  if (what.weight) { const w = weights(S); if (w.length > 1) { const c = (w[w.length - 1].kg - w[0].kg) / LB; out.push(`${Math.abs(c).toFixed(1)} lb ${c <= 0 ? "down" : "up"} since ${words(w[0].d)}`); } }
  return out.length ? `**${esc(S.me.name || "Someone")}**, ${one ? words(a, { weekday: "long", month: "long", day: "numeric" }) : `${words(a)} to ${words(b)}`}\n${out.join("\n")}`.slice(0, 1900) : "";
}

/* backups: gzip, then AES-256 with a key made from the person's password. Without the password nobody can open one */
const enc = new TextEncoder(), pipe = async (bytes, s) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(s)).arrayBuffer());
export const gunzip = b => pipe(b, new DecompressionStream("gzip"));
export async function makeKey(password, salt) {
  const k = await crypto.subtle.importKey("raw", enc.encode(password.normalize("NFKC")), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({ name: "PBKDF2", hash: "SHA-256", salt, iterations: 600000 }, k, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}
export async function lock(S, key, salt) {                   // "WL1" + salt 16 + iv 12 + locked data, as base64 text: Discord lets a web page read back only text files
  const iv = crypto.getRandomValues(new Uint8Array(12)), body = await pipe(enc.encode(JSON.stringify(S)), new CompressionStream("gzip"));
  const all = new Uint8Array(await new Blob(["WL1", salt, iv, await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, body)]).arrayBuffer()); let t = "";
  for (let i = 0; i < all.length; i += 8192) t += String.fromCharCode(...all.subarray(i, i + 8192));
  return btoa(t);
}
export async function unlock(bytes, password) {              // -> {S, key, salt}; throws "file" or "password"
  if (bytes[0] === 123) { const S = JSON.parse(new TextDecoder().decode(bytes)); if (typeof S.days !== "object" || typeof S.me !== "object") throw new Error("file"); return { S }; }      // the rescue file, not locked
  if (new TextDecoder().decode(bytes.slice(0, 4)) === "V0wx") try { bytes = Uint8Array.from(atob(new TextDecoder().decode(bytes).trim()), c => c.charCodeAt(0)); } catch { throw new Error("file"); }
  if (new TextDecoder().decode(bytes.slice(0, 3)) !== "WL1" || bytes.length < 40) throw new Error("file");
  const salt = bytes.slice(3, 19), key = await makeKey(password, salt); let body;
  try { body = await crypto.subtle.decrypt({ name: "AES-GCM", iv: bytes.slice(19, 31) }, key, bytes.slice(31)); } catch { throw new Error("password"); }
  const S = JSON.parse(new TextDecoder().decode(await gunzip(new Uint8Array(body))));
  if (!S || typeof S.days !== "object" || typeof S.me !== "object") throw new Error("file");
  return { S, key, salt };
}
