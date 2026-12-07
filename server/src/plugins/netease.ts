/**
 * 网易云音源。
 * 只访问调用方自己配置的社区接口，并且只用普通路径：
 * /search、/song/url、/lyric、/song/detail、/playlist/detail。
 * 不调用解锁、会员音质切换或任何绕过版权的路径。
 * 平台没返回完整可播放地址（包括只给试听片段）时，标记为不可播放。
 */

import { enrichLyricLines, mergeLyricLines } from '../../../shared/lyrics';
import type { LyricLine } from '../../../shared/types';
import { readNeteaseCookie } from '../netease/session';
import { asRecord, fetchJson, isPublicHttpUrl } from './http';
import { parseLrc } from './lrc';
import type { ImportedPlaylist, PluginContext, SourcePlugin, SourceTrack } from './types';

const NOT_CONFIGURED = '网易云音源未配置。请设置 NETEASE_API_BASE，指向你自己部署的社区接口';

export interface NeteaseOptions {
  baseUrl: string | null;
  fetchImpl?: typeof fetch;
}

export function attachAccountCookie(path: string, cookie: string): string {
  const lower = path.toLowerCase();
  if (!cookie || lower.includes('unlock') || lower.includes('unblock') || lower.includes('/song/url/v1')) return path;
  if (!lower.includes('/song/url') && !lower.includes('/lyric')) return path;
  const joiner = path.includes('?') ? '&' : '?';
  return `${path}${joiner}cookie=${encodeURIComponent(cookie)}`;
}

function endpoint(baseUrl: string, path: string, cookie = ''): string {
  const lower = path.toLowerCase();
  if (lower.includes('unlock') || lower.includes('unblock') || lower.includes('/song/url/v1')) {
    throw new Error('已拒绝解锁或会员音质接口');
  }
  return `${baseUrl}${attachAccountCookie(path, cookie)}`;
}

function artistName(song: Record<string, unknown>): string {
  const artists = song.artists ?? song.ar;
  if (!Array.isArray(artists)) return '未知歌手';
  const names = artists
    .map((artist) => asRecord(artist)?.name)
    .filter((name): name is string => typeof name === 'string' && name.length > 0);
  return names.join('、') || '未知歌手';
}

function mapSong(song: Record<string, unknown>): SourceTrack | null {
  const id = song.id;
  const title = typeof song.name === 'string' ? song.name.trim() : '';
  if ((typeof id !== 'number' && typeof id !== 'string') || !title) return null;
  const album = asRecord(song.album) ?? asRecord(song.al);
  const duration = Number(song.duration ?? song.dt ?? 0);
  return {
    sourceTrackId: String(id),
    title: title.slice(0, 200),
    artist: artistName(song).slice(0, 200),
    album: (typeof album?.name === 'string' ? album.name : '').slice(0, 200),
    durationMs: Number.isFinite(duration) ? Math.max(0, Math.floor(duration)) : 0,
    playable: null,
  };
}

export function createNeteasePlugin(options: NeteaseOptions): SourcePlugin {
  const baseUrl = options.baseUrl;
  const fetchImpl = options.fetchImpl ?? fetch;
  const configured = Boolean(baseUrl);

  async function get(path: string, ctx: PluginContext): Promise<unknown> {
    if (!baseUrl) throw new Error(NOT_CONFIGURED);
    return fetchJson(endpoint(baseUrl, path, readNeteaseCookie()), ctx.signal, fetchImpl);
  }

  return {
    meta: {
      id: 'netease',
      name: '网易云',
      stability: 'unstable',
      configured,
      defaultEnabled: configured,
      description: '通过你自己填写的社区接口搜索和播放。接口不稳定，且不会绕过会员限制。',
      stabilityNote: configured
        ? '非官方接口，不稳定。只使用普通播放地址，试听片段和空地址都会视为不可播放。'
        : '未配置 NETEASE_API_BASE，当前不会参与搜索。',
    },
    async search(query, ctx) {
      const data = await get(
        `/search?keywords=${encodeURIComponent(query)}&type=1&limit=20`,
        ctx,
      );
      const songs = asRecord(asRecord(data)?.result)?.songs;
      if (!Array.isArray(songs)) return [];
      return songs
        .map((song) => {
          const record = asRecord(song);
          return record ? mapSong(record) : null;
        })
        .filter((track): track is SourceTrack => track !== null)
        .slice(0, 20);
    },
    async getPlayUrl(trackId, ctx) {
      if (!/^\d{1,18}$/.test(trackId)) return { playable: false, reason: '曲目编号无效' };
      // 只用普通 /song/url。地址为空或只是试听，都不再改去别的接口。
      const data = await get(`/song/url?id=${encodeURIComponent(trackId)}`, ctx);
      const rows = asRecord(data)?.data;
      const row = Array.isArray(rows) ? asRecord(rows[0]) : null;
      const url = typeof row?.url === 'string' ? row.url : '';
      if (!url) {
        return { playable: false, reason: '平台未返回可播放地址（可能受会员或版权限制）' };
      }
      if (row?.freeTrialInfo) {
        return { playable: false, reason: '仅返回试听片段，已跳过' };
      }
      if (!isPublicHttpUrl(url)) return { playable: false, reason: '播放地址无效' };
      return {
        playable: true,
        url,
        headers: {
          Referer: 'https://music.163.com/',
          Origin: 'https://music.163.com',
        },
      };
    },
    async getLyric(trackId, ctx): Promise<LyricLine[]> {
      if (!/^\d{1,18}$/.test(trackId)) return [];
      const data = await get(`/lyric?id=${encodeURIComponent(trackId)}`, ctx);
      const root = asRecord(data);
      const lyric = asRecord(root?.lrc)?.lyric;
      const translated = asRecord(root?.tlyric)?.lyric;
      const romanized = asRecord(root?.romalrc)?.lyric;
      const lines = mergeLyricLines(
        typeof lyric === 'string' ? parseLrc(lyric) : [],
        typeof translated === 'string' ? parseLrc(translated) : [],
        typeof romanized === 'string' ? parseLrc(romanized) : [],
      );
      return enrichLyricLines(lines);
    },
    async getCover(trackId, ctx) {
      if (!/^\d{1,18}$/.test(trackId)) return null;
      const data = await get(`/song/detail?ids=${encodeURIComponent(trackId)}`, ctx);
      const songs = asRecord(data)?.songs;
      const song = Array.isArray(songs) ? asRecord(songs[0]) : null;
      const album = asRecord(song?.al);
      const pic = album?.picUrl;
      return typeof pic === 'string' && isPublicHttpUrl(pic) ? pic : null;
    },
    async getPlaylist(playlistId, ctx): Promise<ImportedPlaylist | null> {
      if (!/^\d{1,18}$/.test(playlistId)) return null;
      const data = await get(`/playlist/detail?id=${encodeURIComponent(playlistId)}`, ctx);
      const playlist = asRecord(asRecord(data)?.playlist);
      if (!playlist) return null;
      const rows = Array.isArray(playlist.tracks) ? playlist.tracks : [];
      const tracks = rows
        .map((row) => {
          const record = asRecord(row);
          return record ? mapSong(record) : null;
        })
        .filter((track): track is SourceTrack => track !== null)
        .slice(0, 50);
      return {
        name: typeof playlist.name === 'string' && playlist.name.trim() ? playlist.name.trim() : '网易云歌单',
        tracks,
      };
    },
  };
}
