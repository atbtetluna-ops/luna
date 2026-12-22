@echo off
chcp 65001 >nul
rem LUNA（USB から入れる）。USB の中の LUNA をこのパソコンへ写して、はじめての準備を走らせる
set "SRC=%~dp0LUNA"
if not defined LUNA_DST set "LUNA_DST=%USERPROFILE%\LUNA"
echo LUNA をこのパソコンに入れます（入れる先：%LUNA_DST%）
robocopy "%SRC%" "%LUNA_DST%" /E /XD "%SRC%\data" /NFL /NDL /NJH /NJS /NP >nul
if errorlevel 8 (
  echo パソコンへ写せませんでした（空きを確かめてください）
  pause
  exit /b 1
)
cd /d "%LUNA_DST%"
call "%LUNA_DST%\セットアップ.cmd" --usb "%SRC%" %*
