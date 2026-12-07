import type { AggregatedTrack, LyricLine, SourceVariant } from '../../shared/types';

export function formatClock(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const whole = Math.floor(seconds);
  const minutes = Math.floor(whole / 60);
  const remain = whole % 60;
  return `${minutes}:${remain.toString().padStart(2, '0')}`;
}

export function formatDuration(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return '—';
  return formatClock(ms / 1000);
}

export function preferredVariant(track: AggregatedTrack): SourceVariant | null {
  return (
    track.sources.find((source) => source.playable === true) ??
    track.sources.find((source) => source.playable === null) ??
    null
  );
}

export function coverUrl(source: string, trackId: string): string {
  return `/api/cover?source=${encodeURIComponent(source)}&trackId=${encodeURIComponent(trackId)}`;
}

export function activeLyricIndex(lines: LyricLine[], time: number): number {
  let index = -1;
  for (let i = 0; i < lines.length; i += 1) {
    if (lines[i].time <= time + 0.05) index = i;
    else break;
  }
  return index;
}
