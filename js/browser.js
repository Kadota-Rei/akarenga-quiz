/* アプリの中の画面（LINE・Instagram など）で開かれたとき、Safari や Chrome へ移ってもらう。
 * アプリの中だと、傾きのセンサーが使えなかったり、途中の記録が消えたりするため。
 *  1. 自動で移そうとする（1回だけ）  2. 移れなかったときのために、案内とボタンを出す
 * iPhone の「コードスキャナー」の画面は Safari と見分けられないことがあるので、タイトルに小さな案内も出す */
(() => {
  "use strict";
  const ua = navigator.userAgent;
  const url = location.origin + location.pathname; // 移った先で開くページ
  const params = new URLSearchParams(location.search);
  const isIOS = /iPhone|iPad|iPod/.test(ua);
  const isAndroid = /Android/.test(ua);
  const standalone = navigator.standalone === true || window.matchMedia("(display-mode: fullscreen), (display-mode: standalone)").matches;
  const isLine = /\bLine\//.test(ua);
  const isNamedApp = /FBAN|FBAV|FB_IAB|Instagram|Twitter|MicroMessenger|BytedanceWebview|musical_ly|TikTok|KAKAOTALK|Snapchat|Pinterest|YJApp|\bGSA\//i.test(ua);
  // 名前のわからないアプリ：Android は「; wv)」が付き、iPhone は「Safari/」が付かない
  const isWebView = (isAndroid && /; wv\)/.test(ua)) || (isIOS && !/Safari\//.test(ua));
  const inApp = !standalone && (isLine || isNamedApp || isWebView);

  function outsideUrl() {
    if (isLine) return `${url}?openExternalBrowser=1`; // LINE が用意している、外のブラウザで開く合図
    if (isAndroid) return `intent://${url.replace(/^https?:\/\//, "")}#Intent;scheme=${location.protocol.slice(0, -1)};action=android.intent.action.VIEW;category=android.intent.category.BROWSABLE;end`;
    const ios = /OS (\d+)_/.exec(ua);
    if (isIOS && ios && Number(ios[1]) >= 17) return `x-safari-${url}`; // iOS 17 から使える
    return "";
  }

  // 移ってきたあとは、URL に付けた合図を消す
  if (!inApp && params.has("openExternalBrowser")) history.replaceState(null, "", url);

  const $ = (id) => document.getElementById(id);
  const fresh = (() => { try { return !localStorage.getItem("handa-akarenga-quizrally-lang"); } catch (err) { return true; } })();
  if (isIOS && !standalone && !inApp && fresh && !/CriOS|FxiOS|EdgiOS/.test(ua)) $("safari-note").hidden = false; // はじめて開いた iPhone だけ
  if (!inApp) return;

  const target = outsideUrl();
  const open = $("btn-open-browser"), copy = $("btn-copy-url");
  $("open-browser").hidden = false;
  if (target) open.href = target; else open.hidden = true;
  $("open-browser-url").textContent = url.replace(/^https?:\/\//, "");
  copy.addEventListener("click", async () => {
    let ok = false;
    try { await navigator.clipboard.writeText(url); ok = true; } catch (err) {
      const box = document.createElement("textarea"); // 古い方法
      box.value = url;
      document.body.append(box);
      box.select();
      try { ok = document.execCommand("copy"); } catch (e) { /* 下の文で知らせる */ }
      box.remove();
    }
    copy.textContent = ok ? "コピーしました / Copied" : "上のURLを長押ししてください / Long-press the URL";
  });
  $("btn-stay").addEventListener("click", () => { $("open-browser").hidden = true; });

  // 自動で移るのは1回だけ（同じ画面をくり返し開かないように）
  let tried = params.has("openExternalBrowser");
  try { tried = tried || sessionStorage.getItem("open-browser") === "1"; sessionStorage.setItem("open-browser", "1"); } catch (err) { /* 保存できなくても続行 */ }
  if (target && !tried) setTimeout(() => { location.href = target; }, 300);
})();
