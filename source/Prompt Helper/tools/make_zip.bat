@echo off
rem Double-click, or run from a command prompt, to run tools\make_zip.py. Written on Linux and NOT yet tried on Windows.
rem From a command prompt you can add arguments, for example:  backup.bat --list
setlocal
cd /d "%~dp0.."
set "PY=py"
where py >nul 2>nul
if errorlevel 1 set "PY=python"
%PY% "tools\make_zip.py" %*
set "CODE=%errorlevel%"
echo.
if "%PROMPT_HELPER_NO_PAUSE%"=="" pause
exit /b %CODE%
