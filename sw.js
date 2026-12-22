/* オフライン用：一度読み込んだら、電波がなくても遊べるようにファイルを保存しておく。
 * 画像や音を差し替えたら、VERSION の数字を 1 つ上げてください（古い保存分が入れ替わります）。
 * HTML・CSS・JS は電波があれば毎回最新を読むので、上げなくても反映されます。 */
const VERSION = "v5";
const CACHE = "akarenga-quiz-" + VERSION;
const FILES = [
  "./",
  "manifest.webmanifest",
  "audio/bgm-quiz.m4a",
  "audio/bgm-title.m4a",
  "audio/jingle-fail.mp3",
  "audio/jingle-success.mp3",
  "audio/se-button-quiz.mp3",
  "audio/se-button-title.mp3",
  "audio/se-correct.mp3",
  "audio/se-wrong.mp3",
  "css/style.css",
  "images/choices/arch-beam.png",
  "images/choices/stairs-brick.png",
  "images/choices/stairs-wood.png",
  "images/choices/t-beam.png",
  "images/choices/wall-brace.png",
  "images/choices/wall-brick.png",
  "images/choices/wall-bullets.png",
  "images/choices/wall-opening-arch.png",
  "images/choices/wall-opening-square.png",
  "images/choices/wall-soot.png",
  "images/icons/apple-touch-icon.png",
  "images/icons/icon-192.png",
  "images/icons/icon-512.png",
  "images/maps/map-00.png",
  "images/maps/map-01.png",
  "images/maps/map-02.png",
  "images/maps/map-03.png",
  "images/maps/map-04.png",
  "images/maps/map-05.png",
  "images/rules/rules-en.jpg",
  "images/rules/rules-ja.jpg",
  "images/trolley/trolley-0.png",
  "images/trolley/trolley-1.png",
  "images/trolley/trolley-2.png",
  "images/trolley/trolley-3.png",
  "images/trolley/trolley-4.png",
  "images/trolley/trolley-5.png",
  "images/ui/btn-english.png",
  "images/ui/btn-help.png",
  "images/ui/btn-japanese.png",
  "images/ui/btn-next-en.png",
  "images/ui/btn-next.png",
  "images/ui/btn-start-en.png",
  "images/ui/btn-start.png",
  "images/ui/frame-question.png",
  "images/ui/guide-permission.jpg",
  "images/ui/mark-ng.png",
  "images/ui/mark-ok.png",
  "images/ui/panel.png",
  "images/ui/sign-hanging.png",
  "images/ui/sign-left.png",
  "images/ui/sign-picture.png",
  "images/ui/sign-right.png",
  "images/ui/slider-marker.png",
  "images/ui/title-bg.jpg",
  "index.html",
  "js/config.js",
  "js/main.js",
  "js/quiz-data.js",
  "js/texts.js",
];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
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
