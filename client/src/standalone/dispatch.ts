/**
 * 安卓版不依赖电脑。搜索、歌单、扫码和播放都在手机里完成。
 * 对外请求走 Capacitor 原生 HTTP，避免网页跨域限制。
 */

import { Capacitor, CapacitorHttp } from '@capacitor/core';
import CryptoJS from 'crypto-js';
import QRCode from 'qrcode';
import { createDemoPlugin } from '../../../server/src/plugins/demo';
import { createKuwoPlugin } from '../../../server/src/plugins/kuwo';
import { searchAll } from '../../../server/src/services/search';
import { createNeteaseDirectPlugin } from '../../../server/src/netease/direct';
import { weapiPost } from '../../../server/src/netease/weapi';
import type { PlaylistDetail, PlaylistSummary, PlaylistTrack } from '../../../shared/types';

const PLAYLISTS = 'feimao.playlists.v1';
const COOKIE = 'feimao.netease.cookie';
const KEY = 'feimao.device.key';
const LOCAL = 'feimao.local.tracks';

export interface PhoneLocalTrack {
  id: string;
  title: string;
  artist: string;
  album: string;
  durationMs: number;
  url: string;
}

const memoryAudio = new Map<string, string>();

export function rememberPhoneTrack(track: PhoneLocalTrack): void {
  const all = loadLocal();
  const next = [track, ...all.filter((item) => item.id !== track.id)];
  localStorage.setItem(LOCAL, JSON.stringify(next.map(({ url, ...rest }) => ({ ...rest, url: '' }))));
  memoryAudio.set(track.id, track.url);
}

function loadLocal(): PhoneLocalTrack[] {
  try {
    const saved = JSON.parse(localStorage.getItem(LOCAL) || '[]') as PhoneLocalTrack[];
    return saved.map((track) => ({ ...track, url: memoryAudio.get(track.id) || track.url }));
  } catch {
    return [];
  }
}

export function isPhoneApp(): boolean {
  return Capacitor.isNativePlatform();
}

function deviceKey(): string {
  let key = localStorage.getItem(KEY);
  if (!key) {
    key = CryptoJS.lib.WordArray.random(32).toString();
    localStorage.setItem(KEY, key);
  }
  return key;
}

function readCookie(): string {
  const raw = localStorage.getItem(COOKIE);
  if (!raw) return '';
  try {
    return CryptoJS.AES.decrypt(raw, deviceKey()).toString(CryptoJS.enc.Utf8);
  } catch {
    return '';
  }
}

function writeCookie(cookie: string): void {
  if (!cookie) {
    localStorage.removeItem(COOKIE);
    return;
  }
  localStorage.setItem(COOKIE, CryptoJS.AES.encrypt(cookie, deviceKey()).toString());
}

function nativeFetch(): typeof fetch {
  return async (input, init) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    const headers: Record<string, string> = {};
    new Headers(init?.headers).forEach((value, key) => {
      headers[key] = value;
    });
    const response = await CapacitorHttp.request({
      url,
      method: (init?.method || 'GET').toUpperCase(),
      headers,
      data: typeof init?.body === 'string' ? init.body : undefined,
    });
    const payload = typeof response.data === 'string' ? response.data : JSON.stringify(response.data ?? {});
    const headerCookie = response.headers['set-cookie'] || response.headers['Set-Cookie'] || '';
    return new Response(payload, {
      status: response.status,
      headers: headerCookie ? { 'set-cookie': headerCookie } : undefined,
    });
  };
}

function loadPlaylists(): PlaylistDetail[] {
  try {
    return JSON.parse(localStorage.getItem(PLAYLISTS) || '[]') as PlaylistDetail[];
  } catch {
    return [];
  }
}

function savePlaylists(list: PlaylistDetail[]): void {
  localStorage.setItem(PLAYLISTS, JSON.stringify(list));
}

function summary(list: PlaylistDetail[]): PlaylistSummary[] {
  return list.map((playlist) => ({
    id: playlist.id,
    name: playlist.name,
    trackCount: playlist.tracks.length,
    createdAt: playlist.createdAt,
    updatedAt: playlist.updatedAt,
  }));
}

export async function dispatchPhone(path: string, init?: RequestInit): Promise<unknown> {
  const url = new URL(path, 'http://feimao.local');
  const method = (init?.method || 'GET').toUpperCase();
  const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : {};
  const fetchImpl = nativeFetch();
  const demo = createDemoPlugin();
  const kuwo = createKuwoPlugin({ fetchImpl });
  const netease = createNeteaseDirectPlugin(readCookie, fetchImpl);

  if (url.pathname === '/api/health') return { ok: true, name: '飞猫音乐', phase: 1 };
  if (url.pathname === '/api/sources' && method === 'GET') {
    return {
      sources: [demo, netease, kuwo].map((plugin) => ({
        id: plugin.meta.id,
        name: plugin.meta.name,
        stability: plugin.meta.stability,
        configured: plugin.meta.configured,
        enabled: plugin.meta.defaultEnabled,
        description: plugin.meta.description,
        stabilityNote: plugin.meta.stabilityNote,
      })),
    };
  }
  if (url.pathname === '/api/search') {
    const query = url.searchParams.get('q') || '';
    const result = await searchAll(query, [demo, netease, kuwo], 8000);
    const localHits = loadLocal()
      .filter((track) => `${track.title}${track.artist}${track.album}`.includes(query.trim()))
      .map((track) => ({
        key: `local|${track.id}`,
        title: track.title,
        artist: track.artist,
        album: track.album,
        durationMs: track.durationMs,
        coverSource: 'local',
        coverTrackId: track.id,
        sources: [{ source: 'local', sourceName: '本地', sourceTrackId: track.id, playable: true as const }],
      }));
    return { ...result, tracks: [...localHits, ...result.tracks] };
  }
  if (url.pathname === '/api/lyrics') {
    const source = url.searchParams.get('source') || '';
    const trackId = url.searchParams.get('trackId') || '';
    const plugin = source === 'netease' ? netease : source === 'kuwo' ? kuwo : demo;
    const lines = source === 'local' ? [] : await plugin.getLyric(trackId, { signal: AbortSignal.timeout(8000) });
    return { source, trackId, lines };
  }
  if (url.pathname === '/api/playback') {
    const source = url.searchParams.get('source') || '';
    const trackId = url.searchParams.get('trackId') || '';
    if (source === 'local') {
      const track = loadLocal().find((item) => item.id === trackId);
      if (!track?.url) throw new Error('请重新选择这个本地文件');
      return { playable: true, streamUrl: track.url };
    }
    if (source === 'demo') {
      const result = await demo.getPlayUrl(trackId, { signal: AbortSignal.timeout(4000) });
      if (!result.playable) throw new Error(result.reason || '不可播放');
      const bytes = new Uint8Array(44 + 8000);
      bytes.set([82, 73, 70, 70]);
      const view = new DataView(bytes.buffer);
      view.setUint32(4, bytes.length - 8, true);
      bytes.set([87, 65, 86, 69, 102, 109, 116, 32], 8);
      view.setUint32(16, 16, true);
      view.setUint16(20, 1, true);
      view.setUint16(22, 1, true);
      view.setUint32(24, 8000, true);
      view.setUint32(28, 16000, true);
      view.setUint16(32, 2, true);
      view.setUint16(34, 16, true);
      bytes.set([100, 97, 116, 97], 36);
      view.setUint32(40, 8000, true);
      return { playable: true, streamUrl: URL.createObjectURL(new Blob([bytes], { type: 'audio/wav' })) };
    }
    const plugin = source === 'netease' ? netease : kuwo;
    const result = await plugin.getPlayUrl(trackId, { signal: AbortSignal.timeout(8000) });
    if (!result.playable || !result.url) throw new Error(result.reason || '当前不可播放');
    return { playable: true, streamUrl: result.url };
  }
  if (url.pathname === '/api/playlists' && method === 'GET') return { playlists: summary(loadPlaylists()) };
  if (url.pathname === '/api/playlists' && method === 'POST') {
    const name = String(body.name || '').trim();
    if (!name) throw new Error('请填写歌单名称');
    const now = new Date().toISOString();
    const playlist: PlaylistDetail = { id: crypto.randomUUID(), name, trackCount: 0, createdAt: now, updatedAt: now, tracks: [] };
    const all = [playlist, ...loadPlaylists()];
    savePlaylists(all);
    return { playlist };
  }
  const playlistMatch = url.pathname.match(/^\/api\/playlists\/([^/]+)$/);
  if (playlistMatch && method === 'GET') {
    const playlist = loadPlaylists().find((item) => item.id === playlistMatch[1]);
    if (!playlist) throw new Error('没有这个歌单');
    return { playlist };
  }
  if (playlistMatch && method === 'PATCH') {
    const all = loadPlaylists();
    const playlist = all.find((item) => item.id === playlistMatch[1]);
    if (!playlist) throw new Error('没有这个歌单');
    playlist.name = String(body.name || playlist.name);
    playlist.updatedAt = new Date().toISOString();
    savePlaylists(all);
    return { playlist };
  }
  if (playlistMatch && method === 'DELETE') {
    savePlaylists(loadPlaylists().filter((item) => item.id !== playlistMatch[1]));
    return { ok: true };
  }
  const trackAdd = url.pathname.match(/^\/api\/playlists\/([^/]+)\/tracks$/);
  if (trackAdd && method === 'POST') {
    const all = loadPlaylists();
    const playlist = all.find((item) => item.id === trackAdd[1]);
    if (!playlist) throw new Error('没有这个歌单');
    const track: PlaylistTrack = {
      id: crypto.randomUUID(),
      playlistId: playlist.id,
      source: String(body.source || ''),
      sourceTrackId: String(body.sourceTrackId || ''),
      title: String(body.title || ''),
      artist: String(body.artist || ''),
      album: String(body.album || ''),
      durationMs: Number(body.durationMs || 0),
      addedAt: new Date().toISOString(),
    };
    playlist.tracks.push(track);
    playlist.trackCount = playlist.tracks.length;
    savePlaylists(all);
    return { track, duplicate: false };
  }
  if (url.pathname === '/api/local/tracks') return { tracks: loadLocal() };
  if (url.pathname === '/api/netease/session') return { loggedIn: Boolean(readCookie()) };
  if (url.pathname === '/api/netease/logout' && method === 'POST') {
    writeCookie('');
    return { loggedIn: false };
  }
  if (url.pathname === '/api/netease/qr/start' && method === 'POST') {
    const remote = await weapiPost('/weapi/login/qrcode/unikey', { type: 1 }, readCookie(), fetchImpl);
    const key = typeof remote.body.unikey === 'string' ? remote.body.unikey : '';
    if (!key) throw new Error('没有拿到登录二维码');
    const qrimg = await QRCode.toDataURL(`https://music.163.com/login?codekey=${key}`, { margin: 1, width: 280 });
    return { key, qrimg, message: '请用网易云音乐 App 扫码，并在手机上确认登录' };
  }
  if (url.pathname === '/api/netease/qr/status') {
    const key = url.searchParams.get('key') || '';
    const remote = await weapiPost('/weapi/login/qrcode/client/login', { key, type: 1 }, readCookie(), fetchImpl);
    const code = Number(remote.body.code ?? 0);
    if (code === 803 && remote.cookie) writeCookie(remote.cookie);
    const message = code === 803 ? '登录成功' : code === 802 ? '已扫码，请在手机上确认' : code === 800 ? '二维码已过期' : '等待扫码';
    return { code, message, loggedIn: code === 803, nickname: '' };
  }
  throw new Error('手机版暂时不能完成这个操作');
}
