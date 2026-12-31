@echo off
setlocal EnableExtensions
cd /d "%~dp0"
title Chronicle - Productiebuild met Windows-installers

echo ============================================================
echo  Chronicle: productiebuild + MSI en NSIS installers
echo ============================================================
echo.

where node >nul 2>nul
if errorlevel 1 (
  echo [FOUT] Node.js is niet gevonden in PATH.
  echo Installeer Node.js 18 of nieuwer via https://nodejs.org/
  exit /b 1
)

where npm >nul 2>nul
if errorlevel 1 (
  echo [FOUT] npm is niet gevonden in PATH.
  exit /b 1
)

if not exist "node_modules\.bin\tauri.cmd" (
  echo [FOUT] Project-dependencies ontbreken.
  echo Voer eerst "npm install" uit in %CD% en start dit script opnieuw.
  exit /b 1
)

where cargo >nul 2>nul
if errorlevel 1 (
  if exist "%USERPROFILE%\.cargo\bin\cargo.exe" (
    set "PATH=%USERPROFILE%\.cargo\bin;%PATH%"
  )
)
where cargo >nul 2>nul
if errorlevel 1 (
  echo [FOUT] Rust/Cargo is niet gevonden in PATH.
  echo Installeer Rust via https://rustup.rs/ en start dit script opnieuw.
  exit /b 1
)

echo [1/2] Tauri voert npm run build uit voor de productie-webbuild.
echo [2/2] Daarna worden de Windows-app en beide installers gebouwd.
echo.
call "node_modules\.bin\tauri.cmd" build --bundles msi nsis
if errorlevel 1 goto :build_error

echo.
echo ============================================================
echo  Build voltooid. Gecontroleerde installerbestanden:
echo ============================================================
set "MSI_COUNT=0"
set "NSIS_COUNT=0"
for %%F in (src-tauri\target\release\bundle\msi\*.msi) do (
  if exist "%%F" (
    echo [MSI] %%~fF
    set /a MSI_COUNT+=1
  )
)
for %%F in (src-tauri\target\release\bundle\nsis\*-setup.exe) do (
  if exist "%%F" (
    echo [NSIS] %%~fF
    set /a NSIS_COUNT+=1
  )
)

if "%MSI_COUNT%"=="0" (
  echo [FOUT] De build is klaar, maar er is geen MSI-installer gevonden.
  exit /b 1
)
if "%NSIS_COUNT%"=="0" (
  echo [FOUT] De build is klaar, maar er is geen NSIS-setup.exe gevonden.
  exit /b 1
)

if exist "src-tauri\target\release\Novalude.exe" (
  echo [PORTABLE] %CD%\src-tauri\target\release\Novalude.exe
)
echo.
echo Klaar: MSI_COUNT=%MSI_COUNT%, NSIS_COUNT=%NSIS_COUNT%.
exit /b 0

:build_error
echo.
echo [FOUT] De build is mislukt. Controleer de bovenstaande output.
exit /b 1
