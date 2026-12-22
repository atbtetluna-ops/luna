@echo off
chcp 65001 >nul
cd /d "%~dp0.."
set /p D=USB のドライブ（例 E）を入れて Enter:
node tools\usb.mjs %D% %*
pause
