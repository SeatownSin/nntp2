@echo off
rem Starts the nntp2 app. Double-click it, or run it from any folder.
cd /d "%~dp0"
where mise >nul 2>nul
if errorlevel 1 (
  echo mise, which runs Node, was not found. Run install\install.cmd, then open a new
  echo window and run start.cmd again.
  pause
  exit /b 1
)
mise exec -- node app/server.ts
rem Double-clicked, the window would close before the error could be read.
if errorlevel 1 (
  pause
  exit /b 1
)
