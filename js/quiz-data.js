/**
 * クイズのデータ
 *
 * - PRACTICE：操作練習の問題（「左」が正解）
 * - QUESTIONS：本番の問題。上から順に全問出題します（左右の並びは毎回ランダム）
 *
 * 1問の書き方
 *   map    : 「スポット」画面に出す館内マップ（赤いピン入り）
 *   images : 選択肢の絵の看板に出す画像（correct = 正解側 / wrong = 不正解側）
 *   ja / en: spot = スポット画面の案内文、question = 問題文、correct / wrong = 選択肢
 */
const PRACTICE = {
  correctSide: "left",
  ja: { question: "練習問題：半田赤レンガは100年以上の歴史を持つ？", left: "○（そう！）", right: "×（ちがう）" },
  en: { question: "Practice: Is the Handa Red Brick Building over 100 years old?", left: "○ (Yes!)", right: "× (No)" },
};

const QUESTIONS = [
  {
    map: "images/maps/map-01.png",
    images: { correct: "images/choices/wall-brace.png", wrong: "images/choices/wall-brick.svg" },
    ja: {
      spot: "赤レンガを外から観察してみよう！",
      question: "赤レンガ建物の南東側の壁に見られる、木枠とレンガを組み合わせた特徴的な構造は何？",
      correct: "ハーフティン\nバー構造",
      wrong: "組積造\n（そせきぞう）",
    },
    en: {
      spot: "Look at the red brick building from the outside!",
      question: "What is the distinctive structure combining timber frames and bricks on the southeast wall?",
      correct: "Half-timbering",
      wrong: "Masonry",
    },
  },
  {
    map: "images/maps/map-02.png",
    images: { correct: "images/choices/stairs-brick.png", wrong: "images/choices/stairs-wood.png" },
    ja: {
      spot: "長い廊下で階段を探してみよう！",
      question: "創建当初からある、5階建ての塔屋最上階まで続いている階段は、何で作られてた？",
      correct: "レンガ製階段",
      wrong: "木製階段",
    },
    en: {
      spot: "Find the stairs along the long corridor!",
      question: "The original stairs lead up to the top of the 5-story tower. What are they made of?",
      correct: "Brick stairs",
      wrong: "Wooden stairs",
    },
  },
  {
    map: "images/maps/map-03.png",
    images: { correct: "images/choices/arch-beam.png", wrong: "images/choices/t-beam.png" },
    ja: {
      spot: "通路の上を見上げてみよう！",
      question: "高い耐震・耐火・断熱性能を持たせるために、床に採用された構造はどっち？",
      correct: "アーチ型耐火床",
      wrong: "格子型耐火床",
    },
    en: {
      spot: "Look up above the passage!",
      question: "Which floor structure was used for strong earthquake, fire and heat resistance?",
      correct: "Arched fireproof floor",
      wrong: "Grid fireproof floor",
    },
  },
  {
    map: "images/maps/map-04.png",
    images: { correct: "images/choices/wall-opening-arch.png", wrong: "images/choices/wall-opening-square.png" },
    ja: {
      spot: "パサージュの壁を観察してみよう！",
      question: "ビール樽の収まりをよくするため、パサージュの内壁に施された工夫はどれ？",
      correct: "丸い切り欠き壁",
      wrong: "四角い切り\n欠き壁",
    },
    en: {
      spot: "Look at the walls of the Passage!",
      question: "What was done to the Passage's inner walls so beer barrels would fit well?",
      correct: "Rounded notches",
      wrong: "Square notches",
    },
  },
  {
    map: "images/maps/map-05.png",
    images: { correct: "images/choices/wall-bullets.png", wrong: "images/choices/wall-soot.png" },
    ja: {
      spot: "赤レンガ建物北側の外壁を見にいこう！",
      question: "赤レンガ建物北側の外壁に今も残っている、第二次世界大戦の傷跡とは何？",
      correct: "機銃掃射\nによる弾痕",
      wrong: "火災による\n赤レンガの\n黒ずみ",
    },
    en: {
      spot: "Go see the north outer wall of the building!",
      question: "What WWII scar still remains on the north outer wall?",
      correct: "Bullet holes from strafing",
      wrong: "Soot from a fire",
    },
  },
];
