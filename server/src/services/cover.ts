/** 封面：演示曲现场画，其他音源只代理插件给出的公网图片。失败时也返回一张占位图，避免裂图。 */

import type { Registry } from '../plugins/registry';
import { findDemoTrack } from '../plugins/demo-catalog';
import { BROWSER_UA, isAllowedPlayUrl } from '../plugins/http';
import { escapeXml, toMessage } from '../text';

const cache = new Map<string, { type: string; body: Buffer }>();

export function coverSvg(title: string, from: string, to: string): string {
  const initial = [...title][0] || '飞';
  const short = [...title].slice(0, 10).join('');
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400" viewBox="0 0 400 400">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${from}"/>
      <stop offset="1" stop-color="${to}"/>
    </linearGradient>
  </defs>
  <rect width="400" height="400" rx="48" fill="url(#g)"/>
  <circle cx="200" cy="156" r="62" fill="none" stroke="rgba(255,255,255,0.8)" stroke-width="8"/>
  <text x="200" y="178" text-anchor="middle" font-size="64" fill="#fffaf5" font-family="sans-serif">${escapeXml(initial)}</text>
  <text x="200" y="292" text-anchor="middle" font-size="28" fill="rgba(255,250,245,0.92)" font-family="sans-serif">${escapeXml(short)}</text>
</svg>`;
}

function placeholder(): string {
  return coverSvg('飞猫音乐', '#ff6a3d', '#2a130e');
}

function demoSvg(trackId: string): string {
  const track = findDemoTrack(trackId);
  if (!track) return placeholder();
  return coverSvg(track.title, track.palette[0], track.palette[1]);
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
): Promise<{ type: string; body: Buffer | string }> {
  if (source === 'demo') return { type: 'image/svg+xml; charset=utf-8', body: demoSvg(trackId) };
  const cached = cache.get(`${source}:${trackId}`);
  if (cached) return cached;
  const plugin = registry.get(source);
  if (!plugin || !registry.isEnabled(plugin)) {
    return { type: 'image/svg+xml; charset=utf-8', body: placeholder() };
  }
  try {
    const remote = await plugin.getCover(trackId, { signal });
    if (!remote || !isAllowedPlayUrl(remote, trustedOrigin)) {
      return { type: 'image/svg+xml; charset=utf-8', body: placeholder() };
    }
    const response = await fetch(remote, {
      signal,
      redirect: 'follow',
      headers: { 'User-Agent': BROWSER_UA, Accept: 'image/*' },
    });
    if (!response.ok) return { type: 'image/svg+xml; charset=utf-8', body: placeholder() };
    const type = response.headers.get('content-type') || '';
    if (!type.startsWith('image/')) return { type: 'image/svg+xml; charset=utf-8', body: placeholder() };
    const body = Buffer.from(await response.arrayBuffer());
    if (body.length === 0 || body.length > 2_000_000) {
      return { type: 'image/svg+xml; charset=utf-8', body: placeholder() };
    }
    const stored = { type, body };
    remember(`${source}:${trackId}`, stored);
    return stored;
  } catch (error) {
    void toMessage(error);
    return { type: 'image/svg+xml; charset=utf-8', body: placeholder() };
  }
}
