/** 内置演示音源。接口失效时，搜索、播放、歌词和歌单仍然可以完整走一遍。 */

import { enrichLyricLines } from '../../../shared/lyrics';
import { DEMO_SECONDS, DEMO_TRACKS, findDemoTrack } from './demo-catalog';
import type { ImportedPlaylist, PluginContext, SourcePlugin, SourceTrack } from './types';
import { normalizeText } from '../text';

function toTrack(track: (typeof DEMO_TRACKS)[number]): SourceTrack {
  return {
    sourceTrackId: track.id,
    title: track.title,
    artist: track.artist,
    album: track.album,
    durationMs: DEMO_SECONDS * 1000,
    playable: true,
  };
}

export function createDemoPlugin(options: { defaultEnabled?: boolean } = {}): SourcePlugin {
  return {
    meta: {
      id: 'demo',
      name: '演示',
      stability: 'demo',
      configured: true,
      defaultEnabled: options.defaultEnabled !== false,
      description: '本地合成的示例歌曲，用来在没有外网接口时试用播放器。',
      stabilityNote: '稳定。歌曲和歌词是飞猫音乐自备的示例，不依赖任何平台。',
    },
    async search(query: string): Promise<SourceTrack[]> {
      const raw = query.trim();
      if (!raw) return [];
      if (raw === '全部' || raw === '演示' || raw === '*') return DEMO_TRACKS.map(toTrack);
      const tokens = raw.split(/\s+/).map(normalizeText).filter(Boolean);
      return DEMO_TRACKS.filter((track) => {
        const haystack = normalizeText(`${track.title}${track.artist}${track.album}`);
        return tokens.every((token) => haystack.includes(token));
      }).map(toTrack);
    },
    async getPlayUrl(trackId: string) {
      if (!findDemoTrack(trackId)) {
        return { playable: false, reason: '没有这首演示曲' };
      }
      return { playable: true, url: `internal://demo/${trackId}` };
    },
    async getLyric(trackId: string) {
      return enrichLyricLines(findDemoTrack(trackId)?.lyrics ?? []);
    },
    async getCover() {
      return null;
    },
    async getPlaylist(playlistId: string, _ctx: PluginContext): Promise<ImportedPlaylist | null> {
      if (playlistId !== 'demo-night') return null;
      const ids = new Set(['fm-night', 'fm-moon', 'fm-harbor']);
      return {
        name: '演示·夜里三首',
        tracks: DEMO_TRACKS.filter((track) => ids.has(track.id)).map(toTrack),
      };
    },
  };
}
