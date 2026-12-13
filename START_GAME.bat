@echo off
title How to Fish: Sunny Beach Server
where node >nul 2>nul
if %errorlevel% neq 0 (
  echo Node.js is not installed yet!
  echo Opening standalone offline mode in your browser, or install Node.js from https://nodejs.org for multiplayer.
  start "" "%~dp0public\index.html"
  pause
  exit /b
)
echo Starting How to Fish: Sunny Beach multiplayer server...
start "" http://localhost:3000
node "%~dp0server.js"
pause
