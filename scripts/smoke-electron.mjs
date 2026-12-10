/** 打包后的桌面程序冒烟测试。不走 dev 模式。用法：node scripts/smoke-electron.mjs */

import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const unpacked = path.join(root, 'release', 'linux-unpacked');
const shots = path.join(root, 'release', 'smoke');
const debugPort = 9333;

function findBinary(dir) {
  const names = fs.readdirSync(dir);
  const preferred = ['飞猫音乐', 'feimao'];
  for (const name of preferred) {
    const candidate = path.join(dir, name);
    if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) return candidate;
  }
  const executable = names
    .map((name) => path.join(dir, name))
    .find((file) => {
      try {
        const stat = fs.statSync(file);
        return stat.isFile() && (stat.mode & 0o111) && !file.endsWith('.so');
      } catch {
        return false;
      }
    });
  if (!executable) throw new Error(`在 ${dir} 里找不到可执行文件`);
  return executable;
}

function httpGet(url) {
  return new Promise((resolve, reject) => {
    const request = http.get(url, (response) => {
      const chunks = [];
      response.on('data', (chunk) => chunks.push(chunk));
      response.on('end', () => {
        resolve({ status: response.statusCode || 0, body: Buffer.concat(chunks).toString('utf8') });
      });
    });
    request.on('error', reject);
  });
}

async function healthOn(port) {
  try {
    const result = await httpGet(`http://127.0.0.1:${port}/api/health`);
    return result.status === 200 && result.body.includes('飞猫音乐');
  } catch {
    return false;
  }
}

async function findHealthPort() {
  for (let port = 41234; port < 41264; port += 1) {
    if (await healthOn(port)) return port;
  }
  return 0;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function launch(binary, { userData, extraEnv = {}, args = [] }) {
  return spawn(binary, [`--user-data-dir=${userData}`, `--remote-debugging-port=${debugPort}`, '--no-sandbox', ...args], {
    env: { ...process.env, ...extraEnv, DISPLAY: process.env.DISPLAY || ':1' },
    stdio: 'inherit',
  });
}

async function stop(child) {
  if (!child || child.killed || child.exitCode !== null) return;
  child.kill('SIGTERM');
  const ended = await Promise.race([
    new Promise((resolve) => child.once('exit', resolve)),
    sleep(3000).then(() => false),
  ]);
  if (ended === false) child.kill('SIGKILL');
}

async function waitForHealth() {
  for (let i = 0; i < 40; i += 1) {
    const port = await findHealthPort();
    if (port) return port;
    await sleep(250);
  }
  throw new Error('打包后的程序没有在 41234 附近把 /api/health 打开');
}

async function cdp(expression) {
  const list = await fetch(`http://127.0.0.1:${debugPort}/json/list`).then((response) => response.json());
  const page = list.find((item) => item.type === 'page' && item.webSocketDebuggerUrl);
  if (!page) throw new Error('没有找到可调试的窗口页面');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve);
    ws.addEventListener('error', reject);
  });
  let seq = 0;
  function send(method, params) {
    const id = ++seq;
    return new Promise((resolve, reject) => {
      const onMessage = (event) => {
        const data = JSON.parse(event.data);
        if (data.id !== id) return;
        ws.removeEventListener('message', onMessage);
        if (data.error) reject(new Error(data.error.message));
        else resolve(data.result);
      };
      ws.addEventListener('message', onMessage);
      ws.send(JSON.stringify({ id, method, params }));
    });
  }
  const evaluated = await send('Runtime.evaluate', { expression, returnByValue: true });
  const shot = await send('Page.captureScreenshot', { format: 'png' });
  ws.close();
  return { value: evaluated.result?.value, png: Buffer.from(shot.data, 'base64') };
}

async function occupy(port) {
  return new Promise((resolve, reject) => {
    const server = http.createServer((_req, res) => {
      res.writeHead(200);
      res.end('occupied');
    });
    server.once('error', reject);
    server.listen(port, '127.0.0.1', () => resolve(server));
  });
}

async function main() {
  fs.mkdirSync(shots, { recursive: true });
  const binary = findBinary(unpacked);
  const userData = fs.mkdtempSync(path.join(os.tmpdir(), 'feimao-smoke-'));
  console.log('binary', binary);
  const child = launch(binary, { userData });
  try {
    const port = await waitForHealth();
    const health = await httpGet(`http://127.0.0.1:${port}/api/health`);
    if (health.status !== 200 || !health.body.includes('飞猫音乐')) {
      throw new Error(`health 异常：${health.status} ${health.body}`);
    }
    const page = await httpGet(`http://127.0.0.1:${port}/`);
    if (page.status !== 200 || !page.body.includes('飞猫音乐')) {
      throw new Error('首页没有加载出来');
    }
    await sleep(800);
    const captured = await cdp('document.body ? document.body.innerText.slice(0, 200) : ""');
    const homeShot = path.join(shots, 'packaged-home.png');
    fs.writeFileSync(homeShot, captured.png);
    console.log('health', port, health.body);
    console.log('page', captured.value);
    console.log('screenshot', homeShot);
  } finally {
    await stop(child);
  }

  const blocker = await occupy(41234);
  const userData2 = fs.mkdtempSync(path.join(os.tmpdir(), 'feimao-smoke-port-'));
  const moved = launch(binary, { userData: userData2 });
  try {
    const port = await waitForHealth();
    if (port === 41234) throw new Error('41234 被占用时仍然停在这个端口');
    console.log('fallback-port', port);
  } finally {
    await stop(moved);
    blocker.close();
  }

  const userData3 = fs.mkdtempSync(path.join(os.tmpdir(), 'feimao-smoke-fail-'));
  const failing = launch(binary, { userData: userData3, extraEnv: { FEIMAO_BOOT_FAIL: '1' } });
  await sleep(1500);
  const dialogShot = path.join(shots, 'error-dialog.png');
  await new Promise((resolve) => {
    const grab = spawn('ffmpeg', ['-y', '-f', 'x11grab', '-video_size', '1280x800', '-i', process.env.DISPLAY || ':1', '-frames:v', '1', dialogShot], { stdio: 'ignore' });
    grab.on('exit', () => resolve());
  });
  const log = path.join(userData3, 'logs', 'main.log');
  const logged = fs.existsSync(log) ? fs.readFileSync(log, 'utf8') : '';
  if (!logged.includes('冒烟测试')) throw new Error(`错误没有写入日志：${log}`);
  console.log('error-log', log);
  console.log('error-shot', dialogShot);
  await stop(failing);
  console.log('smoke-ok');
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
