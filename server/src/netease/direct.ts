/** 手机端直接请求网易云网页接口。不经过解锁模块，播放地址以账号实际权限为准。 */

import { enrichLyricLines, mergeLyricLines } from '../../../shared/lyrics';
import type { LyricLine } from '../../../shared/types';
import { parseLrc } from '../plugins/lrc';
import type { SourcePlugin, SourceTrack } from '../plugins/types';
import { NETEASE_UA, weapiPost } from './weapi';

function songsOf(body: Record<string, unknown>): SourceTrack[] {
  const result = body.result as { songs?: Record<string, unknown>[] } | undefined;
  const songs = result?.songs ?? [];
  return songs.slice(0, 20).map((song) => {
    const artists = Array.isArray(song.ar) ? song.ar : Array.isArray(song.artists) ? song.artists : [];
    const names = artists
      .map((artist) => (artist && typeof artist === 'object' ? (artist as { name?: string }).name : ''))
      .filter((name): name is string => Boolean(name));
    const album = (song.al ?? song.album) as { name?: string } | undefined;
    return {
      sourceTrackId: String(song.id),
      title: String(song.name ?? ''),
      artist: names.join('、') || '未知歌手',
      album: album?.name ?? '',
      durationMs: Number(song.dt ?? song.duration ?? 0) || 0,
      playable: null,
    };
  }).filter((track) => track.title && /^\d+$/.test(track.sourceTrackId));
}

export function createNeteaseDirectPlugin(getCookie: () => string, fetchImpl?: typeof fetch): SourcePlugin {
  const http = fetchImpl ?? fetch;
  return {
    meta: {
      id: 'netease',
      name: '网易云',
      stability: 'unstable',
      configured: true,
      defaultEnabled: true,
      description: '手机直接连接网易云网页接口，使用你自己的账号。',
      stabilityNote: '非官方接口，不稳定。只请求这个账号有权播放的普通地址。',
    },
    async search(query) {
      const { body } = await weapiPost('/weapi/cloudsearch/get', { s: query, type: 1, limit: 20, offset: 0 }, getCookie(), http);
      return songsOf(body);
    },
    async getPlayUrl(trackId) {
      const { body } = await weapiPost(
        '/weapi/song/enhance/player/url',
        { ids: [Number(trackId)], br: 320000 },
        getCookie(),
        http,
      );
      const row = Array.isArray(body.data) ? (body.data[0] as { url?: string; freeTrialInfo?: unknown }) : undefined;
      if (!row?.url) return { playable: false, reason: '这个账号当前没有可播放地址（可能受会员或版权限制）' };
      if (row.freeTrialInfo) return { playable: false, reason: '仅返回试听片段，已跳过' };
      return {
        playable: true,
        url: row.url,
        headers: { Referer: 'https://music.163.com/', 'User-Agent': NETEASE_UA },
      };
    },
    async getLyric(trackId): Promise<LyricLine[]> {
      const { body } = await weapiPost('/weapi/song/lyric/v1', { id: trackId, lv: -1, tv: -1, rv: -1 }, getCookie(), http);
      const lrc = (body.lrc as { lyric?: string } | undefined)?.lyric;
      const translated = (body.tlyric as { lyric?: string } | undefined)?.lyric;
      const romanized = (body.romalrc as { lyric?: string } | undefined)?.lyric;
      return enrichLyricLines(mergeLyricLines(
        lrc ? parseLrc(lrc) : [],
        translated ? parseLrc(translated) : [],
        romanized ? parseLrc(romanized) : [],
      ));
    },
    async getCover() {
      return null;
    },
    async getPlaylist() {
      return null;
    },
  };
}
