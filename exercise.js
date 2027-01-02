/* Exercise: a timer and a log for four kinds, without the screen. The running timer is only its start time, so it survives a closed app.
Energy: MET values from the 2024 Compendium of Physical Activities (https://pacompendium.com: walking 17190-17200, treadmill 17349-17367, elliptical 02048, bicycling 01010-01040). An estimate, never part of the calorie target */
import { monday, range, shift, day } from "./core.js";
export const KINDS = [["walk", "Walk"], ["treadmill", "Treadmill"], ["elliptical", "Elliptical"], ["bike", "Bike"]], ALL = [...KINDS, ["other", "Other"]], kindName = k => (KINDS.find(x => x[0] === k) || [0, "Exercise"])[1];
/* kind "other": what = its name in the owner's words, ex = false when it was being active and not an exercise, about = the length is a guess. No calories: no honest number without knowing what it was */
export const nameOf = e => e.what || kindName(e.kind), counts = e => e.ex !== false;
export const SHORT = 30, LONG = 3 * 3600;                    // seconds: shorter was a slip of the finger, longer is asked about
/* S.moving = {kind, t: first start, s: seconds before the last pause, at: running since, or null while paused}   S.moves = {day: [{id, kind, t, s, mi?, what?, ex?, about?}]} */
export const start = (S, kind, now = Date.now()) => { if (!S.moving) S.moving = { kind, t: now, s: 0, at: now }; return S.moving; };
export const seconds = (m, now = Date.now()) => m ? Math.max(0, Math.round(m.s + (m.at ? (now - m.at) / 1000 : 0))) : 0;
export function pause(S, now = Date.now()) { const m = S.moving; if (!m) return; if (m.at) { m.s = seconds(m, now); m.at = null; } else m.at = now; }
export function stop(S, now = Date.now()) {                  // -> the logged exercise, or null when it was too short
  const m = S.moving; if (!m) return null; const s = seconds(m, now); S.moving = null; if (s < SHORT) return null; const e = { id: crypto.randomUUID(), kind: m.kind, t: m.t, s }; add(S, day(m.t), e); return e;
}
export function add(S, d, e) { (S.moves[d] ||= []).push(e); S.moves[d].sort((a, b) => a.t - b.t); }
export function remove(S, d, e) { const l = (S.moves[d] || []).filter(x => x.id !== e.id); if (l.length) S.moves[d] = l; else delete S.moves[d]; }
export const length = s => { const m = Math.round(s / 60); return s < 60 ? `${Math.round(s)} sec` : m < 60 ? `${m} min` : m % 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m / 60} h`; };
export const timer = s => `${Math.floor(s / 3600)}:${String(Math.floor(s / 60) % 60).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;

const mph = e => e.mi && e.s >= 60 ? e.mi / (e.s / 3600) : 0;
const STEPS = { walk: [[2, 2.8], [2.5, 3], [2.8, 3.5], [3.5, 3.8], [4, 4.8], [4.5, 5.8], [5, 6.8], [99, 8.3]], bike: [[9.4, 4], [10, 5.8], [12, 6.8], [14, 8], [16, 10], [99, 12]] };
export function met(e) { const v = mph(e); return e.kind === "elliptical" ? 5 : e.kind === "bike" ? (v ? STEPS.bike.find(x => v < x[0])[1] : 7) : v ? STEPS.walk.find(x => v < x[0])[1] : 3.8; }
export const burned = (e, kg) => kg && e.kind !== "other" ? Math.round(met(e) * kg * e.s / 3600 / 5) * 5 : null;      // MET = about 1 kcal per kg and hour, resting included
export const speed = e => { const v = mph(e); if (!v || e.kind === "other") return ""; if (e.kind === "bike") return `${v.toFixed(1)} mph`; const p = Math.round(3600 / v); return `${Math.floor(p / 60)}:${String(p % 60).padStart(2, "0")} per mile`; };
export const miles = mi => `${+mi.toFixed(2)} mi`;
export const line = e => [`${e.about ? "about " : ""}${length(e.s)}`, e.mi && miles(e.mi), speed(e)].filter(Boolean).join(" · ");
export const week = (S, today) => { const ds = range(monday(today), shift(monday(today), 6)), all = ds.flatMap(d => S.moves[d] || []), l = all.filter(counts), yes = d => (S.moves[d] || []).some(counts), rest = all.filter(e => !counts(e)); return { dots: ds.map(yes), days: ds.filter(yes).length, active: rest.reduce((a, e) => a + e.s, 0), s: l.reduce((a, e) => a + e.s, 0), mi: l.reduce((a, e) => a + (e.mi || 0), 0) }; };

/* S.me.moves = how many days a week they want to exercise (1 to 7), only when they set it. The words above the seven dots */
export const wish = S => S.me.moves >= 1 && S.me.moves <= 7 ? S.me.moves : null;
export function weekWords(S, today) { const w = week(S, today), g = wish(S), rest = w.days ? `, ${length(w.s)}${w.mi ? `, ${miles(w.mi)}` : ""}` : ""; return g ? `${w.days} of ${g} day${g === 1 ? "" : "s"}${rest}` : w.days ? `${w.days} day${w.days === 1 ? "" : "s"}${rest}` : w.active ? "No exercise yet." : "Nothing logged yet."; }

/* for Thoughtlus: the last two weeks (since = the first exercise ever, to = today: a finished day in between without exercise is a No there), in one locked message of the hidden backup channel. Only phones whose link has such a message send anything */
export const MARK = "Weightlus exercise: ", WINDOW = 14;
export function packet(S, today, on = true) { const real = d => S.moves[d].filter(counts), first = on && Object.keys(S.moves).filter(d => real(d).length).sort()[0]; const a = shift(today, 1 - WINDOW), size = l => new TextEncoder().encode(JSON.stringify(l)).length; let l = Object.keys(S.moves).filter(d => d >= a).sort().flatMap(d => real(d).map(e => [d, e.kind === "other" ? (e.what || "other").toLowerCase().slice(0, 24) : e.kind, Math.round(e.s / 60), e.mi ? +e.mi.toFixed(2) : 0])); let from = a; while (l.length > 28 || size(l) > 1250) { from = shift(l[0][0], 1); l = l.filter(x => x[0] >= from); } return JSON.stringify({ from, l, ...(first && { since: first, to: today }) }); }
const key = async (token, about = "exercise") => crypto.subtle.importKey("raw", await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`weightlus ${about} ` + token)), "AES-GCM", false, ["encrypt", "decrypt"]);
export async function lock(text, token) { const iv = crypto.getRandomValues(new Uint8Array(12)), c = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await key(token), new TextEncoder().encode(text))); return MARK + btoa(String.fromCharCode(...iv, ...c)); }
/* the other way: the mood from the check-in in Thoughtlus (Moves.kt writes it) -> {from, m: [0 to 10 or null, one per day]}, or null */
export async function openMood(text, token) { const x = /^Weightlus mood: ([A-Za-z0-9+/=]{40,})$/.exec(text || ""); if (!x) return null; const b = Uint8Array.from(atob(x[1]), c => c.charCodeAt(0)); return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: b.slice(0, 12) }, await key(token, "mood"), b.slice(12)))); }
