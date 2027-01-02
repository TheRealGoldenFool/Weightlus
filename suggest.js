/* What you usually eat around this time, what still fits today, and the one-page summary: the rules, without the screen */
import { COLS, FLOOR, LB, LIMIT, REACH, age, average, between, c0, kcal, logged, nutrients, shift, total, weights, words } from "./core.js";
import { mealKcal, mealOf, part } from "./extra.js";
import { recipeFood } from "./recipe.js";
const name = e => e.said.toLowerCase();

/* ---- quick picks: what is usual at this time of day comes first */
export function picks(S, today, now = Date.now(), timed = true) {   // -> {usual: {name, items} or null, meals: [[key, meal]], foods: [entry]}
  const at = part(now), here = S.days[today] || [], had = new Set(here.filter(e => mealOf(e) === at).map(name)), m = new Map(), days = logged(S, shift(today, -45), today).filter(d => d !== today);
  for (const d of [...days, today]) for (const e of (S.days[d] || []).filter(e => !S.hide?.[name(e)])) { const r = m.get(name(e)) || { n: 0, at: 0 }; m.set(name(e), { n: r.n + 1, at: r.at + (mealOf(e) === at), e }); }
  const score = r => timed ? r.at * 3 + r.n * .5 - (had.has(name(r.e)) ? 100 : 0) : r.n, foods = [...m.values()].filter(r => r.n > 1).sort((a, b) => score(b) - score(a) || b.e.t - a.e.t).slice(0, 8).map(r => r.e);
  const meals = Object.entries(S.meals || {}).sort((a, b) => timed ? (b[1].used?.[at] || 0) - (a[1].used?.[at] || 0) : 0).slice(0, 4); let usual = null;
  if (timed && at !== "snack" && !had.size) {                // foods that were there on at least half of these breakfasts, and at least 3 times
    const by = days.slice(-21).map(d => S.days[d].filter(e => mealOf(e) === at && !S.hide?.[name(e)])).filter(l => l.length), c = new Map(); for (const l of by) for (const k of new Set(l.map(name))) c.set(k, (c.get(k) || 0) + 1);
    const items = [...c].filter(([, n]) => n >= 3 && n >= by.length / 2).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k]) => [...by].reverse().flat().find(e => name(e) === k)), set = new Set(items.map(name));
    if (items.length > 1 && !meals.some(([, x]) => x.items.length === set.size && x.items.every(e => set.has(name(e))))) usual = { name: `Usual ${at}`, items };
  }
  return { usual, meals, foods: usual ? foods.filter(e => !usual.items.some(u => name(u) === name(e))) : foods };
}
export const used = (meal, now = Date.now()) => { const p = part(now); meal.used = { ...meal.used, [p]: (meal.used?.[p] || 0) + 1 }; };

/* ---- what fits: only own foods, in the amount usually eaten. Protein and fiber count for it; salt, sugar and saturated fat against it when the day is already high */
export function fits(S, today, goal, now = Date.now(), meal = null) {     // -> {left, list: [{name, kcal, why, items}]}
  const day = total(S.days[today]).sum, left = Math.round(goal - (day.kcal || 0)), at = meal || part(now), room = Math.max(left, 150), m = new Map(), idx = c => COLS.indexOf(c);
  for (const d of logged(S, shift(today, -60), today)) for (const e of S.days[d]) { const k = name(e), r = m.get(k) || { n: 0, at: 0 }; m.set(k, { n: r.n + 1, at: r.at + (mealOf(e) === at), name: e.said, items: [e], today: r.today || d === today }); }
  for (const x of Object.values(S.meals || {})) m.set("meal " + x.name.toLowerCase(), { n: 2 + Object.values(x.used || {}).reduce((a, b) => a + b, 0), at: x.used?.[at] || 0, name: x.name, items: x.items, meal: x });
  for (const k of Object.keys(S.recipes || {})) { const f = recipeFood(S, k); if (f) m.set("recipe " + k, { n: 2, at: 0, name: f.name, items: [], recipe: k, food: f }); }
  const list = []; for (const r of m.values()) {
    const sum = c => r.food ? (r.food.x[idx(c)] || 0) * r.food.serv / 100 : r.items.reduce((a, e) => a + (e.x[idx(c)] || 0) * e.g / 100, 0), k = sum("kcal"); if (k < 40 || k > room) continue;
    const p = sum("protein"), f = sum("fiber"); let s = Math.min(3, p * 10 / k * 4) + Math.min(3, f * 100 / k) + Math.min(2, r.n * .2) + Math.min(2, r.at * .5) + Math.min(1.5, k / room * 1.5) - (r.today ? 1.5 : 0);
    for (const [c, max] of [["sodium", 2300], ["added_sugar", 50], ["satfat", 20]]) { const v = sum(c), rest = max - (day[c] || 0); if (v > max * .2 && v > rest) s -= 2; }
    const why = [p >= 12 && `${c0(p)} g protein`, f >= 4 && `${c0(f)} g fiber`, r.at >= 3 && `often ${{ breakfast: "at breakfast", lunch: "at lunch", dinner: "at dinner", snack: "at this hour" }[at]}`].filter(Boolean).slice(0, 2).join(", "); list.push({ name: r.name, kcal: k, why, items: r.items, meal: r.meal, recipe: r.recipe, s });
  }
  return { left, list: list.sort((a, b) => b.s - a.s).slice(0, 6), known: m.size };
}

/* ---- one page for a doctor: plain facts, no judgement */
export function summary(S, today, span, { weight = true, mood = null } = {}) {        // -> [[heading, [line]]] or null without enough days. Ends yesterday: today is not finished
  const a = shift(today, -span), end = shift(today, -1), days = logged(S, a, end); if (days.length < 3) return null; const v = average(S, a, end), n = nutrients(S, a, end), m = S.me, out = [], t = c => c0(v.sum[c]);
  const inch = m.cm ? Math.round(m.cm / 2.54) : 0, who = [m.name, m.sex && `${age(S, today)} years`, m.sex && (m.sex === "m" ? "male" : "female"), inch && `${Math.floor(inch / 12)} ft ${inch % 12} in`].filter(Boolean).join(", ");
  out.push(["Food log summary", [who, `${words(a, { month: "long", day: "numeric", year: "numeric" })} to ${words(end, { month: "long", day: "numeric", year: "numeric" })}`, `${days.length} of ${span} days logged`].filter(Boolean)]);
  const each = days.map(d => total(S.days[d]).sum.kcal || 0), pc = (g, k) => v.sum.kcal ? Math.round(g * k / v.sum.kcal * 100) : 0;
  out.push(["A day on average", [`${t("kcal")} calories (lowest day ${c0(Math.min(...each))}, highest ${c0(Math.max(...each))})`, `Protein ${t("protein")} g (${pc(v.sum.protein, 4)}%), carbs ${t("carbs")} g (${pc(v.sum.carbs, 4)}%), fat ${t("fat")} g (${pc(v.sum.fat, 9)}%)`, m.target ? `Target: ${c0(m.target)} calories${m.pace > 0 ? `, aiming to lose ${m.pace} lb a week` : m.pace === 0 ? ", to keep the weight" : ""}` : null].filter(Boolean)]);
  if (weight) { const w = weights(S, a, today), lb = x => (x.kg / LB).toFixed(1), wa = Object.keys(S.waist || {}).filter(d => d <= today).sort(), l = []; if (w.length) l.push(w.length > 1 ? `${lb(w[0])} lb on ${words(w[0].d)}, ${lb(w.at(-1))} lb on ${words(w.at(-1).d)} (${w.length} weigh-ins)` : `${lb(w[0])} lb on ${words(w[0].d)}`); if (wa.length) l.push(`Waist: ${S.waist[wa.at(-1)]} in on ${words(wa.at(-1))}`); if (l.length) out.push(["Weight", l]); }
  const row = r => r.known ? `${r.name}: ${c0(r.value)} ${r.unit}, ${Math.round(r.share * 100)}% of the Daily Value${r.part < .85 ? ` (listed for ${Math.round(r.part * 100)}% of the calories)` : ""}` : null;
  out.push(["Nutrients to limit", n.limit.map(row).filter(Boolean)]); const low = n.reach.filter(r => r.known && r.part >= .7 && r.share < .7).slice(0, 8).map(row); out.push(["Under 70% of the Daily Value", low.length ? low : ["None of the nutrients that are tracked well enough"]]);
  const al = v.sum.alcohol || 0, ca = v.sum.caffeine || 0, x = [al >= 1 && `Alcohol: ${c0(al)} g a day (a US standard drink is 14 g)`, ca >= 50 && `Caffeine: ${c0(ca)} mg a day`].filter(Boolean); if (x.length) out.push(["Also", x]);
  const ch = (S.plan?.checks || []).filter(c => c.d >= a && c.feel), W3 = ["low", "so-so", "good"], S3 = ["bad", "so-so", "good"]; if (ch.length) out.push(["Own rating at check-ins", ch.slice(-4).map(c => `${words(c.d)}: energy ${W3[c.feel.energy]}, sleep ${S3[c.feel.sleep]}`)]);
  if (mood?.length) out.push(["Mood", mood]);
  out.push(["About these numbers", ["Written down by the person, not measured. Amounts are often estimates, and logged food tends to come out lower than what was eaten.", "Food values: USDA, package labels, restaurant menus. Made with Weightlus, a private food log."]]);
  return out;
}

/* ---- plan ahead: food that is not eaten yet. It waits in S.ahead and counts only after "Ate it" */
export function future(text, now = Date.now()) {             // "plan lasagna for dinner", "tomorrow I'll have pizza" -> {add: days from today, text} or null
  const t = text.trim().replace(/[’`]/g, "'"), h = new Date(now).getHours(); if (/\b(had|ate|eaten|drank|just|was|were|finished|yesterday|last night)\b/i.test(t)) return null;
  const word = /^(plan(ning|ned)?|later|upcoming)\b(?! b\b)/i.test(t), will = /\b(i'll|ill|i will|we'll|we will|i'm going to|im going to|i am going to|we're going to|gonna|i plan (to|on)|i'm planning|planning (to|on)|i'm having|i am having|we're having)\b/i.test(t), next = /\btomorrow\b/i.test(t), night = /\b(tonight|this evening|for dinner|later( today| on)?$)\b/i.test(t) && h >= 4 && h < 15;
  if (!(next || word || night || will && /\b(tonight|later|this (evening|afternoon)|for (lunch|dinner)|(at|after) \w+|have|eat|get|make|cook|order|grab)\b/i.test(t) && !/\bnow\b/i.test(t))) return null;
  const rest = t.replace(/^(plan(ning|ned)?|later|upcoming)\b( (to|on))?[\s:,\-]*/i, "").replace(/\b(i'll|ill|i will|we'll|we will|i'm going to|im going to|i am going to|we're going to|(i'm |we're )?gonna|i plan (to|on)|(i'm )?planning (to|on)|i'm planning|i'm having|i am having|we're having)\b/gi, " ").replace(/\b(probably|maybe|likely)\b/gi, " ").replace(/\b(tomorrow('s)?|tonight('s)?|this (evening|afternoon)|later( today| on)?)( (morning|night|evening|afternoon))?\b/gi, " ").replace(/\b(for|at) (breakfast|lunch|dinner|supper|a snack)\b/gi, " ").replace(/\s+/g, " ").replace(/^[\s:,\-]*(?:(?:breakfast|lunch|dinner|supper)( (will be|is))?[\s:,\-]+(?=\S))?(?:(have|having|eat|eating|get|getting|make|making|cook|cooking|order|ordering|grab|grabbing|be|is)\s+)*/i, "").replace(/[\s,:\-]+$/, "").trim();
  return { add: next ? 1 : 0, text: rest };
}
export const planned = (S, d) => (S.ahead?.[d] || []).reduce((a, e) => a + kcal(e), 0);
