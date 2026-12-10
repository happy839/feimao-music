/** 封面：其他音源只代理插件给出的公网图片。没有封面时用金色标签上的飞猫，不用文字。 */

import fs from 'node:fs';
import path from 'node:path';
import type { Registry } from '../plugins/registry';
import { BROWSER_UA, isAllowedPlayUrl } from '../plugins/http';
import { toMessage } from '../text';

const cache = new Map<string, { type: string; body: Buffer }>();

export interface CoverPayload {
  type: string;
  body: Buffer | string;
  fallback?: boolean;
}

function fallbackPng(): Buffer {
  const candidates = [
    path.resolve(process.cwd(), 'client/public/icons/cover-fallback.png'),
    path.resolve(process.cwd(), 'client/dist/icons/cover-fallback.png'),
    path.resolve(process.cwd(), '../client/public/icons/cover-fallback.png'),
    path.resolve(process.cwd(), '../client/dist/icons/cover-fallback.png'),
    process.env.FEIMAO_CLIENT_DIST ? path.join(process.env.FEIMAO_CLIENT_DIST, 'icons/cover-fallback.png') : '',
  ].filter(Boolean);
  for (const file of candidates) {
    if (fs.existsSync(file)) return fs.readFileSync(file);
  }
  throw new Error('找不到默认封面');
}

export function placeholder(): CoverPayload {
  return { type: 'image/png', body: fallbackPng(), fallback: true };
}

function remember(key: string, value: { type: string; body: Buffer }): void {
  if (cache.has(key)) cache.delete(key);
  cache.set(key, value);
  if (cache.size > 60) {
    const oldest = cache.keys().next().value;
    if (oldest) cache.delete(oldest);
  }
}

export async function loadCover(
  registry: Registry,
  source: string,
  trackId: string,
  signal: AbortSignal,
  trustedOrigin?: string,
): Promise<CoverPayload> {
  if (source === 'demo') return placeholder();
  const cached = cache.get(`${source}:${trackId}`);
  if (cached) return cached;
  const plugin = registry.get(source);
  if (!plugin || !registry.isEnabled(plugin)) {
    return placeholder();
  }
  try {
    const remote = await plugin.getCover(trackId, { signal });
    if (!remote || !isAllowedPlayUrl(remote, trustedOrigin)) {
      return placeholder();
    }
    const response = await fetch(remote, {
      signal,
      redirect: 'follow',
      headers: { 'User-Agent': BROWSER_UA, Accept: 'image/*' },
    });
    if (!response.ok) return placeholder();
    const type = response.headers.get('content-type') || '';
    if (!type.startsWith('image/')) return placeholder();
    const body = Buffer.from(await response.arrayBuffer());
    if (body.length === 0 || body.length > 2_000_000) {
      return placeholder();
    }
    const stored = { type, body };
    remember(`${source}:${trackId}`, stored);
    return stored;
  } catch (error) {
    void toMessage(error);
    return placeholder();
  }
}
