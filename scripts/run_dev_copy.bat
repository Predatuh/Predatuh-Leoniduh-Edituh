@echo off
rem Predatuh's Leoniduh Edituh - DEV COPY.
rem Runs this project folder from source in its own window, next to the copy installed from GitHub:
rem   - its own data folder: %LOCALAPPDATA%\PredatuhLeoniduhEdituh-Dev (admin key, GarlicSaves sign-in, pairing, downloads)
rem   - "DEV COPY" on its window and wordmark, and it never updates itself from GitHub (its code is this folder)
rem The first time, the app data this PC had so far moves to the dev copy, so the GitHub copy starts fresh,
rem the way everyone else's does. Pin it: right-click this file, Send to, Desktop (create shortcut).
setlocal
cd /d "%~dp0.."
if not exist ".venv\Scripts\pythonw.exe" (
  echo No .venv in this folder yet. Run scripts\build_windows.bat or scripts\run_from_source.bat once first.
  pause
  exit /b 1
)
if not exist "dev-copy.json" echo {"devCopy": true}> "dev-copy.json"
set "OLD=%LOCALAPPDATA%\PredatuhLeoniduhEdituh"
set "DEV=%LOCALAPPDATA%\PredatuhLeoniduhEdituh-Dev"
if exist "%DEV%\" goto start
if not exist "%OLD%\" goto start
tasklist /fi "imagename eq PredatuhLeoniduhEdituh.exe" 2>nul | find /i "PredatuhLeoniduhEdituh.exe" >nul
if not errorlevel 1 (
  echo Close Predatuh's Leoniduh Edituh first. The first start moves its data to the dev copy.
  pause
  exit /b 1
)
move "%OLD%" "%DEV%" >nul
if errorlevel 1 (
  echo Couldn't move %OLD% to %DEV%. Close every copy of the app and try again.
  pause
  exit /b 1
)
echo Your app data moved to the dev copy: %DEV%
:start
start "" ".venv\Scripts\pythonw.exe" "engine\desktop.py"
endlocal
