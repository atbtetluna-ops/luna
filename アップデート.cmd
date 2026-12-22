@echo off
chcp 65001 >nul
cd /d "%~dp0"
rem 画面からアップデートしたときの はじめる.cmd の新しい版を入れかえる（はじめる.cmd が動いていない今のうちに）
if exist "はじめる.cmd.next" move /y "はじめる.cmd.next" "はじめる.cmd" >nul
echo LUNA を新しい版にします（会話・作業場・設定はそのままです）
node update.mjs
pause
