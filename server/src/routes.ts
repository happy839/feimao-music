/** HTTP 接口。页面只和这些地址说话，不直接请求音乐平台。 */

import fs from 'node:fs';
import path from 'node:path';
import type { FastifyInstance } from 'fastify';
import { demoHttpExample, neteaseTemplate } from './custom/examples';
import { listLocalTracks, localCoverBytes, scanLocalFolder } from './local/library';
import { loginState, pollQrLogin, startQrLogin } from './netease/qr';
import { clearNeteaseCookie } from './netease/session';
import { registerOpenDemo } from './custom/open-demo';
import { testCustomSource } from './custom/plugin';
import { normalizeCustomSource, type CustomSourceStore } from './custom/store';
import { HttpError } from './errors';
import type { PlaylistStore } from './playlists';
import { isAllowedPlayUrl } from './plugins/http';
import type { Registry } from './plugins/registry';
import { loadCover } from './services/cover';
import type { Playback } from './services/playback';
import { searchAll } from './services/search';
import { sendAudio } from './services/stream';
import { toMessage } from './text';

interface Deps {
  registry: Registry;
  store: PlaylistStore;
  custom: CustomSourceStore;
  playback: Playback;
  pluginTimeoutMs: number;
  staticRoot: string | null;
  selfBaseUrl: string;
}

function queryValue(query: unknown, key: string): string {
  if (!query || typeof query !== 'object') return '';
  const value = (query as Record<string, unknown>)[key];
  return typeof value === 'string' ? value : '';
}

function paramValue(params: unknown, key: string): string {
  if (!params || typeof params !== 'object') return '';
  const value = (params as Record<string, unknown>)[key];
  return typeof value === 'string' ? value : '';
}

function requireSourceId(value: string): string {
  if (!/^[a-z0-9-]{1,32}$/.test(value)) throw new HttpError(400, '音源编号无效');
  return value;
}

function requireTrackId(value: string): string {
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(value)) throw new HttpError(400, '曲目编号无效');
  return value;
}

function contentTypeOf(file: string): string {
  if (file.endsWith('.html')) return 'text/html; charset=utf-8';
  if (file.endsWith('.js')) return 'text/javascript; charset=utf-8';
  if (file.endsWith('.css')) return 'text/css; charset=utf-8';
  if (file.endsWith('.svg')) return 'image/svg+xml';
  if (file.endsWith('.png')) return 'image/png';
  if (file.endsWith('.webmanifest')) return 'application/manifest+json';
  if (file.endsWith('.json')) return 'application/json';
  if (file.endsWith('.ico')) return 'image/x-icon';
  return 'application/octet-stream';
}

function readEnabled(body: unknown): boolean {
  if (!body || typeof body !== 'object' || typeof (body as { enabled?: unknown }).enabled !== 'boolean') {
    throw new HttpError(400, '请提供 enabled，值为 true 或 false');
  }
  return (body as { enabled: boolean }).enabled;
}

export function registerRoutes(app: FastifyInstance, deps: Deps): void {
  registerOpenDemo(app, deps.selfBaseUrl);
  app.get('/api/health', async () => ({ ok: true as const, name: '飞猫音乐' as const, phase: 1 as const }));

  app.get('/api/custom-sources/examples', async () => ({
    selfBase: deps.selfBaseUrl,
    demo: demoHttpExample(deps.selfBaseUrl),
    netease: neteaseTemplate(),
  }));
  app.get('/api/custom-sources/export', async () => ({ sources: deps.custom.list() }));
  app.get('/api/custom-sources', async () => ({ sources: deps.custom.list() }));
  app.post('/api/custom-sources/test', async (request) => {
    const body = (request.body ?? {}) as { config?: unknown; keyword?: string };
    const config = normalizeCustomSource(body.config);
    const keyword = typeof body.keyword === 'string' ? body.keyword : '晚风';
    return testCustomSource(config, keyword);
  });
  app.post('/api/custom-sources/import', async (request) => {
    const body = (request.body ?? {}) as { sources?: unknown; replace?: boolean };
    if (!Array.isArray(body.sources)) throw new HttpError(400, '文件里需要有 sources 列表');
    if (body.replace) return { sources: deps.custom.replaceAll(body.sources) };
    return { sources: body.sources.map((item) => deps.custom.save(item)) };
  });
  app.post('/api/custom-sources', async (request, reply) => {
    return reply.code(201).send({ source: deps.custom.save(request.body) });
  });
  app.put('/api/custom-sources/:id', async (request) => {
    const id = paramValue(request.params, 'id');
    if (!/^c-[a-z0-9]{4,24}$/.test(id)) throw new HttpError(400, '音源编号无效');
    const body = (request.body ?? {}) as Record<string, unknown>;
    return { source: deps.custom.save({ ...body, id }) };
  });
  app.delete('/api/custom-sources/:id', async (request) => {
    const id = paramValue(request.params, 'id');
    deps.custom.remove(id);
    return { ok: true };
  });

  app.get('/api/sources', async () => ({ sources: deps.registry.list() }));

  app.post('/api/sources/:id', async (request) => {
    const id = requireSourceId(paramValue(request.params, 'id'));
    return { source: deps.registry.setEnabled(id, readEnabled(request.body)) };
  });

  app.get('/api/search', async (request) => {
    const result = await searchAll(queryValue(request.query, 'q'), deps.registry.enabled(), deps.pluginTimeoutMs);
    for (const item of result.sourceErrors) request.log.warn({ source: item.source }, item.message);
    return result;
  });

  app.get('/api/lyrics', async (request) => {
    const source = requireSourceId(queryValue(request.query, 'source'));
    const trackId = requireTrackId(queryValue(request.query, 'trackId'));
    const plugin = deps.registry.get(source);
    if (!plugin || !deps.registry.isEnabled(plugin)) {
      return { source, trackId, lines: [], warning: '这个音源已关闭或不存在' };
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), deps.pluginTimeoutMs);
    try {
      const lines = await plugin.getLyric(trackId, { signal: controller.signal });
      return { source, trackId, lines };
    } catch (error) {
      return { source, trackId, lines: [], warning: toMessage(error) };
    } finally {
      clearTimeout(timer);
    }
  });

  app.get('/api/playback', async (request, reply) => {
    const source = requireSourceId(queryValue(request.query, 'source'));
    const trackId = requireTrackId(queryValue(request.query, 'trackId'));
    const controller = new AbortController();
    request.raw.on('close', () => controller.abort());
    const result = await deps.playback.resolve(source, trackId, controller.signal);
    if (!result.playable || !result.url) {
      return reply.code(422).send({ error: result.reason || '当前不可播放', playable: false });
    }
    if (!result.url.startsWith('internal://') && !isAllowedPlayUrl(result.url, result.trustedOrigin)) {
      return reply.code(422).send({ error: '播放地址无效或指向内网，已拒绝', playable: false });
    }
    return {
      playable: true as const,
      streamUrl: `/api/stream?source=${encodeURIComponent(source)}&trackId=${encodeURIComponent(trackId)}`,
    };
  });

  app.get('/api/stream', async (request, reply) => {
    const source = requireSourceId(queryValue(request.query, 'source'));
    const trackId = requireTrackId(queryValue(request.query, 'trackId'));
    const controller = new AbortController();
    request.raw.on('close', () => controller.abort());
    const result = await deps.playback.resolve(source, trackId, controller.signal);
    return sendAudio(request, reply, source, result);
  });

  app.post('/api/local/scan', async (request) => {
    const folder = (request.body as { path?: unknown } | null)?.path;
    if (typeof folder !== 'string' || !folder.trim()) throw new HttpError(400, '请选择要导入的文件夹');
    return scanLocalFolder(folder.trim());
  });
  app.get('/api/local/tracks', async () => ({ tracks: listLocalTracks() }));

  app.post('/api/netease/qr/start', async () => startQrLogin());
  app.get('/api/netease/qr/status', async (request) => {
    const key = queryValue(request.query, 'key');
    if (!key) throw new HttpError(400, '缺少二维码编号');
    return pollQrLogin(key);
  });
  app.get('/api/netease/session', async () => loginState());
  app.post('/api/netease/logout', async () => {
    clearNeteaseCookie();
    return { loggedIn: false };
  });

  app.get('/api/cover', async (request, reply) => {
    const source = requireSourceId(queryValue(request.query, 'source'));
    const trackId = requireTrackId(queryValue(request.query, 'trackId'));
    if (source === 'local') {
      const bytes = localCoverBytes(trackId);
      if (!bytes) return reply.type('image/svg+xml; charset=utf-8').send('<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><rect width="64" height="64" fill="#2a130e"/><text x="32" y="40" text-anchor="middle" fill="#fff4ea" font-size="28">本</text></svg>');
      return reply.type('image/jpeg').send(bytes);
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), deps.pluginTimeoutMs);
    try {
      const trusted = deps.custom.list().find((item) => item.id === source)?.baseUrl;
      const cover = await loadCover(deps.registry, source, trackId, controller.signal, trusted);
      return reply.type(cover.type).header('Cache-Control', 'public, max-age=3600').send(cover.body);
    } finally {
      clearTimeout(timer);
    }
  });

  app.get('/api/playlists', async () => ({ playlists: deps.store.list() }));

  app.post('/api/playlists', async (request, reply) => {
    const name = (request.body as { name?: unknown } | null)?.name;
    if (typeof name !== 'string') throw new HttpError(400, '请填写歌单名称');
    return reply.code(201).send({ playlist: deps.store.create(name) });
  });

  app.get('/api/playlists/:id', async (request) => ({
    playlist: deps.store.get(paramValue(request.params, 'id')),
  }));

  app.patch('/api/playlists/:id', async (request) => {
    const name = (request.body as { name?: unknown } | null)?.name;
    if (typeof name !== 'string') throw new HttpError(400, '请填写歌单名称');
    return { playlist: deps.store.rename(paramValue(request.params, 'id'), name) };
  });

  app.delete('/api/playlists/:id', async (request) => {
    deps.store.remove(paramValue(request.params, 'id'));
    return { ok: true };
  });

  app.post('/api/playlists/:id/tracks', async (request, reply) => {
    const body = (request.body ?? {}) as Record<string, unknown>;
    if (typeof body.source !== 'string' || typeof body.sourceTrackId !== 'string' || typeof body.title !== 'string') {
      throw new HttpError(400, '加入歌单时需要音源、曲目编号和歌名');
    }
    const saved = deps.store.addTrack(paramValue(request.params, 'id'), {
      source: body.source,
      sourceTrackId: body.sourceTrackId,
      title: body.title,
      artist: typeof body.artist === 'string' ? body.artist : '',
      album: typeof body.album === 'string' ? body.album : '',
      durationMs: typeof body.durationMs === 'number' ? body.durationMs : 0,
    });
    return reply.code(saved.duplicate ? 200 : 201).send(saved);
  });

  app.delete('/api/playlists/:id/tracks/:itemId', async (request) => {
    deps.store.removeTrack(paramValue(request.params, 'id'), paramValue(request.params, 'itemId'));
    return { ok: true };
  });

  app.setNotFoundHandler((request, reply) => {
    const urlPath = request.url.split('?')[0] || '/';
    if (urlPath.startsWith('/api/')) return reply.code(404).send({ error: '没有这个接口' });
    if (!deps.staticRoot) return reply.code(404).send({ error: '没有这个页面' });
    const root = path.resolve(deps.staticRoot);
    const requested = decodeURIComponent(urlPath);
    const relative = requested === '/' ? 'index.html' : requested.replace(/^[/\\]+/, '');
    const file = path.resolve(root, relative);
    const fromRoot = path.relative(root, file);
    if (fromRoot.startsWith('..') || path.isAbsolute(fromRoot)) {
      return reply.code(400).send({ error: '路径不合法' });
    }
    if (fs.existsSync(file) && fs.statSync(file).isFile()) {
      return reply.type(contentTypeOf(file)).send(fs.readFileSync(file));
    }
    return reply.type('text/html; charset=utf-8').send(fs.readFileSync(path.join(root, 'index.html')));
  });

  app.setErrorHandler((error, request, reply) => {
    if (error instanceof HttpError) return reply.code(error.statusCode).send({ error: error.message });
    request.log.error(error);
    return reply.code(500).send({ error: '服务暂时出了问题' });
  });
}
