/* Reads what people type. The same logic as food/words.py (tests/test_app.py compares the two, phrase by phrase). No AI. */
const NUM = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, dozen: 12, couple: 2, few: 3, several: 4, half: .5, quarter: .25, third: 1 / 3, single: 1, double: 2 };
const FRAC = { "½": " 1/2", "¼": " 1/4", "¾": " 3/4", "⅓": " 1/3", "⅔": " 2/3" };
const UNIT = { g: "g", gram: "g", gr: "g", kg: "kg", oz: "oz", ounce: "oz", lb: "lb", pound: "lb", ml: "ml", l: "l", liter: "l", litre: "l", cup: "cup", tbsp: "tbsp", tablespoon: "tbsp", tbs: "tbsp", tsp: "tsp", teaspoon: "tsp", floz: "floz", pint: "pint",
  slice: "slice", piece: "piece", bowl: "bowl", plate: "plate", glass: "glass", mug: "glass", can: "can", bottle: "bottle", bag: "bag", handful: "handful", serving: "serving", portion: "serving", order: "serving", helping: "serving", scoop: "scoop",
  shot: "shot", strip: "strip", stick: "stick", packet: "packet", pack: "packet", package: "packet", box: "box", spoonful: "tbsp", wedge: "slice", container: "container", carton: "container", link: "link", patty: "patty", ear: "ear", clove: "clove", leaf: "leaf" };
export const WEIGHT = { g: 1, kg: 1000, oz: 28.35, lb: 453.6 };
export const VOLUME = { cup: 8, tbsp: .5, tsp: 1 / 6, floz: 1, ml: 1 / 29.57, l: 33.8, pint: 16, shot: 1.5 };       // in fl oz
const SIZE = { small: "small", little: "small", mini: "miniature", medium: "medium", regular: "medium", large: "large", big: "large", huge: "extra large", giant: "extra large" };
const set = s => new Set(s.split(" "));
const STOP = set("of the a an my some from with and nfs ns as to type any in on for or bit that at eaten is was about like roughly around maybe");
const MINUS = set("baby toddler infant formula school reduced diet light low lowfat free fat meatless sugar no nonfat gluten frozen dinner substitute imitation vegetarian decaffeinated raw kids puerto rican style unsweetened");
const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k), esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export function stem(w) {
  if (["cookies", "brownies", "smoothies", "veggies", "pies", "calories"].includes(w)) return w.slice(0, -1);
  if (w.length < 4 || /(ss|us|is)$/.test(w)) return w;
  if (w.endsWith("ies") && w.length > 5) return w.slice(0, -3) + "y";
  if (/(ches|shes|oes|xes|sses)$/.test(w)) return w.slice(0, -2);
  return w.endsWith("s") ? w.slice(0, -1) : w;
}
export const tokens = t => (t.toLowerCase().replace(/['&]/g, "").match(/[a-z0-9]+/g) || []).map(stem);
export const norm = t => tokens(t).filter(w => !STOP.has(w)).join(" ");

export function split(text, KEEP) {
  let t = text.toLowerCase().replace(/’/g, "'");
  for (const [a, b] of Object.entries(FRAC)) t = t.replaceAll(a, b);
  t = t.replace(/\b(\w+) and a half\b/g, (all, w) => has(NUM, w) ? String(NUM[w] + .5) : /^\d+$/.test(w) ? String(+w + .5) : all);
  t = t.replace(/\b(\d+) and (a )?1\/2\b/g, "$1.5").replace(/(\d),(\d{3})\b/g, "$1$2");
  t = t.replace(/^\W*(ok(ay)?|so|then|well|hey|alright|and)\b[\s,]*/, "");
  t = t.replace(/\b(for|at) (my )?(breakfast|lunch|dinner|supper|brunch|dessert|a snack|snack|midnight snack)\b|\b(today|tonight|just now|right now|earlier|this (morning|afternoon|evening)|yesterday|last night)\b/g, " ");
  t = t.replace(/^\s*(breakfast|lunch|dinner|supper|snack)\s*(was|:|-)\s*/, "");
  t = t.replace(/\b(i|we)('ve|'m|'ll| have| am| will)?( just| also| then| only)*( had| ate| eaten| drank| eat| have| having| eating| drinking| grabbed| got| finished| going to (have|eat|drink|get)| gonna (have|eat|drink|get)| about to (have|eat|drink))\b/g, ",");
  t = t.replace(/^\s*(just )?(had|ate|drank|having|eating|drinking|going to have|gonna have|about to have|about to eat)\b/, "").replace(/\b(also|then|probably)\b/g, " ");
  for (const k of KEEP) t = t.replace(new RegExp("\\b" + esc(k).replace(/ /g, "\\s+") + "(?=\\b|s\\b)", "g"), k.replaceAll(" and ", " _ ").replaceAll(" with ", " ~ "));
  t = t.replace(/\s&(?=\s)/g, " ,");
  return t.split(/[,;\n+]|\band\b|\bwith\b|\bplus\b|\.(?=\s|$)/).map(p => p.replaceAll(" _ ", " and ").replaceAll(" ~ ", " with ").replace(/^[ .!?\-:]+|[ .!?\-:]+$/g, "")).filter(p => p && tokens(p).length).map(p => p.replace(/\s+/g, " "));
}

export function quantity(p) {
  let n = null, unit = null, size = null, m;
  p = p.replace(/\bfl(uid)?\.? ?(oz|ounces?)\b/g, "floz").replace(/(\d)\s*(g|gr|grams?|kg|oz|ounces?|lbs?|ml|l|cups?|tbsp|tsp|floz)\b/g, "$1 $2").replace(/\b(half|quarter|third)( of)? an? /g, "$1 ");
  let w = p.split(/\s+/).filter(Boolean);
  while (w.length) {
    const x = w[0].replace(/^[.,()~]+|[.,()~]+$/g, ""), s = stem(x);
    if ((m = /^(\d+)\/(\d+)$/.exec(x)) && +m[2]) n = n ? (n >= 1 && Number.isInteger(n) ? n : 0) + m[1] / m[2] : m[1] / m[2];
    else if (m = /^x?(\d+(?:\.\d+)?|\.\d+)x?$/.exec(x)) n = +m[1];
    else if (x === "a" && w.length > 1 && ["little", "bit"].includes(w[1])) { w = w.slice(2); n = null; size = "small"; continue; }
    else if (has(NUM, x) && unit === null && !(["double", "quarter", "single"].includes(x) && w.length > 1 && ["cheeseburger", "hamburger", "burger", "pounder", "stuf", "stuff"].includes(stem(w[1]))))
      n = n === null || n === 1 ? NUM[x] : ["dozen", "half", "couple"].includes(x) ? n * NUM[x] : n;
    else if (has(UNIT, s) && unit === null && (n !== null || size || w.length > 1 && w[1] === "of")) unit = UNIT[s];
    else if (has(SIZE, x) && size === null && unit === null || has(SIZE, x) && ["bowl", "bag", "glass", "slice", "piece", "plate", "serving"].includes(unit)) size = SIZE[x];
    else if (["of", "the", "my", "some", "about", "like", "maybe", "roughly", "around", "another", "more", "whole", "full"].includes(x)) { if (x === "whole" && w.length > 1 && ["milk", "wheat", "grain"].includes(stem(w[1]))) break; }
    else break;
    w = w.slice(1);
  }
  let name = w.join(" ");
  if ((m = /^(.*?)\s+x?(\d+(?:\.\d+)?)\s*x?$/.exec(name)) && n === null && tokens(m[1]).length) { name = m[1]; n = +m[2]; }
  if (unit === null && (m = /^(.+?) (bowl|slice|piece|strip)s?$/.exec(name)) && !["burrito", "bread", "smoothie", "acai", "poke", "chicken"].includes(stem(m[1].split(" ").pop()))) { name = m[1]; unit = UNIT[m[2]]; }
  if (!name && unit) { if (unit === "shot") name = "liquor"; else { name = unit; unit = null; } }
  return { n, unit, size, name: name.trim() };
}

function ratio(a, b) {                                      // how alike two words are, 0 to 1 (Ratcliff/Obershelp, like Python's difflib)
  const same = (a, b) => {
    let best = 0, ai = 0, bi = 0, row = new Array(b.length + 1).fill(0);
    for (let i = 0; i < a.length; i++) { const next = new Array(b.length + 1).fill(0); for (let j = 0; j < b.length; j++) if (a[i] === b[j]) { const k = next[j + 1] = row[j] + 1; if (k > best) { best = k; ai = i - k + 1; bi = j - k + 1; } } row = next; }
    return best ? best + same(a.slice(0, ai), b.slice(0, bi)) + same(a.slice(ai + best), b.slice(bi + best)) : 0;
  };
  return 2 * same(a, b) / (a.length + b.length);
}

export class Words {
  constructor(data) {                                       // data/foods.bin, unpacked
    this.KEEP = data.keep; this.cols = data.cols;
    this.foods = new Map(); this.names = new Map(); this.docs = new Map(); this.post = new Map(); this.alias = new Map(); this.each = new Map();
    for (const [id, name, alt, portions, facts] of data.foods) {
      this.foods.set(id, { id, name, alt, portions, facts });
      this.names.set(name.toLowerCase(), id);
      const clean = t => tokens(t).filter(w => !STOP.has(w)), alts = alt.split(";").map(norm).filter(Boolean);
      const d = { head: new Set(clean(name.split(/[,(]/)[0])), body: new Set(clean(name)), alt: new Set(alts.flatMap(a => a.split(" "))), alts: new Set(alts), nfs: /NFS|NS as to/.test(name), full: norm(name) };
      this.docs.set(id, d);
      for (const w of new Set([...d.body, ...d.alt])) { if (!this.post.has(w)) this.post.set(w, []); this.post.get(w).push(id); }
    }
    this.idf = new Map([...this.post].map(([w, l]) => [w, Math.log(1 + this.docs.size / l.length)]));
    this.vocab = [...this.post.keys()].filter(w => w.length > 3);
    for (const [k, v] of Object.entries(data.alias)) { this.alias.set(norm(k), Array.isArray(v) ? v[0] : v); if (Array.isArray(v)) this.each.set(v[0].toLowerCase(), v[1]); }
  }
  split(t) { return split(t, this.KEEP); }
  near(w) {
    let best = null, r = .8;
    for (const v of this.vocab) { if (2 * Math.min(v.length, w.length) / (v.length + w.length) < r) continue; const x = ratio(v, w); if (x > r || x === r && (best === null || v > best)) { best = v; r = x; } }
    return best;
  }
  find(name, k = 8) {                                       // -> [{id, score}], best first. About 1 = sure, under .7 = ask
    let q = tokens(name).filter(w => !STOP.has(w));
    if (!q.length) return [];
    const al = p => this.alias.has(p) ? this.names.get(this.alias.get(p).toLowerCase()) : null;
    const fixed = q.map(w => this.idf.has(w) ? w : this.near(w) || w);
    const first = al(q.join(" ")) || (fixed.join(" ") !== q.join(" ") ? al(fixed.join(" ")) : null);
    q = fixed;
    const idf = w => this.idf.get(w) ?? 9, want = q.reduce((s, w) => s + idf(w), 0), phrase = q.join(" "), Q = new Set(q), out = [];
    for (const id of new Set(q.flatMap(w => this.post.get(w) || []))) {
      const d = this.docs.get(id);
      let s = q.reduce((a, w) => a + idf(w) * (d.body.has(w) ? 1 : d.alt.has(w) ? .92 : 0), 0) / want;
      if (s < .35) continue;
      const exact = d.alts.has(phrase) || phrase === d.full, extra = [...d.body].filter(w => !Q.has(w));
      if (!exact) s -= Math.min(.35, extra.reduce((a, w) => a + (MINUS.has(w) ? .09 : .03), 0));
      if (extra.some(w => ["baby", "infant", "toddler"].includes(w))) s -= .25;
      s += .15 * [...d.head].filter(w => Q.has(w)).length / Math.max(1, d.head.size) + (d.nfs ? .08 : 0) + (exact ? .2 : 0) - .1;
      out.push({ id, score: Math.round(s * 1e9) / 1e9 });
    }
    out.sort((a, b) => b.score - a.score || a.id - b.id);
    return (first ? [{ id: first, score: 1.2 }, ...out.filter(m => m.id !== first)] : out).slice(0, k);
  }
  knows(name) { return this.alias.has(norm(name)) || tokens(name).every(w => STOP.has(w) || this.idf.has(w)); }      // spelled as in the list, no guessing
  closest(name, k = 6) {                                    // nothing fits as a whole: look for each word, the last one first ("gingerbread brownies" -> brownies, then gingerbread)
    const ids = [], q = tokens(name).filter(w => !STOP.has(w) && w.length > 2);
    if (q.length > 1) q.reverse().forEach((w, i) => { for (const m of this.find(w, i ? 2 : 4)) if (m.score > .6 && !ids.includes(m.id)) ids.push(m.id); });
    return ids.slice(0, k);
  }
  grams(id, { n = null, unit = null, size = null } = {}, plural = false) {      // -> {g, note}
    const f = this.foods.get(id), R = (g, note = null) => ({ g, note }), P = f.portions.filter(p => !p[0].startsWith("Guideline"));
    const qns = (P.find(p => p[0].startsWith("Quantity not")) || [])[1], low = P.filter(p => !p[0].startsWith("Quantity not")).map(p => [p[0].toLowerCase(), p[1]]);
    const lname = f.name.toLowerCase(), name = new Set(tokens(f.name)), c = n ?? 1, strip = w => w.startsWith("1 ") ? w.slice(2) : w;
    if (this.each.has(lname) && n && (unit === null || unit === "piece") && !size) return R(n * this.each.get(lname));
    const floz = (low.find(p => /^1 fl oz( \(no ice\)| \(nfs\))?$/.test(p[0])) || [])[1];
    if (unit === "oz" && floz) unit = "floz";
    if (has(WEIGHT, unit)) return R(c * WEIGHT[unit]);
    if (unit === null && !size) { const h = low.find(p => p[0] === "1 fruit"); if (h && !(n === null && qns && !(h[1] >= 30 && h[1] <= 350))) return R(c * h[1], "whole fruit"); }
    const pick = (need, bad = []) => {
      const hit = low.filter(p => need.some(x => new RegExp("\\b" + x).test(p[0])) && !bad.some(b => p[0].includes(b)));
      if (!hit.length) return null;
      const order = [...(size ? [size] : []), "medium", "regular", "any size", "nfs", "ns as to size"], mine = need.length > 1 || name.has(need[0]);
      const key = p => { const k = order.findIndex(o => p[0].includes(o)); return [mine ? -new Set(tokens(p[0]).filter(w => name.has(w))).size : 0, k >= 0 ? k : /small|large|thin|thick|mini|snack|bite|extra/.test(p[0]) ? 9 : 5, qns ? Math.abs(p[1] - qns) : 0, p[0].length]; };
      return hit.map(p => [key(p), p]).reduce((a, b) => { for (let i = 0; i < 4; i++) if (a[0][i] !== b[0][i]) return b[0][i] < a[0][i] ? b : a; return a; })[1];
    };
    if (has(VOLUME, unit)) {
      const cup = ["cup", "tbsp", "tsp", "pint"].includes(unit) ? pick(["cup\\b"], ["container", "baby"]) : null, spoon = pick(["tablespoon"]);
      if (["tbsp", "tsp"].includes(unit) && spoon) return R(c * spoon[1] * (unit === "tbsp" ? 1 : 1 / 3));
      const each = floz || cup && cup[1] / 8 || spoon && spoon[1] * 2;
      return each ? R(c * VOLUME[unit] * each) : R(c * VOLUME[unit] * 28, "weight per cup is a guess");
    }
    const beer = name.has("beer");
    if (["slice", "piece", "strip", "stick", "scoop", "link", "patty", "ear", "leaf", "clove", "bag", "packet", "container", "box", "can", "bottle"].includes(unit)) {
      const need = { slice: ["slice", "piece"], piece: ["piece", "slice"], strip: ["strip", "slice", "piece"], packet: ["packet", "package", "bag", "pouch"], container: ["container", "package"], box: ["box", "package"] }[unit] || [unit];
      let h = null;
      if (name.has("pizza") && ["slice", "piece"].includes(unit)) h = low.find(p => p[0].includes("piece") && p[0].includes((size || "medium") + " pizza")) || pick(["piece"]);
      else for (const y of need) if (h = pick([y])) break;
      if (h) return R(c * h[1], strip(h[0]));
      if (floz && ["can", "bottle"].includes(unit)) { const z = unit === "can" || beer ? 12 : 16.9; return R(c * floz * z, `${z} fl oz ${unit}`); }
    }
    if (unit === "handful") return R(c * 30, "a handful as 30 g");
    const loose = ["bowl", "plate", "glass", "serving"].includes(unit);
    if (qns && unit) return R(c * qns * ({ small: .7, miniature: .5, large: 1.5, "extra large": 2 }[size] || 1), loose ? `usual ${unit}` : "usual portion");
    if (n !== null && n >= 2 && unit === null && !size) { const h = low.find(p => p[1] <= 40 && (n >= 5 && !low.some(q => q[0].startsWith("1 medium") || tokens(q[0]).some(w => name.has(w))) ? /^1 (piece|fry|wing)\b/ : /^1 (fry|wing)\b/).test(p[0])); if (h) return R(n * h[1], "pieces"); }      // "12 fries" are 12 pieces, not 12 portions
    if (n === null && !size && unit === null && f.name === "Avocado, raw") return R(150, "1 whole");
    if (n === null && !size && qns) { const one = low.some(p => p[1] === qns && /^1 (egg|taco|slider|medium|regular|item)$/.test(p[0])); return plural && one ? R(qns * 2, "2 of them") : R(qns, "usual portion"); }
    const drink = floz && !["soup", "ice", "yogurt", "sauce", "syrup"].some(x => name.has(x)), oz = { small: 12, medium: 16, large: 24 }[size] || 32;
    if (drink && size && !pick([size])) return R(c * floz * oz, `${oz} fl oz`);
    if (drink && qns && !size) return R(c * qns, "usual glass");
    let h = size && size !== "medium" ? pick([size]) : null;
    if (name.has("pizza") && !unit) h = low.find(p => p[0].startsWith(`1 ${size || "medium"} pizza`)) || h;
    h = h || pick([...name].filter(w => w.length > 2), ["cup", "container", "100 calorie", "surface", "cubic", "can ", "package", "bag", "stack"]) || pick(["medium", "regular", "whole", "item", "miniature"], ["cup", "slice", "bag", "can "])
      || pick(["piece", "slice", "sandwich", "bar", "breast", "fillet", "patty", "wing", "chip", "nugget", "drink", "roll"], ["cup", "surface", "cubic"]);
    if (h) return R(c * h[1], strip(h[0]));
    if (qns) return n !== null && n >= 5 && unit === null ? R(qns, "usual portion, check the amount") : R(c * qns, "usual portion");
    return low.length ? R(c * low[0][1], low[0][0]) : R(c * 100, "100 g, no portion known");
  }
}
