/** 飞猫音乐桌面版。窗口里打开本机服务，不显示命令行。 */

const { app, BrowserWindow, dialog, ipcMain } = require('electron');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');

const START_PORT = 41234;
let mainWindow = null;
let failed = false;

function logFilePath() {
  const dir = path.join(app.getPath('userData'), 'logs');
  fs.mkdirSync(dir, { recursive: true });
  return path.join(dir, 'main.log');
}

function writeLog(text) {
  try {
    const file = logFilePath();
    fs.appendFileSync(file, `[${new Date().toISOString()}] ${text}\n`);
    return file;
  } catch {
    return '';
  }
}

function reportFailure(error) {
  if (failed) return;
  failed = true;
  const detail = error instanceof Error ? error.stack || error.message : String(error);
  const summary = error instanceof Error ? error.message : String(error);
  const show = () => {
    const file = writeLog(detail);
    dialog.showErrorBox(
      '飞猫音乐没有启动',
      `出了什么错：${summary}\n\n完整记录在这个日志文件里：\n${file || '日志没能写下来'}`,
    );
    app.exit(1);
  };
  if (app.isReady()) show();
  else app.whenReady().then(show).catch(() => app.exit(1));
}

process.on('uncaughtException', (error) => {
  reportFailure(error);
});
process.on('unhandledRejection', (error) => {
  reportFailure(error instanceof Error ? error : new Error(String(error)));
});

function canListen(port) {
  return new Promise((resolve) => {
    const server = http.createServer();
    server.once('error', () => resolve(false));
    server.listen(port, '127.0.0.1', () => {
      server.close(() => resolve(true));
    });
  });
}

async function choosePort(start) {
  for (let port = start; port < start + 30; port += 1) {
    if (await canListen(port)) return port;
  }
  return new Promise((resolve, reject) => {
    const server = http.createServer();
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      const port = address && typeof address === 'object' ? address.port : 0;
      server.close(() => resolve(port));
    });
  });
}

function waitForServer(port) {
  return new Promise((resolve, reject) => {
    let tries = 0;
    const timer = setInterval(() => {
      const request = http.get(`http://127.0.0.1:${port}/api/health`, (response) => {
        response.resume();
        if (response.statusCode === 200) {
          clearInterval(timer);
          resolve();
          return;
        }
        tries += 1;
        if (tries > 50) {
          clearInterval(timer);
          reject(new Error(`服务没有在端口 ${port} 上就绪`));
        }
      });
      request.on('error', () => {
        tries += 1;
        if (tries > 50) {
          clearInterval(timer);
          reject(new Error(`服务没有在端口 ${port} 上启动`));
        }
      });
    }, 200);
  });
}

function splashHtml() {
  return `data:text/html;charset=utf-8,${encodeURIComponent(`<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><title>飞猫音乐</title>
<style>
  html,body{margin:0;height:100%;background:#120e0c;color:#f4ede6;font-family:"Segoe UI","Microsoft YaHei",sans-serif}
  body{display:grid;place-items:center}
  h1{margin:0;font-size:28px;font-weight:600}
  p{margin:12px 0 0;color:rgba(244,237,230,.62);font-size:15px}
</style></head>
<body><div><h1>飞猫音乐</h1><p>正在启动…</p></div></body></html>`)}`;
}

function openWindow() {
  if (mainWindow && !mainWindow.isDestroyed()) return mainWindow;
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    minWidth: 800,
    minHeight: 600,
    title: '飞猫音乐',
    backgroundColor: '#120e0c',
    show: true,
    icon: path.join(__dirname, 'icon.ico'),
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });
  const sendFull = (full) => {
    if (!mainWindow.isDestroyed()) mainWindow.webContents.send('fullscreen-change', full);
  };
  mainWindow.on('enter-full-screen', () => sendFull(true));
  mainWindow.on('leave-full-screen', () => sendFull(false));
  return mainWindow;
}

ipcMain.handle('set-fullscreen', (event, on) => {
  const win = BrowserWindow.fromWebContents(event.sender);
  if (!win) return false;
  win.setFullScreen(Boolean(on));
  return win.isFullScreen();
});

ipcMain.handle('pick-folder', async () => {
  const result = await dialog.showOpenDialog({
    title: '选择音乐文件夹',
    properties: ['openDirectory'],
  });
  if (result.canceled) return null;
  return result.filePaths[0] || null;
});

async function boot() {
  const window = openWindow();
  await window.loadURL(splashHtml());
  if (process.env.FEIMAO_BOOT_FAIL === '1') {
    throw new Error('冒烟测试：故意让启动失败，用来确认会弹出错误窗口。');
  }
  const port = await choosePort(Number(process.env.PORT) || START_PORT);
  process.env.FEIMAO_DESKTOP = '1';
  process.env.DATA_DIR = app.getPath('userData');
  process.env.HOST = '127.0.0.1';
  process.env.PORT = String(port);
  process.env.FEIMAO_CLIENT_DIST = app.isPackaged
    ? path.join(process.resourcesPath, 'client-dist')
    : path.join(__dirname, '..', 'client', 'dist');
  process.env.FEIMAO_APP_ROOT = path.join(__dirname, '..');
  writeLog(`准备在 127.0.0.1:${port} 启动服务`);
  require(path.join(__dirname, '..', 'dist-server', 'index.cjs'));
  await waitForServer(port);
  writeLog(`服务已就绪：127.0.0.1:${port}`);
  await window.loadURL(`http://127.0.0.1:${port}/`);
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.exit(0);
} else {
  app.on('second-instance', () => {
    const win = mainWindow;
    if (!win || win.isDestroyed()) return;
    if (win.isMinimized()) win.restore();
    win.show();
    win.focus();
  });
  app.on('window-all-closed', () => {
    app.quit();
  });
  app.whenReady().then(() => boot()).catch((error) => reportFailure(error));
}
