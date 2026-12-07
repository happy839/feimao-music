/** 飞猫音乐的运行配置。音源地址都从环境变量来，不把密钥写进代码。 */

import path from 'node:path';

export interface AppConfig {
  port: number;
  host: string;
  dataDir: string;
  pluginTimeoutMs: number;
  demoDefaultEnabled: boolean;
  neteaseApiBase: string | null;
  kuwoDefaultEnabled: boolean;
  kuwoSearchBase: string;
  kuwoPlayBase: string;
  kuwoLyricBase: string;
  kuwoPlaylistBase: string;
  kuwoCoverBase: string;
  warnings: string[];
}

function readPort(value: string | undefined, fallback: number): number {
  const n = Number(value ?? fallback);
  if (!Number.isInteger(n) || n < 1 || n > 65535) return fallback;
  return n;
}

function readTimeout(value: string | undefined): number {
  const n = Number(value ?? 8000);
  if (!Number.isFinite(n) || n < 500) return 8000;
  return Math.min(Math.floor(n), 30000);
}

function flag(value: string | undefined, fallback: boolean): boolean {
  if (value === undefined || value.trim() === '') return fallback;
  return !/^(0|false|off|no)$/i.test(value.trim());
}

function trimBase(value: string | undefined, fallback: string): string {
  const raw = (value ?? '').trim().replace(/\/$/, '');
  if (!raw) return fallback;
  try {
    const url = new URL(raw);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return fallback;
    return raw;
  } catch {
    return fallback;
  }
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const warnings: string[] = [];
  const neteaseRaw = (env.NETEASE_API_BASE ?? '').trim().replace(/\/$/, '');
  let neteaseApiBase: string | null = null;
  if (neteaseRaw) {
    try {
      const url = new URL(neteaseRaw);
      if (url.protocol !== 'http:' && url.protocol !== 'https:') {
        warnings.push('NETEASE_API_BASE 不是 http(s) 地址，网易云音源未启用');
      } else if (/unlock|unblock/i.test(neteaseRaw)) {
        warnings.push('NETEASE_API_BASE 看起来指向解锁接口，已拒绝启用');
      } else {
        neteaseApiBase = neteaseRaw;
      }
    } catch {
      warnings.push('NETEASE_API_BASE 不是合法地址，网易云音源未启用');
    }
  }

  const kuwoApi = (env.KUWO_API_BASE ?? '').trim();
  const kuwoForcedOff = /^(off|0|false|no)$/i.test(kuwoApi);
  if (kuwoApi && !kuwoForcedOff) {
    warnings.push('KUWO_API_BASE 只用于关闭（填 off）。要改地址请分别设置 KUWO_SEARCH_BASE 等变量');
  }

  return {
    port: readPort(env.PORT, 3780),
    host: (env.HOST ?? '127.0.0.1').trim() || '127.0.0.1',
    dataDir: path.resolve(process.cwd(), env.DATA_DIR?.trim() || './data'),
    pluginTimeoutMs: readTimeout(env.PLUGIN_TIMEOUT_MS),
    demoDefaultEnabled: flag(env.DEMO_PLUGIN, true),
    neteaseApiBase,
    kuwoDefaultEnabled: flag(env.KUWO_PLUGIN, true) && !kuwoForcedOff,
    kuwoSearchBase: trimBase(env.KUWO_SEARCH_BASE, 'http://search.kuwo.cn'),
    kuwoPlayBase: trimBase(env.KUWO_PLAY_BASE, 'http://antiserver.kuwo.cn'),
    kuwoLyricBase: trimBase(env.KUWO_LYRIC_BASE, 'https://www.kuwo.cn'),
    kuwoPlaylistBase: trimBase(env.KUWO_PLAYLIST_BASE, 'http://nplserver.kuwo.cn'),
    kuwoCoverBase: trimBase(env.KUWO_COVER_BASE, 'https://img1.kuwo.cn'),
    warnings,
  };
}
