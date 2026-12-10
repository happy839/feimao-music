import { pictureFromAudio } from './embedded';
import { blobUrl, readCoverCache, writeCoverCache } from './cache';
import { itunesCoverEnabled, lookupItunesCover } from './itunes';

export const FALLBACK_COVER = '/icons/cover-fallback.png';

export interface CoverRequest {
  source: string;
  trackId: string;
  title: string;
  artist: string;
}

export async function saveParsedCover(source: string, trackId: string, bytes: Uint8Array): Promise<void> {
  const blob = pictureFromAudio(bytes);
  if (!blob) return;
  await writeCoverCache(`track:${source}:${trackId}`, blob);
}

async function fromApi(source: string, trackId: string): Promise<string | null> {
  const key = `track:${source}:${trackId}`;
  const cached = await readCoverCache(key);
  if (cached && cached.size >= 32) return blobUrl(key, cached);
  try {
    const response = await fetch(`/api/cover?source=${encodeURIComponent(source)}&trackId=${encodeURIComponent(trackId)}`);
    if (!response.ok || response.headers.get('x-feimao-cover') === 'fallback') return null;
    const blob = await response.blob();
    if (!blob.type.startsWith('image/') || blob.size < 32) return null;
    await writeCoverCache(key, blob);
    return blobUrl(key, blob);
  } catch {
    return null;
  }
}

export async function resolveCover(request: CoverRequest): Promise<{ url: string; fallback: boolean }> {
  const local = await fromApi(request.source, request.trackId);
  if (local) return { url: local, fallback: false };
  if (itunesCoverEnabled()) {
    const remote = await lookupItunesCover(request.title, request.artist);
    if (remote) return { url: remote, fallback: false };
  }
  return { url: FALLBACK_COVER, fallback: true };
}
