/**
 * 半田赤レンガ トロッコクイズ
 * スマホを左右に傾けてトロッコを進め、2択クイズに答えるゲーム。
 */
(() => {
  "use strict";

  // ---------- 設定 ----------
  const TIME_LIMIT = 10;      // 1問の制限時間（秒）
  const DEAD_ZONE = 0.2;      // この傾き（約12°）未満はどちらも選ばない
  const FULL_TILT = 0.5;      // この傾き（約30°）でメーターが端まで振れる
  const SMOOTHING = 0.25;     // 傾きのなめらかさ（0〜1、小さいほどなめらか）

  // ---------- 要素 ----------
  const $ = (id) => document.getElementById(id);
  const screens = {
    title: $("screen-title"),
    game: $("screen-game"),
    result: $("screen-result"),
  };
  const el = {
    qnum: $("hud-qnum"),
    progress: $("hud-progress"),
    timer: $("hud-timer"),
    question: $("question"),
    choiceLeft: $("choice-left"),
    choiceRight: $("choice-right"),
    trolley: $("trolley"),
    mud: $("mud"),
    tiltKnob: $("tilt-knob"),
    judge: $("judge"),
    judgeMark: $("judge-mark"),
    judgeTitle: $("judge-title"),
    judgeAnswer: $("judge-answer"),
    judgeExplain: $("judge-explain"),
    btnNext: $("btn-next"),
    resultNum: $("result-num"),
    resultMessage: $("result-message"),
    invert: $("chk-invert"),
  };

  // ---------- 状態 ----------
  const state = {
    questions: [],      // 今回出題する問題（左右をランダムに割り当て済み）
    index: 0,
    score: 0,
    results: [],
    phase: "idle",      // idle | answering | moving | judged
    selected: null,     // "left" | "right" | null
    tilt: 0,            // なめらかにした傾き（右に傾けると＋）
    sensorActive: false,
    manualPick: false,  // タップ・キーで選んだら傾きより優先
    timerId: null,
    deadline: 0,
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
   * iOS / Android で値の向きがそろっている deviceorientation を使い、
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

    state.sensorActive = true;
    state.tilt += (raw - state.tilt) * SMOOTHING;
    if (state.phase === "answering") applyTilt();
  }

  function applyTilt() {
    const lean = Math.max(-1, Math.min(1, state.tilt / FULL_TILT));
    el.tiltKnob.style.left = `${50 + lean * 50}%`;

    // タップで選んだあとでも、はっきり傾けたら傾きを優先する
    if (state.manualPick && Math.abs(state.tilt) < DEAD_ZONE) return;
    state.manualPick = false;
    el.trolley.style.setProperty("--lean", lean.toFixed(3));
    if (state.tilt > DEAD_ZONE) select("right");
    else if (state.tilt < -DEAD_ZONE) select("left");
    else select(null);
  }

  let sensorListening = false;
  async function requestSensorPermission() {
    // iOS 13以降はユーザー操作の中で許可を求める必要がある
    // 許可されなかった場合はイベントが届かないだけなので、リスナーは常に登録する
    if (!sensorListening) {
      window.addEventListener("deviceorientation", onOrientation);
      sensorListening = true;
    }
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
    ok: () => beep([784, 988, 1319], 0.14, "triangle"),
    ng: () => beep([330, 220], 0.25, "sawtooth"),
    start: () => beep([523, 659, 784], 0.1, "triangle"),
  };

  // ---------- ゲーム進行 ----------
  function shuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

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
    state.results = [];
    showScreen("game");
    sound.start();
    loadQuestion();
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
    el.trolley.className = "trolley";
    el.trolley.style.setProperty("--lean", "0");
    el.mud.className = "mud";
    [el.choiceLeft, el.choiceRight].forEach((c) => {
      c.className = `choice choice-${c.dataset.side}`;
      c.disabled = false;
    });
    el.tiltKnob.style.left = "50%";
    el.judge.className = "judge";
  }

  function loadQuestion() {
    const q = state.questions[state.index];
    resetStage();
    state.selected = null;
    state.manualPick = false;

    el.qnum.textContent = `第${state.index + 1}問`;
    el.question.textContent = q.question;
    el.choiceLeft.querySelector(".choice-text").textContent = q.left;
    el.choiceRight.querySelector(".choice-text").textContent = q.right;
    renderProgress();

    state.phase = "answering";
    startTimer();
    applyTilt();
  }

  function select(side) {
    if (state.selected === side) return;
    state.selected = side;
    el.choiceLeft.classList.toggle("is-selected", side === "left");
    el.choiceRight.classList.toggle("is-selected", side === "right");
    el.choiceLeft.classList.toggle("is-dim", side === "right");
    el.choiceRight.classList.toggle("is-dim", side === "left");
  }

  // タップやキー操作で選んだとき（傾きが使えない環境用）
  function manualSelect(side) {
    if (state.phase !== "answering") return;
    state.manualPick = true;
    el.trolley.style.setProperty("--lean", side === "left" ? "-0.8" : "0.8");
    select(side);
  }

  function startTimer() {
    clearInterval(state.timerId);
    state.deadline = Date.now() + TIME_LIMIT * 1000;
    let lastShown = null;
    const update = () => {
      const remain = Math.max(0, Math.ceil((state.deadline - Date.now()) / 1000));
      if (remain !== lastShown) {
        lastShown = remain;
        el.timer.textContent = remain;
        el.timer.classList.toggle("is-hurry", remain <= 3);
        if (remain <= 3 && remain > 0) sound.tick();
      }
      if (remain <= 0) {
        clearInterval(state.timerId);
        lockAnswer();
      }
    };
    update();
    state.timerId = setInterval(update, 100);
  }

  function lockAnswer() {
    if (state.phase !== "answering") return;
    state.phase = "moving";
    el.timer.classList.remove("is-hurry");
    el.choiceLeft.disabled = true;
    el.choiceRight.disabled = true;

    const q = state.questions[state.index];
    const side = state.selected;

    if (!side) {
      // どちらも選ばなかった＝時間切れ
      finishQuestion(false, true);
      return;
    }

    el.trolley.style.removeProperty("--lean");
    el.trolley.classList.add(side === "left" ? "go-left" : "go-right");
    const isCorrect = side === q.correctSide;
    const target = side === "left" ? el.choiceLeft : el.choiceRight;

    setTimeout(() => {
      if (isCorrect) {
        target.classList.add("is-broken"); // 紙の壁を突き破る
      } else {
        el.mud.classList.add("is-splash"); // 泥にドボン
        el.trolley.classList.add("is-sunk");
      }
      finishQuestion(isCorrect, false);
    }, 1300);
  }

  function finishQuestion(isCorrect, timeUp) {
    const q = state.questions[state.index];
    state.results.push(isCorrect);
    if (isCorrect) state.score++;
    isCorrect ? sound.ok() : sound.ng();

    setTimeout(() => {
      state.phase = "judged";
      el.judge.classList.add("is-show", isCorrect ? "is-ok" : "is-ng");
      el.judgeMark.textContent = isCorrect ? "○" : "×";
      el.judgeTitle.textContent = isCorrect ? "正解！" : timeUp ? "時間切れ…" : "不正解…";
      el.judgeAnswer.textContent = `答え：${q.correct}`;
      el.judgeExplain.textContent = q.explain;
      const isLast = state.index === state.questions.length - 1;
      el.btnNext.textContent = isLast ? "結果を見る" : "次の問題へ";
      renderProgress();
      el.btnNext.focus({ preventScroll: true });
    }, isCorrect ? 500 : 800);
  }

  function nextQuestion() {
    if (state.phase !== "judged") return;
    state.index++;
    if (state.index >= state.questions.length) showResult();
    else loadQuestion();
  }

  function showResult() {
    state.phase = "idle";
    const total = state.questions.length;
    el.resultNum.textContent = state.score;
    const messages = [
      "まだまだこれから！もう一度挑戦してみよう。",
      "まずは1問！赤レンガのことを知るチャンス！",
      "なかなか！次はもっと正解できるかも？",
      "いい調子！赤レンガ通まであと少し！",
      "すばらしい！あと1問で満点だ！",
      "全問正解！あなたは半田赤レンガ博士！",
    ];
    el.resultMessage.textContent = messages[Math.round((state.score / total) * 5)];
    showScreen("result");
    if (state.score === total) sound.ok();
  }

  function goTitle() {
    clearInterval(state.timerId);
    state.phase = "idle";
    showScreen("title");
  }

  // ---------- イベント ----------
  $("btn-start").addEventListener("click", async () => {
    // 許可ダイアログはタップ直後に呼ぶ必要があるので最初に実行
    await requestSensorPermission();
    tryLandscape();
    startGame();
  });
  $("btn-retry").addEventListener("click", startGame);
  $("btn-title").addEventListener("click", goTitle);
  el.btnNext.addEventListener("click", nextQuestion);

  el.choiceLeft.addEventListener("click", () => manualSelect("left"));
  el.choiceRight.addEventListener("click", () => manualSelect("right"));

  document.addEventListener("keydown", (e) => {
    if (e.key === "ArrowLeft") manualSelect("left");
    else if (e.key === "ArrowRight") manualSelect("right");
  });
})();
