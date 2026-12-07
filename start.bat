@echo off
chcp 65001 >nul
cd /d "%~dp0"
where node >nul 2>&1
if errorlevel 1 (
  echo 未检测到 Node.js。请先安装 Node.js 22 或更高版本：https://nodejs.org/
  pause
  exit /b 1
)
echo 正在安装依赖并启动飞猫音乐……
call npm install
if errorlevel 1 (
  echo 安装失败。如果下载很慢，可以先执行：
  echo npm config set registry https://registry.npmmirror.com
  pause
  exit /b 1
)
start "" cmd /c "timeout /t 4 /nobreak >nul & start http://127.0.0.1:5173"
call npm run dev
echo.
echo 飞猫音乐已停止。
pause
