/** 把多个音源的结果按歌名加歌手合并。标点、空格和全角半角差异视为同一首。 */

import type { AggregatedTrack, SourceVariant } from '../../../shared/types';
import type { SourceTrack } from '../plugins/types';
import { normalizeText } from '../text';

export interface DedupInput {
  source: string;
  sourceName: string;
  track: SourceTrack;
}

function rank(playable: boolean | null): number {
  if (playable === true) return 0;
  if (playable === null) return 1;
  return 2;
}

function sanitize(track: SourceTrack): SourceTrack | null {
  const title = track.title?.trim() ?? '';
  if (!title || !track.sourceTrackId) return null;
  return {
    sourceTrackId: String(track.sourceTrackId).slice(0, 64),
    title: title.slice(0, 200),
    artist: (track.artist?.trim() || '未知歌手').slice(0, 200),
    album: (track.album?.trim() || '').slice(0, 200),
    durationMs: Number.isFinite(track.durationMs) ? Math.max(0, Math.floor(track.durationMs)) : 0,
    playable: track.playable === null ? null : Boolean(track.playable),
    unavailableReason: track.unavailableReason,
    coverUrl: track.coverUrl,
  };
}

export function dedupeTracks(items: DedupInput[]): AggregatedTrack[] {
  const groups = new Map<string, AggregatedTrack>();
  const order: string[] = [];

  for (const item of items) {
    const track = sanitize(item.track);
    if (!track) continue;
    const key = `${normalizeText(track.title)}|${normalizeText(track.artist)}`;
    if (!normalizeText(track.title)) continue;
    let group = groups.get(key);
    const variant: SourceVariant = {
      source: item.source,
      sourceName: item.sourceName,
      sourceTrackId: track.sourceTrackId,
      playable: track.playable,
      unavailableReason: track.playable === false ? track.unavailableReason || '当前不可播放' : undefined,
    };
    if (!group) {
      group = {
        key,
        title: track.title,
        artist: track.artist,
        album: track.album,
        durationMs: track.durationMs,
        coverSource: item.source,
        coverTrackId: track.sourceTrackId,
        sources: [variant],
      };
      groups.set(key, group);
      order.push(key);
      continue;
    }
    const duplicated = group.sources.some(
      (source) => source.source === variant.source && source.sourceTrackId === variant.sourceTrackId,
    );
    if (!duplicated) group.sources.push(variant);
    if (!group.album && track.album) group.album = track.album;
    if (track.durationMs > group.durationMs) group.durationMs = track.durationMs;
  }

  for (const group of groups.values()) {
    group.sources.sort((a, b) => rank(a.playable) - rank(b.playable));
    const preferred = group.sources.find((source) => source.playable !== false) ?? group.sources[0];
    if (preferred) {
      group.coverSource = preferred.source;
      group.coverTrackId = preferred.sourceTrackId;
    }
  }

  return order.map((key) => groups.get(key)!).slice(0, 60);
}
