/** 飞猫音乐前后端共用的接口类型。 */

export interface LyricLine {
  /** 相对歌曲开头的秒数 */
  time: number;
  text: string;
  /** 音译：拼音、罗马音或韩文罗马字 */
  romanization?: string;
  /** 翻译。没有来源时留空 */
  translation?: string;
}

export type SourceStability = 'demo' | 'unstable';

export interface SourceMeta {
  id: string;
  name: string;
  /** demo 是内置示例；unstable 是非官方社区接口，随时可能失效 */
  stability: SourceStability;
  /** 是否已经具备可用配置。网易云没填地址时为 false */
  configured: boolean;
  enabled: boolean;
  description: string;
  stabilityNote: string;
}

export interface SourceVariant {
  source: string;
  sourceName: string;
  sourceTrackId: string;
  /** true 可播放，false 明确不可播放，null 搜索阶段还不能确定 */
  playable: boolean | null;
  unavailableReason?: string;
}

export interface AggregatedTrack {
  /** 同一首歌合并后的键，只用于界面列表 */
  key: string;
  title: string;
  artist: string;
  album: string;
  durationMs: number;
  coverSource: string;
  coverTrackId: string;
  sources: SourceVariant[];
}

export interface SourceError {
  source: string;
  name: string;
  message: string;
}

export interface SearchResponse {
  query: string;
  tracks: AggregatedTrack[];
  sourceErrors: SourceError[];
}

export interface PlaylistSummary {
  id: string;
  name: string;
  trackCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface PlaylistTrack {
  id: string;
  playlistId: string;
  source: string;
  sourceTrackId: string;
  title: string;
  artist: string;
  album: string;
  durationMs: number;
  addedAt: string;
}

export interface PlaylistDetail extends PlaylistSummary {
  tracks: PlaylistTrack[];
}

export interface LyricsResponse {
  source: string;
  trackId: string;
  lines: LyricLine[];
  warning?: string;
}

export interface PlaybackResponse {
  playable: true;
  streamUrl: string;
}

export interface HealthResponse {
  ok: true;
  name: '飞猫音乐';
  phase: 1;
}

/** 自定义音源里一项能力的请求和字段位置。没填的能力就当不支持。 */
export interface CustomCapability {
  method: 'GET' | 'POST';
  /** 以 / 开头，可用 {keyword} {id} {page} */
  path: string;
  body?: string;
  listPath?: string;
  idPath?: string;
  titlePath?: string;
  artistPath?: string;
  albumPath?: string;
  durationPath?: string;
  /** 时长字段的单位，默认毫秒 */
  durationUnit?: 'ms' | 's';
  coverPath?: string;
  urlPath?: string;
  lyricPath?: string;
  namePath?: string;
}

/** 用户自己填写的 HTTP 音源。不需要写代码。 */
export interface CustomSourceConfig {
  id: string;
  name: string;
  enabled: boolean;
  baseUrl: string;
  headers: Record<string, string>;
  search?: CustomCapability;
  getPlayUrl?: CustomCapability;
  getLyric?: CustomCapability;
  getCover?: CustomCapability;
  getPlaylist?: CustomCapability;
}

export interface CustomTestTrack {
  id: string;
  title: string;
  artist: string;
  album: string;
  durationMs: number;
}

export interface CustomTestResult {
  ok: boolean;
  error?: string;
  tracks?: CustomTestTrack[];
}
