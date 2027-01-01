/* オフライン用：一度読み込んだら、電波がなくても遊べるようにファイルを保存しておく。
 * 画像や音を差し替えたら、VERSION の数字を 1 つ上げてください（古い保存分が入れ替わります）。
 * HTML・CSS・JS は電波があれば毎回最新を読むので、上げなくても反映されます。 */
const VERSION = "v40";
const CACHE = "akarenga-quiz-" + VERSION;
importScripts("js/files.js"); // 画像・音・フォントの一覧（PRELOAD_FILES）
const FILES = [
  "./",
  "manifest.webmanifest",
  "css/style.css",
  "index.html",
  "js/browser.js",
  "js/config.js",
  "js/main.js",
  "js/quiz-data.js",
  "js/texts.js",
  "js/files.js",
].concat(PRELOAD_FILES);

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE)
    // 1つ失敗しても残りは保存する（失敗した分は、次に使ったときに保存される）
    .then((c) => Promise.all(FILES.map((f) => c.add(f).catch(() => {})))).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("akarenga-quiz-") && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

function save(req, res) {
  if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
  return res;
}

// ・ページ・CSS・JS：電波があれば最新を取りに行き、だめなときだけ保存分を使う（更新がすぐ反映される）
// ・画像・音：保存してあるものを先に使う（重いので毎回取りに行かない）
self.addEventListener("fetch", (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== location.origin) return;
  const isCode = req.mode === "navigate" || /\.(html|css|js|webmanifest)$/.test(url.pathname) || url.pathname.endsWith("/");
  if (isCode) {
    e.respondWith(fetch(req).then((res) => save(req, res)).catch(() => caches.match(req, { ignoreSearch: true })));
  } else {
    e.respondWith(caches.match(req, { ignoreSearch: true }).then((hit) => hit || fetch(req).then((res) => save(req, res))));
  }
});
