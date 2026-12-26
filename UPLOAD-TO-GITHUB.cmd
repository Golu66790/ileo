@echo off
setlocal
cd /d "%~dp0"
echo =====================================================
echo SHADOW STORE - REAL GITHUB SOURCE UPLOAD
echo =====================================================
if not exist package.json (
  echo This must run from the extracted ZIP folder, not from inside a ZIP preview.
  pause
  exit /b 1
)
call :ensure node OpenJS.NodeJS.LTS "Node.js" "https://nodejs.org/"
if errorlevel 1 goto :failed
call :ensure git Git.Git "Git" "https://git-scm.com/download/win"
if errorlevel 1 goto :failed
call :ensure gh GitHub.cli "GitHub CLI" "https://cli.github.com/"
if errorlevel 1 goto :failed
node scripts\github-publish.mjs
set "RESULT=%ERRORLEVEL%"
if not "%RESULT%"=="0" echo Upload did not complete. Read the error above.
pause
exit /b %RESULT%

:ensure
where %~1 >nul 2>nul
if not errorlevel 1 exit /b 0
echo %~3 is missing. Official website: %~4
where winget >nul 2>nul
if errorlevel 1 (
  echo Install it from the official website, reopen this launcher.
  exit /b 1
)
choice /C YN /M "Install %~3 from the official Windows package manager"
if errorlevel 2 exit /b 1
winget install --id %~2 --exact --source winget
if errorlevel 1 exit /b 1
for /f "usebackq delims=" %%P in (`powershell.exe -NoProfile -Command "[Environment]::GetEnvironmentVariable('Path','Machine') + ';' + [Environment]::GetEnvironmentVariable('Path','User')"`) do set "PATH=%%P"
where %~1 >nul 2>nul
if not errorlevel 1 exit /b 0
echo Installation finished, but this window needs a fresh PATH. Reopen the launcher.
exit /b 1

:failed
echo Upload setup stopped. No bot files were pushed.
pause
exit /b 1
