# 半田赤レンガ クイズラリー

スマホを**左右に傾けてキープ**して答える、半田赤レンガ建物の2択クイズラリーです（Webブラウザで動作・横画面）。
館内マップでヒントの場所を確認し、実際の建物を見ながら答えます。日本語 / English 切り替え対応。

画面は **iPhone 14 の横画面（844×390）** を基準に作ってあり、ほかの画面サイズでは全体をそのまま拡大縮小して表示します。

## ゲームの流れ

1. **タイトル**：「スタート」→「日本語 / English」を選ぶ →「進む」（ここで傾きセンサーの許可を求めます）
2. **ルール説明**：スマホを左右どちらかに傾けてキープすると次へ。右上の「？」で困ったときの案内図を表示
3. **練習問題**：「○（そう！）」を選ぶ操作練習 →「大正解！バッチリです！」
4. 「操作はバッチリ！」→「全5問に挑戦しよう！」→ 傾けてキープで本番スタート
5. **本番（全5問）**：問題と選択肢を確認 →「マップを確認してみよう！」→ スポット（館内マップ）→「到着した！」→ 回答（制限時間10秒）
   - 左右に傾けて0.5秒キープすると決定、タイマーが止まって答え合わせ
   - 正解：背景が緑になり ○「正解!」／不正解：背景がピンクになり ×「不正解…」／時間切れ：×「Time Up!」
   - ミスするとトロッコのビンが減ります
6. **結果**：「5問中 N 問正解でした！」、回答時間・正答率・最終スコアと、この端末のランキング（上位3件）。「タイトルへ」「もう一度あそぶ」

傾きが使えない環境では、選択肢のタップや ← → キーでも選べます（同じく0.5秒キープで決定）。

## スコア

正解1問ごとに **1000点 ＋ 残り時間 × 300点**。不正解・時間切れは0点。
設定は `js/config.js` の `GAME_CONFIG` で変えられます（制限時間、点数、ランキング件数など）。

## ファイル構成

```
.
├── index.html          画面の構造
├── css/style.css       デザイン（844×390 基準）
├── js/
│   ├── config.js       ゲーム設定と画像ファイルの場所
│   ├── texts.js        画面の文言（日本語 / English）
│   ├── quiz-data.js    練習問題と本番の問題
│   └── main.js         ゲームの処理
├── images/
│   ├── trolley/        トロッコ（ビンの数 = 残りライフ）
│   ├── ui/             文字の枠・看板・パネル・？ボタン・案内図など
│   ├── rules/          ルール説明のイラスト（日本語 / English）
│   ├── choices/        選択肢の絵の看板に出す画像
│   └── maps/           問題ごとの館内マップ（map-01〜05 は赤いピン入り、map-00 はピンなし）
└── _originals/         受け取った元画像の保管場所（GitHubには上げない）
```

## 画像の追加・差し替え

同じファイル名で上書きすれば差し替わります。次の画像は、置くだけで自動的に使われます
（置いていない間は CSS で描いた代わりのデザインが表示されます）。

| ファイル | 使われる場所 |
| --- | --- |
| `images/ui/title-bg.png` | タイトル画面の背景 |
| `images/ui/btn-start.png` / `btn-next.png` | スタート / 進む ボタン（日本語のとき） |
| `images/ui/btn-english.png` / `btn-japanese.png` | 言語ボタン |
| `images/ui/frame-message.png` | 下の文字の枠（無いときは上の枠と同じ画像） |
| `images/ui/slider-bg.png` / `slider-fill.png` | 時間スライダーの背景 / 中身 |

`images/choices/wall-brick.svg`（組積造の絵）は仮の画像です。本物ができたら差し替えて、`js/quiz-data.js` のファイル名を直してください。

## 問題の変更

`js/quiz-data.js` の `QUESTIONS` を編集します。上から順に全問出題されます。選択肢の中の `\n` はそこで改行します。

```js
{
  map: "images/maps/map-01.png",            // スポット画面の館内マップ
  images: {                                 // 絵の看板の画像（両方あるときだけ表示）
    correct: "images/choices/wall-bullets.png",
    wrong: "images/choices/wall-soot.png",
  },
  ja: { spot: "スポットの案内文", question: "問題文", correct: "正解", wrong: "不正解" },
  en: { spot: "...", question: "...", correct: "...", wrong: "..." },
}
```

## GitHub Pages で公開する

傾きセンサーは **HTTPS** でないと動きません。GitHub Pages は HTTPS なのでそのまま使えます。

1. GitHub で新しいリポジトリを作成し、このフォルダの中身を push
   ```bash
   git init
   git add .
   git commit -m "first commit"
   git branch -M main
   git remote add origin https://github.com/<ユーザー名>/<リポジトリ名>.git
   git push -u origin main
   ```
2. **Settings → Pages** で Source を「Deploy from a branch」、Branch を `main` / `/ (root)` にして保存
3. 数分後、`https://<ユーザー名>.github.io/<リポジトリ名>/` で公開されます
