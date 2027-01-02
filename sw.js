/* Keeps the app working without a connection. publish.py puts the version in. The food log itself is not here, it is in the phone's own database. */
const V = "f1bc800e56", SHELL = "app-" + V, CODES = "codes-e9f9b5b6aa", SUMS = {"./": "4d0a52da4b411837", "app.css": "c3fd50f6d05040ae", "app.js": "52f9aa22fc615cfd", "core.js": "9aef7515be9a1f77", "plan.js": "5937e465df9b3eb9", "extra.js": "7da56bb07ef4a926", "vague.js": "0c501b0a9e6565f4", "menus.js": "3b5281f9a1264bcd", "recipe.js": "767c6c373a017b2c", "ingredients.js": "eb6ff7b8da7b7cd2", "suggest.js": "2a25c9b61d75a1f5", "notes.js": "8cdfa656009428f4", "mood.js": "b5c0dbd188fa0785", "exercise.js": "29d7381fd5c19783", "active.js": "0f0f565e9f45d226", "chat.js": "404474aa307e3343", "ideas.js": "b8b086f02a6b2fe0", "when.js": "13ed78773863fa10", "say.js": "11f6cf90672f1441", "words.js": "fb83745c6905b692", "manifest.webmanifest": "42fffd51b12d2340", "lib/zxing.js": "761247815452db6c", "lib/zxing-share.js": "3fda73084acfcc32", "lib/zxing_reader.wasm": "98354cd653ca45dd", "data/foods.bin": "d90c1f4240e92a3b", "data/more.bin": "c2cdcca5b4dcf57f", "data/menus.bin": "2dfe63c7f897a726", "icons/180.png": "b718e9b13abe3f64", "icons/192.png": "62e4853cdff61ee0", "icons/512.png": "5fdc3f62fdfa23cb"};      // SUMS: the fingerprint of every file, so an update is complete or not used at all
const FILES = ["./", "app.css", "app.js", "core.js", "plan.js", "extra.js", "vague.js", "menus.js", "recipe.js", "ingredients.js", "suggest.js", "notes.js", "mood.js", "exercise.js", "active.js", "chat.js", "ideas.js", "when.js", "say.js", "words.js", "manifest.webmanifest", "lib/zxing.js", "lib/zxing-share.js", "lib/zxing_reader.wasm", "data/foods.bin", "data/more.bin", "data/menus.bin", "icons/180.png", "icons/192.png", "icons/512.png"];
async function install() {
  const c = await caches.open(SHELL); await c.addAll(FILES.map(f => new Request(f, { cache: "reload" })));
  for (const [f, sum] of Object.entries(SUMS)) {
    const r = await c.match(f), h = r && [...new Uint8Array(await crypto.subtle.digest("SHA-256", await r.arrayBuffer()))].map(b => b.toString(16).padStart(2, "0")).join("").slice(0, 16);
    if (h !== sum) { await caches.delete(SHELL); throw new Error("incomplete: " + f); }      // the version on the phone stays; the next opening tries again
  }
  await self.skipWaiting();
}
self.addEventListener("install", e => e.waitUntil(install()));
self.addEventListener("activate", e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith("app-") && k !== SHELL || k.startsWith("codes-") && k !== CODES).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener("fetch", e => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin || !u.href.startsWith(self.registration.scope)) return;
  const codes = u.pathname.includes("/data/codes/");
  e.respondWith(caches.open(codes ? CODES : SHELL).then(async c => {
    const hit = await c.match(e.request.mode === "navigate" ? "./" : e.request, { ignoreSearch: true }); if (hit) return hit;
    const r = await fetch(e.request); if (r.ok && codes) c.put(e.request, r.clone()); return r;
  }));
});
