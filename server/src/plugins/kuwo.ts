/**
 * 酷狗音源。使用网页侧长期公开、但不稳定的非官方接口，地址都可以用环境变量换掉。
 * 只在曲目被标成可普通收听（在线，且付费/会员标记都是 0）时，才去要 mp3 地址。
 * 不追加码率、无损或会员参数。查不到、标记付费、或没有返回地址，都视为不可播放。
 */

import type { LyricLine } from '../../../shared/types';
import type { AppConfig } from '../config';
import { BROWSER_UA, isPublicHttpUrl } from './http';
import type { ImportedPlaylist, PluginContext, SourcePlugin, SourceTrack } from './types';

export interface KuwoOptions {
  enabled?: boolean;
  searchBase?: string;
  playBase?: string;
  lyricBase?: string;
  playlistBase?: string;
  coverBase?: string;
  fetchImpl?: typeof fetch;
}

interface KuwoFlags {
  pay: string;
  tpay: string;
  fpay: string;
  svip: string;
  online: string;
}

const covers = new Map<string, string>();

export function parseSingleQuoted(text: string): unknown {
  let out = '';
  let inString = false;
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (!inString) {
      if (char === "'") {
        out += '"';
        inString = true;
      } else {
        out += char;
      }
      continue;
    }
    if (char === '\\') {
      const next = text[i + 1] ?? '';
      out += char + next;
      i += 1;
      continue;
    }
    if (char === '"') {
      out += '\\"';
      continue;
    }
    if (char === "'") {
      out += '"';
      inString = false;
      continue;
    }
    out += char;
  }
  return JSON.parse(out);
}

export function decodeKuwoText(value: string): string {
  return value
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/\\+u([0-9a-fA-F]{4})/g, (_, hex: string) => String.fromCharCode(Number.parseInt(hex, 16)))
    .replace(/\s+/g, ' ')
    .trim();
}

export function isOrdinaryPlayable(flags: KuwoFlags): boolean {
  return (
    flags.online === '1' &&
    flags.pay === '0' &&
    flags.tpay === '0' &&
    flags.fpay === '0' &&
    flags.svip === '0'
  );
}

function flagsFrom(record: Record<string, unknown>): KuwoFlags {
  const read = (...keys: string[]) => {
    for (const key of keys) {
      const value = record[key];
      if (value !== undefined && value !== null) return String(value);
    }
    return '0';
  };
  return {
    pay: read('PAY', 'pay'),
    tpay: read('tpay'),
    fpay: read('fpay'),
    svip: read('svip_preview', 'svip'),
    online: read('ONLINE', 'online') || '0',
  };
}

function unavailableReason(flags: KuwoFlags): string {
  if (flags.online !== '1') return '音源标记为已下线';
  return '平台标记为付费或会员曲目，不在飞猫音乐播放';
}

function rememberCover(trackId: string, record: Record<string, unknown>, coverBase: string): string | null {
  const raw = record.web_artistpic_short ?? record.web_albumpic_short;
  if (typeof raw !== 'string') return null;
  const pic = raw.trim();
  if (!pic || pic.includes('..') || !/^[\w./-]+$/.test(pic)) return null;
  const folder = record.web_artistpic_short ? 'starheads' : 'albumcover';
  const url = `${coverBase}/star/${folder}/${pic}`;
  if (!isPublicHttpUrl(url)) return null;
  covers.set(trackId, url);
  return url;
}

function mapSearchItem(record: Record<string, unknown>, coverBase: string): SourceTrack | null {
  const rid = String(record.DC_TARGETID ?? '').replace(/^MUSIC_/i, '');
  const title = decodeKuwoText(String(record.SONGNAME ?? record.NAME ?? ''));
  if (!/^\d{1,18}$/.test(rid) || !title) return null;
  const flags = flagsFrom(record);
  const seconds = Number(record.DURATION ?? 0);
  const playable = isOrdinaryPlayable(flags);
  return {
    sourceTrackId: rid,
    title: title.slice(0, 200),
    artist: (decodeKuwoText(String(record.ARTIST ?? '')) || '未知歌手').slice(0, 200),
    album: decodeKuwoText(String(record.ALBUM ?? '')).slice(0, 200),
    durationMs: Number.isFinite(seconds) ? Math.max(0, Math.round(seconds * 1000)) : 0,
    playable: playable ? null : false,
    unavailableReason: playable ? undefined : unavailableReason(flags),
    coverUrl: rememberCover(rid, record, coverBase),
  };
}

async function readText(url: string, signal: AbortSignal, fetchImpl: typeof fetch): Promise<string> {
  const response = await fetchImpl(url, {
    signal,
    redirect: 'follow',
    headers: {
      'User-Agent': BROWSER_UA,
      Accept: 'application/json,text/plain,*/*',
      Referer: 'http://www.kuwo.cn/',
    },
  });
  if (!response.ok) throw new Error(`酷狗接口返回 ${response.status}`);
  return response.text();
}

export function createKuwoPlugin(options: KuwoOptions = {}): SourcePlugin {
  const searchBase = (options.searchBase ?? 'http://search.kuwo.cn').replace(/\/$/, '');
  const playBase = (options.playBase ?? 'http://antiserver.kuwo.cn').replace(/\/$/, '');
  const lyricBase = (options.lyricBase ?? 'https://www.kuwo.cn').replace(/\/$/, '');
  const playlistBase = (options.playlistBase ?? 'http://nplserver.kuwo.cn').replace(/\/$/, '');
  const coverBase = (options.coverBase ?? 'https://img1.kuwo.cn').replace(/\/$/, '');
  const fetchImpl = options.fetchImpl ?? fetch;
  const defaultEnabled = options.enabled !== false;

  return {
    meta: {
      id: 'kuwo',
      name: '酷狗',
      stability: 'unstable',
      configured: true,
      defaultEnabled,
      description: '使用酷狗网页的非官方接口。接口经常变化，失效时可以先关掉。',
      stabilityNote: '非官方接口，不稳定。只播放被标为可普通收听的 mp3，不请求会员或无损地址。',
    },
    async search(query, ctx) {
      const url = `${searchBase}/r.s?all=${encodeURIComponent(query)}&ft=music&itemset=web_2013&client=kt&pn=0&rn=20&rformat=json&encoding=utf8`;
      let payload: unknown;
      try {
        payload = parseSingleQuoted(await readText(url, ctx.signal, fetchImpl));
      } catch {
        throw new Error('酷狗搜索结果无法解析，接口可能已变更');
      }
      const list = (payload as { abslist?: unknown }).abslist;
      if (!Array.isArray(list)) return [];
      return list
        .map((item) => (item && typeof item === 'object' ? mapSearchItem(item as Record<string, unknown>, coverBase) : null))
        .filter((track): track is SourceTrack => track !== null)
        .slice(0, 20);
    },
    async getPlayUrl(trackId, ctx) {
      if (!/^\d{1,18}$/.test(trackId)) return { playable: false, reason: '曲目编号无效' };
      const lookupUrl = `${searchBase}/r.s?RID=${encodeURIComponent(`MUSIC_${trackId}`)}&rformat=json&encoding=utf8`;
      let record: Record<string, unknown> | null = null;
      try {
        const payload = parseSingleQuoted(await readText(lookupUrl, ctx.signal, fetchImpl)) as { abslist?: unknown[] };
        const first = payload.abslist?.[0];
        record = first && typeof first === 'object' ? (first as Record<string, unknown>) : null;
      } catch {
        return { playable: false, reason: '无法确认这首歌是否允许普通播放' };
      }
      if (!record) return { playable: false, reason: '没有查到可普通播放的曲目信息' };
      const flags = flagsFrom(record);
      if (!isOrdinaryPlayable(flags)) {
        return { playable: false, reason: unavailableReason(flags) };
      }
      rememberCover(trackId, record, coverBase);
      // 只问普通 mp3，不带码率、无损或会员参数。
      const playUrl = `${playBase}/anti.s?type=convert_url&rid=${encodeURIComponent(trackId)}&format=mp3&response=url`;
      const body = (await readText(playUrl, ctx.signal, fetchImpl)).trim();
      if (!isPublicHttpUrl(body)) {
        return { playable: false, reason: '平台未返回可播放地址（可能受版权或会员限制）' };
      }
      return {
        playable: true,
        url: body,
        headers: { Referer: 'http://www.kuwo.cn/' },
      };
    },
    async getLyric(trackId, ctx): Promise<LyricLine[]> {
      if (!/^\d{1,18}$/.test(trackId)) return [];
      const url = `${lyricBase}/openapi/v1/www/lyric/getlyric?musicId=${encodeURIComponent(trackId)}`;
      const response = await fetchImpl(url, {
        signal: ctx.signal,
        headers: { 'User-Agent': BROWSER_UA, Referer: 'https://www.kuwo.cn/', Accept: 'application/json' },
      });
      if (!response.ok) throw new Error(`歌词接口返回 ${response.status}`);
      const payload = (await response.json()) as { data?: { lrclist?: { time?: string; lineLyric?: string }[] } };
      const rows = payload.data?.lrclist;
      if (!Array.isArray(rows)) return [];
      return rows
        .map((row) => ({
          time: Number(row.time),
          text: decodeKuwoText(String(row.lineLyric ?? '')),
        }))
        .filter((line) => line.text && Number.isFinite(line.time) && line.time >= 0)
        .sort((a, b) => a.time - b.time);
    },
    async getCover(trackId) {
      return covers.get(trackId) ?? null;
    },
    async getPlaylist(playlistId, ctx): Promise<ImportedPlaylist | null> {
      if (!/^\d{1,18}$/.test(playlistId)) return null;
      const url = `${playlistBase}/pl.svc?op=getlistinfo&pid=${encodeURIComponent(playlistId)}&pn=0&rn=30&encode=utf-8&keyset=pl2012&identity=kuwo`;
      const response = await fetchImpl(url, {
        signal: ctx.signal,
        headers: { 'User-Agent': BROWSER_UA, Accept: 'application/json' },
      });
      if (!response.ok) throw new Error(`歌单接口返回 ${response.status}`);
      const payload = (await response.json()) as {
        result?: string;
        title?: string;
        musiclist?: Record<string, unknown>[];
      };
      if (payload.result && payload.result !== 'ok') {
        throw new Error('酷狗歌单接口没有返回可识别的内容');
      }
      const tracks = (payload.musiclist ?? [])
        .map((item): SourceTrack | null => {
          const id = String(item.id ?? item.musicrid ?? '').replace(/^MUSIC_/i, '');
          const title = decodeKuwoText(String(item.name ?? item.songname ?? ''));
          if (!/^\d{1,18}$/.test(id) || !title) return null;
          const flags = flagsFrom(item);
          let duration = Number(item.duration ?? 0);
          if (duration > 0 && duration < 10000) duration *= 1000;
          const ordinary = isOrdinaryPlayable({ ...flags, online: flags.online === '0' ? '0' : '1' });
          const track: SourceTrack = {
            sourceTrackId: id,
            title: title.slice(0, 200),
            artist: (decodeKuwoText(String(item.artist ?? '')) || '未知歌手').slice(0, 200),
            album: decodeKuwoText(String(item.album ?? '')).slice(0, 200),
            durationMs: Number.isFinite(duration) ? Math.max(0, Math.round(duration)) : 0,
            playable: ordinary ? null : false,
            unavailableReason: ordinary ? undefined : unavailableReason(flags),
          };
          return track;
        })
        .filter((track): track is SourceTrack => track !== null);
      return {
        name: payload.title?.trim() || '酷狗歌单',
        tracks,
      };
    },
  };
}

export function kuwoOptionsFromConfig(config: AppConfig): KuwoOptions {
  return {
    enabled: config.kuwoDefaultEnabled,
    searchBase: config.kuwoSearchBase,
    playBase: config.kuwoPlayBase,
    lyricBase: config.kuwoLyricBase,
    playlistBase: config.kuwoPlaylistBase,
    coverBase: config.kuwoCoverBase,
  };
}
