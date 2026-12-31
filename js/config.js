/**
 * ゲーム全体の設定
 */
const GAME_CONFIG = {
  timeLimit: 10,       // 1問の制限時間（秒）。過ぎたら強制的に不正解（Time Up!）
  holdMs: 500,         // 傾けたままキープすると決定になる時間（ミリ秒）
  feedbackMs: 1800,    // 正解・不正解を表示してから次へ進むまでの時間（ミリ秒）
  rankingSize: 3,      // ランキングに表示する件数
  bgmVolume: 0.35,     // BGM の音量（0〜1）
  seVolume: 0.9,       // 効果音の音量（0〜1）
  awakeMinutes: 10,    // 遊んでいる間は画面が勝手に消えないようにする。この時間（分）さわらなければ、電池のためにやめる
  titleSeBoost: 1.7,   // タイトルのボタン音は元の音が小さいので、この倍率で大きくする
};

/** 画像ファイルの場所 */
const ASSETS = {
  // トロッコ：ミスが増えるほどビンが減る（0 = 空っぽ）
  trolley: [
    "images/trolley/trolley-0.webp", // ミス5（ビン0本）
    "images/trolley/trolley-1.webp", // ミス4（ビン1本）
    "images/trolley/trolley-2.webp", // ミス3（ビン2本）
    "images/trolley/trolley-3.webp", // ミス2（ビン3本）
    "images/trolley/trolley-4.webp", // ミス1（ビン4本）
    "images/trolley/trolley-5.webp", // ミス0（ビン5本）
  ],
  // 音：BGM はループ再生。ブラウザの決まりで、最初に画面をタップしたときから鳴り始めます
  audio: {
    title: "audio/bgm-title.m4a",              // タイトル・ルール説明の BGM
    quiz: "audio/bgm-quiz.m4a",                // 練習問題〜本番の BGM
    correct: "audio/se-correct.mp3",           // 正解
    wrong: "audio/se-wrong.mp3",               // 不正解・時間切れ
    success: "audio/jingle-success.mp3",       // 結果：よくできた（半分以上正解）
    fail: "audio/jingle-fail.mp3",             // 結果：がんばった（半分未満）
    buttonTitle: "audio/se-button-title.mp3",  // タイトル・ルール説明のボタン
    buttonQuiz: "audio/se-button-quiz.mp3",    // クイズ・結果画面のボタン
  },
  rules: { ja: "images/rules/rules-ja.webp", en: "images/rules/rules-en.webp" },
  // 次の画像は、同じ名前でファイルを置くと自動で使われます（無い間はCSSの代わりのデザイン）
  optional: {
    "title-bg": "images/ui/title-bg.webp",           // タイトル画面の背景（タイトル文字入り）
    "btn-start": "images/ui/btn-start.png",         // スタートボタン
    "btn-next": "images/ui/btn-next.png",           // 進むボタン
    "btn-start-en": "images/ui/btn-start-en.png",   // Start ボタン（英語）
    "btn-next-en": "images/ui/btn-next-en.png",     // Next ボタン（英語）
    "btn-english": "images/ui/btn-english.png",     // English ボタン
    "btn-japanese": "images/ui/btn-japanese.png",   // 日本語ボタン
  },
};
