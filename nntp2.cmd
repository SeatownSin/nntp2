@echo off
rem The nntp2 command, as "nntp2 <thing> <action>". It runs in the folder it was
rem started from, so that a file named in it is found there, with the Node that
rem mise.toml in this folder names. It is for the command prompt: PowerShell runs
rem it through the command prompt, which changes %NAME% and stops at & in the
rem text given, so the README gives PowerShell a line that runs Node itself.
setlocal
where mise >nul 2>nul
if errorlevel 1 (
  echo mise, which runs Node, was not found. Run install\install.cmd, then open a new window. 1>&2
  exit /b 1
)
set "node="
for /f "delims=" %%n in ('mise -C "%~dp0." which node') do set "node=%%n"
if not defined node (
  echo mise has no Node for this folder. Run install\install.cmd again. 1>&2
  exit /b 1
)
"%node%" "%~dp0src\cli.ts" %*
