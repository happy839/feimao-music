import { dispatchPhone, isPhoneApp } from './standalone/dispatch';
import type {
  CustomSourceConfig,
  CustomTestResult,
  HealthResponse,
  LyricsResponse,
  PlaybackResponse,
  PlaylistDetail,
  PlaylistSummary,
  PlaylistTrack,
  SearchResponse,
  SourceMeta,
} from '../../shared/types';

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  if (isPhoneApp()) {
    try {
      return (await dispatchPhone(path, init)) as T;
    } catch (error) {
      throw new Error(error instanceof Error ? error.message : '手机端请求失败');
    }
  }
  let response: Response;
  try {
    response = await fetch(path, init);
  } catch {
    throw new Error('无法连接飞猫音乐服务。请确认已经运行 npm run dev');
  }
  const data = (await response.json().catch(() => ({}))) as { error?: string };
  if (!response.ok) throw new Error(data.error || `请求失败（${response.status}）`);
  return data as T;
}

export function getHealth(): Promise<HealthResponse> {
  return request('/api/health');
}

export function getSources(): Promise<{ sources: SourceMeta[] }> {
  return request('/api/sources');
}

export function setSourceEnabled(id: string, enabled: boolean): Promise<{ source: SourceMeta }> {
  return request(`/api/sources/${id}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ enabled }),
  });
}

export function searchTracks(q: string): Promise<SearchResponse> {
  return request(`/api/search?q=${encodeURIComponent(q)}`);
}

export function getLyrics(source: string, trackId: string): Promise<LyricsResponse> {
  return request(`/api/lyrics?source=${encodeURIComponent(source)}&trackId=${encodeURIComponent(trackId)}`);
}

export function getPlayback(source: string, trackId: string): Promise<PlaybackResponse> {
  return request(`/api/playback?source=${encodeURIComponent(source)}&trackId=${encodeURIComponent(trackId)}`);
}

export function listPlaylists(): Promise<{ playlists: PlaylistSummary[] }> {
  return request('/api/playlists');
}

export function createPlaylist(name: string): Promise<{ playlist: PlaylistDetail }> {
  return request('/api/playlists', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name }),
  });
}

export function renamePlaylist(id: string, name: string): Promise<{ playlist: PlaylistDetail }> {
  return request(`/api/playlists/${id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name }),
  });
}

export function deletePlaylist(id: string): Promise<{ ok: boolean }> {
  return request(`/api/playlists/${id}`, { method: 'DELETE' });
}

export function getPlaylist(id: string): Promise<{ playlist: PlaylistDetail }> {
  return request(`/api/playlists/${id}`);
}

export function addTrack(
  id: string,
  track: {
    source: string;
    sourceTrackId: string;
    title: string;
    artist: string;
    album: string;
    durationMs: number;
  },
): Promise<{ track: PlaylistTrack; duplicate: boolean }> {
  return request(`/api/playlists/${id}/tracks`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(track),
  });
}

export function removeTrack(playlistId: string, itemId: string): Promise<{ ok: boolean }> {
  return request(`/api/playlists/${playlistId}/tracks/${itemId}`, { method: 'DELETE' });
}

export function listCustomSources(): Promise<{ sources: CustomSourceConfig[] }> {
  return request('/api/custom-sources');
}

export function saveCustomSource(config: CustomSourceConfig): Promise<{ source: CustomSourceConfig }> {
  const path = config.id ? `/api/custom-sources/${config.id}` : '/api/custom-sources';
  return request(path, {
    method: config.id ? 'PUT' : 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(config),
  });
}

export function deleteCustomSource(id: string): Promise<{ ok: boolean }> {
  return request(`/api/custom-sources/${id}`, { method: 'DELETE' });
}

export function testCustomSource(config: CustomSourceConfig, keyword: string): Promise<CustomTestResult> {
  return request('/api/custom-sources/test', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ config, keyword }),
  });
}

export function customExamples(): Promise<{ selfBase: string; demo: CustomSourceConfig; netease: CustomSourceConfig }> {
  return request('/api/custom-sources/examples');
}

export function neteaseSession(): Promise<{ loggedIn: boolean }> {
  return request('/api/netease/session');
}

export function startNeteaseQr(): Promise<{ key: string; qrimg: string; message?: string }> {
  return request('/api/netease/qr/start', { method: 'POST' });
}

export function pollNeteaseQr(key: string): Promise<{ code: number; message: string; loggedIn: boolean }> {
  return request(`/api/netease/qr/status?key=${encodeURIComponent(key)}`);
}

export function logoutNetease(): Promise<{ loggedIn: boolean }> {
  return request('/api/netease/logout', { method: 'POST' });
}

export function localTracks(): Promise<{ tracks: { id: string; title: string; artist: string; album: string; durationMs: number }[] }> {
  return request('/api/local/tracks');
}

export function scanLocalFolder(folder: string): Promise<{ added: number; error?: string }> {
  return request('/api/local/scan', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ path: folder }),
  });
}

export function importCustomSources(sources: CustomSourceConfig[]): Promise<{ sources: CustomSourceConfig[] }> {
  return request('/api/custom-sources/import', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ sources }),
  });
}
