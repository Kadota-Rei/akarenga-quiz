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
  const SE_WAIT_MS = 600;  // 効果音がすぐ鳴らせないとき、これ以上遅れるなら鳴らさない
  const MAX_OFFSET = 0.1;  // 最初の角度として覚えられる最大の傾き（約6°）
  const CENTER_ZONE = 0.12; // 最初の角度からこの範囲（約7°）に入ったら「まっすぐに戻った」とみなす
  const CENTER_STRONG_MS = 2000; // 案内を出してからこの時間戻らなかったら、案内を大きく光らせて強調する
  const CENTER_MS = 120;   // まっすぐがこの時間つづいたら、傾きの判定を始める（通りすぎただけでは始めない）
  const MAX_ANGLE = 16;    // トロッコの最大の傾き（度）
  const ARC_LENGTH = 2 * Math.PI * 18;
  const RANKING_KEY = "handa-akarenga-quizrally-ranking-v2";
  const LANG_KEY = "handa-akarenga-quizrally-lang";
  const MUTE_KEY = "handa-akarenga-quizrally-muted";
  const PROGRESS_KEY = "handa-akarenga-quizrally-progress-v1"; // 途中の記録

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
    resultCount: $("result-count"),
    resultTrolley: $("result-trolley"),
    rankingList: $("ranking-list"),
    help: $("help"),
    explainHead: $("explain-head"),
    explainBody: $("explain-body"),
    explainPhoto: $("explain-photo"),
    explainNext: $("btn-explain-next"),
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
    offset: 0,         // 最初の角度（基準）
    baseAsked: 0,      // 最初の角度を測り始めた時刻
    baseSamples: null, // 最初の角度を測っている間だけ配列
    angle: null,       // 画面の向き
    hasSensor: false,
    lastSide: null,
    manualSide: null,
    hold: null,   // { mode, rings, side, start, onDecide }
    timer: null,  // { start, total }
    run: null,    // 1回のプレイの記録
    current: null, // 出題中の問題（左右を割り当て済み）
    timeouts: [],
  };

  // ---------- 画面サイズ：844×390 の舞台を拡大縮小 ----------
  // 文字・ボタン・看板は、内側カメラ（ノッチ）や画面の丸い角、下の横棒に重ならない「安全な範囲」に収める。
  // 背景（線路・暗い幕・色）は、そのまわりの余白（stage の l / t / r / b）まで広げて、画面いっぱいに見せる
  const stage = { l: 0, t: 0, r: 0, b: 0 };
  const safeProbe = document.createElement("div"); // CSS の env(safe-area-inset-*) を読み取るための、見えない箱
  safeProbe.className = "safe-probe";
  document.body.append(safeProbe);
  function fitStage() {
    const W = window.innerWidth, H = window.innerHeight;
    const pad = getComputedStyle(safeProbe);
    const safe = { l: parseFloat(pad.paddingLeft) || 0, t: parseFloat(pad.paddingTop) || 0, r: parseFloat(pad.paddingRight) || 0, b: parseFloat(pad.paddingBottom) || 0 };
    const place = (l, t, r, b) => { // 範囲の真ん中に、入るいちばん大きいサイズで置く
      const w = W - l - r, h = H - t - b;
      const k = Math.min(w / STAGE_W, h / STAGE_H);
      return { k, x: l + (w - STAGE_W * k) / 2, y: t + (h - STAGE_H * k) / 2 };
    };
    const bleed = (node, p) => { // 舞台の端から画面の端までの長さ（舞台の中での px）
      const v = { l: p.x / p.k, t: p.y / p.k, r: (W - p.x) / p.k - STAGE_W, b: (H - p.y) / p.k - STAGE_H };
      Object.keys(v).forEach((side) => { v[side] = Math.max(0, v[side]); node.style.setProperty(`--b${side}`, `${v[side].toFixed(2)}px`); });
      return v;
    };
    const main = place(safe.l, safe.t, safe.r, safe.b);
    app.style.transform = `translate(${main.x.toFixed(2)}px, ${main.y.toFixed(2)}px) scale(${main.k.toFixed(4)})`;
    Object.assign(stage, bleed(app, main));

    // タイトルと結果は、もともと端に何も置いていないので、画面いっぱいの大きさのまま使う
    const full = place(0, 0, 0, 0);
    [["title", 100], ["result", 70]].forEach(([name, room]) => { // room = 端から部品までの空き
      const p = Math.max(safe.l, safe.r) <= full.x + room * full.k ? full : main;
      const node = $(`screen-${name}`);
      node.style.transform = `translate(${((p.x - main.x) / main.k).toFixed(2)}px, ${((p.y - main.y) / main.k).toFixed(2)}px) scale(${(p.k / main.k).toFixed(4)})`;
      bleed(node, p);
    });
  }
  window.addEventListener("resize", fitStage);
  window.addEventListener("orientationchange", () => [200, 600].forEach((ms) => setTimeout(fitStage, ms))); // 向きを変えた直後は、古い値が返ることがある
  window.addEventListener("load", fitStage);
  fitStage();

  // ---------- 文字：枠に入るいちばん大きいサイズにする ----------
  // CSS の font-size を上限として、はみ出すときだけ 1px ずつ小さくする
  const MIN_FONT = 12;
  const fitTargets = new Set();
  let fitQueued = false;
  function setText(node, text) {
    let span = node.querySelector(":scope > .fit");
    if (!span) {
      span = document.createElement("span");
      span.className = "fit";
      node.replaceChildren(span);
      fitTargets.add(node);
    }
    fillText(span, text);
    queueFit();
  }
  // ふりがな：{漢字|かんじ} を入れる。<ruby> は使わない（iPhone の Safari では、ふりがなの分だけ行が高くなり、枠に入れるために文字全体が小さくなるため）
  const RUBY = /\{([^{}|]+)\|([^{}|]+)\}/g;
  const plainText = (text) => text.replace(RUBY, "$1");
  function fillText(node, text) {
    node.textContent = "";
    let from = 0;
    for (const m of text.matchAll(RUBY)) {
      const ruby = document.createElement("span");
      const rt = document.createElement("span");
      ruby.className = "ruby";
      rt.className = "rt";
      rt.setAttribute("aria-hidden", "true");
      rt.textContent = m[2];
      ruby.append(m[1], rt);
      node.append(text.slice(from, m.index), ruby);
      from = m.index + m[0].length;
    }
    node.append(text.slice(from));
    node.classList.toggle("has-ruby", from > 0);
  }
  function queueFit() {
    if (fitQueued) return;
    fitQueued = true;
    queueMicrotask(() => { fitQueued = false; fitTargets.forEach(fitOne); }); // 画面に出る前に終わる
  }
  function fitOne(node) {
    if (!node.offsetWidth) return; // 隠れている間は測れない（表示するときにもう一度呼ばれる）
    const span = node.firstElementChild;
    node.style.fontSize = "";
    if (!span) return; // 言語の切り替えで、文字だけに戻っているとき
    const cs = getComputedStyle(node);
    const w = node.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    const h = node.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
    let size = parseFloat(cs.fontSize);
    while (size > MIN_FONT && (span.offsetHeight > h + 1 || span.offsetWidth > w + 1 || span.scrollWidth > w + 1)) {
      size -= 1;
      node.style.fontSize = `${size}px`;
    }
  }

  // ---------- 言語 ----------
  let lang = localStorage.getItem(LANG_KEY) === "en" ? "en" : "ja";
  function t(key, vars = {}) {
    const s = (TEXTS[lang] && TEXTS[lang][key]) ?? TEXTS.ja[key] ?? key;
    return s.replace(/\{(\w+)\}/g, (all, k) => (vars[k] ?? all));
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

  // ---------- 画面切り替え・タイマー類 ----------
  function showScreen(name) {
    Object.values(screens).forEach((s) => s.classList.remove("is-active"));
    screens[name].classList.add("is-active");
    queueFit();
    app.dataset.screen = name;
    keepAwake(name === "rules" || name === "game");
  }

  // ---------- 画面が勝手に消えないようにする（移動中や解説を読んでいる間） ----------
  // 対応していないブラウザでは何もしない。アプリを切り替えると自動で解除されるので、戻ったときに頼みなおす
  const awake = { want: false, lock: null, asking: false, touchedAt: 0 };
  async function askAwake() {
    if (!awake.want || awake.lock || awake.asking || document.hidden || !navigator.wakeLock) return;
    awake.asking = true;
    try {
      const lock = await navigator.wakeLock.request("screen");
      lock.addEventListener("release", () => { if (awake.lock === lock) awake.lock = null; });
      awake.lock = lock;
      if (!awake.want) dropAwake(); // 頼んでいる間に、いらなくなった
    } catch (err) { /* 電池が少ないときなどは断られる。次にさわったときにまた頼む */ }
    awake.asking = false;
  }
  function dropAwake() {
    if (awake.lock) awake.lock.release().catch(() => {});
    awake.lock = null;
  }
  function keepAwake(on) {
    awake.want = on;
    awake.touchedAt = Date.now();
    on ? askAwake() : dropAwake();
  }
  ["pointerdown", "click"].forEach((type) => window.addEventListener(type, () => {
    awake.touchedAt = Date.now();
    askAwake();
  }, { passive: true, capture: true }));
  document.addEventListener("visibilitychange", askAwake);
  setInterval(() => { if (awake.lock && Date.now() - awake.touchedAt > C.awakeMinutes * 60000) dropAwake(); }, 15000);
  function setMode(mode) {
    // 暗い幕の指示は、必ず先に消す（前の問題の分が残っていると、次の問題の最初に一瞬だけ幕が出て「チカッ」とする）
    game.classList.remove("is-dimmed");
    game.dataset.mode = mode;
    app.dataset.mode = mode;
    queueFit();
  }
  function later(fn, ms) { state.timeouts.push(setTimeout(fn, ms)); }
  function clearLater() { state.timeouts.forEach(clearTimeout); state.timeouts = []; }

  // ---------- 傾きセンサー ----------
  function screenAngle() {
    if (screen.orientation && typeof screen.orientation.angle === "number") return screen.orientation.angle;
    return typeof window.orientation === "number" ? window.orientation : 0;
  }

  /**
   * deviceorientation から「画面の右側が下がった量」（-1〜1）を求める。横画面の向きにも対応。
   * sinβ・cosβsinγ は「重力の向き」を画面の座標で表した値なので、スマホを立てて持っても
   * 角度の表し方が切り替わる瞬間に値が飛ばない。
   */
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
    if (el.invert.checked && !el.invert.closest("label").hidden) raw = -raw;
    if (!state.hasSensor) state.tilt = raw; // 最初の1回は、すぐ今の角度に合わせる
    state.hasSensor = true;
    if (state.angle !== null && state.angle !== angle) state.offset = 0; // 左右を持ちかえたら、水平を基準にする
    state.angle = angle;
    if (state.baseSamples) addBaseSample(raw);
    const wasLevel = Math.abs(state.tilt) < DEAD_ZONE;
    state.tilt += (raw - state.offset - state.tilt) * SMOOTHING;
    // タップで選んだあとに、あらためて傾けたら傾きを優先する（はじめから傾いていたときは、タップを優先）
    if (wasLevel && Math.abs(state.tilt) >= DEAD_ZONE) state.manualSide = null;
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

  /**
   * 最初の角度（基準）を覚える：ルール説明に入ったときの持ち方を「まっすぐ」とし、最後までこの角度を基準にする。
   * 問題のたびに合わせ直すと、傾けたまま次の問題に入ったとき、傾いた角度が「まっすぐ」になってしまうため。
   * 大きく傾いているとき（約6°をこえる）は、水平を基準にする。
   */
  function rememberBase() { state.baseSamples = []; state.baseAsked = performance.now(); }
  function addBaseSample(raw) {
    state.baseSamples.push(raw);
    if (state.baseSamples.length < 10) return;
    const avg = state.baseSamples.reduce((a, b) => a + b) / state.baseSamples.length;
    state.baseSamples = null;
    state.offset = Math.abs(avg) <= MAX_OFFSET ? avg : 0;
    state.tilt = raw - state.offset;
  }

  /** いま傾けている側。一度選んだ側は少し戻しても外れにくくして、ホールドが途切れないようにする */
  function currentSide() {
    if (state.manualSide) return state.manualSide;
    const keep = (side) => (state.lastSide === side ? DEAD_ZONE * 0.7 : DEAD_ZONE);
    let side = null;
    if (state.tilt > keep("right")) side = "right";
    else if (state.tilt < -keep("left")) side = "left";
    state.lastSide = side;
    return side;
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

  // ---------- 音（BGM・効果音） ----------
  // Web Audio で鳴らす。スマホは最初のタップまで音が出せないので、タップされたら鳴らし始める
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  const audioCtx = AudioCtx ? new AudioCtx() : null;
  const buffers = {};
  // すべての音はここを通る（音を消すボタンで 0 にする）
  const master = audioCtx ? audioCtx.createGain() : null;
  let muted = localStorage.getItem(MUTE_KEY) === "1";
  if (master) {
    master.gain.value = muted ? 0 : 1;
    master.connect(audioCtx.destination);
  }
  function setMuted(next) {
    muted = next;
    try { localStorage.setItem(MUTE_KEY, muted ? "1" : "0"); } catch (err) { /* 保存できなくても続行 */ }
    if (master) master.gain.setTargetAtTime(muted ? 0 : 1, audioCtx.currentTime, 0.05);
    const btn = $("btn-sound");
    btn.classList.toggle("is-muted", muted);
    btn.setAttribute("aria-label", t(muted ? "soundOn" : "soundOff"));
  }
  const bgm = { name: null, source: null, gain: null };
  let wantedBgm = null;

  let pendingSe = null; // まだ鳴らせなかった効果音（鳴らせるようになったらすぐ鳴らす）

  /** 音のデータを鳴らせる形にする（name は ASSETS.audio の名前） */
  function decodeSound(name, data) {
    if (!audioCtx) return Promise.resolve();
    return new Promise((ok, ng) => audioCtx.decodeAudioData(data, ok, ng))
      .then((buf) => { buffers[name] = buf; playWaiting(); });
  }

  // iPhone の Safari は、ホーム画面から戻ると「running（再生中）」と言いながら音が止まったままのことがある
  // （WebKit の不具合 263627）。状態の名前だけを信じず、音の時計（currentTime）が進んでいるかも見る
  const clock = { used: false, stuck: false, restarting: false, time: 0, at: 0, misses: 0 };
  const audioReady = () => !!audioCtx && audioCtx.state === "running" && !clock.stuck;

  /** 音のしくみを一度止めて、入れ直す。返事が来ないことがあるので、待つ時間に上限をつける */
  async function restartAudio() {
    if (!audioCtx || clock.restarting || document.hidden) return;
    clock.restarting = true;
    const limit = (job, ms) => Promise.race([job.catch(() => {}), new Promise((ok) => setTimeout(ok, ms))]);
    await limit(audioCtx.suspend(), 500);
    if (!document.hidden) await limit(audioCtx.resume(), 1000);
    clock.time = audioCtx.currentTime;
    clock.at = performance.now();
    clock.misses = 0;
    clock.restarting = false;
  }

  /** 音の時計を見張る。止まっていたら入れ直し、進んでいたら待っている音を鳴らす */
  function watchClock() {
    if (audioCtx.state === "running") clock.used = true;
    const now = performance.now();
    if (!clock.used || clock.restarting || document.hidden || now - clock.at < 200) return;
    const moving = audioCtx.state === "running" && audioCtx.currentTime > clock.time;
    clock.time = audioCtx.currentTime;
    clock.at = now;
    if (moving) {
      clock.misses = 0;
      if (clock.stuck) { clock.stuck = false; playWaiting(); }
    } else if (++clock.misses >= 3) {
      clock.stuck = true;
      restartAudio();
    }
  }
  if (audioCtx) setInterval(watchClock, 250);

  /** 読み込みと音の許可がそろったら、待っている BGM・効果音を鳴らす */
  function playWaiting() {
    if (!audioReady()) return;
    if (wantedBgm && bgm.name !== wantedBgm) playBgm(wantedBgm);
    if (pendingSe && buffers[pendingSe.name]) {
      const { name, volume, at } = pendingSe;
      pendingSe = null;
      if (performance.now() - at < SE_WAIT_MS) playSe(name, volume);
    }
  }

  function unlockAudio() {
    if (!audioCtx) return;
    if (audioCtx.state === "running") {
      if (clock.stuck) restartAudio();
      else playWaiting();
      return;
    }
    // iOS は無音を1回鳴らすと確実に解除される。電話などで中断された状態（interrupted）からも再開する
    audioCtx.resume().then(playWaiting).catch(() => {});
    const s = audioCtx.createBufferSource();
    s.buffer = audioCtx.createBuffer(1, 1, 22050);
    s.connect(audioCtx.destination);
    s.start(0);
  }
  // どの操作で音が許可されるかはブラウザによって違うので、ひと通り見る（ボタンの処理より先に動くよう capture で登録）
  ["pointerdown", "pointerup", "touchend", "click", "keydown"].forEach((type) =>
    window.addEventListener(type, unlockAudio, { passive: true, capture: true }));
  if (audioCtx) audioCtx.addEventListener("statechange", playWaiting);
  document.addEventListener("visibilitychange", () => {
    if (!audioCtx) return;
    if (document.hidden) {
      if (clock.used) clock.stuck = true; // 戻ったあと、時計が進むのを確かめるまでは鳴らさない
      audioCtx.suspend().catch(() => {});
    } else if (clock.used) restartAudio();
  });

  function playSe(name, volume = C.seVolume) {
    if (!audioCtx) return;
    if (!buffers[name] || !audioReady()) {
      pendingSe = { name, volume, at: performance.now() };
      return;
    }
    const src = audioCtx.createBufferSource();
    const gain = audioCtx.createGain();
    src.buffer = buffers[name];
    gain.gain.value = volume;
    src.connect(gain).connect(master);
    src.start();
  }

  function stopBgm(fadeSec = 0.4) {
    if (!bgm.source) return;
    const { source, gain } = bgm;
    const now = audioCtx.currentTime;
    gain.gain.setValueAtTime(gain.gain.value, now);
    gain.gain.linearRampToValueAtTime(0, now + fadeSec);
    source.stop(now + fadeSec + 0.05);
    bgm.name = bgm.source = bgm.gain = null;
  }

  /** BGM を切り替える（同じ曲なら流し続ける）。null で止める */
  function playBgm(name) {
    wantedBgm = name;
    if (!audioCtx) return;
    if (bgm.name === name && bgm.source) return;
    stopBgm();
    if (!name || !buffers[name] || !audioReady()) return;
    const source = audioCtx.createBufferSource();
    const gain = audioCtx.createGain();
    source.buffer = buffers[name];
    source.loop = true;
    gain.gain.setValueAtTime(0, audioCtx.currentTime);
    gain.gain.linearRampToValueAtTime(C.bgmVolume, audioCtx.currentTime + 0.6);
    source.connect(gain).connect(master);
    source.start();
    Object.assign(bgm, { name, source, gain });
  }

  /** 残り3秒のカウント音（短い電子音） */
  function tick() {
    if (!audioReady()) return;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    const t0 = audioCtx.currentTime;
    osc.type = "square";
    osc.frequency.value = 880;
    gain.gain.setValueAtTime(0.06, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.08);
    osc.connect(gain).connect(master);
    osc.start(t0);
    osc.stop(t0 + 0.08);
  }

  /** タイトル・ルール説明の画面ならタイトル用、それ以外はクイズ用のボタン音 */
  function buttonSe() {
    const titleScene = screens.title.classList.contains("is-active") || screens.rules.classList.contains("is-active");
    // タイトル用の音は元の録音が小さいので、クイズ用と同じくらいの大きさにそろえる
    if (titleScene) playSe("buttonTitle", C.seVolume * C.titleSeBoost);
    else playSe("buttonQuiz");
  }

  const sound = {
    tick,
    ok: () => playSe("correct"),
    ng: () => playSe("wrong"),
  };

  // ---------- ロード画面：全部のファイルを読み終わってからタイトルを出す ----------
  const load = {
    box: $("loading"), text: $("load-text"), fill: $("load-fill"), note: $("load-note"), buttons: $("load-buttons"),
    done: new Set(),
    images: [], // 読み込んだ画像をここで持ち続ける（切り替えたときに、待たずにすぐ出せる）
  };
  const LOAD_PARALLEL = 6;       // 同時に読む数
  const LOAD_TRIES = 3;          // 1つのファイルを試す回数
  const LOAD_TIMEOUT_MS = 45000; // これ以上かかったらやり直す
  const LOAD_MIN_MS = 900;       // 一瞬で終わったときに、ちらついて見えないようにする

  function withTimeout(promise, ms) {
    return new Promise((ok, ng) => {
      const id = setTimeout(() => ng(new Error("timeout")), ms);
      promise.then((v) => { clearTimeout(id); ok(v); }, (err) => { clearTimeout(id); ng(err); });
    });
  }
  function loadImage(src) {
    return new Promise((ok, ng) => {
      const img = new Image();
      img.onload = () => {
        load.images.push(img);
        (img.decode ? img.decode().catch(() => {}) : Promise.resolve()).then(ok);
      };
      img.onerror = () => ng(new Error(src));
      img.src = src;
    });
  }
  function loadFile(src) {
    if (/\.(png|jpe?g|svg|webp)$/.test(src)) return loadImage(src);
    if (/\.woff2$/.test(src)) return document.fonts ? document.fonts.load('20px "Yusei Magic"', "あA").then(queueFit) : Promise.resolve();
    return fetch(src).then((res) => {
      if (!res.ok) throw new Error(src);
      return res.arrayBuffer();
    }).then((data) => {
      const entry = Object.entries(ASSETS.audio).find(([, path]) => path === src);
      return entry ? decodeSound(entry[0], data) : null;
    });
  }
  async function loadWithRetry(src) {
    for (let i = 1; ; i++) {
      try { await withTimeout(loadFile(src), LOAD_TIMEOUT_MS); return; }
      catch (err) {
        if (i >= LOAD_TRIES) throw err;
        await new Promise((r) => setTimeout(r, 600 * i));
      }
    }
  }
  function showLoadProgress() {
    const rate = load.done.size / PRELOAD_FILES.length;
    load.fill.style.transform = `scaleX(${rate})`;
    $("load-percent").textContent = `${Math.round(rate * 100)}%`;
  }

  async function startLoading() {
    const startedAt = performance.now();
    load.text.textContent = t("loading");
    load.note.textContent = t("loadingNote");
    load.box.classList.remove("is-ng");
    load.buttons.hidden = true;
    showLoadProgress();
    const queue = PRELOAD_FILES.filter((f) => !load.done.has(f));
    let failed = 0;
    const worker = async () => {
      while (queue.length) {
        const src = queue.shift();
        try { await loadWithRetry(src); load.done.add(src); showLoadProgress(); }
        catch (err) { failed++; }
      }
    };
    await Promise.all(Array.from({ length: LOAD_PARALLEL }, worker));
    if (failed) {
      load.text.textContent = t("loadingNg");
      load.note.textContent = "";
      load.box.classList.add("is-ng");
      load.buttons.hidden = false;
      return;
    }
    const rest = LOAD_MIN_MS - (performance.now() - startedAt);
    if (rest > 0) await new Promise((r) => setTimeout(r, rest));
    finishLoading();
  }
  function finishLoading() {
    load.box.classList.add("is-done");
    setTimeout(() => { load.box.hidden = true; }, 350);
    // オフライン用の保存（https か localhost のときだけ動く）
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
  }
  $("btn-load-retry").addEventListener("click", startLoading);
  $("btn-load-skip").addEventListener("click", finishLoading);

  // ---------- ホールド（傾けてキープで決定） ----------
  /** mode "choice"：左右どちらかを選ぶ / "any"：どちらに傾けても「進む」 */
  /**
   * スマホが最初の角度に戻るまで待ってから、傾きの判定を始める（傾けたまま次へ進んで、勝手に選ばれないように）。
   * note = 案内の文字を出す枠、onReady = 判定を始めるときの処理
   */
  function startHold(mode, rings, onDecide, { note = el.message, onReady = null } = {}) {
    state.manualSide = null;
    state.lastSide = null;
    state.hold = { mode, rings, side: null, start: 0, onDecide, note, onReady, waiting: true, since: null, asked: performance.now(), noteText: null };
    resetRings(rings);
  }
  /** まっすぐに戻るのを待つ。戻ったら true */
  function waitForCenter(h, now) {
    const centered = !state.baseSamples && Math.abs(state.tilt) < CENTER_ZONE;
    if (!centered) h.since = null;
    else if (h.since === null) h.since = now;
    const noSensor = !state.hasSensor && now - state.baseAsked > 1000; // 始めの1秒は、センサーが動き出すのを待つ
    // センサーがないとき・タップやキーで選んだときは待たない
    if (noSensor || state.manualSide || (centered && now - h.since >= CENTER_MS)) {
      h.waiting = false;
      endCenterNote(h);
      if (h.onReady) h.onReady();
      return true;
    }
    if (h.noteText !== null) h.note.classList.toggle("is-strong", now - h.notedAt > CENTER_STRONG_MS);
    else if (state.hasSensor && !centered && now - h.asked > 200) { // 傾いたままなら、案内を出す
      h.noteText = h.note.textContent;
      h.notedAt = now;
      setText(h.note, t("backToCenter"));
      h.note.classList.add("is-center-note");
    }
    return false;
  }
  function endCenterNote(h) {
    if (h.noteText === null) return;
    setText(h.note, h.noteText);
    h.note.classList.remove("is-center-note", "is-strong");
    h.noteText = null;
  }
  function stopHold() {
    if (state.hold) { resetRings(state.hold.rings); endCenterNote(state.hold); }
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
    if (h.waiting && !waitForCenter(h, now)) return;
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
      if (h.mode === "any") buttonSe();
      setTimeout(() => resetRings(h.rings), 350);
      h.onDecide(side, now);
    }
  }

  // ---------- 問題ごとの背景の写真 ----------
  // 写真は .claude/tools/make-bg.mjs で、ぼかしてある。写真の奥（入口や廊下の先）を、線路の奥に合わせて置く
  const ORANGE = "#f8a93c"; // style.css の --orange と同じ色
  const BG = { canvas: $("bg"), ctx: $("bg").getContext("2d"), images: {}, layers: [{ bg: null, a: 1 }], dirty: true, last: 0, fadeMs: 500 };
  QUESTIONS.forEach(({ bg }) => {
    if (!bg || BG.images[bg.src]) return;
    const img = BG.images[bg.src] = new Image();
    img.onload = () => { BG.dirty = true; };
    img.src = bg.src;
  });
  /** 背景を変える（null = いつものオレンジ）。前の背景の上に、フェードで重ねる */
  function setBackground(bg = null) {
    const top = BG.layers[BG.layers.length - 1];
    if ((top.bg && top.bg.src) === (bg && bg.src)) return;
    BG.layers.push({ bg, a: reducedMotion.matches ? 1 : 0 });
    BG.dirty = true;
  }
  const hasPhoto = () => Boolean(BG.layers[BG.layers.length - 1].bg);
  function drawBackground(now) {
    const B = BG;
    const dt = Math.min(50, now - B.last);
    B.last = now;
    if (!game.classList.contains("is-active")) return;
    const ratio = Math.min(2, (window.devicePixelRatio || 1) * (app.getBoundingClientRect().width / STAGE_W || 1));
    const left = -stage.l, top = -stage.t, wide = STAGE_W + stage.l + stage.r, tall = STAGE_H + stage.t + stage.b;
    const w = Math.round(wide * ratio), h = Math.round(tall * ratio);
    if (B.canvas.width !== w || B.canvas.height !== h) { B.canvas.width = w; B.canvas.height = h; B.dirty = true; }
    if (!B.dirty) return; // 変化がないときは描き直さない
    const newest = B.layers[B.layers.length - 1];
    newest.a = Math.min(1, newest.a + dt / B.fadeMs);
    if (newest.a >= 1) { B.layers = [newest]; B.dirty = false; }
    const c = B.ctx;
    c.setTransform(ratio, 0, 0, ratio, stage.l * ratio, stage.t * ratio);
    c.clearRect(left, top, wide, tall);
    B.layers.forEach(({ bg, a }) => {
      c.globalAlpha = a;
      const img = bg && B.images[bg.src];
      if (!img || !img.complete || !img.naturalWidth) { // 写真がないとき・読めなかったときは、いつもの色
        c.fillStyle = ORANGE;
        c.fillRect(left, top, wide, tall);
        return;
      }
      // (x, y) を (線路の中心, at) に合わせたまま、画面の端まで届く大きさにする
      const x = bg.x / 100, y = bg.y / 100, iw = img.naturalWidth, ih = img.naturalHeight;
      const k = Math.max((TRACK.cx - left) / (x * iw), (left + wide - TRACK.cx) / ((1 - x) * iw),
        (bg.at - top) / (y * ih), (top + tall - bg.at) / ((1 - y) * ih));
      c.drawImage(img, TRACK.cx - x * iw * k, bg.at - y * ih * k, iw * k, ih * k);
    });
    c.globalAlpha = 1;
  }

  // ---------- 線路：奥から手前へ流れて、走っている感じを出す ----------
  // 遠近法は「画面の y = 地平線 + F ÷ 奥行き z」。小さいほど手前で、トロッコの車輪は z = 0.68 の位置（style.css の .trolley-wrap）
  const TRACK = {
    canvas: $("track"),
    cx: 422, horizon: 118, F: 144, far: 9, near: 0.5,
    gauge: 85,        // z = 1 での、中心からレールまでの幅
    tieGap: 0.17,     // 枕木の間隔
    offset: 0, speed: 0, curve: 0, last: 0,
    tint: { ok: 0, ng: 0 }, // 背景の色の濃さ（0〜1）
  };
  TRACK.ctx = TRACK.canvas.getContext("2d");
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  function trackSpeed() {
    if (reducedMotion.matches) return 0;
    if (game.classList.contains("is-ok")) return 2.0;  // 正解：ぐんと加速
    if (game.classList.contains("is-ng")) return 0.12; // 不正解：ブレーキ
    return game.dataset.mode === "question" ? 1.05 : 0.7;
  }
  function drawTrack(now) {
    const T = TRACK;
    const dt = Math.min(0.05, (now - T.last) / 1000);
    T.last = now;
    // 隠れている画面（マップ・解説など）では描かない
    if (!game.classList.contains("is-active") || ["spot", "paused", "explain"].includes(game.dataset.mode)) return;

    const ratio = Math.min(2, (window.devicePixelRatio || 1) * (app.getBoundingClientRect().width / STAGE_W || 1));
    const left = -stage.l, top = -stage.t, wide = STAGE_W + stage.l + stage.r, tall = STAGE_H + stage.t + stage.b; // 画面いっぱいに描く
    const w = Math.round(wide * ratio), h = Math.round(tall * ratio);
    if (T.canvas.width !== w || T.canvas.height !== h) { T.canvas.width = w; T.canvas.height = h; }
    const c = T.ctx;
    c.setTransform(ratio, 0, 0, ratio, stage.l * ratio, stage.t * ratio);
    c.clearRect(left, top, wide, tall);
    const near = Math.min(T.near, T.F / (STAGE_H + stage.b + 16 - T.horizon)); // 線路が画面の下の端まで届く奥行き

    T.speed += (trackSpeed() - T.speed) * Math.min(1, dt * 5);
    T.offset += T.speed * dt;
    T.curve += (currentLean() * 13 - T.curve) * Math.min(1, dt * 6); // 傾けた側へ線路が曲がる

    // 背景の色（正解 = 緑、不正解 = ピンク）。style.css の --ok-bg / --ng-bg と同じ色
    [["ok", "200, 251, 200"], ["ng", "255, 204, 204"]].forEach(([k, rgb]) => {
      const goal = game.classList.contains(`is-${k}`) ? 1 : 0;
      const step = reducedMotion.matches ? 1 : dt / 0.22;
      T.tint[k] += Math.max(-step, Math.min(step, goal - T.tint[k]));
      if (T.tint[k] <= 0) return;
      c.fillStyle = `rgba(${rgb}, ${T.tint[k] * (hasPhoto() ? 0.72 : 1)})`; // 写真のときは、うっすら見えるように
      c.fillRect(left, top, wide, tall);
    });

    const X = (x, z) => T.cx + x / z + T.curve * (z > 1 ? (z - 1) * (z - 1) * 0.55 / (1 + z * 0.12) : 0);
    const Y = (z) => T.horizon + T.F / z;
    const strip = (x1, x2, z1, z2, steps = 1) => { // 地面に置いた帯
      c.beginPath();
      for (let i = 0; i <= steps; i++) { const z = z1 * (z2 / z1) ** (i / steps); c.lineTo(X(x1, z), Y(z)); }
      for (let i = steps; i >= 0; i--) { const z = z1 * (z2 / z1) ** (i / steps); c.lineTo(X(x2, z), Y(z)); }
      c.closePath();
      c.fill();
    };
    const fade = (z) => Math.max(0, Math.min(1, (6.5 - z) / 3.5)); // 遠くは薄く

    // 地面と砂利
    const ground = c.createLinearGradient(0, T.horizon + 14, 0, STAGE_H);
    ground.addColorStop(0, "rgba(150, 80, 20, 0)");
    ground.addColorStop(0.35, "rgba(150, 80, 20, 0.16)");
    ground.addColorStop(1, "rgba(150, 80, 20, 0.3)");
    c.fillStyle = ground;
    if (!hasPhoto()) c.fillRect(left, T.horizon, wide, STAGE_H + stage.b - T.horizon); // 写真の上では、線路の下だけ
    strip(-128, 128, near, T.far, 14);

    // 枕木（奥から順に）
    c.fillStyle = "#7a4520";
    const shift = T.offset % T.tieGap;
    for (let i = Math.ceil(T.far / T.tieGap); i >= 0; i--) {
      const z = near - 0.1 + i * T.tieGap - shift;
      if (z < near - 0.12 || z > T.far) continue;
      c.globalAlpha = fade(z);
      strip(-112, 112, Math.max(near * 0.6, z), z + 0.065);
    }
    // レール（黒っぽい鉄の上に、光る筋）
    c.globalAlpha = 1;
    const railColor = (rgb) => { // 遠くは薄く消す（曲がったとき、奥の先端が細い線になって見えないように）
      const g = c.createLinearGradient(0, Y(6.5), 0, Y(3));
      g.addColorStop(0, `rgba(${rgb}, 0)`);
      g.addColorStop(1, `rgba(${rgb}, 1)`);
      return g;
    };
    const iron = railColor("75, 69, 64"), shine = railColor("207, 198, 187");
    [-1, 1].forEach((d) => {
      c.fillStyle = iron; strip(d * T.gauge - 5, d * T.gauge + 5, near, T.far, 14);
      c.fillStyle = shine; strip(d * T.gauge - 1.6, d * T.gauge + 1.6, near, T.far, 14);
    });
  }

  // ---------- 「マップを確認してみよう！」のとき、周りから暗くする幕 ----------
  // CSS の transition だと、iPhone の Safari で始まりの1コマだけ全体が暗くなって「チカッ」とするので、毎コマ自分で描く。
  // ぼかした幕なので、小さく描いて引きのばせば十分（軽い）
  const DIM = {
    canvas: $("dim"), ctx: $("dim").getContext("2d"), image: null,
    t: 0, a: 0, last: 0,          // t = 縮み具合（0〜1）、a = 幕の濃さ（0〜1）
    cx: 422, cy: 349,             // ボタンの中心
    closeMs: 800, inMs: 150, outMs: 300, blur: 90, alpha: 0.42,
  };
  function drawDim(now) {
    const D = DIM;
    const dt = Math.min(50, now - D.last);
    D.last = now;
    const on = game.classList.contains("is-dimmed") && game.dataset.mode === "preview";
    if (on ? D.t >= 1 && D.a >= 1 : D.a <= 0) return; // 変化がないときは描き直さない
    if (reducedMotion.matches) { D.t = 1; D.a = on ? 1 : 0; }
    else if (on) { D.t = Math.min(1, D.t + dt / D.closeMs); D.a = Math.min(1, D.a + dt / D.inMs); }
    else { D.a = Math.max(0, D.a - dt / D.outMs); }
    if (!on && D.a <= 0) D.t = 0;

    const { width: w, height: h } = D.canvas;
    // 明るい長方形の大きさ（中心から端まで）。画面より大きいところから始めて、ボタンの形（横 350・縦 54）で縮んで消える
    const wide = STAGE_W + stage.l + stage.r, tall = STAGE_H + stage.t + stage.b;
    const startH = Math.max(D.cy + stage.t + 103, wide / 2 + 30);
    const shrink = (1 - (1 - D.t) ** 1.6) * (startH + 48);
    const soft = (x) => 1 / (1 + Math.exp(-1.7 * x)); // なめらかな境目（0〜1）
    const inside = (dist, half) => (half <= 0 ? 0 : soft((half - dist) / D.blur) - soft((-half - dist) / D.blur));
    const rows = (n, start, size, center, half) =>
      Array.from({ length: n }, (_, i) => inside(Math.abs(start + ((i + 0.5) / n) * size - center), half));
    const xs = rows(w, -stage.l, wide, D.cx, startH + 148 - shrink);
    const ys = rows(h, -stage.t, tall, D.cy, startH - shrink);
    D.image = D.image || D.ctx.createImageData(w, h);
    const px = D.image.data;
    for (let y = 0, i = 0; y < h; y++) {
      for (let x = 0; x < w; x++, i += 4) {
        px[i] = 30; px[i + 1] = 15; px[i + 2] = 0;
        px[i + 3] = 255 * D.alpha * D.a * (1 - xs[x] * ys[y]);
      }
    }
    D.ctx.putImageData(D.image, 0, 0);
  }

  // ---------- 毎フレームの処理 ----------
  const LEAN_MODES = ["practice", "ready", "question"];
  function frame(now) {
    if (game.classList.contains("is-active") && LEAN_MODES.includes(game.dataset.mode)) {
      setTrolleyLean(currentLean());
    }
    drawBackground(now);
    drawTrack(now);
    drawDim(now);
    if (state.timer) updateTimer(now);
    if (state.hold && el.help.hidden) updateHold(now);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  // ---------- 時間制限（スライダー） ----------
  function setSlider(p) { el.slider.style.setProperty("--p", p.toFixed(4)); }
  function startTimer() {
    state.timer = { start: performance.now(), total: C.timeLimit * 1000, lastSec: null };
    el.slider.classList.add("is-running");
  }
  function stopTimer() {
    state.timer = null;
    el.slider.classList.remove("is-running");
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
      stopTimer();
      stopHold();
      judge(null, tm.total); // 時間切れ → 強制的に不正解
    }
  }

  // ---------- クイズ画面の部品 ----------
  function trolleySrc(misses) {
    return ASSETS.trolley[Math.max(0, ASSETS.trolley.length - 1 - misses)];
  }

  const NG_MARK_MS = 800;    // 不正解の✕を見せる時間
  const NG_TROLLEY_MS = 1080; // ✕が消えきって、トロッコが変わり始めるまで
  const NG_EXTRA_MS = 500;   // 不正解のときは、びんが減るのを見せる分だけ長く待つ
  /** 不正解：トロッコがガタンと揺れ、前の姿から次の姿へフェードで変わる */
  function loseBottle(nextSrc) {
    const img = el.trolley;
    const before = img.getAttribute("src");
    img.src = nextSrc;
    if (reducedMotion.matches || before === nextSrc) return;
    const wrap = img.parentElement;
    // 前の姿を、いまのトロッコにぴったり重ねて（傾き・傾きの軸・揺れのタイミングも同じ）、消していく
    const old = new Image();
    old.src = before;
    old.className = "trolley trolley-layer";
    old.style.cssText = img.style.cssText;
    old.setAttribute("aria-hidden", "true");
    wrap.insertBefore(old, el.judgeMark);
    const [a] = img.getAnimations(), [b] = old.getAnimations();
    if (a && b) b.startTime = a.startTime;
    old.animate([{ opacity: 1 }, { opacity: 1, offset: 0.2 }, { opacity: 0 }], { duration: 600, easing: "ease-in-out", fill: "forwards" })
      .onfinish = () => old.remove();
    wrap.animate(
      // [横, 縦]：縦を主に、横も少しだけ揺らして「がこんっ」
      [[0, 0], [-3, -7], [3, 2.8], [-2, -3.5], [1, 1.4], [0, 0]].map(([x, y]) => ({ transform: `translate(${x}px, ${y}px)` })),
      { duration: 420, easing: "ease-out" },
    );
  }

  function resetStage(bg = null) {
    setBackground(bg);
    document.querySelectorAll(".trolley-layer").forEach((n) => n.remove());
    state.manualSide = null; // 前の問題で選んだ側へ、傾いたまま始まらないように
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
    setText(el.choice.left.querySelector(".choice-text"), left);
    setText(el.choice.right.querySelector(".choice-text"), right);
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
    setText(el.message, text);
    el.message.classList.add(kind === "timeup" ? "is-timeup-text" : ok ? "is-ok-text" : "is-ng-text");
    ok ? sound.ok() : sound.ng();
  }

  // ---------- 流れ：タイトル ----------
  function goTitle() {
    clearLater();
    stopTimer();
    stopHold();
    showFirstStep();
    showScreen("title");
    playBgm("title");
  }
  /** タイトルの最初のボタン：途中の記録があれば「つづきから / 最初から」、なければ「スタート」 */
  function showFirstStep() {
    const p = loadProgress();
    screens.title.dataset.step = p ? "resume" : "start";
    if (p) $("resume-note").textContent = p.run.index >= QUESTIONS.length ? t("resumeNoteEnd") : t("resumeNote", { n: p.run.index + 1 });
  }

  // ---------- 途中の記録（アプリが閉じても、その日のうちなら続きから遊べる） ----------
  // stage = 再開する場面。preview：問題を見る / spot：マップ / explain：答えたあとの解説
  const today = () => new Date().toDateString();
  function saveProgress(stage, isCorrect = false) {
    const data = { day: today(), stage, isCorrect, correctSide: state.current.correctSide, run: state.run };
    try { localStorage.setItem(PROGRESS_KEY, JSON.stringify(data)); } catch (err) { /* 保存できなくても続行 */ }
  }
  function clearProgress() {
    try { localStorage.removeItem(PROGRESS_KEY); } catch (err) { /* 何もしない */ }
  }
  function loadProgress() {
    try {
      const p = JSON.parse(localStorage.getItem(PROGRESS_KEY));
      const r = p.run, n = QUESTIONS.length;
      const numbers = [r.index, r.correct, r.misses, r.answerMs].every((v) => Number.isFinite(v) && v >= 0);
      const answered = p.stage === "explain" ? r.index >= 1 && r.index <= n : ["preview", "spot"].includes(p.stage) && r.index < n;
      const ok = p.day === today() && numbers && answered && Number.isInteger(r.index)
        && Array.isArray(r.answers) && r.answers.length === r.index && ["left", "right"].includes(p.correctSide);
      return ok ? p : null;
    } catch (err) { return null; }
  }
  function resumeRun(p) {
    clearLater();
    stopHold();
    rememberBase(); // いまの持ち方を「元の角度」にする
    playBgm("quiz");
    state.run = p.run;
    if (p.stage === "explain") {
      prepareQuestion(p.run.index - 1, p.correctSide, false);
      showScreen("game");
      showExplain(p.isCorrect);
    } else {
      showQuestionPreview(p);
    }
  }

  // ---------- ルール説明 ----------
  function showRules() {
    clearLater();
    showScreen("rules");
    rememberBase();
    startHold("any", ringSets.rules, () => later(startPractice, 300), { note: screens.rules.querySelector(".rules-message") });
  }

  function openHelp(note = "") {
    el.helpNote.textContent = note;
    el.help.hidden = false;
  }

  // ---------- 練習問題 ----------
  function startPractice() {
    clearLater();
    stopHold();
    playBgm("quiz");
    const p = PRACTICE[lang] || PRACTICE.ja;
    setMode("practice");
    resetStage();
    el.trolley.src = trolleySrc(0);
    showCount(null, false);
    setText(el.question, p.question);
    setChoices(p.left, p.right);
    setSlider(1);
    setText(el.message, t("practiceMsg"));
    showScreen("game");
    startHold("choice", ringSets.choice, (side) => {
      lockChoices(side);
      setMode("feedback");
      if (side === PRACTICE.correctSide) {
        showFeedback("ok", t("practiceOk"));
        later(() => showReady(), C.feedbackMs);
      } else {
        showFeedback("ng", t("practiceNg"));
        later(startPractice, C.feedbackMs);
      }
    });
  }

  // ---------- 本番前の案内 ----------
  function showReady(retry = false) {
    clearLater();
    stopHold();
    playBgm("quiz");
    setMode("ready");
    resetStage();
    el.trolley.src = trolleySrc(0);
    setText(el.message, t(retry ? "readyRetry" : "ready1"));
    showScreen("game");
    later(() => {
      setText(el.message, t("ready2", { total: QUESTIONS.length }));
      startHold("any", ringSets.ready, () => {
        later(startRun, 300);
      });
    }, 2200);
  }

  // ---------- 本番 ----------
  function startRun() {
    state.run = { index: 0, correct: 0, misses: 0, answerMs: 0, answers: [] };
    showQuestionPreview();
  }

  const PREVIEW_DIM_MS = 800;
  const COUNT_OUT_MS = 220, COUNT_IN_MS = 320;
  /** 左上の「第◯問」（n = null なら「れんしゅう」）。変わるところだけを、フェードで切り替える */
  function showCount(n, animate) {
    const box = el.countText;
    const target = () => box.querySelector(".count-num") || box.querySelector(".fit");
    const draw = () => {
      if (n === null) { setText(box, t("tutorial")); return; }
      const [before, after] = t("qCount", { total: QUESTIONS.length }).split("{n}");
      setText(box, "");
      const num = document.createElement("span");
      num.className = "count-num";
      num.textContent = n;
      box.querySelector(".fit").append(before, num, after);
    };
    box.getAnimations({ subtree: true }).forEach((a) => a.cancel());
    const old = target();
    if (!animate || !old || reducedMotion.matches) { draw(); return; }
    const onlyNumber = old.className === "count-num"; // 「れんしゅう」からの切り替えは、文字が全部変わるので全体
    const fadeOut = old.animate([{ opacity: 1 }, { opacity: 0 }], { duration: COUNT_OUT_MS, easing: "ease-in", fill: "forwards" });
    later(() => {
      draw();
      fadeOut.cancel();
      (onlyNumber ? target() : box.querySelector(".fit"))
        .animate([{ opacity: 0 }, { opacity: 1 }], { duration: COUNT_IN_MS, easing: "ease-out" });
    }, COUNT_OUT_MS);
  }

  /** 問題と選択肢を画面に入れる */
  function prepareQuestion(index, correctSide, animate) {
    const r = state.run;
    const q = QUESTIONS[index];
    const text = q[lang] || q.ja;
    const imgs = q.images || {};
    const pick = (side, a, b) => (side === correctSide ? a : b);
    state.current = { q, text, correctSide };

    resetStage(q.bg);
    el.trolley.src = trolleySrc(r.misses);
    showCount(index + 1, animate);
    setText(el.question, t("qPrefix", { n: index + 1 }) + text.question);
    setChoices(
      pick("left", text.correct, text.wrong),
      pick("right", text.correct, text.wrong),
      pick("left", imgs.correct, imgs.wrong),
      pick("right", imgs.correct, imgs.wrong),
    );
    setSlider(1);
  }

  /** 問題と選択肢を見せる（まだ時間は進まない）→「マップを確認してみよう！」。resume = 途中の記録から再開するとき */
  function showQuestionPreview(resume = null) {
    clearLater();
    stopHold();
    const correctSide = resume ? resume.correctSide : Math.random() < 0.5 ? "left" : "right";
    setMode("preview");
    prepareQuestion(state.run.index, correctSide, !resume);
    showScreen("game");
    if (resume && resume.stage === "spot") { showSpot(); return; }
    later(() => game.classList.add("is-dimmed"), PREVIEW_DIM_MS); // 少し見せてから暗くして、マップのボタンを出す
    saveProgress("preview");
  }

  /** スポット：ヒントのある場所をマップで確認 */
  function showSpot() {
    if (game.dataset.mode !== "preview") return;
    const { q, text } = state.current;
    setText(el.spotTitle, t("spotTitle", { n: state.run.index + 1 }));
    setText(el.spotDesc, text.spot || "");
    el.spotMap.src = q.map;
    showPauseTip();
    $("spot").classList.remove("is-paused");
    setMode("spot");
    saveProgress("spot");
  }

  /** 「クイズ中も右上の一時停止でマップを見られる」案内（{icon} をボタンと同じ見た目の絵に置きかえる） */
  function showPauseTip() {
    const [before, after] = t("pauseTip").split("{icon}");
    setText($("pause-tip"), "");
    const icon = document.createElement("i");
    icon.className = "tip-icon";
    icon.setAttribute("aria-label", t("pause"));
    $("pause-tip").querySelector(".fit").append(before, icon, after);
    queueFit();
  }

  /** 「到着した！」→ 回答スタート（ここから10秒） */
  function startAnswer() {
    if (game.dataset.mode !== "spot") return;
    setMode("question");
    zoom.box.hidden = true;
    setText(el.message, t("answerMsg"));
    pausedElapsed = 0;
    waitAndAnswer();
  }
  /** スマホがまっすぐに戻ってから、時間を進めて回答を受け付ける（一時停止からの再開では、続きの時間から） */
  function waitAndAnswer() {
    startHold("choice", ringSets.choice, onAnswer, {
      onReady: () => { startTimer(); state.timer.start -= pausedElapsed; },
    });
  }
  function onAnswer(side, now) {
    const used = elapsedMs(now);
    stopTimer();
    judge(side, used);
  }

  /** 一時停止：時間を止めてスポット（マップ）画面へ */
  let pausedElapsed = 0;
  function pauseQuestion() {
    if (game.dataset.mode !== "question" || !state.hold) return;
    if (state.timer) pausedElapsed = elapsedMs(); // まっすぐに戻るのを待っている間は、まだ時間が進んでいない
    stopTimer();
    stopHold();
    setTrolleyLean(0);
    $("spot").classList.add("is-paused");
    setMode("paused");
  }
  /** 再開：止めたところから時間を進める */
  function resumeQuestion() {
    if (game.dataset.mode !== "paused") return;
    setMode("question");
    zoom.box.hidden = true;
    waitAndAnswer();
  }

  /** 答え合わせ。side が null なら時間切れ */
  function judge(side, usedMs) {
    const r = state.run;
    setMode("feedback");
    lockChoices(side);
    r.answerMs += usedMs;
    if (side && side === state.current.correctSide) {
      r.correct++;
      showFeedback("ok", t("correct"));
    } else {
      r.misses++;
      later(() => el.judgeMark.classList.add("is-gone"), NG_MARK_MS);
      later(() => loseBottle(trolleySrc(r.misses)), NG_TROLLEY_MS);
      showFeedback(side ? "ng" : "timeup", t(side ? "wrong" : "timeUp"));
    }
    const isCorrect = Boolean(side) && side === state.current.correctSide;
    r.index++;
    r.answers.push(isCorrect);
    saveProgress("explain", isCorrect);
    later(() => showExplain(isCorrect), C.feedbackMs + (isCorrect ? 0 : NG_EXTRA_MS));
  }

  /** 解説：正しい答えと説明を出してから、次の問題（または結果）へ */
  function showExplain(isCorrect) {
    const { q, text } = state.current;
    const goNext = () => (state.run.index >= QUESTIONS.length ? showResult() : showQuestionPreview());
    if (!text.explain) { goNext(); return; }
    const answer = text.correct.replace(/\n/g, "");
    setText(el.explainHead, t(isCorrect ? "explainOk" : "explainNg", { a: answer }));
    el.explainHead.classList.toggle("is-ng", !isCorrect);
    el.explainPhoto.hidden = !q.photo;
    if (q.photo) { el.explainPhoto.src = q.photo; el.explainPhoto.alt = plainText(answer); }
    setText(el.explainBody, text.explain);
    el.explainNext.textContent = t(state.run.index >= QUESTIONS.length ? "seeResult" : "nextQuestion");
    setMode("explain");
  }
  $("btn-explain-next").addEventListener("click", () => {
    if (game.dataset.mode !== "explain") return;
    state.run.index >= QUESTIONS.length ? showResult() : showQuestionPreview();
  });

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
    list.sort((a, b) => b.correct - a.correct || b.date - a.date); // 正解数の多い順。同じ数なら新しい記録を上に
    const top = list.slice(0, C.rankingSize);
    try { localStorage.setItem(RANKING_KEY, JSON.stringify(top)); } catch (err) { /* 保存できなくても続行 */ }
    return top;
  }

  // ---------- 結果 ----------
  function showResult() {
    clearLater();
    stopHold();
    clearProgress();
    const r = state.run;
    const total = QUESTIONS.length;
    const record = { correct: r.correct, date: Date.now() };
    const list = addRecord(record);

    const titleKey = r.correct === total ? "resultPerfect" : r.correct * 2 >= total ? "resultGood" : "resultTry";
    screens.result.classList.toggle("is-good", r.correct * 2 >= total);
    el.resultTitle.textContent = t(titleKey);
    el.resultLine.innerHTML = t("resultLine", { n: r.correct, total });
    el.resultTime.textContent = t("answerTime", { s: (r.answerMs / 1000).toFixed(1) });
    el.resultAccuracy.textContent = t("accuracy", { s: Math.round((r.correct / total) * 100) });
    el.resultCount.textContent = t("correctCount", { n: r.correct, total });
    el.resultTrolley.src = trolleySrc(r.misses);

    // 称号（文言は texts.js）
    const rate = r.correct / total;
    $("result-rank").textContent = t(rate === 1 ? "rankS" : rate >= 0.8 ? "rankA" : rate >= 0.6 ? "rankB" : rate > 0 ? "rankC" : "rankD");
    // ふり返り：まちがえた問題だけ。全問正解なら全部
    const missed = r.answers.flatMap((ok, i) => (ok ? [] : [i]));
    review.list = missed.length ? missed : r.answers.map((_, i) => i);
    $("btn-review").textContent = t(missed.length ? "reviewMiss" : "reviewAll");
    review.box.hidden = true;

    el.rankingList.innerHTML = "";
    for (let i = 0; i < C.rankingSize; i++) {
      const item = list[i];
      const li = document.createElement("li");
      li.textContent = item ? t("rankLine", { r: list.findIndex((x) => x.correct === item.correct) + 1, n: item.correct }) // 正解数が同じなら同じ順位
        : t("rankNone", { r: i + 1 });
      if (item && item.date === record.date) li.classList.add("is-current");
      el.rankingList.appendChild(li);
    }
    showScreen("result");
    playBgm(null);
    playSe(r.correct * 2 >= total ? "success" : "fail");
  }

  // ---------- 問題のふり返り ----------
  const review = { box: $("review"), list: [], at: 0 };
  function showReview(at) {
    review.at = Math.max(0, Math.min(review.list.length - 1, at));
    const index = review.list[review.at];
    const q = QUESTIONS[index];
    const text = q[lang] || q.ja;
    const answer = text.correct.replace(/\n/g, "");
    review.box.hidden = false;
    setText($("review-head"), t("reviewHead", { n: index + 1, a: answer }));
    setText($("review-question"), plainText(text.question.replace(/\n/g, lang === "ja" ? "" : " ")));
    $("review-photo").hidden = !q.photo;
    if (q.photo) { $("review-photo").src = q.photo; $("review-photo").alt = plainText(answer); }
    setText($("review-body"), text.explain || "");
    $("review-page").textContent = `${review.at + 1} / ${review.list.length}`;
    $("btn-review-prev").disabled = review.at === 0;
    $("btn-review-next").disabled = review.at === review.list.length - 1;
  }
  $("btn-review").addEventListener("click", () => showReview(0));
  $("btn-review-prev").addEventListener("click", () => showReview(review.at - 1));
  $("btn-review-next").addEventListener("click", () => showReview(review.at + 1));
  $("btn-review-close").addEventListener("click", () => { review.box.hidden = true; });

  // ---------- 操作 ----------
  function manualSelect(side) {
    if (state.hold) state.manualSide = side;
  }

  // ---------- すべてのボタン：押したら「ピコン」と大きくなってから処理する ----------
  const POP_MS = 220;
  let sensorPromise = null;
  document.addEventListener("click", (e) => {
    const btn = e.target.closest("button");
    if (!btn || btn.disabled) return;
    if (btn.dataset.popped) { delete btn.dataset.popped; return; } // アニメーション後の本番のクリック
    e.stopPropagation();
    e.preventDefault();
    if (btn.classList.contains("is-pop")) return; // 連打は無視
    // iOS の許可ダイアログと全画面表示は「タップした瞬間」に呼ぶ必要があるので先に始めておく
    if (btn.id === "btn-next" || btn.id === "btn-continue") {
      sensorPromise = requestSensorPermission();
      tryLandscape();
    }
    buttonSe();
    btn.classList.add("is-pop");
    setTimeout(() => {
      btn.classList.remove("is-pop");
      btn.dataset.popped = "1";
      btn.click();
    }, POP_MS);
  }, true);

  $("btn-start").addEventListener("click", () => { screens.title.dataset.step = "lang"; });
  $("btn-lang-ja").addEventListener("click", () => { setLang("ja"); screens.title.dataset.step = "next"; });
  $("btn-lang-en").addEventListener("click", () => { setLang("en"); screens.title.dataset.step = "next"; });
  $("btn-next").addEventListener("click", async () => {
    const granted = await (sensorPromise || requestSensorPermission());
    sensorPromise = null;
    showRules();
    if (!granted) openHelp(t("sensorNg"));
  });
  $("btn-continue").addEventListener("click", async () => {
    const granted = await (sensorPromise || requestSensorPermission());
    sensorPromise = null;
    const p = loadProgress();
    if (!p) { goTitle(); return; } // 日付が変わったなど
    resumeRun(p);
    if (!granted) openHelp(t("sensorNg"));
  });
  $("btn-new").addEventListener("click", () => { screens.title.dataset.step = "lang"; });
  $("btn-help").addEventListener("click", () => openHelp());
  $("btn-sound").addEventListener("click", () => setMuted(!muted));
  $("btn-help-close").addEventListener("click", () => { el.help.hidden = true; });
  $("btn-map").addEventListener("click", showSpot);
  $("btn-arrived").addEventListener("click", startAnswer);
  $("btn-pause").addEventListener("click", pauseQuestion);
  $("btn-resume").addEventListener("click", resumeQuestion);

  // マップの拡大：大きく表示して、ピンの場所が真ん中に来るようにスクロール
  const zoom = { box: $("map-zoom"), scroll: $("map-zoom-scroll"), img: $("map-zoom-img") };
  $("btn-spot-map").addEventListener("click", () => {
    const { q } = state.current;
    zoom.img.src = q.map;
    zoom.box.hidden = false;
    const center = () => {
      const pin = q.pin || { x: 50, y: 50 };
      zoom.scroll.scrollTop = zoom.img.offsetTop + (zoom.img.offsetHeight * pin.y) / 100 - zoom.scroll.clientHeight / 2;
      zoom.scroll.scrollLeft = 0;
    };
    zoom.img.complete ? center() : (zoom.img.onload = center);
  });
  $("btn-zoom-close").addEventListener("click", () => { zoom.box.hidden = true; });
  $("btn-quit").addEventListener("click", () => {
    if (game.dataset.mode === "paused" && window.confirm(t("quitConfirm"))) { clearProgress(); goTitle(); }
  });
  $("btn-title").addEventListener("click", goTitle);
  $("btn-retry").addEventListener("click", () => showReady(true));
  el.choice.left.addEventListener("click", () => manualSelect("left"));
  el.choice.right.addEventListener("click", () => manualSelect("right"));
  // ルール説明・本番前は画面のタップでも進める（センサーが使えない人向け）
  screens.rules.addEventListener("click", (e) => { if (!e.target.closest("button")) manualSelect("left"); });
  game.addEventListener("click", (e) => { if (game.dataset.mode === "ready" && !e.target.closest("button")) manualSelect("left"); });
  document.addEventListener("keydown", (e) => {
    if (e.key === "ArrowLeft") manualSelect("left");
    else if (e.key === "ArrowRight") manualSelect("right");
  });

  // ホーム画面から全画面で開いているか
  if (window.matchMedia("(display-mode: fullscreen), (display-mode: standalone)").matches || navigator.standalone) {
    document.documentElement.classList.add("is-standalone");
  }
  applyLang();
  setMuted(muted);
  app.dataset.screen = "title";
  showFirstStep();
  setText($("pause-tip"), "");
  playBgm("title"); // 最初のタップで鳴り始める
  startLoading();
})();
