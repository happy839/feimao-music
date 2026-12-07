/**
 * 把内置演示曲用一个简单的 HTTP 接口再暴露出来。
 * 自定义音源的示例就指向这里，方便不写代码先试通。
 */

import type { FastifyInstance } from 'fastify';
import { createDemoPlugin } from '../plugins/demo';
import { findDemoTrack } from '../plugins/demo-catalog';
import { demoWav } from '../plugins/demo-audio';
import type { LyricLine } from '../../../shared/types';
import { sendBuffer } from '../services/stream';
import { HttpError } from '../errors';

function queryOf(query: unknown, key: string): string {
  if (!query || typeof query !== 'object') return '';
  const value = (query as Record<string, unknown>)[key];
  return typeof value === 'string' ? value : '';
}

function toLrc(lines: LyricLine[]): string {
  return lines
    .map((line) => {
      const minutes = Math.floor(line.time / 60);
      const seconds = (line.time % 60).toFixed(2).padStart(5, '0');
      return `[${String(minutes).padStart(2, '0')}:${seconds}]${line.text}`;
    })
    .join('\n');
}

export function registerOpenDemo(app: FastifyInstance, selfBaseUrl: string): void {
  const base = selfBaseUrl.replace(/\/$/, '');
  const plugin = createDemoPlugin();

  app.get('/api/open/demo/search', async (request) => {
    const keyword = queryOf(request.query, 'keyword');
    const tracks = await plugin.search(keyword, { signal: AbortSignal.timeout(4000) });
    return {
      list: tracks.map((track) => ({
        id: track.sourceTrackId,
        title: track.title,
        artist: track.artist,
        album: track.album,
        durationMs: track.durationMs,
        cover: `${base}/api/cover?source=demo&trackId=${encodeURIComponent(track.sourceTrackId)}`,
      })),
    };
  });

  app.get('/api/open/demo/play', async (request) => {
    const id = queryOf(request.query, 'id');
    if (!findDemoTrack(id)) return { url: '' };
    return { url: `${base}/api/open/demo/audio/${encodeURIComponent(id)}` };
  });

  app.get('/api/open/demo/audio/:id', async (request, reply) => {
    const id = typeof (request.params as { id?: unknown }).id === 'string' ? (request.params as { id: string }).id : '';
    const wav = demoWav(id);
    if (!wav) throw new HttpError(404, '没有这首演示曲');
    const range = typeof request.headers.range === 'string' ? request.headers.range : undefined;
    return sendBuffer(reply, wav, 'audio/wav', range);
  });

  app.get('/api/open/demo/lyric', async (request) => {
    const id = queryOf(request.query, 'id');
    const lines = await plugin.getLyric(id, { signal: AbortSignal.timeout(4000) });
    return { lrc: toLrc(lines) };
  });

  app.get('/api/open/demo/cover-info', async (request) => {
    const id = queryOf(request.query, 'id');
    if (!findDemoTrack(id)) return { cover: '' };
    return { cover: `${base}/api/cover?source=demo&trackId=${encodeURIComponent(id)}` };
  });

  app.get('/api/open/demo/playlist', async (request, reply) => {
    const id = queryOf(request.query, 'id');
    const playlist = await plugin.getPlaylist(id, { signal: AbortSignal.timeout(4000) });
    if (!playlist) return reply.code(404).send({ error: '没有这个演示歌单' });
    return {
      name: playlist.name,
      list: playlist.tracks.map((track) => ({
        id: track.sourceTrackId,
        title: track.title,
        artist: track.artist,
        album: track.album,
        durationMs: track.durationMs,
      })),
    };
  });
}
