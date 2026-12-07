/** 自定义音源存在 SQLite 里，也可以整份导入、导出。 */

import { randomBytes } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import type { CustomCapability, CustomSourceConfig } from '../../../shared/types';
import { HttpError } from '../errors';
import type { SourcePlugin } from '../plugins/types';
import { createCustomPlugin } from './plugin';

const CAPABILITY_KEYS = ['search', 'getPlayUrl', 'getLyric', 'getCover', 'getPlaylist'] as const;

function cleanCapability(value: unknown): CustomCapability | undefined {
  if (!value || typeof value !== 'object') return undefined;
  const raw = value as Record<string, unknown>;
  const path = typeof raw.path === 'string' ? raw.path.trim() : '';
  if (!path) return undefined;
  const method = raw.method === 'POST' ? 'POST' : 'GET';
  const text = (key: string) => (typeof raw[key] === 'string' ? raw[key].trim() : undefined);
  const unit = raw.durationUnit === 's' ? 's' : 'ms';
  return {
    method,
    path,
    body: text('body'),
    listPath: text('listPath'),
    idPath: text('idPath'),
    titlePath: text('titlePath'),
    artistPath: text('artistPath'),
    albumPath: text('albumPath'),
    durationPath: text('durationPath'),
    durationUnit: unit,
    coverPath: text('coverPath'),
    urlPath: text('urlPath'),
    lyricPath: text('lyricPath'),
    namePath: text('namePath'),
  };
}

export function normalizeCustomSource(input: unknown, fallbackId?: string): CustomSourceConfig {
  if (!input || typeof input !== 'object') throw new HttpError(400, '音源配置不是一个对象');
  const raw = input as Record<string, unknown>;
  const name = typeof raw.name === 'string' ? raw.name.trim() : '';
  if (!name) throw new HttpError(400, '请填写音源名称');
  if (name.length > 20) throw new HttpError(400, '音源名称请控制在 20 个字以内');
  const baseUrl = typeof raw.baseUrl === 'string' ? raw.baseUrl.trim().replace(/\/$/, '') : '';
  if (!baseUrl) throw new HttpError(400, '请填写接口根地址');
  let parsed: URL;
  try {
    parsed = new URL(baseUrl);
  } catch {
    throw new HttpError(400, '接口根地址不是合法的网址，需要以 http:// 或 https:// 开头');
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new HttpError(400, '接口根地址只支持 http 或 https');
  }
  if (/unlock|unblock/i.test(baseUrl)) throw new HttpError(400, '根地址里不能包含解锁字样');
  const idRaw = typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : fallbackId;
  const id = idRaw && /^c-[a-z0-9]{4,24}$/.test(idRaw) ? idRaw : `c-${randomBytes(4).toString('hex')}`;
  const headers: Record<string, string> = {};
  if (raw.headers && typeof raw.headers === 'object' && !Array.isArray(raw.headers)) {
    for (const [key, value] of Object.entries(raw.headers as Record<string, unknown>)) {
      if (!/^[\w-]{1,40}$/.test(key)) throw new HttpError(400, `请求头名称无效：${key}`);
      if (typeof value !== 'string' || value.length > 500) throw new HttpError(400, `请求头内容无效：${key}`);
      headers[key] = value;
    }
  }
  if (Object.keys(headers).length > 20) throw new HttpError(400, '请求头最多 20 个');
  const config: CustomSourceConfig = {
    id,
    name,
    enabled: raw.enabled !== false,
    baseUrl,
    headers,
  };
  for (const key of CAPABILITY_KEYS) {
    const capability = cleanCapability(raw[key]);
    if (capability) config[key] = capability;
  }
  return config;
}

interface Row {
  id: string;
  config_json: string;
}

export function createCustomSourceStore(db: DatabaseSync) {
  function readAll(): CustomSourceConfig[] {
    const rows = db.prepare('SELECT id, config_json FROM custom_sources ORDER BY updated_at DESC').all() as unknown as Row[];
    return rows.map((row) => normalizeCustomSource(JSON.parse(row.config_json), row.id));
  }

  return {
    list: readAll,
    plugins(): SourcePlugin[] {
      return readAll().map((config) => createCustomPlugin(config));
    },
    save(input: unknown): CustomSourceConfig {
      const existingCount = db.prepare('SELECT COUNT(*) AS c FROM custom_sources').get() as { c: number } | undefined;
      const config = normalizeCustomSource(input);
      const already = db.prepare('SELECT id FROM custom_sources WHERE id = ?').get(config.id);
      if (!already && Number(existingCount?.c ?? 0) >= 20) throw new HttpError(400, '最多保存 20 个自定义音源');
      const now = new Date().toISOString();
      db.prepare(
        `INSERT INTO custom_sources (id, name, enabled, config_json, updated_at)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           name = excluded.name,
           enabled = excluded.enabled,
           config_json = excluded.config_json,
           updated_at = excluded.updated_at`,
      ).run(config.id, config.name, config.enabled ? 1 : 0, JSON.stringify(config), now);
      return config;
    },
    remove(id: string): void {
      const result = db.prepare('DELETE FROM custom_sources WHERE id = ?').run(id);
      if (Number(result.changes) === 0) throw new HttpError(404, '没有这个自定义音源');
    },
    setEnabled(id: string, enabled: boolean): CustomSourceConfig {
      const row = db.prepare('SELECT config_json FROM custom_sources WHERE id = ?').get(id) as { config_json: string } | undefined;
      if (!row) throw new HttpError(404, '没有这个自定义音源');
      const config = normalizeCustomSource({ ...(JSON.parse(row.config_json) as object), enabled, id });
      db.prepare('UPDATE custom_sources SET enabled = ?, config_json = ?, name = ?, updated_at = ? WHERE id = ?').run(
        enabled ? 1 : 0,
        JSON.stringify(config),
        config.name,
        new Date().toISOString(),
        id,
      );
      return config;
    },
    replaceAll(inputs: unknown[]): CustomSourceConfig[] {
      db.exec('BEGIN');
      try {
        db.prepare('DELETE FROM custom_sources').run();
        for (const input of inputs.slice(0, 20)) this.save(input);
        db.exec('COMMIT');
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
      return readAll();
    },
  };
}

export type CustomSourceStore = ReturnType<typeof createCustomSourceStore>;
