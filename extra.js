/* Saved meals, "same as yesterday", the monthly look back, the shared goal and starting over: the rules, without the screen */
import { COLS, average, logged, onTarget, range, shift, monday, total, weights, words, LB, c0, nutrients, topFoods, date } from "./core.js";
import { norm } from "./words.js";
import { trend } from "./plan.js";

/* ---- meals */
export const mealKey = n => norm(n.toLowerCase().replace(/\b(my|the|usual|normal|regular|had|i|same|again|ate|just|a|an)\b/g, " ")) || norm(n);
export const part = t => { const h = new Date(t).getHours(); return h >= 4 && h < 11 ? "breakfast" : h >= 11 && h < 16 ? "lunch" : h >= 16 && h < 22 ? "dinner" : "snack"; };
export const MEALS = ["breakfast", "lunch", "dinner", "snack"], mealOf = e => MEALS.includes(e.meal) ? e.meal : part(e.t);      // the meal that was chosen or typed, else the clock
export const copyOf = (list, now = Date.now(), meal = null) => list.map((e, i) => { const { meal: was, at: planned, ...x } = e, m = meal || was || (e.t ? part(e.t) : null); return { ...x, id: crypto.randomUUID(), t: now + i, ...(m ? { meal: m } : {}) }; });
export function saveMeal(S, name, list) { const k = mealKey(name); if (!k || !list.length) return null; S.meals[k] = { name: name.trim().slice(0, 40), items: list.map(({ id, t, at, meal, ...e }) => e) }; return k; }
export const mealKcal = m => m.items.reduce((a, e) => a + (e.x[0] || 0) * e.g / 100, 0);
/* "same as yesterday", "same breakfast as yesterday", "yesterday's lunch again" -> {part} or null */
export function same(text) {
  const t = text.toLowerCase().replace(/[’`]/g, "'").trim(); if (!/\b(same|repeat|copy|again)\b/.test(t) || !/\b(yesterday|last night)\b/.test(t)) return null;
  const rest = t.replace(/\b(i|had|have|ate|having|the|same|repeat|copy|again|exact|exactly|thing|things|stuff|foods?|meals?|as|like|from|for|of|everything|all|yesterday('s)?|last night('s)?|today|just|my|did|was|day|it)\b/g, " ").replace(/[^a-z]+/g, " ").trim();
  if (!rest) return { part: /last night/.test(t) ? "dinner" : null }; return /^(breakfast|lunch|dinner|snacks?)$/.test(rest) ? { part: rest.replace(/s$/, "") } : null;
}

/* ---- the month: what went well first, no streaks, nothing to make up for */
export function review(S, m, shown = true) {                // m = "2027-01" -> {days, of, lines, notes} or null under 8 days
  const a = m + "-01", b = shift(shift(a, 31).slice(0, 7) + "-01", -1), ds = logged(S, a, b); if (ds.length < 8) return null;
  const v = average(S, a, b), pa = shift(a, -1).slice(0, 7) + "-01", old = logged(S, pa, shift(a, -1)).length >= 8 ? average(S, pa, shift(a, -1)) : null, hit = ds.filter(d => onTarget(S, d)).length, lines = [], notes = [];
  lines.push(`You logged ${ds.length} of ${range(a, b).length} days.`); if (S.me.target && hit) lines.push(`${hit} ${hit === 1 ? "day was" : "days were"} on target.`);
  const w = weights(S, a, b), t = w.length > 1 ? (w.at(-1).kg - w[0].kg) / LB : null; if (t !== null && t < -.5 && S.me.pace > 0) lines.push(shown ? `${(-t).toFixed(1)} lb down in the month.` : "Your weight went down.");
  const wa = Object.keys(S.waist || {}).filter(d => d >= a && d <= b).sort(), wb = Object.keys(S.waist || {}).filter(d => d < a).sort().pop(); if (wa.length && wb && S.waist[wa.at(-1)] < S.waist[wb]) lines.push(`${(S.waist[wb] - S.waist[wa.at(-1)]).toFixed(1)} in off your waist.`);
  for (const [d] of Object.entries(S.plan?.hit || {}).filter(([, d]) => d >= a && d <= b)) lines.push(`Milestone: ${d}% down.`);
  if (old) for (const [k, n, up] of [["protein", "protein", 1], ["fiber", "fiber", 1], ["added_sugar", "added sugar", -1], ["sodium", "sodium", -1], ["satfat", "saturated fat", -1]]) { const x = v.sum[k] || 0, y = old.sum[k] || 0; if (y > 0 && v.part(k) > .7 && old.part(k) > .7 && (up > 0 ? x > y * 1.1 : x < y * .9)) lines.push(`${up > 0 ? "More" : "Less"} ${n}: ${c0(x)} ${k === "sodium" ? "mg" : "g"} a day, before ${c0(y)}.`); }
  const days = Array.from({ length: 7 }, () => []); for (const d of ds) days[date(d).getDay()].push(total(S.days[d]).sum.kcal || 0);
  const avg = days.map(l => l.length > 1 ? l.reduce((x, y) => x + y, 0) / l.length : 0), top = avg.indexOf(Math.max(...avg)); if (avg[top] > v.sum.kcal * 1.15) notes.push(`${["Sundays", "Mondays", "Tuesdays", "Wednesdays", "Thursdays", "Fridays", "Saturdays"][top]} are your biggest days, about ${c0(avg[top])} calories.`);
  const f = topFoods(S, a, b)[0]; if (f) notes.push(`Most calories came from ${f.name.replace(/^./, x => x.toLowerCase())}.`); const low = nutrients(S, a, b).reach.filter(r => r.part >= .85 && r.share < .6)[0]; if (low) notes.push(`${low.name} was the lowest: ${Math.round(low.share * 100)}% of the Daily Value.`);
  return { days: ds.length, of: range(a, b).length, kcal: v.sum.kcal, protein: v.sum.protein, carbs: v.sum.carbs, fat: v.sum.fat, lines, notes, name: words(a, { month: "long", year: "numeric" }) };
}
export const months = S => [...new Set(Object.keys(S.days).map(d => d.slice(0, 7)))].sort().reverse();

/* ---- the goal together: the other phone sees only which days have something logged, this week and last week */
export const NEED = 5;
const bits = (S, mon) => range(mon, shift(mon, 6)).map(d => S.days[d]?.length ? "1" : "0").join("");
export const teamText = (S, today) => { const m = monday(today), n = (S.me.name || "Someone").replace(/[^\p{L}\p{N} .'-]/gu, "").slice(0, 30) || "Someone"; return `Weightlus together: ${n} | ${m} ${bits(S, m)} | ${shift(m, -7)} ${bits(S, shift(m, -7))}`; };
export function readTeam(text) { const x = /^Weightlus together: (.{1,30}) \| (\d{4}-\d\d-\d\d) ([01]{7}) \| (\d{4}-\d\d-\d\d) ([01]{7})$/.exec(text || ""); return x ? { name: x[1], weeks: { [x[2]]: x[3], [x[4]]: x[5] } } : null; }
export const count = b => [...(b || "")].filter(x => x === "1").length;
export function teamWeek(S, today, mate) {                   // -> {mine, other, both} for this week; finished weeks that both made are remembered in S.team.won
  const m = monday(today), mine = bits(S, m), other = mate?.weeks[m] || "0000000", last = shift(m, -7); for (const w of [m, last]) if (mate && count(bits(S, w)) >= NEED && count(mate.weeks[w]) >= NEED) (S.team.won ||= {})[w] = true;
  return { mine, other, both: count(mine) >= NEED && count(other) >= NEED, won: Object.keys(S.team.won || {}).length };
}

/* ---- starting over */
export function restart(S, fresh, all) {                     // all = also the answers, saved meals, recipes and remembered foods. The Discord link, sharing choices and backup password always stay
  const n = fresh(); n.link = S.link; n.share = { ...S.share, last: "" }; if (S.team) n.team = { ...S.team, won: {} };
  if (all) { n.share = fresh().share; if (n.team) n.team.on = false; return n; }
  const w = weights(S).pop(); n.me = { ...S.me, adj: 0 }; if (w) n.weight[w.d] = w.kg; for (const k of ["learned", "foods", "meals", "recipes", "show", "news", "moves", "moving"]) if (S[k] !== undefined) n[k] = S[k]; return n;
}
