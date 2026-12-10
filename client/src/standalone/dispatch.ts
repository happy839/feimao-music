/**
 * 安卓版不依赖电脑。搜索、歌单、扫码和播放都在手机里完成。
 * 对外请求走 Capacitor 原生 HTTP，避免网页跨域限制。
 */

import { Capacitor } from '@capacitor/core';
import type { PlaylistDetail, PlaylistSummary, PlaylistTrack } from '../../../shared/types';

const PLAYLISTS = 'feimao.playlists.v1';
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

  if (url.pathname === '/api/health') return { ok: true, name: '飞猫音乐', phase: 1 };
  if (url.pathname === '/api/sources' && method === 'GET') {
    return {
      sources: [
        {
          id: 'local',
          name: '本地',
          stability: 'demo',
          configured: true,
          enabled: true,
          description: '这台设备上选择的音乐文件。',
          stabilityNote: '文件在你自己的手机里，不经过其他平台。',
        },
      ],
    };
  }
  if (url.pathname === '/api/search') {
    const query = url.searchParams.get('q') || '';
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
    return { tracks: localHits, sourceErrors: [] };
  }
  if (url.pathname === '/api/lyrics') {
    const source = url.searchParams.get('source') || '';
    const trackId = url.searchParams.get('trackId') || '';
    return { source, trackId, lines: source === 'local' ? [] : [] };
  }
  if (url.pathname === '/api/playback') {
    const source = url.searchParams.get('source') || '';
    const trackId = url.searchParams.get('trackId') || '';
    if (source === 'local') {
      const track = loadLocal().find((item) => item.id === trackId);
      if (!track?.url) throw new Error('请重新选择这个本地文件');
      return { playable: true, streamUrl: track.url };
    }
    throw new Error('请先添加自己的音源，或播放本地音乐');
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
  throw new Error('手机版暂时不能完成这个操作');
}
