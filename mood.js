/* The mood page: how the day was, how eating felt, and what went together. Never shared, never in the check-ins, no scores */
import { average, between, c0, logged, shift, total } from "./core.js";
export const MOODS = [[1, "Bad"], [2, "Low"], [3, "Okay"], [4, "Good"], [5, "Great"]], EATING = [[3, "Yes"], [2, "Partly"], [1, "No"]];
export const moodWord = n => (MOODS.find(m => m[0] === n) || [0, "–"])[1];
export function setMood(S, d, k, v) { const m = { ...S.mood[d] }; if (m[k] === v) delete m[k]; else m[k] = v; if (k === "m") delete m.t; if (Object.keys(m).length) S.mood[d] = m; else delete S.mood[d]; }
/* from Thoughtlus: t = its 0 to 10, m = the same in five steps. What was chosen here by hand stays as it is */
export const five = n => n <= 2 ? 1 : n <= 4 ? 2 : n <= 6 ? 3 : n <= 8 ? 4 : 5;
export function takeMood(S, o) {                             // -> something changed
  if (!/^\d{4}-\d\d-\d\d$/.test(o?.from) || !Array.isArray(o.m) || o.m.length > 200) return false; let any = false;
  o.m.forEach((n, i) => { const d = shift(o.from, i), r = S.mood[d], own = r?.m !== undefined && r.t === undefined, good = Number.isInteger(n) && n >= 0 && n <= 10; if (own || (good ? r?.t === n : r?.t === undefined)) return; const x = { ...r }; delete x.m; delete x.t; if (good) { x.m = five(n); x.t = n; } if (Object.keys(x).length) S.mood[d] = x; else delete S.mood[d]; any = true; });
  return any;
}
export const NEED = 20;                                      // days with a mood and a full food log before anything is compared
const WHAT = [["kcal", "calories", ""], ["protein", "protein", " g"], ["fiber", "fiber", " g"], ["added_sugar", "added sugar", " g"], ["caffeine", "caffeine", " mg"], ["alcohol", "alcohol", " g"]];
const rank = l => { const s = [...l].sort((a, b) => a - b); return l.map(v => (s.indexOf(v) + s.lastIndexOf(v)) / 2); }, avg = l => l.reduce((a, b) => a + b, 0) / l.length;
function corr(a, b) { const x = rank(a), y = rank(b), p = avg(x), q = avg(y); let n = 0, u = 0, w = 0; x.forEach((v, i) => { n += (v - p) * (y[i] - q); u += (v - p) ** 2; w += (y[i] - q) ** 2; }); return u && w ? n / Math.sqrt(u * w) : 0; }
/* what went together. Six things are compared, so only a clear link counts (about 1 in 100 by chance for each) */
export function patterns(S, today, k = "m") {
  const half = d => { const g = S.goal?.[d] ?? S.me.target; return g && (total(S.days[d]).sum.kcal || 0) < g / 2; }, ds = logged(S, shift(today, -120), today).filter(d => S.mood[d]?.[k] && !half(d)), n = ds.length; if (n < NEED) return { n, lines: null };
  const v = ds.map(d => S.mood[d][k]), T = ds.map(d => total(S.days[d]).sum), mid = avg(v), up = ds.map((_, i) => i).filter(i => v[i] > mid), down = ds.map((_, i) => i).filter(i => v[i] <= mid); if (up.length < 5 || down.length < 5) return { n, lines: [] };
  return { n, lines: WHAT.map(([c, name, unit]) => { const x = T.map(t => t[c] || 0), r = corr(x, v), t = Math.abs(r) * Math.sqrt((n - 2) / Math.max(1e-9, 1 - r * r)), a = avg(up.map(i => x[i])), b = avg(down.map(i => x[i])); return { r: Math.abs(r), ok: t > 2.8 && Math.abs(a - b) > .1 * Math.max(a, b), text: `${k === "m" ? "On your better days" : "On days that felt good"} you had ${a > b ? "more" : "less"} ${name}: about ${c0(a)}${unit}, other days ${c0(b)}${unit}.` }; }).filter(x => x.ok).sort((a, b) => b.r - a.r).slice(0, 2).map(x => x.text) };
}
export function moodLines(S, a, b) { const l = Object.keys(S.mood).filter(d => d >= a && d <= b && S.mood[d].m).map(d => S.mood[d].m); return l.length < 3 ? null : [MOODS.map(([n, w]) => [w.toLowerCase(), l.filter(x => x === n).length]).filter(x => x[1]).reverse().map(([w, n]) => `${w} on ${n} ${n === 1 ? "day" : "days"}`).join(", ").replace(/^./, x => x.toUpperCase())]; }
