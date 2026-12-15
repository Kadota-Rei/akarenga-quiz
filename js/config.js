/**
 * ゲーム全体の設定
 */
const GAME_CONFIG = {
  timeLimit: 10,       // 1問の制限時間（秒）。過ぎたら強制的に不正解（Time Up!）
  holdMs: 500,         // 傾けたままキープすると決定になる時間（ミリ秒）
  feedbackMs: 1800,    // 正解・不正解を表示してから次へ進むまでの時間（ミリ秒）
  scoreCorrect: 1000,  // 正解1問の基本点
  scorePerSecond: 300, // 正解したときの残り時間1秒あたりのボーナス
  rankingSize: 3,      // ランキングに表示する件数
};

/** 画像ファイルの場所 */
const ASSETS = {
  // トロッコ：ミスが増えるほどビンが減る（0 = 空っぽ）
  trolley: [
    "images/trolley/trolley-0.png", // ミス3以上
    "images/trolley/trolley-1.png", // ミス2
    "images/trolley/trolley-2.png", // ミス1
    "images/trolley/trolley-3.png", // ミス0
  ],
  rules: { ja: "images/rules/rules-ja.jpg", en: "images/rules/rules-en.jpg" },
  // 次の画像は、同じ名前でファイルを置くと自動で使われます（無い間はCSSの代わりのデザイン）
  optional: {
    "title-bg": "images/ui/title-bg.png",           // タイトル画面の背景
    "btn-start": "images/ui/btn-start.png",         // スタートボタン
    "btn-next": "images/ui/btn-next.png",           // 進むボタン
    "btn-english": "images/ui/btn-english.png",     // English ボタン
    "btn-japanese": "images/ui/btn-japanese.png",   // 日本語ボタン
    "frame-message": "images/ui/frame-message.png", // 下の文字の枠
    "slider-bg": "images/ui/slider-bg.png",         // 時間スライダーの背景
    "slider-fill": "images/ui/slider-fill.png",     // 時間スライダーの中身
  },
};
