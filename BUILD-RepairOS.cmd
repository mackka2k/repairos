@echo off
cd /d "%~dp0"
where node >nul 2>nul || (echo Install Node.js LTS first: https://nodejs.org/ & pause & exit /b 1)
where cargo >nul 2>nul || (echo Install Rust stable MSVC and C++ Build Tools: https://v2.tauri.app/start/prerequisites/ & pause & exit /b 1)
if not exist node_modules (
  call npm ci
  if errorlevel 1 (pause & exit /b 1)
)
call npm run tauri build
if errorlevel 1 (pause & exit /b 1)
echo Installer: src-tauri\target\release\bundle\nsis
pause
