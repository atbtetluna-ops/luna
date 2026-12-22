@echo off
chcp 65001 >nul
cd /d "%~dp0"
rem 画面からアップデートしたときの はじめる.cmd の新しい版を入れかえる（はじめる.cmd が動いていない今のうちに）
if not defined LUNA_FROM_START if exist "はじめる.cmd.next" move /y "はじめる.cmd.next" "はじめる.cmd" >nul
echo LUNA のはじめての準備を始めます。途中で「このアプリがデバイスに変更を加えることを許可しますか」と出たら「はい」を押してください。
node -e "process.exit(+process.versions.node.split(String.fromCharCode(46))[0]>=20?0:1)" >nul 2>nul
if errorlevel 1 (
  echo Node.js を入れています…
  winget install -e --id OpenJS.NodeJS.LTS --accept-source-agreements --accept-package-agreements
  set "PATH=%ProgramFiles%\nodejs;%PATH%"
)
node autosetup.mjs %*
pause
