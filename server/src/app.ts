/** 组装飞猫音乐服务：数据库、音源、接口。测试和正式启动共用这里。 */

import cors from '@fastify/cors';
import Fastify, { type FastifyInstance } from 'fastify';
import { createCustomSourceStore } from './custom/store';
import { openDatabase } from './db';
import { createLocalPlugin, initLocalLibrary } from './local/library';
import { initNeteaseSession } from './netease/session';
import { createPlaylistStore } from './playlists';
import { createRegistry } from './plugins/registry';
import type { SourcePlugin } from './plugins/types';
import { createPlayback } from './services/playback';
import { registerRoutes } from './routes';

export interface BuildAppOptions {
  dataDir: string;
  plugins: SourcePlugin[];
  pluginTimeoutMs?: number;
  logger?: boolean;
  staticRoot?: string | null;
  selfBaseUrl?: string;
}

export async function buildApp(options: BuildAppOptions): Promise<FastifyInstance> {
  const db = openDatabase(options.dataDir);
  initLocalLibrary(db, options.dataDir);
  initNeteaseSession(options.dataDir);
  const custom = createCustomSourceStore(db);
  const registry = createRegistry(db, [...options.plugins, createLocalPlugin()], custom);
  const store = createPlaylistStore(db);
  const playback = createPlayback(registry, options.pluginTimeoutMs ?? 8000);
  const app = Fastify({ logger: options.logger ?? false });
  await app.register(cors, { origin: true });
  registerRoutes(app, {
    registry,
    store,
    custom,
    playback,
    pluginTimeoutMs: options.pluginTimeoutMs ?? 8000,
    staticRoot: options.staticRoot ?? null,
    selfBaseUrl: options.selfBaseUrl ?? 'http://127.0.0.1:3780',
  });
  app.addHook('onClose', async () => {
    db.close();
  });
  return app;
}
