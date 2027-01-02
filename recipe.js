/* Homemade recipes: reads a list of ingredients, adds it up and divides it by the pieces. The rules, without the screen */
import { COLS, read, kcal } from "./core.js";
import { norm, quantity, tokens } from "./words.js";
import { clean, part } from "./vague.js";
import { mealKey } from "./extra.js";
import { INGREDIENTS } from "./ingredients.js";

const key = t => tokens(t).filter(w => w !== "of").join(" "), BY = new Map(); for (const [names, w, x] of INGREDIENTS) { const n = names.split(";"), f = { name: n[0], w, x: x.split(",") }; for (const k of n) BY.set(key(k), f); }
const FRAC = { "½": "1/2", "¼": "1/4", "¾": "3/4", "⅓": "1/3", "⅔": "2/3", "⅛": "1/8", "⅜": "3/8", "⅝": "5/8", "⅞": "7/8" };
const UNITS = [["cup", /^(cups?|c)$/i], ["tbsp", /^(tbsps?|tbs|tbls?|tablespoons?|T)$/], ["tsp", /^(tsps?|teaspoons?|t)$/], ["oz", /^(oz|ounces?)$/i], ["lb", /^(lbs?|pounds?)$/i], ["g", /^(g|gr|grams?)$/i], ["kg", /^(kgs?|kilos?)$/i], ["ml", /^(mls?|milliliters?)$/i], ["l", /^(l|liters?)$/i], ["pint", /^(pints?|pt)$/i], ["quart", /^(quarts?|qts?)$/i],
  ["stick", /^sticks?$/i], ["can", /^(cans?|tins?)$/i], ["pack", /^(box|boxes|bags?|jars?|packages?|pkgs?|packets?|packs?|containers?|cartons?|tubs?|blocks?|envelopes?|bottles?|tubes?|rolls?)$/i], ["pinch", /^(pinch|pinches|dash|dashes|sprinkles?)$/i], ["one", /^(cloves?|stalks?|ribs?|slices?|strips?|heads?|pieces?|ears?|sprigs?|fillets?|links?|cubes?|scoops?|sheets?)$/i]];
const WEIGHT = { oz: 28.35, lb: 453.6, g: 1, kg: 1000 }, CUPS = { cup: 1, tbsp: 1 / 16, tsp: 1 / 48, pint: 2, quart: 4, ml: 1 / 236.6, l: 4.227 }, NUM = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12, dozen: 12, half: .5, quarter: .25, couple: 2, few: 3 };
const LOOSE = /\b(softened|melted|chopped|diced(?! tomato)|minced|sliced|grated|shredded(?! (coconut|cheese|chicken))|sifted|packed|divided|beaten|peeled|drained|rinsed|crumbled|cubed|thawed|toasted|heaping|level|scant|large|medium|small|big|jumbo|extra|fresh(?! (ginger|tomato))|freshly|finely|roughly|coarsely|thinly|optional|organic|raw|uncooked|dry(?! yeast)|boneless|skinless|ripe(?! banana)|cold|warm|hot(?! sauce)|boiling|room temperature|lukewarm|of|the|my|some|about|store bought|low sodium|reduced sodium|unsalted(?! butter)|plus more|for \w+ing|to taste|as needed)\b/g;
const SEASON = /^(salt|pepper|cinnamon|ginger|nutmeg|clove|chili powder|paprika|cumin|garlic powder|onion powder|oregano|vanilla|baking soda|baking powder)$/;

export function lines(text) {                                // one ingredient each: new lines, and commas or "and" in front of a number
  let t = text.replace(/[½¼¾⅓⅔⅛⅜⅝⅞]/g, c => " " + FRAC[c]).replace(/(\d+)\s*(?:and|&)\s*(\d+\/\d+)/gi, "$1 $2").replace(/(\d),(\d{3})\b/g, "$1$2");
  return t.split(/[\n;]|,\s*(?:and\s+)?(?=(?:\d|\.\d|an? |one |two |three |four |half an? ))|\s+(?:and|&|\+|plus)\s+(?=(?:\d|\.\d|an? |one |two |three |four ))/i).map(l => l.replace(/^[\s\-–•*·▢□\d]*[.)]\s+/, "").replace(/^[\s\-–•*·▢□]+|[\s,.]+$/g, "").trim()).filter(l => l && !/:$|^(ingredients?|directions?|instructions?)$/i.test(l) && /[a-z]/i.test(l)).slice(0, 40);
}
function find(name) {                                        // the longest known name inside the words, the last one wins ("unsweetened dutch cocoa powder")
  const w = tokens(name).filter(x => x !== "of"); for (let n = w.length; n; n--) for (let i = w.length - n; i >= 0; i--) { const k = w.slice(i, i + n).join(" "); if (BY.has(k)) return { f: BY.get(k), whole: n === w.length, head: i + n === w.length }; } return null;
}
const food = f => ({ ref: "i" + f.name, name: f.name[0].toUpperCase() + f.name.slice(1), brand: "", serv: null, unit: "g", htext: "", x: COLS.map((_, i) => f.x[i] === undefined || f.x[i] === "" ? null : +f.x[i]), src: "basic" });
export function ingredient(W, said, foodOf = () => null, more = null) {      // -> {said, food, g, note, guess} or {said, none}
  let t = said.replace(/[½¼¾⅓⅔⅛⅜⅝⅞]/g, c => " " + FRAC[c]).replace(/’/g, "'"), pack = null, m;
  if (m = /\(?\b(\d+(?:\.\d+)?)[\s-]*(oz|ounces?|ounce|g|grams?|lbs?|pounds?)\.?\)?[\s-]*(?=(?:can|jar|box|bag|package|pkg|packet|pack|container|carton|tub|block|bottle|tin)s?\b)/i.exec(t)) { pack = +m[1] * WEIGHT[UNITS.find(([, r]) => r.test(m[2]))[0]]; t = t.slice(0, m.index) + " " + t.slice(m.index + m[0].length); }
  t = t.replace(/\((?:[^)]*)\)/g, " ").replace(/(\d)\s*-\s*(\d+\/\d+)/g, "$1 $2").replace(/(\d)([a-z])/gi, "$1 $2").replace(/^(\D*?)\s+(\d[\d\/ .]*\s*[a-z]*)$/i, "$2 $1");      // "flour 2 cups"
  let w = t.split(/\s+/).filter(Boolean), n = null, unit = null, half = false;
  while (w.length) {
    const x = w[0].replace(/[.,]+$/, ""), l = x.toLowerCase();
    if (m = /^(\d+)\/(\d+)$/.exec(x)) n = (n !== null && Number.isInteger(n) ? n : 0) + m[1] / m[2]; else if (m = /^(\d+(?:\.\d+)?)[-–](\d+(?:\.\d+)?)$/.exec(x)) n = (+m[1] + +m[2]) / 2; else if (/^(\d+(\.\d+)?|\.\d+)$/.test(x)) n = +x;
    else if (Object.hasOwn(NUM, l) && unit === null) { n = n === null ? NUM[l] : ["half", "quarter", "dozen"].includes(l) ? n * NUM[l] : ["a", "an"].includes(l) ? n : NUM[l]; }
    else if (unit === null && w.length > 1 && (m = UNITS.find(([, r]) => r.test(x)))) unit = m[0];
    else if (/^(of|about|around|heaping|scant|level|large|medium|small|big)$/.test(l)) ; else break;
    w = w.slice(1);
  }
  const name = w.join(" ").toLowerCase().replace(/,.*$/, "").replace(LOOSE, " ").replace(/\s+/g, " ").trim(); if (!name) return { said, none: true };
  if (/^(ice |cold |hot |warm |boiling )?water$|^ice( cubes?)?$|^(cooking|nonstick|pam)( cooking)? spray$/.test(name)) return { said, food: { ...food({ name: "water", x: ["0", "0", "0", "0"] }) }, g: 0, note: "no calories" };
  const hit = find(name) || (m = /^(.*?)\s+(cloves?|stalks?|sticks?)$/.exec(name)) && find(m[1]), c = n ?? 1;
  const other = !hit?.whole && read(W, `${n === null ? "" : n + " "}${unit && !["one", "pack", "pinch"].includes(unit) ? unit + " " : ""}${name}`, {}, foodOf, { more }).items?.[0];
  if (hit && (hit.whole || !other?.food || other.guess || hit.head)) {
    const f = hit.f, W1 = f.w, cup = W1.cup || 200; let g, note = null, guess = !hit.whole && tokens(name).some(x => !BY.has(x)) && tokens(name).length > 2;
    if (unit === "pinch") g = .4 * c; else if (pack) g = pack * c; else if (WEIGHT[unit]) g = WEIGHT[unit] * c; else if (CUPS[unit]) { g = c * (W1[unit] || cup * CUPS[unit]); if (!W1.cup && !W1[unit]) { guess = true; note = "weight per cup is a guess"; } }
    else if (unit === "one" && /heads?/.test(said) && f.name === "garlic") g = 40 * c; else if (unit && W1[unit]) { g = c * W1[unit]; if (unit !== "one" && unit !== "stick") note = "usual size"; }
    else if (unit === "can" || unit === "pack") { g = c * (W1.can || W1.pack || 400); note = "usual size"; guess ||= !(W1.can || W1.pack); }
    else if (n === null && SEASON.test(f.name)) { g = W1.tsp || 2; note = "no amount, counted as 1 tsp"; }
    else if (W1.one) { g = c * W1.one; if (n === null) { note = "no amount, counted as 1"; guess = true; } } else if (n === null) { g = W1.tbsp || cup / 16; note = "no amount, counted as 1 tbsp"; guess = true; } else { g = c * cup; note = "counted in cups"; guess = true; }
    return { said, food: food(f), g, note, guess };
  }
  if (other?.food && ["pack", "can"].includes(unit) && !pack && other.g < 120) return { said, food: other.food, g: 300 * c, note: "the size is a guess, add the ounces", guess: true };
  if (other?.food) return { said, food: other.food, g: pack ? pack * c : unit === "lb" ? 453.6 * c : other.g, note: other.note, guess: other.guess };
  return { said, none: true };
}
export const recipeKcal = l => l.reduce((a, i) => a + (i.x ? i.x[0] || 0 : i.food?.x[0] || 0) * (i.g || 0) / 100, 0);

/* a saved recipe: S.recipes[key] = {name, n, text, items: [{said, food, ref, src, unit, x, g, note}]} */
export function saveRecipe(S, name, n, text, list, was) {
  const k = mealKey(name), items = list.filter(i => i.food).map(i => ({ said: i.said, food: i.food.name, ref: i.food.ref, src: i.food.src, unit: i.food.unit, x: i.food.x, g: i.g, note: i.note || null, guess: !!i.guess })); if (!k || !items.length || !(n > 0)) return null;
  if (was && was !== k) delete S.recipes[was]; S.recipes[k] = { name: name.trim().slice(0, 40), n, text, items }; return k;
}
export function recipeFood(S, k) {                           // one recipe as a food: serv = one piece
  const r = Object.hasOwn(S.recipes || {}, k) && S.recipes[k]; if (!r) return null; const all = Math.max(1, r.items.reduce((a, i) => a + i.g, 0)), cal = recipeKcal(r.items) || 1;
  const x = COLS.map((_, c) => { let s = 0, seen = 0; for (const i of r.items) if (i.x[c] !== null && i.x[c] !== undefined) { s += i.x[c] * i.g / 100; seen += (i.x[0] || 0) * i.g / 100; } return c < 4 || seen >= cal * .6 ? s * 100 / all : null; });
  return { ref: "r" + k, name: r.name, brand: "", serv: all / r.n, unit: "g", htext: "1 piece", x, src: "recipe" };
}
/* names that mean this recipe when typed: as written, and without "grandma's" or "homemade" */
export function recipeNames(S, W, more) {
  const o = {}; for (const [k, r] of Object.entries(S.recipes || {})) for (const n of [r.name, part(clean(r.name, W, more)).text]) { const q = quantity(String(n).toLowerCase()).name, x = norm(q); if (x && !Object.hasOwn(o, x)) o[x] = "r" + k; } return o;
}
export function typed(S, text) {                             // the whole line is a recipe: "2 slices of mac and cheese bake"
  const q = quantity(text.trim().toLowerCase().replace(/^(i (had|ate|have)|had|ate) /, "")), k = mealKey(q.name), one = k.replace(/s$/, ""); return Object.keys(S.recipes || {}).find(r => r === k || r.replace(/s$/, "") === one) || null;
}
