/** 飞猫音乐桌面版。窗口里打开本机服务，不显示命令行。 */

const { app, BrowserWindow, dialog, ipcMain } = require('electron');
const http = require('node:http');
const path = require('node:path');

const port = 41234;

function appRoot() {
  return app.isPackaged ? process.resourcesPath : path.join(__dirname, '..');
}

function waitForServer() {
  return new Promise((resolve, reject) => {
    let tries = 0;
    const timer = setInterval(() => {
      const request = http.get(`http://127.0.0.1:${port}/api/health`, (response) => {
        response.resume();
        if (response.statusCode === 200) {
          clearInterval(timer);
          resolve();
        }
      });
      request.on('error', () => {
        tries += 1;
        if (tries > 50) {
          clearInterval(timer);
          reject(new Error('服务没有启动'));
        }
      });
    }, 200);
  });
}

ipcMain.handle('pick-folder', async () => {
  const result = await dialog.showOpenDialog({
    title: '选择音乐文件夹',
    properties: ['openDirectory'],
  });
  if (result.canceled) return null;
  return result.filePaths[0] || null;
});

app.whenReady().then(async () => {
  process.env.FEIMAO_DESKTOP = '1';
  process.env.DATA_DIR = app.getPath('userData');
  process.env.HOST = '127.0.0.1';
  process.env.PORT = String(port);
  process.env.FEIMAO_CLIENT_DIST = app.isPackaged
    ? path.join(process.resourcesPath, 'client-dist')
    : path.join(__dirname, '../client/dist');
  process.chdir(path.join(__dirname, '..'));
  require(path.join(appRoot(), 'dist-server', 'index.cjs'));
  await waitForServer();
  const window = new BrowserWindow({
    width: 1200,
    height: 800,
    minWidth: 800,
    minHeight: 600,
    title: '飞猫音乐',
    icon: path.join(__dirname, '../client/public/icons/icon-512.png'),
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });
  await window.loadURL(`http://127.0.0.1:${port}/`);
});

app.on('window-all-closed', () => {
  app.quit();
});
