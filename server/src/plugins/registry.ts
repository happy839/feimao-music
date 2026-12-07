/** 音源注册表。哪个音源开着，记在 SQLite 里，重启后还在。 */

import type { DatabaseSync } from 'node:sqlite';
import type { SourceMeta } from '../../../shared/types';
import type { AppConfig } from '../config';
import { HttpError } from '../errors';
import { createDemoPlugin } from './demo';
import { createKuwoPlugin, kuwoOptionsFromConfig } from './kuwo';
import { createNeteasePlugin } from './netease';
import type { CustomSourceStore } from '../custom/store';
import type { SourcePlugin } from './types';

export interface Registry {
  list(): SourceMeta[];
  get(id: string): SourcePlugin | undefined;
  enabled(): SourcePlugin[];
  isEnabled(plugin: SourcePlugin): boolean;
  setEnabled(id: string, enabled: boolean): SourceMeta;
}

export function createDefaultPlugins(config: AppConfig): SourcePlugin[] {
  return [
    createDemoPlugin({ defaultEnabled: config.demoDefaultEnabled }),
    createNeteasePlugin({ baseUrl: config.neteaseApiBase }),
    createKuwoPlugin(kuwoOptionsFromConfig(config)),
  ];
}

export function createRegistry(db: DatabaseSync, plugins: SourcePlugin[], custom?: CustomSourceStore): Registry {
  const byId = new Map(plugins.map((plugin) => [plugin.meta.id, plugin]));

  function customPlugins(): SourcePlugin[] {
    return custom?.plugins() ?? [];
  }

  function allPlugins(): SourcePlugin[] {
    return [...plugins, ...customPlugins()];
  }

  function isEnabled(plugin: SourcePlugin): boolean {
    if (!plugin.meta.configured) return false;
    if (plugin.meta.id.startsWith('c-')) return plugin.meta.defaultEnabled;
    const row = db.prepare('SELECT enabled FROM source_settings WHERE source_id = ?').get(plugin.meta.id) as
      | { enabled: number }
      | undefined;
    if (row) return Number(row.enabled) === 1;
    return plugin.meta.defaultEnabled;
  }

  function list(): SourceMeta[] {
    return allPlugins().map((plugin) => ({
      id: plugin.meta.id,
      name: plugin.meta.name,
      stability: plugin.meta.stability,
      configured: plugin.meta.configured,
      enabled: isEnabled(plugin),
      description: plugin.meta.description,
      stabilityNote: plugin.meta.stabilityNote,
    }));
  }

  return {
    list,
    isEnabled,
    get: (id) => byId.get(id) ?? customPlugins().find((plugin) => plugin.meta.id === id),
    enabled: () => allPlugins().filter((plugin) => isEnabled(plugin)),
    setEnabled(id, enabled) {
      if (id.startsWith('c-')) {
        if (!custom) throw new HttpError(404, '没有这个音源');
        custom.setEnabled(id, enabled);
        const meta = list().find((item) => item.id === id);
        if (!meta) throw new HttpError(404, '没有这个音源');
        return meta;
      }
      const plugin = byId.get(id);
      if (!plugin) throw new HttpError(404, '没有这个音源');
      if (enabled && !plugin.meta.configured) {
        throw new HttpError(400, `${plugin.meta.name}还没有配置接口地址，请先在环境变量里填写`);
      }
      db.prepare(
        `INSERT INTO source_settings (source_id, enabled, updated_at)
         VALUES (?, ?, ?)
         ON CONFLICT(source_id) DO UPDATE SET enabled = excluded.enabled, updated_at = excluded.updated_at`,
      ).run(id, enabled ? 1 : 0, new Date().toISOString());
      const meta = list().find((item) => item.id === id);
      if (!meta) throw new HttpError(404, '没有这个音源');
      return meta;
    },
  };
}
