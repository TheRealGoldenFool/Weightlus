/* The personal plan: health first, then weight. Fixed rules, no AI, nothing leaves the phone. Tests: food/tests/test_plan.mjs */
import { COLS, FLOOR, LB, REACH, c0, shift, between, range, date, monday, words, total, logged, average, weights, topFoods, retarget } from "./core.js";
const I = Object.fromEntries(COLS.map((c, i) => [c, i])), up = (v, n) => Math.ceil(v / n) * n;
export const STEP = 14;                                      // days between check-ins, and how long one habit lasts
const careful = S => S.me.doc === "yes";                     // told us about a pregnancy, illness or eating disorder: no advice on calories or weight

/* the target of a day: what it was on that day, or maintenance during a break */
export const goal = (S, d) => (S.plan?.breaks || []).some(b => d >= b.from && d <= b.to) && S.me.need ? S.me.need : S.goal?.[d] ?? S.me.target ?? null;
export const start = (S, today, weigh) => { S.plan = { start: today, next: shift(today, STEP), weigh, kg0: weights(S).pop()?.kg ?? null, habit: { id: "log", start: today, done: {} }, past: [], checks: [], breaks: [], hit: {}, adjAt: null }; };

/* weight: only the trend counts, one weigh-in can be pounds off from water and food */
export function trend(S, last, days = 42) {                  // -> {rate in lb a week (minus = losing), n, span} from 3 weigh-ins over 2 weeks on
  const w = weights(S, shift(last, -days), last); if (w.length < 3) return null;
  const x = w.map(r => between(w[0].d, r.d)), span = x[x.length - 1]; if (span < 14) return null;
  const m = l => l.reduce((a, b) => a + b, 0) / l.length, mx = m(x), my = m(w.map(r => r.kg));
  return { rate: x.reduce((s, v, i) => s + (v - mx) * (w[i].kg - my), 0) / x.reduce((s, v) => s + (v - mx) ** 2, 0) * 7 / LB, n: w.length, span };
}
export const trendWord = t => !t ? "too early to tell" : Math.abs(t.rate) < .2 ? "steady" : t.rate < 0 ? "going down" : "going up";
export function weighDue(S, today) {                         // on the chosen day, or one day late. Never twice in 4 days
  const p = S.plan; if (!p || p.weigh == null || p.skip === today) return false;
  const wd = date(today).getDay(), w = weights(S).pop(); if (w && between(w.d, today) < 4) return false;
  return wd === p.weigh || (wd + 6) % 7 === p.weigh && p.skip !== shift(today, -1) && between(p.start, today) > 0;
}
export function milestones(S) {
  const p = S.plan; if (!p?.kg0 || !(S.me.pace > 0) || careful(S)) return [];
  return [3, 5, 10].map(pc => ({ pc, kg: p.kg0 * (1 - pc / 100), lb: p.kg0 * pc / 100 / LB, on: p.hit[pc] || null })).filter(m => m.on || m.kg / (S.me.cm / 100) ** 2 >= 20);
}
export function reach(S, today) {                            // after a weigh-in: the average of the last two must be under it. Once reached, it stays
  const w = weights(S, S.plan?.start || "9").slice(-2); if (w.length < 2) return [];
  const avg = (w[0].kg + w[1].kg) / 2, now = milestones(S).filter(m => !m.on && avg <= m.kg); for (const m of now) S.plan.hit[m.pc] = today; return now;
}

/* the week as a whole: a big dinner doesn't ruin anything, and nothing has to be made up for */
export function week(S, today) {
  const g = S.me.target; if (!g || careful(S)) return null;
  const a = monday(today), past = today > a ? range(a, shift(today, -1)) : [], kcal = d => total(S.days[d] || []).sum.kcal || 0, full = past.filter(d => kcal(d) >= goal(S, d) / 2);   // under half the target = not everything was typed in
  if (!full.length) return null;
  const eaten = full.reduce((s, d) => s + kcal(d), 0), avg = eaten / full.length, budget = full.reduce((s, d) => s + goal(S, d), 0), left = 7 - past.length;
  const now = goal(S, today), room = Math.min(S.me.need || now * 1.1, now + (budget - eaten) / left)   /* never above what the body uses */;
  return { avg, n: full.length, room: room > now * 1.03 ? Math.floor(room / 50) * 50 : null, over: avg > budget / full.length * 1.05 };
}

/* habits: one at a time, two weeks each. times = how often in those two weeks, for a habit that isn't daily: a day without it is not a miss.
   Protein: 1.2 g per kg of body weight, the low end of the Dietary Guidelines for Americans 2025-2030, reached in steps of 20 g. Strength: CDC, 2 days a week */
export const PROTEIN = 1.2, times = h => HABIT[h?.id]?.times || STEP;
const SWEET = /^(soft drink|energy drink|sports drink|lemonade|fruit juice drink|fruit flavored drink|frozen coffee|horchata|slush)|^tea, iced.*(pre-sweetened|bottled)|fruit flavored drink/i, LIGHT = /diet|sugar.?free|zero|unsweetened|\blight\b/i;
export const sweet = e => !LIGHT.test(e.food) && (SWEET.test(e.food) || e.unit === "ml" && (e.x[I.sugar] || 0) > 4 && !/milk|100%|juice/i.test(e.food));
const has = (S, d, c) => total(S.days[d]).sum[c] || 0;
export const HABIT = {
  log: { name: "Log every day", why: "Everything else depends on it. Rough is fine.", ok: (S, d) => !!S.days[d]?.length },
  protein: { name: "Enough protein", why: "It protects muscle while you lose weight.", unit: "g protein", goal: (S, avg) => Math.min(up((weights(S).pop()?.kg || 75) * PROTEIN, 5), up(avg.sum.protein + 20, 5)), now: (S, d) => has(S, d, "protein"), ok: (S, d, g) => has(S, d, "protein") >= g },
  fiber: { name: "More fiber", why: "Beans, vegetables, fruit and whole grains keep you full.", unit: "g fiber", goal: (S, avg) => Math.min(REACH.fiber[2], up(avg.sum.fiber + 6, 1)), now: (S, d) => has(S, d, "fiber"), ok: (S, d, g) => has(S, d, "fiber") >= g },
  drinks: { name: "At most one sweet drink a day", why: "Drinks add calories without making you full. Diet ones don't count.", ok: (S, d) => !!S.days[d]?.length && S.days[d].filter(sweet).length <= 1 },
  move: { name: "Move for 30 minutes", why: "A walk counts. Most days is plenty.", hand: true, ok: (S, d, g, h) => !!h.done[d] },
  strong: { name: "Strength exercise twice a week", why: "Weights, bands, or push-ups and squats. Work all the big muscles.", hand: true, times: 4, ok: (S, d, g, h) => !!h.done[d] },
};
export function habitDays(S, today, h = S.plan?.habit) {     // -> [{d, state: true, false, or null = still open}]
  if (!h) return []; const H = HABIT[h.id]; if (!H) return [];
  return range(h.start, shift(h.start, STEP - 1)).map(d => ({ d, state: d > today ? null : H.ok(S, d, h.goal, h) && !(h.id === "drinks" && d === today) ? true : d === today || H.times ? null : false }));
}
export function habitIdeas(S, today) {                       // what fits this log best comes first
  const v = average(S, shift(today, -STEP), shift(today, -1)), out = [], add = (id, note) => out.push({ id, note, goal: HABIT[id].goal?.(S, v) });
  const drinks = logged(S, shift(today, -STEP), shift(today, -1)).reduce((n, d) => n + S.days[d].filter(sweet).length, 0) / (v.days || 1), kg = weights(S).pop()?.kg;
  if (v.days < 10) add("log", `Logged ${v.days} of the last ${STEP} days`);
  if (v.days >= 4) {
    if (!careful(S) && kg && v.part("protein") > .7 && v.sum.protein < kg * (PROTEIN - .1)) add("protein", `Now about ${c0(v.sum.protein)} g a day`);
    if (drinks > 1) add("drinks", `Now about ${drinks.toFixed(1)} a day`);
    if (v.part("fiber") > .6 && v.sum.fiber < 20) add("fiber", `Now about ${c0(v.sum.fiber)} g a day`);
  }
  for (const id of careful(S) ? ["log"] : ["move", "strong", "protein", "fiber", "drinks", "log"]) if (!out.some(o => o.id === id) && (HABIT[id].goal ? v.days >= 4 : true)) add(id, "");
  return out;
}
export function setHabit(S, today, id, g) { const p = S.plan, h = p.habit; if (h) p.past.push({ id: h.id, start: h.start, goal: h.goal, done: habitDays(S, today, h).filter(x => x.state).length }); p.habit = id ? { id, start: today, goal: g, done: {} } : null; }

/* the check-in: one suggestion, health before weight. feel = {energy, sleep}: 2 good, 1 so-so, 0 bad */
export function checkIn(S, today, feel = {}) {
  const a = shift(today, -STEP), b = shift(today, -1), v = average(S, a, b), t = trend(S, b), p = S.plan, me = S.me, g = goal(S, b), pace = me.pace || 0, weeks = between(p.start, today) / 7, k = v.sum.kcal || 0;
  const low = me.sex ? FLOOR[me.sex] : 1200, bad = feel.energy === 0 || feel.sleep === 0, calm = !p.adjAt || between(p.adjAt, today) >= 28, seen = v.days >= 10, long = t && t.n >= 4 && t.span >= 21;
  const doctor = bad ? " If you feel this way for more than a couple of weeks, talk to a doctor." : "", say = (kind, title, text, act = null) => ({ kind, title, text: text + doctor, act, days: v.days, kcal: k, trend: t });
  if (careful(S)) return v.days < 9 ? say("log", "Logging first", `You logged ${v.days} of ${STEP} days. A rough entry is better than none.`) : say("good", "Good work", `You logged ${v.days} of ${STEP} days. Bring this log to your next appointment, it helps your doctor.`);
  if (long && t.rate < -2) return say("fast", "Slow down a little", `You're losing about ${(-t.rate).toFixed(1)} pounds a week. More than 2 costs muscle and is hard to keep up. Eat about 200 calories more a day.`, { adj: 200 });
  if (seen && g && k < Math.max(.75 * g, .9 * low)) return say("little", "Eat a bit more", `You average ${c0(k)} calories, well under your ${c0(g)}. Eating too little costs muscle and energy. If some meals weren't logged, log those first.`);
  if (bad && pace > 0 && v.days >= 5) return say("tired", "Take a break week", `Low energy or bad sleep is a reason to ease off. A week at about ${c0(me.need || g)} calories, where your weight stays the same, is part of the plan.`, me.need ? { rest: true } : null);
  if (v.days < 9) return say("log", "Logging first", `You logged ${v.days} of ${STEP} days. That's too few to judge anything, so nothing changes. A rough entry is better than none.`, p.habit?.id === "log" ? null : { habit: "log" });
  if (g && k > 1.07 * g) return say("over", "Keep the target", `You average ${c0(k)} calories, ${c0(k - g)} above your target. The target is fine. Most came from ${topFoods(S, a, b).slice(0, 2).map(f => f.name).join(" and ")}, so a smaller portion there does the most.`);
  if (long && weeks >= 4 && seen && calm && pace > 0 && -t.rate < .4 * pace) return (me.target - 150 >= low) ? say("slow", "A small step down", `You log well and stay near your target, but your weight is ${trendWord(t)}. So your body uses less than the formula says. Eat about 150 calories less a day, or walk half an hour more.`, { adj: -150 }) : say("slow", "Move a little more", `Your weight is ${trendWord(t)}, and your target is already as low as it should go. Half an hour of walking a day is the next step.`, { habit: "move" });
  if (long && weeks >= 4 && seen && calm && pace === 0 && Math.abs(t.rate) > .5) return say("drift", t.rate > 0 ? "A small step down" : "A small step up", `Your weight is ${trendWord(t)}, and you want to keep it. Change your target by 100 calories.`, { adj: t.rate > 0 ? -100 : 100 });
  return say("good", "Keep going, change nothing", `You logged ${v.days} of ${STEP} days and average ${c0(k)} calories.${long ? ` Your weight is ${trendWord(t)}.` : weeks < 4 ? " It's too early to judge your weight, that takes about 4 weeks." : " A few more weigh-ins will show where your weight is going."}`);
}
export function accept(S, today, act) {
  const p = S.plan, me = S.me; if (!act) return;
  if (act.adj) { p.adjAt = today; if (me.own) me.target = Math.max(FLOOR[me.sex] || 1200, me.target + act.adj); else { me.adj = (me.adj || 0) + act.adj; retarget(S, today); } }
  if (act.rest) rest(S, today);
  if (act.habit) setHabit(S, today, act.habit, HABIT[act.habit].goal?.(S, average(S, shift(today, -STEP), shift(today, -1))));
}
export const resting = (S, d) => (S.plan?.breaks || []).find(b => d >= b.from && d <= b.to);
export function rest(S, today) { if (!resting(S, today)) S.plan.breaks.push({ from: today, to: shift(today, 6) }); }
export function endRest(S, today) { const b = resting(S, today); if (!b) return; if (b.from === today) S.plan.breaks.splice(S.plan.breaks.indexOf(b), 1); else b.to = shift(today, -1); }
export const nextWeigh = (S, today) => { for (let i = 0; i < 8; i++) { const d = shift(today, i); if (date(d).getDay() === S.plan.weigh && !S.weight[d]) return d; } };
export { words };
