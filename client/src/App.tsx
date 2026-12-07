import { useEffect, useState } from 'react';
import type { AggregatedTrack, PlaylistDetail, PlaylistSummary, PlaylistTrack, SourceMeta } from '../../shared/types';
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
} from './api';
import { CustomSources } from './components/CustomSources';
import { LocalMusic } from './components/LocalMusic';
import { NeteaseLogin } from './components/NeteaseLogin';
import { PlaylistBrowser } from './components/PlaylistBrowser';
import { PlayerPanel } from './components/PlayerPanel';
import { SearchView } from './components/SearchView';
import { SourceDialog } from './components/SourceDialog';
import { preferredVariant } from './format';
import { PlayerProvider, usePlayer, type QueueItem } from './player';

interface PendingAdd {
  title: string;
  artist: string;
  album: string;
  durationMs: number;
  source: string;
  sourceTrackId: string;
}

function useDesktop(): boolean {
  const query = '(min-width: 980px)';
  const [matches, setMatches] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const media = window.matchMedia(query);
    const onChange = () => setMatches(media.matches);
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, []);
  return matches;
}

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

function Shell() {
  const desktop = useDesktop();
  const player = usePlayer();
  const [online, setOnline] = useState(navigator.onLine);
  const [serverOk, setServerOk] = useState<boolean | null>(null);
  const [tab, setTab] = useState<'search' | 'playlist'>('search');
  const [center, setCenter] = useState<'search' | 'playlist'>('search');
  const [sourcesOpen, setSourcesOpen] = useState(false);
  const [panel, setPanel] = useState<'none' | 'custom' | 'netease' | 'local'>('none');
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
    if (!desktop) player.setExpanded(true);
  }

  function playPlaylist(tracks: PlaylistTrack[], index: number) {
    player.playQueue(tracks.map(fromPlaylist), index);
    if (!desktop) player.setExpanded(true);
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

  const showSearch = desktop ? center === 'search' : tab === 'search';
  const showPlaylist = desktop ? center === 'playlist' : tab === 'playlist';

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <img src="/icons/icon.svg" alt="" width={40} height={40} />
          <div>
            <h1>飞猫音乐</h1>
            <p>多个音源，收在这一页</p>
          </div>
        </div>
        <div className="header-actions">
          <span className={online && serverOk ? 'net-pill ok' : 'net-pill'}>
            {serverOk === false ? '服务未连接' : online ? '在线' : '离线'}
          </span>
          <button type="button" className="ghost-button" onClick={() => setPanel((value) => (value === 'netease' ? 'none' : 'netease'))}>
            网易云登录
          </button>
          <button type="button" className="ghost-button" onClick={() => setPanel((value) => (value === 'local' ? 'none' : 'local'))}>
            本地音乐
          </button>
          <button type="button" className="ghost-button" onClick={() => setPanel((value) => (value === 'custom' ? 'none' : 'custom'))}>
            自定义音源
          </button>
          <button type="button" className="ghost-button" onClick={() => setSourcesOpen(true)}>
            音源
          </button>
        </div>
      </header>
      {serverOk === false && (
        <div className="banner bad">还没有连上飞猫音乐服务。请在项目目录运行 npm run dev，然后刷新这个页面。</div>
      )}
      {!online && (
        <div className="banner">
          当前没有网络。搜索和在线音源需要联网；已经打开的歌单会留在页面上，不会变成空白。演示曲需要本机服务仍在运行。
        </div>
      )}
      {panel !== 'none' ? (
        <div className="custom-wrap">
          {panel === 'custom' && (
            <CustomSources
              onChanged={() => {
                void getSources().then((body) => setSources(body.sources)).catch(() => undefined);
              }}
            />
          )}
          {panel === 'netease' && <NeteaseLogin onClose={() => setPanel('none')} />}
          {panel === 'local' && <LocalMusic onClose={() => setPanel('none')} />}
        </div>
      ) : (
      <div className="workspace">
        {desktop && (
          <aside className="sidebar">
            <PlaylistBrowser
              playlists={playlists}
              active={active}
              mode="list"
              onCreate={async (name) => {
                const created = await createPlaylist(name);
                await refreshLibrary(created.playlist.id);
                setCenter('playlist');
                notify(`已新建「${created.playlist.name}」`);
              }}
              onSelect={async (id) => {
                const detail = await getPlaylist(id);
                setActive(detail.playlist);
                setCenter('playlist');
              }}
              onRename={async () => undefined}
              onDelete={async () => undefined}
              onRemoveTrack={async () => undefined}
              onPlay={playPlaylist}
            />
            <p className="footer-note">个人学习与自用。不绕过会员和版权限制。平台没有返回可播放地址时，歌曲会显示为不可播。</p>
          </aside>
        )}
        <main>
          <div hidden={!showSearch}>
            <SearchView onPlay={playAggregated} onAdd={askAdd} />
          </div>
          {showPlaylist && (
            <PlaylistBrowser
              playlists={playlists}
              active={active}
              mode={desktop ? 'detail' : 'both'}
              onCreate={async (name) => {
                const created = await createPlaylist(name);
                await refreshLibrary(created.playlist.id);
                notify(`已新建「${created.playlist.name}」`);
              }}
              onSelect={async (id) => setActive((await getPlaylist(id)).playlist)}
              onRename={async (id, name) => {
                await renamePlaylist(id, name);
                await refreshLibrary(id);
                notify('歌单已改名');
              }}
              onDelete={async (id) => {
                await deletePlaylist(id);
                setActive(null);
                setCenter('search');
                await refreshLibrary();
                notify('歌单已删除');
              }}
              onRemoveTrack={async (playlistId, itemId) => {
                await removeTrack(playlistId, itemId);
                await refreshLibrary(playlistId);
              }}
              onPlay={playPlaylist}
              onBack={desktop ? () => setCenter('search') : undefined}
            />
          )}
        </main>
        {desktop && <PlayerPanel layout="side" onAdd={(item) => askAdd({
          key: item.key,
          title: item.title,
          artist: item.artist,
          album: item.album,
          durationMs: item.durationMs,
          coverSource: item.source,
          coverTrackId: item.sourceTrackId,
          sources: [{ source: item.source, sourceName: item.sourceName, sourceTrackId: item.sourceTrackId, playable: true }],
        })} />}
      </div>
      )}
      {!desktop && player.item && !player.expanded && (
        <div className="dock">
          <button type="button" className="dock-main" onClick={() => player.setExpanded(true)}>
            <img src={`/api/cover?source=${encodeURIComponent(player.item.source)}&trackId=${encodeURIComponent(player.item.sourceTrackId)}`} alt="" />
            <span>
              <strong>{player.item.title}</strong>
              <small>{player.item.artist}</small>
            </span>
          </button>
          <button type="button" className="primary-button" onClick={player.toggle}>
            {player.status === 'playing' ? '暂停' : '播放'}
          </button>
        </div>
      )}
      {!desktop && (
        <nav className="tabs" aria-label="页面">
          <button type="button" aria-selected={tab === 'search'} onClick={() => { setPanel('none'); setTab('search'); }}>
            搜索
          </button>
          <button type="button" aria-selected={tab === 'playlist'} onClick={() => { setPanel('none'); setTab('playlist'); }}>
            歌单
          </button>
        </nav>
      )}
      {!desktop && player.expanded && (
        <PlayerPanel
          layout="overlay"
          onAdd={(item) =>
            askAdd({
              key: item.key,
              title: item.title,
              artist: item.artist,
              album: item.album,
              durationMs: item.durationMs,
              coverSource: item.source,
              coverTrackId: item.sourceTrackId,
              sources: [{ source: item.source, sourceName: item.sourceName, sourceTrackId: item.sourceTrackId, playable: true }],
            })
          }
        />
      )}
      <SourceDialog
        open={sourcesOpen}
        sources={sources}
        onClose={() => setSourcesOpen(false)}
        onToggle={async (id, enabled) => {
          try {
            const body = await setSourceEnabled(id, enabled);
            setSources((current) => current.map((source) => (source.id === id ? body.source : source)));
            notify(body.source.enabled ? `已开启${body.source.name}` : `已关闭${body.source.name}`);
          } catch (error) {
            notify(error instanceof Error ? error.message : '切换失败');
          }
        }}
      />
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
      {toast && <div className="toast" role="status">{toast}</div>}
    </div>
  );
}

export function App() {
  return (
    <PlayerProvider>
      <Shell />
    </PlayerProvider>
  );
}
