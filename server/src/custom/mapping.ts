/** 把用户填的路径和 JSON 位置变成真正的请求与歌曲字段。 */

import type { CustomCapability } from '../../../shared/types';
import type { LyricLine } from '../../../shared/types';
import { parseLrc } from '../plugins/lrc';

const PLACEHOLDERS = ['keyword', 'id', 'page'] as const;

export function fillTemplate(template: string, vars: Record<string, string>, encode: boolean): string {
  return template.replace(/\{(keyword|id|page)\}/g, (raw, key: string) => {
    if (!PLACEHOLDERS.includes(key as (typeof PLACEHOLDERS)[number])) return raw;
    const value = vars[key] ?? '';
    return encode ? encodeURIComponent(value) : value.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
  });
}

/** 点号路径，数字表示数组下标，例如 result.songs 或 data.0.url。 */
export function getByPath(data: unknown, path: string | undefined): unknown {
  const trimmed = path?.trim() ?? '';
  if (!trimmed) return undefined;
  let current: unknown = data;
  for (const part of trimmed.split('.')) {
    if (current == null) return undefined;
    if (Array.isArray(current)) {
      const index = Number(part);
      if (!Number.isInteger(index)) return undefined;
      current = current[index];
      continue;
    }
    if (typeof current === 'object') {
      current = (current as Record<string, unknown>)[part];
      continue;
    }
    return undefined;
  }
  return current;
}

export function asText(value: unknown): string {
  if (typeof value === 'string' || typeof value === 'number') return String(value).trim();
  if (!Array.isArray(value)) return '';
  return value
    .map((item) => {
      if (typeof item === 'string' || typeof item === 'number') return String(item).trim();
      if (item && typeof item === 'object' && 'name' in item) {
        const name = (item as { name?: unknown }).name;
        return typeof name === 'string' ? name.trim() : '';
      }
      return '';
    })
    .filter(Boolean)
    .join('、');
}

export function readDuration(value: unknown, unit: CustomCapability['durationUnit']): number {
  const numeric = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(numeric) || numeric < 0) return 0;
  return unit === 's' ? Math.round(numeric * 1000) : Math.round(numeric);
}

export function readLyrics(value: unknown): LyricLine[] {
  if (typeof value === 'string') return parseLrc(value);
  if (!Array.isArray(value)) return [];
  const lines: LyricLine[] = [];
  for (const item of value) {
    if (!item || typeof item !== 'object') continue;
    const record = item as Record<string, unknown>;
    const time = Number(record.time ?? record.t ?? 0);
    const text = asText(record.text ?? record.lineLyric ?? record.lyric);
    if (!text || !Number.isFinite(time) || time < 0) continue;
    lines.push({ time, text });
  }
  return lines.sort((a, b) => a.time - b.time);
}

const BLOCKED = /unlock|unblock|\/song\/url\/v1/i;

export function assertOrdinaryRequest(value: string): void {
  if (BLOCKED.test(value)) {
    throw new Error('已拒绝带有解锁或会员音质字样的地址，请改用对方的普通接口');
  }
}
