@echo off
chcp 65001 > nul
title GitHub 최신 버전 원클릭 업데이트
cd /d "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0update_from_github.ps1"
echo.
pause
