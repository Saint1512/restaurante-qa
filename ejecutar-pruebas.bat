@echo off
chcp 65001 >nul
cd /d "%~dp0"
where node >nul 2>nul || (echo Falta Node.js 20 o superior: https://nodejs.org & pause & exit /b 1)
if not exist node_modules (call npm install || (pause & exit /b 1))
call npx playwright install chromium || (pause & exit /b 1)
call npx playwright test
call npx playwright show-report
