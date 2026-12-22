@echo off
chcp 65001 >nul
cd /d "%~dp0"
if not exist data\setup_done.txt (
  echo はじめての準備をしています…
  set LUNA_FROM_START=1
  call セットアップ.cmd
)
start "" http://127.0.0.1:7800
:again
node luna.mjs
rem 画面からアップデートしたら（終わりの印 3）、新しい版ですぐ立ち上げ直す
if %errorlevel%==3 goto again
pause
