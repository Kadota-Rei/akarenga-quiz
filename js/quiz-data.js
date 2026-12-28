/**
 * クイズのデータ
 *
 * - PRACTICE：操作練習の問題（「左」が正解）
 * - QUESTIONS：本番の問題。上から順に全問出題します（左右の並びは毎回ランダム）
 *
 * 1問の書き方
 *   map    : 「スポット」画面に出す館内マップ（赤いピン入り）
 *   pin    : マップのピンの位置（左上からの %）。マップを拡大したとき、ここが見えるようにする
 *   photo  : 答えのあとの解説に出す写真（横長 4:3 がぴったり。同じ名前で上書きすれば差し替わる）
 *   images : 選択肢の絵の看板に出す画像（correct = 正解側 / wrong = 不正解側）
 *   ja / en: spot = スポット画面の案内文、question = 問題文（\n で改行）、correct / wrong = 選択肢、
 *            explain = 答えのあとに出す解説（\n で改行。日本語は1行18文字までがきれいに入る）
 */
const PRACTICE = {
  correctSide: "left",
  ja: { question: "練習問題：半田赤レンガは100年以上の歴史を持つ？", left: "○（そう！）", right: "×（ちがう）" },
  en: { question: "Practice: Is the Handa Red Brick Building over 100 years old?", left: "○ (Yes!)", right: "× (No)" },
};

const QUESTIONS = [
  {
    map: "images/maps/map-01.png",
    photo: "images/explain/explain-01.jpg", // 解説に出す館内の写真
    pin: { x: 8.4, y: 9.4 },             // マップ上のピンの位置（%）。拡大したときにここを表示
    images: { correct: "images/choices/wall-brace.png", wrong: "images/choices/wall-brick.png" },
    ja: {
      spot: "赤レンガを外から観察してみよう！",
      question: "赤レンガ建物の南東側の壁に見られる、\n木枠とレンガを組み合わせた特徴的な構造は何？",
      correct: "ハーフティン\nバー構造",
      wrong: "組積造\n（そせきぞう）",
      explain: "建物の南東側には、木造の柱と梁で\nつくった骨組みの間をレンガで埋めた\n「ハーフティンバー」構造が\n使われています。\n中世からルネサンス期にかけて、\n北ヨーロッパで広く用いられた\n建築様式です。",
    },
    en: {
      spot: "Look at the red brick building from the outside!",
      question: "What is the distinctive structure combining timber frames and bricks on the southeast wall?",
      correct: "Half-timbering",
      wrong: "Masonry",
      explain: "On the southeast side, the gaps in a wooden frame of posts and beams are filled with bricks.\nThis \"half-timbering\" style was widely used in Northern Europe from the Middle Ages to the Renaissance.",
    },
  },
  {
    map: "images/maps/map-02.png",
    photo: "images/explain/explain-02.jpg", // 解説に出す館内の写真
    pin: { x: 26.9, y: 42.9 },             // マップ上のピンの位置（%）。拡大したときにここを表示
    images: { correct: "images/choices/stairs-wood.png", wrong: "images/choices/stairs-brick.png" },
    ja: {
      spot: "長い廊下で階段を探してみよう！",
      question: "創建当初からある、5階建ての塔屋最上階まで\n続いている階段は、何で作られてた？",
      correct: "木製階段",
      wrong: "レンガ製階段",
      explain: "創建当時からある木製階段は、\n5階建ての塔屋の最上階まで\n続いています（最上階は鋼製の階段）。\n「浸漬」「醸造」の部門と\n「醗酵」「貯蔵」の部門を結ぶ、\n建物の中心的な場所にありました。",
    },
    en: {
      spot: "Find the stairs along the long corridor!",
      question: "The original stairs lead up to the top of the 5-story tower. What are they made of?",
      correct: "Wooden stairs",
      wrong: "Brick stairs",
      explain: "The original wooden stairs run up to the top floor of the 5-story tower (the top flight is steel).\nThey stood at the heart of the building, linking the steeping and brewing sections with the fermenting and storage sections.",
    },
  },
  {
    map: "images/maps/map-03.png",
    photo: "images/explain/explain-03.jpg", // 解説に出す館内の写真
    pin: { x: 27.8, y: 69.7 },             // マップ上のピンの位置（%）。拡大したときにここを表示
    images: { correct: "images/choices/arch-beam.png", wrong: "images/choices/t-beam.png" },
    ja: {
      spot: "通路の上を見上げてみよう！",
      question: "高い耐震・耐火・断熱性能を持たせるために、\n床に採用された構造はどっち？",
      correct: "アーチ型耐火床",
      wrong: "格子型耐火床",
      explain: "I型鋼（鉄骨の梁）を\nレンガの壁に渡し、その間にレンガを\nアーチ状に組んで床をつくりました。\n地震や火事に強く、アーチを重ねて\n空気の層をつくることで、\n断熱性も高めています。",
    },
    en: {
      spot: "Look up above the passage!",
      question: "Which floor structure was used for strong earthquake, fire and heat resistance?",
      correct: "Arched fireproof floor",
      wrong: "Grid fireproof floor",
      explain: "I-shaped steel beams were laid across the brick walls, and bricks were arched between them to form the floor.\nIt resists earthquakes and fire, and layered arches trap air for better insulation.",
    },
  },
  {
    map: "images/maps/map-04.png",
    photo: "images/explain/explain-04.jpg", // 解説に出す館内の写真
    pin: { x: 34.0, y: 79.6 },             // マップ上のピンの位置（%）。拡大したときにここを表示
    images: { correct: "images/choices/wall-opening-arch.png", wrong: "images/choices/wall-opening-square.png" },
    ja: {
      spot: "パサージュの壁を観察してみよう！",
      question: "ビール樽の収まりをよくするため、\nパサージュの内壁に施された工夫はどれ？",
      correct: "丸い\n切り欠き壁",
      wrong: "四角い\n切り欠き壁",
      explain: "ビールを低温で熟成・貯蔵するため、\n1階では木製の樽を\n左右に2段ずつ積んでいました。\n樽の収まりをよくするため、\n両端の内壁に丸みを持たせて\n切り欠いています。",
    },
    en: {
      spot: "Look at the walls of the Passage!",
      question: "What was done to the Passage's inner walls so beer barrels would fit well?",
      correct: "Rounded notches",
      wrong: "Square notches",
      explain: "To age and store beer at low temperatures, wooden barrels were stacked two high on both sides of the first floor.\nThe inner walls at each end were cut with rounded notches so the barrels would fit snugly.",
    },
  },
  {
    map: "images/maps/map-05.png",
    photo: "images/explain/explain-05.jpg", // 解説に出す館内の写真
    pin: { x: 81.5, y: 88.0 },             // マップ上のピンの位置（%）。拡大したときにここを表示
    images: { correct: "images/choices/wall-bullets.png", wrong: "images/choices/wall-soot.png" },
    ja: {
      spot: "赤レンガ建物北側の外壁を見にいこう！",
      question: "赤レンガ建物北側の外壁に今も残っている、\n第二次世界大戦の傷跡とは何？",
      correct: "機銃掃射\nによる弾痕",
      wrong: "火災による\n赤レンガの\n黒ずみ",
      explain: "1945年7月15日、\nアメリカ軍の戦闘機P-51が\n3〜6機の編隊で飛来し、\n機銃掃射を受けました。\n建物北側の壁には、\n今も多くの弾痕が残っています。",
    },
    en: {
      spot: "Go see the north outer wall of the building!",
      question: "What WWII scar still remains on the north outer wall?",
      correct: "Bullet holes from strafing",
      wrong: "Soot from a fire",
      explain: "On July 15, 1945, a formation of three to six US P-51 fighters attacked the building with machine-gun fire.\nMany bullet holes still remain on the north wall today.",
    },
  },
];
