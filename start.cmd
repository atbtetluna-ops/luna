@echo off
chcp 65001 >nul
cd /d "%~dp0"
where node >nul 2>&1 || (
  echo Node が入っていません。https://nodejs.org から入れてから、もう一度このファイルを押してください。
  pause & exit /b 1
)
start "" http://127.0.0.1:7800
node luna.mjs
pause
