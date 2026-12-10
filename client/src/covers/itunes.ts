import { blobUrl, readCoverCache, writeCoverCache } from './cache';

const SETTING = 'feimao.cover.itunes';

export function itunesCoverEnabled(): boolean {
  return localStorage.getItem(SETTING) !== '0';
}

export function setItunesCoverEnabled(on: boolean): void {
  localStorage.setItem(SETTING, on ? '1' : '0');
  window.dispatchEvent(new Event('feimao-cover-setting'));
}

function keyFor(title: string, artist: string): string {
  return `itunes:${title.trim().toLowerCase()}|${artist.trim().toLowerCase()}`;
}

/** 只向 iTunes 要封面图，不取音频。失败就当没有。 */
export async function lookupItunesCover(title: string, artist: string): Promise<string | null> {
  const name = title.trim();
  if (!name || name === '未知歌曲') return null;
  const key = keyFor(name, artist);
  const cached = await readCoverCache(key);
  if (cached) {
    if (cached.size < 8) return null;
    return blobUrl(key, cached);
  }
  try {
    const term = encodeURIComponent(`${name} ${artist}`.trim());
    const response = await fetch(`https://itunes.apple.com/search?term=${term}&entity=song&limit=1`);
    if (!response.ok) return null;
    const body = (await response.json()) as { results?: Array<{ artworkUrl100?: string; artworkUrl60?: string }> };
    const raw = body.results?.[0]?.artworkUrl100 || body.results?.[0]?.artworkUrl60;
    if (!raw) {
      await writeCoverCache(key, new Blob([]));
      return null;
    }
    const large = raw.replace(/\/\d+x\d+bb(?=\.)/, '/600x600bb');
    const image = await fetch(large);
    if (!image.ok) return null;
    const blob = await image.blob();
    if (!blob.type.startsWith('image/') || blob.size < 32) return null;
    await writeCoverCache(key, blob);
    return blobUrl(key, blob);
  } catch {
    return null;
  }
}
