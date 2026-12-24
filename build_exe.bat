@echo off
chcp 65001 >nul
cd /d "%~dp0"
where node >nul 2>nul || (echo 需要先安装 Node.js：https://nodejs.org & pause & exit /b 1)
where go >nul 2>nul || (echo 需要先安装 Go：https://go.dev/dl & pause & exit /b 1)
call npm ci || (pause & exit /b 1)
call npm run exe || (pause & exit /b 1)
echo.
echo 完成：release\CubeSerpent.exe
if not "%1"=="nopause" pause
