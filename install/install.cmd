@echo off
rem Installs what nntp2 needs on Windows. PowerShell runs no script file until
rem a setting is changed, and this lifts that for this one run only.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0install.ps1" %*
rem install.ps1 exits with 3 when it stops, after it has said why.
if errorlevel 3 exit /b 1
if errorlevel 1 (
  echo.
  echo If PowerShell refused to run install.ps1, your organization does not allow
  echo scripts on this computer. Ask whoever looks after it.
  exit /b 1
)
