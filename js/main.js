/**
 * 半田赤レンガ トロッコクイズ
 * 館内マップでヒントの場所を確認 → スマホを左右に傾けてキープ（ホールド）して2択に答える。
 */
(() => {
  "use strict";

  // ---------- 設定 ----------
  const TIME_LIMIT = 10;       // 1問の制限時間（秒）。過ぎたら強制的に不正解
  const HOLD_MS = 500;         // 傾けたままキープすると決定になる時間（ミリ秒）
  const DEAD_ZONE = 0.2;       // この傾き（約12°）未満はどちらも選ばない
  const FULL_TILT = 0.5;       // この傾き（約30°）でトロッコが最大まで傾く
  const SMOOTHING = 0.25;      // 傾きのなめらかさ（0〜1、小さいほどなめらか）
  const MAX_ANGLE = 20;        // トロッコの最大の傾き（度）
  const SCORE_BASE = 500;      // 正解したときの基本点
  const SCORE_TIME_BONUS = 500; // 残り時間に応じたボーナスの最大値（すぐ答えるほど高い）
  const RANKING_KEY = "handa-akarenga-quiz-ranking";
  const RANKING_SIZE = 10;     // ランキングに残す件数

  // ---------- 要素 ----------
  const $ = (id) => document.getElementById(id);
  const screens = {
    title: $("screen-title"),
    map: $("screen-map"),
    game: $("screen-game"),
    result: $("screen-result"),
  };
  const el = {
    mapInner: $("map-inner"),
    mapImage: $("map-image"),
    mapPoints: $("map-points"),
    mapQnum: $("map-qnum"),
    mapPlace: $("map-place"),
    mapHint: $("map-hint"),
    qnum: $("hud-qnum"),
    hudScore: $("hud-score"),
    progress: $("hud-progress"),
    timer: $("hud-timer"),
    question: $("question"),
    choiceLeft: $("choice-left"),
    choiceRight: $("choice-right"),
    hold: $("hold"),
    holdArc: $("hold-arc"),
    holdLabel: $("hold-label"),
    trolley: $("trolley"),
    mud: $("mud"),
    tiltKnob: $("tilt-knob"),
    judge: $("judge"),
    judgeMark: $("judge-mark"),
    judgeTitle: $("judge-title"),
    judgePoints: $("judge-points"),
    judgeAnswer: $("judge-answer"),
    judgeExplain: $("judge-explain"),
    btnNext: $("btn-next"),
    resultScore: $("result-score"),
    resultCorrect: $("result-correct"),
    resultRank: $("result-rank"),
    resultMessage: $("result-message"),
    rankingList: $("ranking-list"),
    invert: $("chk-invert"),
  };
  const ARC_LENGTH = 2 * Math.PI * 18; // サークルの円周（r=18）

  // ---------- 状態 ----------
  const state = {
    questions: [],     // 今回出題する問題（左右をランダムに割り当て済み）
    index: 0,
    score: 0,
    correctCount: 0,
    results: [],       // 各問の正誤（true / false）
    phase: "idle",     // idle | map | answering | reveal | judged
    tilt: 0,           // なめらかにした傾き（右に傾けると＋）
    manualSide: null,  // タップ・キーで選んだ側（傾きが使えない環境用）
    holdSide: null,    // いまキープしている側
    holdStart: 0,
    startTime: 0,      // 問題が表示された時刻
    rafId: 0,
    lastShownSec: null,
  };

  // ---------- 画面切り替え ----------
  function showScreen(name) {
    Object.values(screens).forEach((s) => s.classList.remove("is-active"));
    screens[name].classList.add("is-active");
  }

  // ---------- 傾きセンサー ----------
  function screenAngle() {
    if (screen.orientation && typeof screen.orientation.angle === "number") {
      return screen.orientation.angle;
    }
    return typeof window.orientation === "number" ? window.orientation : 0;
  }

  /**
   * deviceorientation の beta / gamma から「画面の右側が下がった量」を求める。
   * iOS / Android で向きがそろっている deviceorientation を使い、
   * 横画面の向き（90° / 270°）にも対応する。結果は -1〜1（sin の値）。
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
    else raw = Math.cos(b) * Math.sin(g); // 縦画面（参考用）

    if (el.invert.checked) raw = -raw;
    state.tilt += (raw - state.tilt) * SMOOTHING;

    // はっきり傾けたら、タップでの選択より傾きを優先する
    if (Math.abs(state.tilt) >= DEAD_ZONE) state.manualSide = null;
    if (state.phase === "answering") updateLeanVisual();
  }

  let sensorListening = false;
  async function requestSensorPermission() {
    // 許可されなかった場合はイベントが届かないだけなので、リスナーは常に登録する
    if (!sensorListening) {
      window.addEventListener("deviceorientation", onOrientation);
      sensorListening = true;
    }
    // iOS 13以降はユーザー操作の中で許可を求める必要がある
    const DOE = window.DeviceOrientationEvent;
    if (DOE && typeof DOE.requestPermission === "function") {
      try {
        return (await DOE.requestPermission()) === "granted";
      } catch (err) {
        return false;
      }
    }
    return true;
  }

  // 横画面固定・全画面（対応ブラウザのみ。失敗しても続行）
  async function tryLandscape() {
    try {
      if (document.documentElement.requestFullscreen && !document.fullscreenElement) {
        await document.documentElement.requestFullscreen({ navigationUI: "hide" });
      }
      if (screen.orientation && screen.orientation.lock) {
        await screen.orientation.lock("landscape");
      }
    } catch (err) {
      /* iOS などは未対応なので何もしない */
    }
  }

  // ---------- 効果音（Web Audio、ファイル不要） ----------
  let audioCtx = null;
  function beep(freqs, duration = 0.15, type = "square") {
    try {
      audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
      let t = audioCtx.currentTime;
      freqs.forEach((f) => {
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = type;
        osc.frequency.value = f;
        gain.gain.setValueAtTime(0.08, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + duration);
        osc.connect(gain).connect(audioCtx.destination);
        osc.start(t);
        osc.stop(t + duration);
        t += duration * 0.9;
      });
    } catch (err) {
      /* 音が出せない環境では無視 */
    }
  }
  const sound = {
    tick: () => beep([880], 0.08),
    decide: () => beep([660, 990], 0.08, "triangle"),
    ok: () => beep([784, 988, 1319], 0.14, "triangle"),
    ng: () => beep([330, 220], 0.25, "sawtooth"),
    start: () => beep([523, 659, 784], 0.1, "triangle"),
  };

  // ---------- 館内マップ ----------
  el.mapImage.src = MAP_CONFIG.image;
  el.mapInner.style.setProperty("--map-ratio", MAP_CONFIG.aspectRatio);

  function showMap() {
    const q = state.questions[state.index];
    state.phase = "map";
    el.mapQnum.textContent = `第${state.index + 1}問`;
    el.mapPlace.textContent = q.place;
    el.mapHint.textContent = q.hint;

    el.mapPoints.innerHTML = "";
    state.questions.forEach((item, i) => {
      const pin = document.createElement("div");
      pin.className = "map-pin";
      if (i < state.index) pin.classList.add("is-done");
      if (i === state.index) pin.classList.add("is-current");
      pin.style.left = `${item.point.x}%`;
      pin.style.top = `${item.point.y}%`;
      pin.textContent = i + 1;
      pin.title = item.place;
      el.mapPoints.appendChild(pin);
    });
    showScreen("map");
  }

  // ---------- ゲーム進行 ----------
  function startGame() {
    state.questions = QUIZ_DATA.map((q) => {
      const correctSide = Math.random() < 0.5 ? "left" : "right";
      return {
        ...q,
        correctSide,
        left: correctSide === "left" ? q.correct : q.wrong,
        right: correctSide === "right" ? q.correct : q.wrong,
      };
    });
    state.index = 0;
    state.score = 0;
    state.correctCount = 0;
    state.results = [];
    sound.start();
    showMap();
  }

  function renderProgress() {
    el.progress.innerHTML = "";
    state.questions.forEach((_, i) => {
      const li = document.createElement("li");
      if (i < state.results.length) li.className = state.results[i] ? "is-ok" : "is-ng";
      else if (i === state.index) li.className = "is-current";
      el.progress.appendChild(li);
    });
  }

  function resetStage() {
    el.mud.className = "mud";
    [el.choiceLeft, el.choiceRight].forEach((c) => {
      c.className = `choice choice-${c.dataset.side}`;
      c.disabled = false;
    });
    el.hold.className = "hold";
    el.holdLabel.textContent = "HOLD";
    setRing(0);
    setTrolleyLean(0);
    el.tiltKnob.style.left = "50%";
    el.timer.className = "hud-timer";
    el.judge.className = "judge";
  }

  function startQuestion() {
    const q = state.questions[state.index];
    resetStage();
    state.manualSide = null;
    state.holdSide = null;
    state.lastShownSec = null;

    el.qnum.textContent = `第${state.index + 1}問`;
    el.hudScore.textContent = state.score.toLocaleString();
    el.question.textContent = q.question;
    el.choiceLeft.querySelector(".choice-text").textContent = q.left;
    el.choiceRight.querySelector(".choice-text").textContent = q.right;
    renderProgress();
    showScreen("game");

    state.phase = "answering";
    state.startTime = performance.now();
    updateLeanVisual();
    cancelAnimationFrame(state.rafId);
    state.rafId = requestAnimationFrame(tick);
  }

  /** いま選ぼうとしている側（傾き or タップ） */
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
    // 車輪の中心は左右とも端から約27%の位置
    el.trolley.style.transformOrigin = lean >= 0 ? "73% 100%" : "27% 100%";
    el.trolley.style.transform = `rotate(${(lean * MAX_ANGLE).toFixed(2)}deg)`;
  }

  function updateLeanVisual() {
    const lean = currentLean();
    setTrolleyLean(lean);
    el.tiltKnob.style.left = `${50 + lean * 50}%`;
  }

  function setRing(progress) {
    el.holdArc.style.strokeDashoffset = (ARC_LENGTH * (1 - progress)).toFixed(2);
  }

  /** 毎フレームの処理：制限時間とホールドの判定 */
  function tick(now) {
    if (state.phase !== "answering") return;
    const elapsed = now - state.startTime;
    const remainMs = TIME_LIMIT * 1000 - elapsed;

    // 残り時間の表示
    const sec = Math.max(0, Math.ceil(remainMs / 1000));
    if (sec !== state.lastShownSec) {
      state.lastShownSec = sec;
      el.timer.textContent = sec;
      el.timer.classList.toggle("is-hurry", sec <= 3);
      if (sec <= 3 && sec > 0) sound.tick();
    }
    if (remainMs <= 0) {
      timeUp();
      return;
    }

    // ホールドの判定
    const side = currentSide();
    if (side !== state.holdSide) {
      state.holdSide = side;
      state.holdStart = now;
      el.hold.className = side ? `hold is-show is-${side}` : "hold";
      el.choiceLeft.classList.toggle("is-holding", side === "left");
      el.choiceRight.classList.toggle("is-holding", side === "right");
    }
    if (side) {
      const progress = Math.min(1, (now - state.holdStart) / HOLD_MS);
      setRing(progress);
      if (progress >= 1) {
        decide(side, elapsed);
        return;
      }
    } else {
      setRing(0);
    }

    state.rafId = requestAnimationFrame(tick);
  }

  /** 選択肢が決まった：タイマーを止めて答え合わせへ */
  function decide(side, elapsedMs) {
    state.phase = "reveal";
    el.timer.classList.remove("is-hurry");
    el.timer.classList.add("is-stopped");
    el.choiceLeft.disabled = true;
    el.choiceRight.disabled = true;
    el.hold.classList.add("is-done");
    el.holdLabel.textContent = "決定!";
    sound.decide();

    const selected = side === "left" ? el.choiceLeft : el.choiceRight;
    const other = side === "left" ? el.choiceRight : el.choiceLeft;
    selected.classList.remove("is-holding");
    selected.classList.add("is-selected");
    other.classList.add("is-dim");

    const q = state.questions[state.index];
    const isCorrect = side === q.correctSide;
    const remainRatio = Math.max(0, (TIME_LIMIT * 1000 - elapsedMs) / (TIME_LIMIT * 1000));
    const points = isCorrect ? SCORE_BASE + Math.round(SCORE_TIME_BONUS * remainRatio) : 0;

    setTimeout(() => {
      el.hold.className = "hold";
      if (isCorrect) {
        selected.classList.add("is-broken"); // 紙の壁を突き破る
      } else {
        el.mud.classList.add("is-splash");   // 泥にドボン
      }
      finishQuestion({ isCorrect, points, elapsedMs, timeUp: false });
    }, 700);
  }

  /** 制限時間切れ：強制的に不正解 */
  function timeUp() {
    state.phase = "reveal";
    el.timer.textContent = 0;
    el.timer.classList.remove("is-hurry");
    el.timer.classList.add("is-stopped");
    el.choiceLeft.disabled = true;
    el.choiceRight.disabled = true;
    el.hold.className = "hold";
    el.mud.classList.add("is-splash");
    finishQuestion({ isCorrect: false, points: 0, elapsedMs: TIME_LIMIT * 1000, timeUp: true });
  }

  function finishQuestion({ isCorrect, points, elapsedMs, timeUp: isTimeUp }) {
    const q = state.questions[state.index];
    state.results.push(isCorrect);
    if (isCorrect) state.correctCount++;
    state.score += points;
    isCorrect ? sound.ok() : sound.ng();

    setTimeout(() => {
      state.phase = "judged";
      el.hudScore.textContent = state.score.toLocaleString();
      el.judge.classList.add("is-show", isCorrect ? "is-ok" : "is-ng");
      el.judgeMark.textContent = isCorrect ? "○" : "×";
      el.judgeTitle.textContent = isCorrect ? "正解！" : isTimeUp ? "時間切れ…" : "不正解…";
      el.judgePoints.textContent = isCorrect
        ? `+${points}点（${(elapsedMs / 1000).toFixed(1)}秒）`
        : "+0点";
      el.judgeAnswer.textContent = `答え：${q.correct}`;
      el.judgeExplain.textContent = q.explain;
      const isLast = state.index === state.questions.length - 1;
      el.btnNext.textContent = isLast ? "結果を見る" : "次の問題のマップへ";
      renderProgress();
    }, isCorrect ? 500 : 800);
  }

  function next() {
    if (state.phase !== "judged") return;
    state.index++;
    if (state.index >= state.questions.length) showResult();
    else showMap();
  }

  // ---------- ランキング（この端末の localStorage に保存） ----------
  function loadRanking() {
    try {
      const data = JSON.parse(localStorage.getItem(RANKING_KEY) || "[]");
      return Array.isArray(data) ? data : [];
    } catch (err) {
      return [];
    }
  }

  function saveRanking(list) {
    try {
      localStorage.setItem(RANKING_KEY, JSON.stringify(list));
    } catch (err) {
      /* プライベートモードなどで保存できない場合は無視 */
    }
  }

  /** 今回の記録を追加して、上位だけ残す。今回の順位（ランク外なら null）を返す */
  function addRecord(record) {
    const list = loadRanking();
    list.push(record);
    list.sort((a, b) => b.score - a.score || a.date - b.date);
    const rank = list.indexOf(record) + 1;
    const top = list.slice(0, RANKING_SIZE);
    saveRanking(top);
    return { list: top, rank: rank <= RANKING_SIZE ? rank : null };
  }

  function formatDate(ms) {
    const d = new Date(ms);
    const pad = (n) => String(n).padStart(2, "0");
    return `${d.getMonth() + 1}/${d.getDate()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  function renderRanking(list, currentDate) {
    el.rankingList.innerHTML = "";
    if (list.length === 0) {
      const li = document.createElement("li");
      li.className = "ranking-empty";
      li.textContent = "まだ記録がありません";
      el.rankingList.appendChild(li);
      return;
    }
    list.forEach((r, i) => {
      const li = document.createElement("li");
      if (r.date === currentDate) li.classList.add("is-current");
      li.innerHTML = `
        <span class="rank-no">${i + 1}位</span>
        <span class="rank-score">${r.score.toLocaleString()}点</span>
        <span class="rank-correct">${r.correct}/${r.total}問</span>
        <span class="rank-date">${formatDate(r.date)}</span>`;
      el.rankingList.appendChild(li);
    });
    const current = el.rankingList.querySelector(".is-current");
    if (current) current.scrollIntoView({ block: "nearest" });
  }

  function showResult() {
    state.phase = "idle";
    const total = state.questions.length;
    const record = { score: state.score, correct: state.correctCount, total, date: Date.now() };
    const { list, rank } = addRecord(record);

    el.resultScore.textContent = state.score.toLocaleString();
    el.resultCorrect.textContent = `${total}問中 ${state.correctCount}問 正解`;
    el.resultRank.textContent = rank === 1 && list.length > 1
      ? "🏆 自己ベスト更新！ 1位"
      : rank ? `ランキング ${rank}位` : "ランキング圏外";
    const messages = [
      "まだまだこれから！マップのヒントをよく見てみよう。",
      "まずは1問！赤レンガのことを知るチャンス！",
      "なかなか！次はもっと正解できるかも？",
      "いい調子！赤レンガ通まであと少し！",
      "すばらしい！あと1問で満点だ！",
      "全問正解！あなたは半田赤レンガ博士！",
    ];
    el.resultMessage.textContent = messages[Math.round((state.correctCount / total) * 5)];
    showScreen("result");
    renderRanking(list, record.date);
    if (state.correctCount === total) sound.ok();
  }

  function goTitle() {
    cancelAnimationFrame(state.rafId);
    state.phase = "idle";
    showScreen("title");
  }

  // ---------- 操作 ----------
  // タップやキー操作で選ぶ（傾きと同じく、キープ時間が経つと決定）
  function manualSelect(side) {
    if (state.phase !== "answering") return;
    state.manualSide = side;
    updateLeanVisual();
  }

  $("btn-start").addEventListener("click", async () => {
    // 許可ダイアログはタップ直後に呼ぶ必要があるので最初に実行
    await requestSensorPermission();
    tryLandscape();
    startGame();
  });
  $("btn-to-question").addEventListener("click", () => {
    if (state.phase === "map") startQuestion();
  });
  $("btn-retry").addEventListener("click", startGame);
  $("btn-title").addEventListener("click", goTitle);
  el.btnNext.addEventListener("click", next);

  el.choiceLeft.addEventListener("click", () => manualSelect("left"));
  el.choiceRight.addEventListener("click", () => manualSelect("right"));

  document.addEventListener("keydown", (e) => {
    if (e.key === "ArrowLeft") manualSelect("left");
    else if (e.key === "ArrowRight") manualSelect("right");
  });
})();
