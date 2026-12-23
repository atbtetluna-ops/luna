# AI（Codex など）へ ― LUNA の準備をお願いします

このファイルを読んでいるあなたへ。使う人の代わりに、LUNA が開けるところまで用意してください。
使う人はコマンドの画面に慣れていません。聞き返さず、下のとおりに進めてください。

## やること

1. このファイルのあるフォルダへ移ってください。
2. まず、何が足りないかを見ます。

   ```
   node autosetup.mjs --確かめだけ
   ```

   `node` が無いと言われたら、先に Node.js（LTS・20 以上）を入れてください。
   Windows なら `winget install -e --id OpenJS.NodeJS.LTS --accept-source-agreements --accept-package-agreements` です。
   入れたあと、新しいコマンドの画面を開き直してから続けてください（PATH が入れ替わるため）。

3. 足りない物を入れます。

   ```
   node autosetup.mjs
   ```

   これで次のことが起きます。足りている物は飛ばします。

   - Codex（`npm install -g @openai/codex`）を入れる
   - `codex login` でログインの画面を出す（**ここは使う人の手が要ります**。ブラウザが開くので、ChatGPT のアカウントで入ってもらってください）
   - cloudflared を入れる（winget → だめなら Cloudflare の公式の置き場から exe を落として `%LOCALAPPDATA%\LUNA\cloudflared.exe` に置く）
   - デスクトップに「LUNA」のショートカットを置く
   - `data/setup_done.txt` に済みの印を書く

4. 終わったら、もう一度 `node autosetup.mjs --確かめだけ` を走らせて、全部そろったことを見せてください。
5. 最後に、使う人にこう伝えてください。
   **「デスクトップの『LUNA』をダブルクリックすると開きます」**

## やってはいけないこと

- 鍵・パスワード・アクセストークンを、あなたが代わりに打ったり、どこかに書いたりしないでください。
  LINE とインスタの鍵は、使う人が LUNA の画面に自分で貼ります。
- `data/` の中（会話・設定）を消さないでください。
- 公式の置き場（nodejs.org・npm・Cloudflare）以外から何かを落とさないでください。

## うまくいかないとき

| こうなる | こうする |
|---|---|
| `node` が無い | Node.js（LTS）を入れて、コマンドの画面を開き直す |
| `winget` が無い | Node.js は https://nodejs.org から、cloudflared は https://github.com/cloudflare/cloudflared/releases から手で入れる |
| Codex がログインできない | あとで使う人に `codex login` を打ってもらう。ログインしないと LUNA は手を動かせません |
| cloudflared が入らない | LUNA 本体は使えます。公式LINE と インスタへの自動投稿だけ使えません |
| 7800 番がふさがっている | `set LUNA_PORT=7801` にしてから `node luna.mjs` |

くわしいことは `README.md` にあります。
