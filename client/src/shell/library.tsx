import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import type { AggregatedTrack, PlaylistDetail, PlaylistSummary, PlaylistTrack, SourceMeta } from '../../../shared/types';
import {
  addTrack,
  createPlaylist,
  deletePlaylist,
  getHealth,
  getPlaylist,
  getSources,
  listPlaylists,
  removeTrack,
  renamePlaylist,
  setSourceEnabled,
} from '../api';
import { preferredVariant } from '../format';
import { usePlayer, type QueueItem } from '../player';
import { SourceDialog } from '../components/SourceDialog';

export interface PendingAdd {
  title: string;
  artist: string;
  album: string;
  durationMs: number;
  source: string;
  sourceTrackId: string;
}

export type PanelName = 'none' | 'custom' | 'netease' | 'local';

interface LibraryValue {
  online: boolean;
  serverOk: boolean | null;
  sources: SourceMeta[];
  playlists: PlaylistSummary[];
  active: PlaylistDetail | null;
  panel: PanelName;
  setPanel: (panel: PanelName) => void;
  setSourcesOpen: (open: boolean) => void;
  notify: (text: string) => void;
  refreshLibrary: (selectId?: string) => Promise<void>;
  reloadSources: () => Promise<void>;
  playAggregated: (track: AggregatedTrack, list: AggregatedTrack[]) => void;
  playPlaylist: (tracks: PlaylistTrack[], index: number) => void;
  askAdd: (track: AggregatedTrack) => void;
  selectPlaylist: (id: string) => Promise<void>;
  createNamedPlaylist: (name: string) => Promise<void>;
  renameNamedPlaylist: (id: string, name: string) => Promise<void>;
  deleteNamedPlaylist: (id: string) => Promise<void>;
  removePlaylistTrack: (playlistId: string, itemId: string) => Promise<void>;
  toggleSource: (id: string, enabled: boolean) => Promise<void>;
}

const LibraryContext = createContext<LibraryValue | null>(null);

function fromAggregated(track: AggregatedTrack): QueueItem | null {
  const variant = preferredVariant(track);
  if (!variant) return null;
  return {
    key: track.key,
    title: track.title,
    artist: track.artist,
    album: track.album,
    durationMs: track.durationMs,
    source: variant.source,
    sourceName: variant.sourceName,
    sourceTrackId: variant.sourceTrackId,
  };
}

function fromPlaylist(track: PlaylistTrack): QueueItem {
  const sourceName = track.source === 'demo' ? '演示' : track.source === 'netease' ? '网易云' : track.source === 'kuwo' ? '酷狗' : track.source;
  return {
    key: track.id,
    title: track.title,
    artist: track.artist,
    album: track.album,
    durationMs: track.durationMs,
    source: track.source,
    sourceName,
    sourceTrackId: track.sourceTrackId,
  };
}

export function LibraryProvider({ children }: { children: ReactNode }) {
  const player = usePlayer();
  const [online, setOnline] = useState(navigator.onLine);
  const [serverOk, setServerOk] = useState<boolean | null>(null);
  const [panel, setPanel] = useState<PanelName>('none');
  const [sourcesOpen, setSourcesOpen] = useState(false);
  const [sources, setSources] = useState<SourceMeta[]>([]);
  const [playlists, setPlaylists] = useState<PlaylistSummary[]>([]);
  const [active, setActive] = useState<PlaylistDetail | null>(null);
  const [pending, setPending] = useState<PendingAdd | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  function notify(text: string) {
    setToast(text);
    window.setTimeout(() => setToast((current) => (current === text ? null : current)), 2600);
  }

  async function refreshLibrary(selectId?: string) {
    const body = await listPlaylists();
    setPlaylists(body.playlists);
    if (selectId) {
      const detail = await getPlaylist(selectId);
      setActive(detail.playlist);
    } else if (active && !body.playlists.some((item) => item.id === active.id)) {
      setActive(null);
    } else if (active) {
      const detail = await getPlaylist(active.id);
      setActive(detail.playlist);
    }
  }

  async function reloadSources() {
    const body = await getSources();
    setSources(body.sources);
  }

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        await getHealth();
        if (cancelled) return;
        setServerOk(true);
        const [sourceBody, playlistBody] = await Promise.all([getSources(), listPlaylists()]);
        if (cancelled) return;
        setSources(sourceBody.sources);
        setPlaylists(playlistBody.playlists);
      } catch {
        if (!cancelled) setServerOk(false);
      }
    }
    void load();
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      cancelled = true;
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
    // 只在打开页面时拉一次。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function playAggregated(track: AggregatedTrack, list: AggregatedTrack[]) {
    const queue = list.map(fromAggregated).filter((item): item is QueueItem => item !== null);
    const index = queue.findIndex((item) => item.key === track.key);
    if (index < 0) {
      notify('这首歌在已启用的音源里都不可播放');
      return;
    }
    player.playQueue(queue, index);
  }

  function playPlaylist(tracks: PlaylistTrack[], index: number) {
    player.playQueue(tracks.map(fromPlaylist), index);
  }

  function askAdd(track: AggregatedTrack) {
    const variant = preferredVariant(track);
    if (!variant) {
      notify('这首歌在已启用的音源里都不可播放');
      return;
    }
    setPending({
      title: track.title,
      artist: track.artist,
      album: track.album,
      durationMs: track.durationMs,
      source: variant.source,
      sourceTrackId: variant.sourceTrackId,
    });
  }

  async function confirmAdd(playlistId: string) {
    if (!pending) return;
    try {
      const saved = await addTrack(playlistId, pending);
      notify(saved.duplicate ? '这首歌已经在歌单里' : '已加入歌单');
      setPending(null);
      await refreshLibrary(playlistId);
    } catch (error) {
      notify(error instanceof Error ? error.message : '加入失败');
    }
  }

  async function selectPlaylist(id: string) {
    const detail = await getPlaylist(id);
    setActive(detail.playlist);
  }

  async function createNamedPlaylist(name: string) {
    const created = await createPlaylist(name);
    await refreshLibrary(created.playlist.id);
    notify(`已新建「${created.playlist.name}」`);
  }

  async function renameNamedPlaylist(id: string, name: string) {
    await renamePlaylist(id, name);
    await refreshLibrary(id);
    notify('歌单已改名');
  }

  async function deleteNamedPlaylist(id: string) {
    await deletePlaylist(id);
    setActive(null);
    await refreshLibrary();
    notify('歌单已删除');
  }

  async function removePlaylistTrack(playlistId: string, itemId: string) {
    await removeTrack(playlistId, itemId);
    await refreshLibrary(playlistId);
  }

  async function toggleSource(id: string, enabled: boolean) {
    try {
      const body = await setSourceEnabled(id, enabled);
      setSources((current) => current.map((source) => (source.id === id ? body.source : source)));
      notify(body.source.enabled ? `已开启${body.source.name}` : `已关闭${body.source.name}`);
    } catch (error) {
      notify(error instanceof Error ? error.message : '切换失败');
    }
  }

  const value: LibraryValue = {
    online,
    serverOk,
    sources,
    playlists,
    active,
    panel,
    setPanel,
    setSourcesOpen,
    notify,
    refreshLibrary,
    reloadSources,
    playAggregated,
    playPlaylist,
    askAdd,
    selectPlaylist,
    createNamedPlaylist,
    renameNamedPlaylist,
    deleteNamedPlaylist,
    removePlaylistTrack,
    toggleSource,
  };

  return (
    <LibraryContext.Provider value={value}>
      {children}
      <SourceDialog open={sourcesOpen} sources={sources} onClose={() => setSourcesOpen(false)} onToggle={(id, enabled) => void toggleSource(id, enabled)} />
      {pending && (
        <div className="dialog-backdrop" onClick={() => setPending(null)}>
          <div className="dialog" role="dialog" aria-modal="true" aria-labelledby="add-title" onClick={(event) => event.stopPropagation()}>
            <h2 id="add-title">把「{pending.title}」加入歌单</h2>
            {playlists.length === 0 && <p className="empty">还没有歌单。先去新建一个。</p>}
            <ul className="source-list">
              {playlists.map((playlist) => (
                <li key={playlist.id}>
                  <strong>{playlist.name}</strong>
                  <button type="button" className="primary-button" onClick={() => void confirmAdd(playlist.id)}>
                    加入
                  </button>
                </li>
              ))}
            </ul>
            <button type="button" className="ghost-button" onClick={() => setPending(null)}>
              取消
            </button>
          </div>
        </div>
      )}
      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </LibraryContext.Provider>
  );
}

export function useLibrary(): LibraryValue {
  const value = useContext(LibraryContext);
  if (!value) throw new Error('页面状态还没准备好');
  return value;
}

export function StatusBanners() {
  const { online, serverOk } = useLibrary();
  return (
    <>
      {serverOk === false && (
        <div className="banner bad">还没有连上飞猫音乐服务。请在项目目录运行 npm run dev，然后刷新这个页面。</div>
      )}
      {!online && (
        <div className="banner">
          当前没有网络。搜索和在线音源需要联网；已经打开的歌单会留在页面上，不会变成空白。演示曲需要本机服务仍在运行。
        </div>
      )}
    </>
  );
}
