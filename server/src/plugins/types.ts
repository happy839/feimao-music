/** 音源插件的统一接口。新增一个平台，就是再实现一份这个接口。 */

import type { LyricLine } from '../../../shared/types';

export interface PluginContext {
  signal: AbortSignal;
}

export interface PluginMeta {
  id: string;
  name: string;
  stability: 'demo' | 'unstable';
  configured: boolean;
  defaultEnabled: boolean;
  description: string;
  stabilityNote: string;
}

export interface SourceTrack {
  sourceTrackId: string;
  title: string;
  artist: string;
  album: string;
  durationMs: number;
  /** null 表示搜索阶段还不知道能不能播，播放时再问一次平台 */
  playable: boolean | null;
  unavailableReason?: string;
  coverUrl?: string | null;
}

export interface PlayUrlResult {
  playable: boolean;
  /** http(s) 外链，或演示音源的 internal://demo/<id> */
  url?: string;
  reason?: string;
  /** 代理拉流时附加的普通请求头，例如 Referer */
  headers?: Record<string, string>;
  /**
   * 用户自己指定的接口根地址。
   * 播放地址如果就在这个来源上（例如本机自建接口），允许去拉，其它内网地址仍然拒绝。
   */
  trustedOrigin?: string;
}

export interface ImportedPlaylist {
  name: string;
  tracks: SourceTrack[];
}

export interface SourcePlugin {
  readonly meta: PluginMeta;
  search(query: string, ctx: PluginContext): Promise<SourceTrack[]>;
  getPlayUrl(trackId: string, ctx: PluginContext): Promise<PlayUrlResult>;
  getLyric(trackId: string, ctx: PluginContext): Promise<LyricLine[]>;
  /** 返回 http(s) 封面地址。演示曲返回 null，由封面接口自己画。 */
  getCover(trackId: string, ctx: PluginContext): Promise<string | null>;
  getPlaylist(playlistId: string, ctx: PluginContext): Promise<ImportedPlaylist | null>;
}
