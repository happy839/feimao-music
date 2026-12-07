/** 飞猫音乐服务入口。 */

import fs from 'node:fs';
import path from 'node:path';
import { buildApp } from './app';
import { loadConfig } from './config';
import { loadEnvFile } from './env';
import { startEmbeddedNetease } from './netease/host';
import { setNeteaseApiBase } from './netease/qr';
import { createDefaultPlugins } from './plugins/registry';
import { enableJapaneseKanjiCached } from './romanize-ja';

loadEnvFile();

async function main(): Promise<void> {
  enableJapaneseKanjiCached();
  const config = loadConfig();
  if (!config.neteaseApiBase && process.env.FEIMAO_DESKTOP === '1') {
    const embedded = await startEmbeddedNetease();
    if (embedded) config.neteaseApiBase = embedded;
  }
  setNeteaseApiBase(config.neteaseApiBase ?? '');
  for (const warning of config.warnings) console.warn(`提示：${warning}`);
  const plugins = createDefaultPlugins(config);
  const dist = process.env.FEIMAO_CLIENT_DIST
    ? path.resolve(process.env.FEIMAO_CLIENT_DIST)
    : path.resolve(process.cwd(), '../client/dist');
  const staticRoot = fs.existsSync(path.join(dist, 'index.html')) ? dist : null;
  const shownHostEarly = config.host === '0.0.0.0' ? '127.0.0.1' : config.host;
  const app = await buildApp({
    dataDir: config.dataDir,
    plugins,
    pluginTimeoutMs: config.pluginTimeoutMs,
    logger: true,
    staticRoot,
    selfBaseUrl: `http://${shownHostEarly}:${config.port}`,
  });

  try {
    await app.listen({ port: config.port, host: config.host });
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === 'EADDRINUSE') {
      console.error(`端口 ${config.port} 已被占用。请关闭占用它的程序，或在 .env 里把 PORT 换成别的端口。`);
    }
    throw error;
  }

  const shownHost = config.host === '0.0.0.0' ? '127.0.0.1' : config.host;
  console.log(`飞猫音乐服务已启动：http://${shownHost}:${config.port}`);
  console.log('开发界面一般在 http://127.0.0.1:5173');
  console.log(`数据文件：${path.join(config.dataDir, 'feimao.db')}`);
  console.log('个人自用：只播放各平台普通请求返回的地址，不绕过会员与版权限制。');
  if (config.host === '0.0.0.0') {
    console.warn('正在监听所有网卡。请只在你信任的网络里使用，不要暴露到公网。');
  }
  for (const plugin of plugins) {
    const state = !plugin.meta.configured ? '未配置' : plugin.meta.defaultEnabled ? '默认开启' : '默认关闭';
    const kind = plugin.meta.stability === 'demo' ? '演示' : '非官方，不稳定';
    console.log(`音源 ${plugin.meta.name}：${state}（${kind}）`);
  }
  if (staticRoot) console.log('已找到打包后的界面，本端口也可以直接打开页面。');
}

main().catch((error: unknown) => {
  console.error('飞猫音乐启动失败');
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
