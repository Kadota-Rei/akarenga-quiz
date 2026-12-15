/**
 * 半田赤レンガ クイズラリー
 * タイトル → ルール説明 → 練習問題 → 本番5問（問題を見る → スポットで場所を確認 → 答える）→ 結果
 * スマホを左右に傾けてキープ（ホールド）すると選択肢が決まります。
 */
(() => {
  "use strict";

  const C = GAME_CONFIG;
  const STAGE_W = 844;     // iPhone 14 の横画面の幅
  const STAGE_H = 390;     // iPhone 14 の横画面の高さ
  const DEAD_ZONE = 0.2;   // この傾き（約12°）未満はどちらも選ばない
  const FULL_TILT = 0.5;   // この傾き（約30°）でトロッコが最大まで傾く
  const SMOOTHING = 0.25;  // 傾きのなめらかさ（0〜1）
  const MAX_ANGLE = 16;    // トロッコの最大の傾き（度）
  const ARC_LENGTH = 2 * Math.PI * 18;
  const RANKING_KEY = "handa-akarenga-quizrally-ranking-v2";
  const LANG_KEY = "handa-akarenga-quizrally-lang";

  // ---------- 要素 ----------
  const $ = (id) => document.getElementById(id);
  const root = document.documentElement;
  const app = $("app");
  const screens = {
    title: $("screen-title"),
    rules: $("screen-rules"),
    game: $("screen-game"),
    result: $("screen-result"),
  };
  const game = screens.game;
  const el = {
    invert: $("chk-invert"),
    rulesImage: $("rules-image"),
    slider: $("slider"),
    countText: $("count-text"),
    question: $("question"),
    choice: { left: $("choice-left"), right: $("choice-right") },
    picImage: {
      left: $("pic-left").querySelector(".pic-image"),
      right: $("pic-right").querySelector(".pic-image"),
    },
    trolley: $("trolley"),
    judgeMark: $("judge-mark"),
    message: $("message"),
    spotTitle: $("spot-title"),
    spotDesc: $("spot-desc"),
    spotMap: $("spot-map"),
    resultTitle: $("result-title"),
    resultLine: $("result-line"),
    resultTime: $("result-time"),
    resultAccuracy: $("result-accuracy"),
    resultScore: $("result-score"),
    resultTrolley: $("result-trolley"),
    rankingList: $("ranking-list"),
    help: $("help"),
    helpNote: $("help-note"),
  };
  const ringSets = {
    rules: {
      left: screens.rules.querySelector('[data-ring="left"]'),
      right: screens.rules.querySelector('[data-ring="right"]'),
    },
    choice: {
      left: game.querySelector('.side-left [data-ring="left"]'),
      right: game.querySelector('.side-right [data-ring="right"]'),
    },
    ready: {
      left: game.querySelector('[data-ring="any"]'),
      right: game.querySelector('[data-ring="any"]'),
    },
  };

  // ---------- 状態 ----------
  const state = {
    tilt: 0,
    manualSide: null,
    hold: null,   // { mode, rings, side, start, onDecide }
    timer: null,  // { start, total }
    run: null,    // 1回のプレイの記録
    current: null, // 出題中の問題（左右を割り当て済み）
    timeouts: [],
  };

  // ---------- 画面サイズ：844×390 の舞台を画面いっぱいに拡大縮小 ----------
  function fitStage() {
    const scale = Math.min(window.innerWidth / STAGE_W, window.innerHeight / STAGE_H);
    app.style.setProperty("--scale", scale.toFixed(4));
  }
  window.addEventListener("resize", fitStage);
  window.addEventListener("orientationchange", () => setTimeout(fitStage, 200));
  fitStage();

  // ---------- 言語 ----------
  let lang = localStorage.getItem(LANG_KEY) === "en" ? "en" : "ja";
  function t(key, vars = {}) {
    const s = (TEXTS[lang] && TEXTS[lang][key]) ?? TEXTS.ja[key] ?? key;
    return s.replace(/\{(\w+)\}/g, (_, k) => (vars[k] ?? ""));
  }
  function applyLang() {
    root.lang = lang;
    root.classList.toggle("lang-ja", lang === "ja");
    root.classList.toggle("lang-en", lang === "en");
    document.querySelectorAll("[data-text]").forEach((n) => { n.textContent = t(n.dataset.text); });
    document.querySelectorAll("[data-label]").forEach((n) => { n.setAttribute("aria-label", t(n.dataset.label)); });
    el.rulesImage.src = ASSETS.rules[lang];
    el.rulesImage.alt = t("rulesAlt");
    document.title = t("pageTitle");
  }
  function setLang(next) {
    lang = next;
    try { localStorage.setItem(LANG_KEY, lang); } catch (err) { /* 保存できなくても続行 */ }
    applyLang();
  }

  // ---------- 画像の読み込み ----------
  // 置いてある画像だけ <html> に has-○○ を付けて使う
  Object.entries(ASSETS.optional).forEach(([key, src]) => {
    const img = new Image();
    img.onload = () => root.classList.add(`has-${key}`);
    img.src = src;
  });
  [...ASSETS.trolley, ...QUESTIONS.flatMap((q) => [q.map, q.images && q.images.correct, q.images && q.images.wrong])]
    .filter(Boolean)
    .forEach((src) => { new Image().src = src; });

  // ---------- 画面切り替え・タイマー類 ----------
  function showScreen(name) {
    Object.values(screens).forEach((s) => s.classList.remove("is-active"));
    screens[name].classList.add("is-active");
  }
  function setMode(mode) { game.dataset.mode = mode; }
  function later(fn, ms) { state.timeouts.push(setTimeout(fn, ms)); }
  function clearLater() { state.timeouts.forEach(clearTimeout); state.timeouts = []; }

  // ---------- 傾きセンサー ----------
  function screenAngle() {
    if (screen.orientation && typeof screen.orientation.angle === "number") return screen.orientation.angle;
    return typeof window.orientation === "number" ? window.orientation : 0;
  }

  /** deviceorientation から「画面の右側が下がった量」（-1〜1）を求める。横画面の向きにも対応 */
  function onOrientation(e) {
    if (e.beta == null || e.gamma == null) return;
    const b = (e.beta * Math.PI) / 180;
    const g = (e.gamma * Math.PI) / 180;
    const angle = ((screenAngle() % 360) + 360) % 360;
    let raw;
    if (angle === 90) raw = Math.sin(b);
    else if (angle === 270) raw = -Math.sin(b);
    else if (angle === 180) raw = -Math.cos(b) * Math.sin(g);
    else raw = Math.cos(b) * Math.sin(g);
    if (el.invert.checked) raw = -raw;
    state.tilt += (raw - state.tilt) * SMOOTHING;
    if (Math.abs(state.tilt) >= DEAD_ZONE) state.manualSide = null;
  }

  let sensorListening = false;
  async function requestSensorPermission() {
    if (!sensorListening) {
      window.addEventListener("deviceorientation", onOrientation);
      sensorListening = true;
    }
    const DOE = window.DeviceOrientationEvent;
    if (DOE && typeof DOE.requestPermission === "function") {
      try { return (await DOE.requestPermission()) === "granted"; } catch (err) { return false; }
    }
    return true;
  }

  async function tryLandscape() {
    try {
      if (root.requestFullscreen && !document.fullscreenElement) await root.requestFullscreen({ navigationUI: "hide" });
      if (screen.orientation && screen.orientation.lock) await screen.orientation.lock("landscape");
    } catch (err) { /* 未対応のブラウザでは何もしない */ }
  }

  function currentSide() {
    if (state.manualSide) return state.manualSide;
    if (state.tilt > DEAD_ZONE) return "right";
    if (state.tilt < -DEAD_ZONE) return "left";
    return null;
  }
  function currentLean() {
    if (state.manualSide) return state.manualSide === "left" ? -0.8 : 0.8;
    return Math.max(-1, Math.min(1, state.tilt / FULL_TILT));
  }

  /** トロッコを、傾けた側の車輪を軸にして傾ける */
  function setTrolleyLean(lean) {
    el.trolley.style.transformOrigin = lean >= 0 ? "88% 100%" : "12% 100%";
    el.trolley.style.transform = `rotate(${(lean * MAX_ANGLE).toFixed(2)}deg)`;
  }

  // ---------- 効果音 ----------
  let audioCtx = null;
  function beep(freqs, duration = 0.15, type = "square") {
    try {
      audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
      let time = audioCtx.currentTime;
      freqs.forEach((f) => {
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = type;
        osc.frequency.value = f;
        gain.gain.setValueAtTime(0.08, time);
        gain.gain.exponentialRampToValueAtTime(0.001, time + duration);
        osc.connect(gain).connect(audioCtx.destination);
        osc.start(time);
        osc.stop(time + duration);
        time += duration * 0.9;
      });
    } catch (err) { /* 音が出せない環境では無視 */ }
  }
  const sound = {
    tick: () => beep([880], 0.08),
    decide: () => beep([660, 990], 0.08, "triangle"),
    ok: () => beep([784, 988, 1319], 0.14, "triangle"),
    ng: () => beep([330, 220], 0.25, "sawtooth"),
    start: () => beep([523, 659, 784], 0.1, "triangle"),
  };

  // ---------- ホールド（傾けてキープで決定） ----------
  /** mode "choice"：左右どちらかを選ぶ / "any"：どちらに傾けても「進む」 */
  function startHold(mode, rings, onDecide) {
    state.manualSide = null;
    state.hold = { mode, rings, side: null, start: 0, onDecide };
    resetRings(rings);
  }
  function stopHold() {
    if (state.hold) resetRings(state.hold.rings);
    state.hold = null;
    el.choice.left.classList.remove("is-holding");
    el.choice.right.classList.remove("is-holding");
  }
  function resetRings(rings) {
    new Set([rings.left, rings.right]).forEach((r) => {
      r.classList.remove("is-show", "is-done");
      r.querySelector(".ring-arc").style.strokeDashoffset = ARC_LENGTH;
    });
  }

  function updateHold(now) {
    const h = state.hold;
    const side = currentSide();
    if (side !== h.side) {
      h.side = side;
      h.start = now;
      resetRings(h.rings);
      if (side) h.rings[side].classList.add("is-show");
      if (h.mode === "choice") {
        el.choice.left.classList.toggle("is-holding", side === "left");
        el.choice.right.classList.toggle("is-holding", side === "right");
      }
    }
    if (!side) return;
    const progress = Math.min(1, (now - h.start) / C.holdMs);
    h.rings[side].querySelector(".ring-arc").style.strokeDashoffset = (ARC_LENGTH * (1 - progress)).toFixed(2);
    if (progress >= 1) {
      h.rings[side].classList.add("is-done");
      state.hold = null;
      sound.decide();
      setTimeout(() => resetRings(h.rings), 350);
      h.onDecide(side, now);
    }
  }

  // ---------- 毎フレームの処理 ----------
  const LEAN_MODES = ["practice", "ready", "question"];
  function frame(now) {
    if (game.classList.contains("is-active") && LEAN_MODES.includes(game.dataset.mode)) {
      setTrolleyLean(currentLean());
    }
    if (state.timer) updateTimer(now);
    if (state.hold && el.help.hidden) updateHold(now);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  // ---------- 時間制限（スライダー） ----------
  function setSlider(p) { el.slider.style.setProperty("--p", p.toFixed(4)); }
  function startTimer() {
    state.timer = { start: performance.now(), total: C.timeLimit * 1000, lastSec: null };
  }
  function elapsedMs(now = performance.now()) {
    return state.timer ? Math.min(state.timer.total, now - state.timer.start) : 0;
  }
  function updateTimer(now) {
    const tm = state.timer;
    const remain = tm.total - elapsedMs(now);
    setSlider(remain / tm.total);
    const sec = Math.ceil(remain / 1000);
    if (sec !== tm.lastSec) {
      tm.lastSec = sec;
      if (sec <= 3 && sec > 0) sound.tick();
    }
    if (remain <= 0) {
      state.timer = null;
      stopHold();
      judge(null, tm.total); // 時間切れ → 強制的に不正解
    }
  }

  // ---------- クイズ画面の部品 ----------
  function trolleySrc(misses) {
    return ASSETS.trolley[Math.max(0, ASSETS.trolley.length - 1 - misses)];
  }

  function resetStage() {
    game.classList.remove("is-ok", "is-ng");
    el.judgeMark.className = "judge-mark";
    el.message.className = "frame message";
    ["left", "right"].forEach((s) => {
      el.choice[s].className = "choice-sign";
      el.choice[s].disabled = false;
    });
    setTrolleyLean(0);
  }

  function setChoices(left, right, leftImg, rightImg) {
    el.choice.left.querySelector(".choice-text").textContent = left;
    el.choice.right.querySelector(".choice-text").textContent = right;
    const showPics = Boolean(leftImg && rightImg);
    game.classList.toggle("has-pics", showPics);
    if (showPics) {
      el.picImage.left.src = leftImg;
      el.picImage.right.src = rightImg;
    }
  }

  function lockChoices(side) {
    ["left", "right"].forEach((s) => {
      el.choice[s].disabled = true;
      el.choice[s].classList.remove("is-holding");
      el.choice[s].classList.toggle("is-selected", s === side);
      el.choice[s].classList.toggle("is-dim", Boolean(side) && s !== side);
    });
  }

  function showFeedback(kind, text) {
    const ok = kind === "ok";
    game.classList.add(ok ? "is-ok" : "is-ng");
    el.judgeMark.className = `judge-mark ${ok ? "is-ok" : "is-ng"}`;
    el.message.textContent = text;
    el.message.classList.add(kind === "timeup" ? "is-timeup-text" : ok ? "is-ok-text" : "is-ng-text");
    ok ? sound.ok() : sound.ng();
  }

  // ---------- 流れ：タイトル ----------
  function goTitle() {
    clearLater();
    state.timer = null;
    stopHold();
    screens.title.dataset.step = "start";
    showScreen("title");
  }

  // ---------- ルール説明 ----------
  function showRules() {
    clearLater();
    showScreen("rules");
    startHold("any", ringSets.rules, () => later(startPractice, 300));
  }

  function openHelp(note = "") {
    el.helpNote.textContent = note;
    el.help.hidden = false;
  }

  // ---------- 練習問題 ----------
  function startPractice() {
    clearLater();
    stopHold();
    const p = PRACTICE[lang] || PRACTICE.ja;
    setMode("practice");
    resetStage();
    el.trolley.src = trolleySrc(0);
    el.countText.textContent = t("tutorial");
    el.question.textContent = p.question;
    setChoices(p.left, p.right);
    setSlider(1);
    el.message.textContent = t("practiceMsg");
    showScreen("game");
    startHold("choice", ringSets.choice, (side) => {
      lockChoices(side);
      setMode("feedback");
      if (side === PRACTICE.correctSide) {
        showFeedback("ok", t("practiceOk"));
        later(showReady, C.feedbackMs);
      } else {
        showFeedback("ng", t("practiceNg"));
        later(startPractice, C.feedbackMs);
      }
    });
  }

  // ---------- 本番前の案内 ----------
  function showReady() {
    clearLater();
    stopHold();
    setMode("ready");
    resetStage();
    el.trolley.src = trolleySrc(0);
    el.message.textContent = t("ready1");
    showScreen("game");
    later(() => {
      el.message.textContent = t("ready2", { total: QUESTIONS.length });
      startHold("any", ringSets.ready, () => {
        sound.start();
        later(startRun, 300);
      });
    }, 2200);
  }

  // ---------- 本番 ----------
  function startRun() {
    state.run = { index: 0, correct: 0, misses: 0, answerMs: 0, score: 0 };
    showQuestionPreview();
  }

  /** 問題と選択肢を見せる（まだ時間は進まない）→「マップを確認してみよう！」 */
  function showQuestionPreview() {
    clearLater();
    stopHold();
    const r = state.run;
    const q = QUESTIONS[r.index];
    const text = q[lang] || q.ja;
    const correctSide = Math.random() < 0.5 ? "left" : "right";
    const imgs = q.images || {};
    const pick = (side, a, b) => (side === correctSide ? a : b);
    state.current = { q, text, correctSide };

    setMode("preview");
    resetStage();
    el.trolley.src = trolleySrc(r.misses);
    el.countText.textContent = t("qCount", { n: r.index + 1, total: QUESTIONS.length });
    el.question.textContent = t("qPrefix", { n: r.index + 1 }) + text.question;
    setChoices(
      pick("left", text.correct, text.wrong),
      pick("right", text.correct, text.wrong),
      pick("left", imgs.correct, imgs.wrong),
      pick("right", imgs.correct, imgs.wrong),
    );
    setSlider(1);
    showScreen("game");
  }

  /** スポット：ヒントのある場所をマップで確認 */
  function showSpot() {
    if (game.dataset.mode !== "preview") return;
    const { q, text } = state.current;
    el.spotTitle.textContent = t("spotTitle", { n: state.run.index + 1 });
    el.spotDesc.textContent = text.spot || "";
    el.spotMap.src = q.map;
    setMode("spot");
  }

  /** 「到着した！」→ 回答スタート（ここから10秒） */
  function startAnswer() {
    if (game.dataset.mode !== "spot") return;
    setMode("question");
    el.message.textContent = t("answerMsg");
    startTimer();
    startHold("choice", ringSets.choice, (side, now) => {
      const used = elapsedMs(now);
      state.timer = null;
      judge(side, used);
    });
  }

  /** 答え合わせ。side が null なら時間切れ */
  function judge(side, usedMs) {
    const r = state.run;
    setMode("feedback");
    lockChoices(side);
    r.answerMs += usedMs;
    if (side && side === state.current.correctSide) {
      const remainSec = (C.timeLimit * 1000 - usedMs) / 1000;
      r.correct++;
      r.score += C.scoreCorrect + Math.round(remainSec * C.scorePerSecond);
      showFeedback("ok", t("correct"));
    } else {
      r.misses++;
      el.trolley.src = trolleySrc(r.misses);
      showFeedback(side ? "ng" : "timeup", t(side ? "wrong" : "timeUp"));
    }
    r.index++;
    later(() => (r.index >= QUESTIONS.length ? showResult() : showQuestionPreview()), C.feedbackMs);
  }

  // ---------- ランキング ----------
  function loadRanking() {
    try {
      const data = JSON.parse(localStorage.getItem(RANKING_KEY) || "[]");
      return Array.isArray(data) ? data : [];
    } catch (err) { return []; }
  }
  function addRecord(record) {
    const list = loadRanking();
    list.push(record);
    list.sort((a, b) => b.score - a.score || a.date - b.date);
    const top = list.slice(0, C.rankingSize);
    try { localStorage.setItem(RANKING_KEY, JSON.stringify(top)); } catch (err) { /* 保存できなくても続行 */ }
    return top;
  }
  const fmt = (n) => n.toLocaleString("ja-JP");

  // ---------- 結果 ----------
  function showResult() {
    clearLater();
    stopHold();
    const r = state.run;
    const total = QUESTIONS.length;
    const record = { score: r.score, correct: r.correct, date: Date.now() };
    const list = addRecord(record);

    const titleKey = r.correct === total ? "resultPerfect" : r.correct * 2 >= total ? "resultGood" : "resultTry";
    screens.result.classList.toggle("is-good", r.correct * 2 >= total);
    el.resultTitle.textContent = t(titleKey);
    el.resultLine.innerHTML = t("resultLine", { n: r.correct, total });
    el.resultTime.textContent = t("answerTime", { s: (r.answerMs / 1000).toFixed(1) });
    el.resultAccuracy.textContent = t("accuracy", { s: Math.round((r.correct / total) * 100) });
    el.resultScore.textContent = t("points", { s: fmt(r.score) });
    el.resultTrolley.src = trolleySrc(r.misses);

    el.rankingList.innerHTML = "";
    for (let i = 0; i < C.rankingSize; i++) {
      const item = list[i];
      const li = document.createElement("li");
      li.textContent = t("rankLine", { r: i + 1, s: fmt(item ? item.score : 0) });
      if (item && item.date === record.date) li.classList.add("is-current");
      el.rankingList.appendChild(li);
    }
    showScreen("result");
    sound.ok();
  }

  // ---------- 操作 ----------
  function manualSelect(side) {
    if (state.hold) state.manualSide = side;
  }

  $("btn-start").addEventListener("click", () => { screens.title.dataset.step = "lang"; });
  $("btn-lang-ja").addEventListener("click", () => { setLang("ja"); screens.title.dataset.step = "next"; });
  $("btn-lang-en").addEventListener("click", () => { setLang("en"); screens.title.dataset.step = "next"; });
  $("btn-next").addEventListener("click", async () => {
    const granted = await requestSensorPermission(); // iOS の許可ダイアログはタップ直後に出す必要がある
    tryLandscape();
    showRules();
    if (!granted) openHelp(t("sensorNg"));
  });
  $("btn-help").addEventListener("click", () => openHelp());
  $("btn-help-close").addEventListener("click", () => { el.help.hidden = true; });
  $("btn-map").addEventListener("click", showSpot);
  $("btn-arrived").addEventListener("click", startAnswer);
  $("btn-title").addEventListener("click", goTitle);
  $("btn-retry").addEventListener("click", showReady);
  el.choice.left.addEventListener("click", () => manualSelect("left"));
  el.choice.right.addEventListener("click", () => manualSelect("right"));
  // ルール説明・本番前は画面のタップでも進める（センサーが使えない人向け）
  screens.rules.addEventListener("click", (e) => { if (!e.target.closest("button")) manualSelect("left"); });
  game.addEventListener("click", (e) => { if (game.dataset.mode === "ready" && !e.target.closest("button")) manualSelect("left"); });
  document.addEventListener("keydown", (e) => {
    if (e.key === "ArrowLeft") manualSelect("left");
    else if (e.key === "ArrowRight") manualSelect("right");
  });

  applyLang();
})();
