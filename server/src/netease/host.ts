/** 在桌面版里自动拉起 MIT 许可的 NeteaseCloudMusicApi。只监听本机。 */

import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export async function startEmbeddedNetease(port = 41233): Promise<string | null> {
  const appRoot = process.env.FEIMAO_APP_ROOT || process.cwd();
  const require = createRequire(path.join(appRoot, 'package.json'));
  let serveNcmApi: (options: { port: number; host: string; checkVersion: boolean }) => Promise<unknown>;
  try {
    serveNcmApi = require('NeteaseCloudMusicApi/server.js').serveNcmApi;
  } catch {
    console.warn('没有找到 NeteaseCloudMusicApi，扫码登录会改用网页普通接口。');
    return null;
  }
  const token = path.join(os.tmpdir(), 'anonymous_token');
  if (!fs.existsSync(token)) fs.writeFileSync(token, '');
  await serveNcmApi({ port, host: '127.0.0.1', checkVersion: false });
  const base = `http://127.0.0.1:${port}`;
  console.log(`已在本机启动网易云社区接口：${base}`);
  return base;
}
