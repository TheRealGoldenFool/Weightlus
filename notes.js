/* Telling the app things in the same typing line: which meal a food belongs to, what was added to it ("salt on my breakfast"), and notes that aren't food. The rules, without the screen */
import { nice, read, total } from "./core.js";
import { tokens } from "./words.js";
import { ingredient } from "./recipe.js";
import { MEALS, mealOf } from "./extra.js";

/* ---- which meal: "eggs for breakfast and pizza for lunch" -> [{text: "eggs", meal: "breakfast"}, {text: "and pizza", meal: "lunch"}]. meal = null: the clock decides */
const MEAL = "breakfast|lunch|dinner|supper|(?:(?:midnight|late night|evening|afternoon|morning) )?snacks?", tag = w => /snack/i.test(w) ? "snack" : /supper/i.test(w) ? "dinner" : w.toLowerCase();
const START = new RegExp(`^\\W*(?:(?:today|yesterday|and|so|ok)\\W+)*(?:(?:for|at|as)\\s+(?:my |a |an |the )?(${MEAL})\\b[\\s,:]*|(${MEAL})\\s*(?:was\\b|is\\b|:|-)\\s*)`, "i");
const MARK = new RegExp(`\\b(?:for|at|with|as)\\s+(?:my |a |an |the )?(${MEAL})\\b(?=\\s*(?:$|[,.;:!?&+]|(?:and|then|today|yesterday|this|last|tomorrow|tonight|i|we|but|plus)\\b))|(?:^|[,.;\\n])\\s*(?:and |then )?(${MEAL})\\s*(?:was\\b|:|-)`, "gi");
export function meals(text) {
  const first = START.exec(text); let m; MARK.lastIndex = first ? first[0].length : 0; const marks = []; while (m = MARK.exec(text)) marks.push({ at: m.index, end: m.index + m[0].length, meal: tag(m[1] || m[2]), lead: !!m[2] });
  const out = [], put = (t, meal) => { if (/[a-z0-9]/i.test(t)) out.push({ text: t.replace(/^[\s,.;:&+]+|[\s,;:]+$/g, ""), meal }); };
  if (first) { let now = tag(first[1] || first[2]), from = first[0].length; const day = /yesterday/i.test(first[0]) ? " yesterday" : ""; const next = [...marks]; for (const k of next) { put(text.slice(from, k.at) + day, now); now = k.meal; from = k.end; } put(text.slice(from) + day, now); return out; }
  if (!marks.length) return [{ text, meal: /\blast night\b|\btonight\b/i.test(text) ? "dinner" : /\bthis morning\b/i.test(text) ? "breakfast" : null }];
  if (marks.every(k => k.meal === marks[0].meal)) { put(text.replace(MARK, " ").replace(/\s+/g, " "), marks[0].meal); return out; }
  let from = 0; marks.forEach((k, i) => { put(text.slice(from, k.at) + (i === marks.length - 1 ? " " + text.slice(k.end) : ""), k.meal); from = k.end; }); return out;
}
export const group = list => MEALS.map(m => [m, list.filter(e => mealOf(e) === m)]).filter(([, l]) => l.length);

/* ---- something added to a food or a meal -> {things: [{said, food, g, note, guess}], meal, plate, day} or null. plate = the food it went on, when that isn't in the log yet */
const TALK = /^(?:\W*(?:oh|also|and|btw|by the way|plus|so|ok|okay|hey|weightlus|i forgot|forgot|to (?:say|add|mention|log|tell you)|that|ps|then|today|yesterday|this morning|last night|actually)\b\W*)+/i;
const WHO = "(?:(?:i|we)(?:'ve| have)?\\s+)?(?:(?:also|just|then|only|even)\\s+)*", DID = "sprinkled|added|put|poured|drizzled|used|spread|shook|threw|tossed|splashed|squeezed|squirted|stirred|mixed|dashed|dumped|dropped|sprayed|dusted|ground|grated|add|sprinkle", ON = "on top of|on|onto|over|to|in|into|with|across|atop";
const PUT = new RegExp(`^${WHO}(${DID})\\s+(?:in\\s+)?(.+?)(?:\\s+(?:${ON})\\s+(.+))?$`, "i"), TOP = new RegExp(`^${WHO}(?:topped|seasoned|covered|dipped|dunked|finished|sprinkled|drizzled|spiced|dusted|smothered|sweetened)\\s+(.+?)\\s+(?:with|in)\\s+(.+)$`, "i"), VERB = new RegExp(`^${WHO}(salted|peppered|buttered|sugared)\\s+(.+)$`, "i");
const SPICE = /^(?:(?:sea|kosher|table|black|white|ground|garlic|onion|chili|cayenne|lemon|seasoned|himalayan|pink|iodized) )*(salt|pepper|powder|cinnamon|nutmeg|paprika|cumin|oregano|basil|parsley|thyme|rosemary|dill|turmeric|ginger|seasoning|flakes)$/i, LOOSE = /^(?:.* )?(salt|pepper|sugar|ketchup|catsup|mustard|mayo|mayonnaise|hot sauce|sriracha|tabasco|soy sauce|ranch|syrup|cinnamon|seasoning|paprika|garlic powder)$/i;
const MUCH = /^(?:(a little(?: bit)?(?: of)?|a (?:tiny )?bit of|a touch of|a hint of|just a little|light)|(a lot of|lots of|a ton of|tons of|too much|way too much|a bunch of|plenty of|heavy)|some|extra|more|a|an|the|my|of|fresh|freshly)\s+/i, SHAKE = /^(?:(a|an|one|a couple(?: of)?|two|a few|three|four|\d+)\s+)?(pinch|pinches|dash|dashes|sprinkles?|shakes?|grinds?|splash|splashes|drizzles?|squirts?|squeeze|packets?)\s+(?:of\s+)?/i, COUNT = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4 };
const PACKET = { salt: .75, pepper: .1 }, same = (a, b) => { const x = new Set(tokens(a)); return tokens(b).some(w => w.length > 2 && x.has(w)); };
function thing(W, said, foodOf, more, sprinkled) {           // one added thing with its amount; what wasn't said is a labelled guess
  let t = said.trim(), by = 1, unit = null, n = 1, m; while (m = MUCH.exec(t)) { if (m[1]) by = .5; if (m[2]) by = 2; t = t.slice(m[0].length); } const told = /\d|\b(half|quarter|teaspoons?|tablespoons?|tsp|tbsp|cups?)\b/i.test(t);
  if (m = SHAKE.exec(t)) { n = COUNT[(m[1] || "a").toLowerCase()] ?? (/couple/i.test(m[1]) ? 2 : /few/i.test(m[1]) ? 3 : +m[1]); unit = m[2].toLowerCase(); t = t.slice(m[0].length); while (m = MUCH.exec(t)) t = t.slice(m[0].length); }
  const spice = SPICE.exec(t), key = spice?.[1].toLowerCase(), clean = t.replace(/[.!?]+$/, "");
  if (spice && (unit || !told)) {                            // pinch = 1/16 teaspoon, without an amount = 1/8 teaspoon
    const one = ingredient(W, `1 tsp ${clean}`, foodOf, more), f = one.food || ingredient(W, "1 tsp pepper").food, tsp = one.food ? one.g : 2.3, small = /^(pinch|dash|sprinkle|shake|grind)/.test(unit || ""), g = /^packet/.test(unit || "") ? n * (PACKET[key] || 1) : small ? n * tsp / 16 : tsp / 8 * by;
    return { said: clean, food: one.food ? f : { ...f, name: clean }, g, note: /^packet/.test(unit || "") ? "a packet, usual size" : small ? `guess: ${n > 1 ? `${n} pinches` : "a pinch"}` : by === 2 ? "guess: 1/4 teaspoon" : by < 1 ? "guess: a pinch" : "guess: 1/8 teaspoon", guess: true };
  }
  if (!told && /^(?:(?:white|brown|powdered|cane) )?sugar$|^(hot sauce|sriracha|tabasco)$/i.test(clean) && !/^packet/.test(unit || "")) { const i = ingredient(W, `${n * by} tsp ${/sugar/i.test(clean) ? clean : "hot sauce"}`, foodOf, more); return { ...i, said: clean, note: `guess: ${+(n * by).toFixed(1)} teaspoon${n * by > 1 ? "s" : ""}`, guess: true }; }
  if (!told && !/^packet/.test(unit || "")) {
    const i = ingredient(W, clean, foodOf, more); if (/^i/.test(i.food?.ref || "") && /1 tbsp/.test(i.note || "") || unit || sprinkled) { const s = ingredient(W, `${n * by} tbsp ${clean}`, foodOf, more); if (s.food) return { ...s, said: clean, note: `guess: ${+(n * by).toFixed(1)} tablespoon${n * by > 1 ? "s" : ""}`, guess: true }; }
  }
  if (/^packet/.test(unit || "")) { const r = read(W, `${n} packet ${clean}`, {}, foodOf, { more }).items?.[0]; if (r?.food && r.g <= 60 * n) return { ...r, said: clean, guess: true }; const s = ingredient(W, `${n * 2} tsp ${clean}`, foodOf, more); return { ...s, said: clean, note: "guess: 2 teaspoons a packet", guess: true }; }
  const i = ingredient(W, told ? t : clean, foodOf, more); if (i.food) return { ...i, said: clean, g: i.g * (told ? 1 : by) }; const r = read(W, t, {}, foodOf, { more }).items?.[0]; return r?.food ? { ...r, said: clean, g: r.g * (told ? 1 : by) } : { said: clean, none: true };
}
const list = t => /^(half and half|mac and cheese|peanut butter and jelly)$/i.test(t.trim()) ? [t] : t.replace(/half and half/gi, "half&half").split(/\s*,\s*(?:and\s+)?|\s+(?:and|plus|&)\s+/i).map(x => x.replace("half&half", "half and half").trim()).filter(x => /[a-z]/i.test(x));
export function added(W, text, log = [], foodOf = () => null, more = null) {
  let t = text.trim().replace(/[’`]/g, "'").replace(/[.!]+$/, ""); const day = /\b(yesterday|last night)\b/i.test(t) ? -1 : 0, night = /\blast night\b/i.test(t), when = meals(t); t = t.replace(TALK, "").replace(/\b(today|yesterday|this morning|last night|tonight|just now|earlier)('s)?\b/gi, " ").replace(/\s+/g, " ").trim();
  if (when.length === 1 && when[0].meal) t = t.replace(START, "").replace(MARK, (all, a, b, at) => /^with|^as/i.test(all) && at < 12 ? all : " ").replace(TALK, "").replace(/\s+/g, " ").trim();
  if (/\b(no|not|without|didn't|didnt|don't|never|won't|instead)\b/i.test(t)) return null;      // "no salt on my eggs" adds nothing
  let what, on, verb = null, m; const me = /^(i|we)\b/i.test(t); if ((m = VERB.exec(t)) && (me || /^(my|the|our|it|them)\b/i.test(m[2]))) { what = { salted: "salt", peppered: "pepper", buttered: "butter", sugared: "sugar" }[m[1].toLowerCase()]; on = m[2]; verb = m[1]; } else if (m = TOP.exec(t)) { on = m[1]; what = m[2]; verb = "topped"; } else if ((m = PUT.exec(t)) && (me || m[3] || !/^(ground|mixed|grated|spread|dropped|dusted|stirred|drizzled)$/i.test(m[1]))) { verb = m[1].toLowerCase(); what = m[2]; on = m[3]; }
  else if (/\b(had|ate|eaten|drank|made|got)\b/i.test(t)) return null; else if (m = new RegExp(`^(.+?)\\s+(?:on top of|on|onto|over|to|in)\\s+(.+)$`, "i").exec(t)) { what = m[1]; on = m[2]; } else { what = t; on = ""; }
  on = (on || "").replace(/^(?:top of )?(?:(?:my|the|our|some|a|an|all of|both|that|this|those|these)\s+)+/i, "").replace(/\s+(?:too|also|as well)$/i, "").trim(); const things = list(what), name = s => s.replace(SHAKE, "").replace(MUCH, "").trim();
  const at = new RegExp(`^(${MEAL})$`, "i").exec(on), it = /^(it|that|them|this|everything|food|plate|meal|stuff)?$/i.test(on), hit = !at && !it ? [...log].reverse().find(e => same(on, e.said) || same(on, e.food)) : it && on ? log.at(-1) : null;
  if (!verb) { const bare = things.every(x => SPICE.test(name(x).replace(/^[\d\/. ]*(?:(?:teaspoons?|tablespoons?|tsp|tbsp|cups?|g|grams?)\s+(?:of\s+)?)?/i, ""))); if (!bare && !(things.every(x => LOOSE.test(name(x))) && (at || hit))) return null; }
  if (!things.length || things.length > 6) return null; const l = things.map(x => thing(W, x, foodOf, more, /^(sprink|drizz|dash|dust|splash|squirt|grat)/.test(verb || ""))); if (l.every(x => x.none)) return null;
  const meal = at ? tag(at[1]) : when.length === 1 && when[0].meal || (hit && !day ? mealOf(hit) : night ? "dinner" : null), plate = !at && !it && !hit ? on : null;
  return { things: l.map(x => ({ ...x, said: !at && !it ? `${x.said} on ${on}` : x.said })), meal, plate, on: at ? tag(at[1]) : it ? "" : on, day };
}

/* ---- not food: kept as a note, in the words it was typed -> {text, day, meal} or null. Only when it can't be a food */
const ATE = /\b(ate|eaten|eating|drank|drinking|drunk)\b/i, BODY = "headache|migraine|stomach ?ache|tummy ache|belly ache|heartburn|acid reflux|cold|flu|fever|cramps?|nap|hangover|workout|work out|period|bad (?:day|night)|good (?:day|night)|long day|rough (?:day|night)|busy day|(?:good|great|bad|poor|little) sleep|doctor'?s? appointment|sore throat|cravings?";
const SAYS = [/^(?:felt|feel|feeling|slept|walked|walking (?=for|to|the|a |\d)|ran|jogged|hiked|biked|cycled|swam|lifted|exercised|worked out|worked late|went (?:to|for|on)|woke|stayed|stopped|started|weighed myself|skipped|forgot|didn'?t|did not|haven'?t|couldn'?t|can'?t|want to|need to|should|will try|trying|craving|played)\b/i, /^(?:was|am|'m|were|been|have been|'ve been)\s+(?:(?:so|very|really|a bit|a little|kind of|still|pretty|too|not|super)\s+)*(?:sick|tired|stressed|hungry|starving|full|stuffed|bloated|nauseous|sore|exhausted|busy|bored|sad|happy|anxious|dizzy|thirsty|constipated|ill|traveling|sleepy|feeling|proud|good|bad|fine)\b/i,
  new RegExp(`^(?:(?:had|have|got|getting|'ve got|have got|took|did|has)\\s+)?(?:(?:a|an|my|the|some|really|very|bad|slight|small|big|quick|short|long|hard|good|terrible)\\s+)*(?:${BODY})(?:\\s+(?:today|all day|after .*|this .*|last .*|from .*|since .*|yesterday|before .*|at .*))?$`, "i"), /^took\s+(?:(?:my|a|an|the|some|two|2|\d+)\s+)*(?:\w+\s+)?(?:vitamins?|medicine|medication|meds|pills?|tablets?|ibuprofen|tylenol|advil|aspirin|antacids?|tums|probiotics?|antibiotics?|supplements?|creatine|melatonin)\b/i, /^(?:no|without)\s+(?:\w+\s+)?(?:salt|sugar|butter|dressing|sauce|snacks?|soda|alcohol|breakfast|lunch|dinner)(?=$|[.,!]|\s+(?:on|in|for|today|this|with my|yesterday|last|at|all|tonight)\b)/i, /^forgot to (?:eat|have|drink|take|log|weigh)\b/i];
export function note(text) {
  const t = text.trim().replace(/[’`]/g, "'"), day = /\b(yesterday|last night)\b/i.test(t) ? -1 : 0, keep = s => /[a-z0-9]/i.test(s) ? { text: s.trim().replace(/^./, c => c.toUpperCase()).slice(0, 400), day } : null, m = /^(?:note(?: to self)?|notes?|remember(?: that)?|fyi)\s*[:,\-]?\s+(.+)$/is.exec(t); if (m) return keep(m[1]);
  const s = t.replace(/^i forgot to (?=eat|have|drink|take|log|weigh)/i, "forgot to ").replace(/^forgot to (?=eat|have|drink|take|log|weigh)/i, "FORGOT").replace(TALK, "").replace(/^FORGOT/, "forgot to ").replace(/^(?:i|we)\b\s*/i, "").replace(/^(?:just|also|really|only|kind of|kinda|still)\s+/i, ""); return !(ATE.test(s) && !/^(?:didn|did not|haven|couldn|forgot|skipped|need|want|should|stopped|can)/i.test(s)) && SAYS.some(r => r.test(s)) ? keep(t) : null;
}
export const salty = e => { const s = total([e]).sum; return (s.kcal || 0) < 5 && s.sodium >= 20 ? Math.round(s.sodium / 10) * 10 : 0; };
export function grams(W, e, text) {                          // a new amount for a kitchen basic, by its own weight: a teaspoon of salt is 6 g
  if (e.src !== "basic" || !/\b(cups?|tbsp|tablespoons?|tsp|teaspoons?|pinch(es)?|dash(es)?|sticks?)\b/i.test(text)) return null; const i = ingredient(W, `${text.trim()} ${e.ref.slice(1)}`); return i.food?.ref === e.ref && i.g > 0 ? { g: i.g, note: null } : null;
}
export const label = f => nice(f).toLowerCase();
