/** 按用户填写的 HTTP 配置去请求。没填的能力直接当不支持，不会偷偷改去别的地址。 */

import type { CustomCapability, CustomSourceConfig, CustomTestResult } from '../../../shared/types';
import { toMessage } from '../text';
import { BROWSER_UA } from '../plugins/http';
import { parseLrc } from '../plugins/lrc';
import type { ImportedPlaylist, PluginContext, SourcePlugin, SourceTrack } from '../plugins/types';
import { asText, assertOrdinaryRequest, fillTemplate, getByPath, readDuration, readLyrics } from './mapping';

export interface CustomPluginOptions {
  fetchImpl?: typeof fetch;
}

function originOf(baseUrl: string): string | undefined {
  try {
    return new URL(baseUrl).origin;
  } catch {
    return undefined;
  }
}

function capabilityUsable(capability: CustomCapability | undefined): capability is CustomCapability {
  return Boolean(capability && capability.path.trim());
}

async function requestJson(
  config: CustomSourceConfig,
  capability: CustomCapability,
  vars: Record<string, string>,
  signal: AbortSignal,
  fetchImpl: typeof fetch,
): Promise<unknown> {
  assertOrdinaryRequest(config.baseUrl);
  assertOrdinaryRequest(capability.path);
  if (capability.body) assertOrdinaryRequest(capability.body);
  const base = config.baseUrl.replace(/\/$/, '');
  const path = capability.path.startsWith('/') ? capability.path : `/${capability.path}`;
  const url = new URL(fillTemplate(path, vars, true), `${base}/`);
  assertOrdinaryRequest(`${url.pathname}${url.search}`);
  const headers: Record<string, string> = {
    Accept: 'application/json,text/plain,*/*',
    'User-Agent': BROWSER_UA,
    ...config.headers,
  };
  const init: RequestInit = {
    method: capability.method,
    headers,
    signal,
    redirect: 'follow',
  };
  if (capability.method === 'POST') {
    init.body = fillTemplate(capability.body?.trim() || '{}', vars, false);
    headers['Content-Type'] = 'application/json';
  }
  const response = await fetchImpl(url, init);
  if (!response.ok) throw new Error(`接口返回 ${response.status}`);
  const text = await response.text();
  if (text.length > 2_000_000) throw new Error('接口返回的内容太大');
  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw new Error('接口返回的不是 JSON，请核对地址是否填对');
  }
}

const COVER_KEYS = ['cover', 'pic', 'artwork', 'picUrl', 'al.picUrl', 'album.picUrl'];

function firstHttpCover(item: unknown): string | null {
  for (const key of COVER_KEYS) {
    const value = asText(getByPath(item, key));
    if (value && /^https?:\/\//i.test(value)) return value;
  }
  return null;
}

function coverFromItem(item: unknown, capability: CustomCapability): string | null {
  if (capability.coverPath) {
    const mapped = asText(getByPath(item, capability.coverPath));
    if (mapped) return mapped;
  }
  return firstHttpCover(item);
}

function mapTrack(item: unknown, capability: CustomCapability): SourceTrack | null {
  const id = asText(getByPath(item, capability.idPath || 'id'));
  const title = asText(getByPath(item, capability.titlePath || 'title'));
  if (!id || !title) return null;
  return {
    sourceTrackId: id.slice(0, 64),
    title: title.slice(0, 200),
    artist: (asText(getByPath(item, capability.artistPath || 'artist')) || '未知歌手').slice(0, 200),
    album: asText(getByPath(item, capability.albumPath || 'album')).slice(0, 200),
    durationMs: readDuration(getByPath(item, capability.durationPath || 'duration'), capability.durationUnit),
    playable: null,
    coverUrl: coverFromItem(item, capability),
  };
}

function mapList(payload: unknown, capability: CustomCapability): SourceTrack[] {
  const list = getByPath(payload, capability.listPath || 'list');
  if (!Array.isArray(list)) {
    throw new Error('没有找到歌曲列表。请检查「列表位置」是否和接口返回的 JSON 对得上');
  }
  return list
    .map((item) => mapTrack(item, capability))
    .filter((track): track is SourceTrack => track !== null)
    .slice(0, 30);
}

export function createCustomPlugin(config: CustomSourceConfig, options: CustomPluginOptions = {}): SourcePlugin {
  const fetchImpl = options.fetchImpl ?? fetch;
  const trustedOrigin = originOf(config.baseUrl);
  const configured = /^https?:\/\//i.test(config.baseUrl);

  async function call(capability: CustomCapability | undefined, vars: Record<string, string>, ctx: PluginContext, missing: string) {
    if (!capabilityUsable(capability)) throw new Error(missing);
    return requestJson(config, capability, { page: '1', ...vars }, ctx.signal, fetchImpl);
  }

  return {
    meta: {
      id: config.id,
      name: config.name,
      stability: 'unstable',
      configured,
      defaultEnabled: config.enabled,
      description: '你自己填写的 HTTP 接口。只播放对方返回的地址。',
      stabilityNote: '自定义接口。对方没给出可播放地址时，这首歌会显示为不可播。',
    },
    async search(query, ctx) {
      if (!capabilityUsable(config.search)) throw new Error('这个自定义音源还没有填写搜索');
      const payload = await call(config.search, { keyword: query }, ctx, '这个自定义音源还没有填写搜索');
      const tracks = mapList(payload, config.search);
      if (!capabilityUsable(config.getPlayUrl)) {
        return tracks.map((track) => ({
          ...track,
          playable: false,
          unavailableReason: '还没有填写播放地址',
        }));
      }
      return tracks;
    },
    async getPlayUrl(trackId, ctx) {
      if (!capabilityUsable(config.getPlayUrl)) {
        return { playable: false, reason: '这个音源没有配置播放地址' };
      }
      try {
        const payload = await call(config.getPlayUrl, { id: trackId }, ctx, '这个音源没有配置播放地址');
        const url = asText(getByPath(payload, config.getPlayUrl.urlPath || 'url'));
        if (!url) return { playable: false, reason: '接口没有返回可播放地址（可能受版权或会员限制）' };
        assertOrdinaryRequest(url);
        if (!/^https?:\/\//i.test(url)) return { playable: false, reason: '播放地址不是网页链接' };
        return { playable: true, url, trustedOrigin };
      } catch (error) {
        const message = error instanceof Error ? error.message : '获取播放地址失败';
        return { playable: false, reason: message };
      }
    },
    async getLyric(trackId, ctx) {
      if (!capabilityUsable(config.getLyric)) return [];
      const payload = await call(config.getLyric, { id: trackId }, ctx, '');
      const value = getByPath(payload, config.getLyric.lyricPath || 'lyric');
      const lines = readLyrics(value);
      if (lines.length === 0 && typeof value === 'string' && value.includes('[')) return parseLrc(value);
      return lines;
    },
    async getCover(trackId, ctx) {
      if (!capabilityUsable(config.getCover)) return null;
      const payload = await call(config.getCover, { id: trackId }, ctx, '');
      const cover = asText(getByPath(payload, config.getCover.coverPath || 'cover')) || firstHttpCover(payload);
      return cover || null;
    },
    async getPlaylist(playlistId, ctx): Promise<ImportedPlaylist | null> {
      if (!capabilityUsable(config.getPlaylist)) return null;
      const payload = await call(config.getPlaylist, { id: playlistId }, ctx, '');
      const name = asText(getByPath(payload, config.getPlaylist.namePath || 'name')) || config.name;
      return { name, tracks: mapList(payload, config.getPlaylist) };
    },
  };
}

export async function testCustomSource(
  config: CustomSourceConfig,
  keyword: string,
  fetchImpl?: typeof fetch,
): Promise<CustomTestResult> {
  const plugin = createCustomPlugin(config, { fetchImpl });
  try {
    const tracks = await plugin.search(keyword.trim() || '晚风', { signal: AbortSignal.timeout(8000) });
    return {
      ok: true,
      tracks: tracks.slice(0, 8).map((track) => ({
        id: track.sourceTrackId,
        title: track.title,
        artist: track.artist,
        album: track.album,
        durationMs: track.durationMs,
      })),
    };
  } catch (error) {
    return { ok: false, error: toMessage(error) };
  }
}
