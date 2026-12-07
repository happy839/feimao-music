import { useEffect, useRef, useState } from 'react';
import type { AggregatedTrack } from '../../../shared/types';
import { searchTracks } from '../api';
import { CustomSources } from '../components/CustomSources';
import { LocalMusic } from '../components/LocalMusic';
import { NeteaseLogin } from '../components/NeteaseLogin';
import { PlaylistBrowser } from '../components/PlaylistBrowser';
import { coverUrl, formatDuration, preferredVariant } from '../format';
import { usePlayer } from '../player';
import { StatusBanners, useLibrary } from './library';
import { NowPlaying } from './NowPlaying';
import '../mobile.css';

type Tab = 'discover' | 'search' | 'mine';
type Mine = 'menu' | 'playlists' | 'local' | 'netease' | 'custom';

export function MobileShell() {
  const library = useLibrary();
  const player = usePlayer();
  const [tab, setTab] = useState<Tab>('discover');
  const [mine, setMine] = useState<Mine>('menu');
  const [playlistOpen, setPlaylistOpen] = useState(false);

  return (
    <div className="m-shell">
      <div className="m-body">
        <StatusBanners />
        {tab === 'discover' && <Discover onOpenPlaylist={() => { setTab('mine'); setMine('playlists'); setPlaylistOpen(true); }} />}
        {tab === 'search' && <MobileSearch />}
        {tab === 'mine' && (
          <MinePage
            mine={mine}
            playlistOpen={playlistOpen}
            onMine={setMine}
            onPlaylistOpen={setPlaylistOpen}
          />
        )}
      </div>
      {player.item && !player.expanded && (
        <div className="m-mini">
          <button type="button" className="m-mini-main" onClick={() => player.setExpanded(true)}>
            <img src={coverUrl(player.item.source, player.item.sourceTrackId)} alt="" />
            <span>
              <strong>{player.item.title}</strong>
              <small>{player.item.artist}</small>
            </span>
          </button>
          <button type="button" className="m-mini-play" aria-label={player.status === 'playing' ? '暂停' : '播放'} onClick={player.toggle}>
            {player.status === 'playing' ? (
              <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
                <path fill="currentColor" d="M6 4h4.2v16H6V4zm7.8 0H18v16h-4.2V4z" />
              </svg>
            ) : (
              <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
                <path fill="currentColor" d="M8 5.2v13.6l11-6.8L8 5.2z" />
              </svg>
            )}
          </button>
          <i style={{ width: `${progress(player.currentTime, player.duration || player.item.durationMs / 1000)}%` }} />
        </div>
      )}
      <nav className="m-tabs" aria-label="手机导航">
        <button type="button" aria-selected={tab === 'discover'} onClick={() => setTab('discover')}>
          发现
        </button>
        <button type="button" aria-selected={tab === 'search'} onClick={() => setTab('search')}>
          搜索
        </button>
        <button type="button" aria-selected={tab === 'mine'} onClick={() => setTab('mine')}>
          我的
        </button>
      </nav>
      {player.expanded && <NowPlaying />}
    </div>
  );
}

function progress(current: number, duration: number): number {
  if (!duration) return 0;
  return Math.max(0, Math.min(100, (current / duration) * 100));
}

function Discover({ onOpenPlaylist }: { onOpenPlaylist: () => void }) {
  const library = useLibrary();
  const [picks, setPicks] = useState<AggregatedTrack[]>([]);

  useEffect(() => {
    let cancelled = false;
    searchTracks('晚风')
      .then((result) => {
        if (!cancelled) setPicks(result.tracks.slice(0, 8));
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="m-page">
      <header className="m-hero">
        <img src="/icons/icon.svg" alt="" width={48} height={48} />
        <div>
          <p>飞猫音乐</p>
          <h1>发现</h1>
        </div>
      </header>
      <section>
        <div className="m-section-head">
          <h2>我的歌单</h2>
        </div>
        {library.playlists.length === 0 && <p className="m-empty">还没有歌单。到「我的」里新建一个。</p>}
        <div className="m-cards">
          {library.playlists.map((playlist) => (
            <button
              key={playlist.id}
              type="button"
              className="m-card"
              onClick={() => {
                void library.selectPlaylist(playlist.id).then(onOpenPlaylist);
              }}
            >
              <strong>{playlist.name}</strong>
              <span>{playlist.trackCount} 首</span>
            </button>
          ))}
        </div>
      </section>
      <section>
        <h2>试听「晚风」</h2>
        <TrackStack tracks={picks} />
      </section>
    </div>
  );
}

function MobileSearch() {
  const library = useLibrary();
  const [query, setQuery] = useState('');
  const [tracks, setTracks] = useState<AggregatedTrack[]>([]);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('搜歌名或歌手。演示曲可以试「晚风」。');
  const seq = useRef(0);

  async function run(text: string) {
    const q = text.trim();
    if (!q) return;
    setQuery(q);
    const id = ++seq.current;
    setLoading(true);
    try {
      const result = await searchTracks(q);
      if (id !== seq.current) return;
      setTracks(result.tracks);
      setMessage(result.tracks.length ? '' : '没有找到歌曲。');
    } catch (error) {
      if (id !== seq.current) return;
      setTracks([]);
      setMessage(error instanceof Error ? error.message : '搜索失败');
    } finally {
      if (id === seq.current) setLoading(false);
    }
  }

  return (
    <div className="m-page">
      <h1>搜索</h1>
      <form
        className="m-search"
        onSubmit={(event) => {
          event.preventDefault();
          void run(query);
        }}
      >
        <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="歌名、歌手" aria-label="搜索" maxLength={80} />
        <button type="submit" disabled={loading}>
          {loading ? '…' : '搜索'}
        </button>
      </form>
      <div className="m-chips">
        {['晚风', '飞猫', '月亮'].map((chip) => (
          <button key={chip} type="button" onClick={() => void run(chip)}>
            {chip}
          </button>
        ))}
      </div>
      {message && <p className="m-empty">{message}</p>}
      <TrackStack tracks={tracks} />
    </div>
  );
}

function TrackStack({ tracks }: { tracks: AggregatedTrack[] }) {
  const library = useLibrary();
  return (
    <ul className="m-rows">
      {tracks.map((track) => {
        const variant = preferredVariant(track);
        return (
          <li key={track.key}>
            <button type="button" className="m-row" onClick={() => library.playAggregated(track, tracks)} disabled={!variant}>
              <img src={variant ? coverUrl(variant.source, variant.sourceTrackId) : '/icons/icon.svg'} alt="" />
              <span>
                <strong>{track.title}</strong>
                <small>
                  {track.artist} · {formatDuration(track.durationMs)}
                </small>
              </span>
            </button>
            <button type="button" className="m-add" onClick={() => library.askAdd(track)}>
              加入
            </button>
          </li>
        );
      })}
    </ul>
  );
}

function MinePage({
  mine,
  playlistOpen,
  onMine,
  onPlaylistOpen,
}: {
  mine: Mine;
  playlistOpen: boolean;
  onMine: (mine: Mine) => void;
  onPlaylistOpen: (open: boolean) => void;
}) {
  const library = useLibrary();

  if (mine === 'local') return <div className="m-page m-sub"><LocalMusic onClose={() => onMine('menu')} /></div>;
  if (mine === 'netease') return <div className="m-page m-sub"><NeteaseLogin onClose={() => onMine('menu')} /></div>;
  if (mine === 'custom') {
    return (
      <div className="m-page m-sub">
        <button type="button" className="m-text-btn" onClick={() => onMine('menu')}>
          返回
        </button>
        <CustomSources onChanged={() => void library.reloadSources().catch(() => undefined)} />
      </div>
    );
  }

  if (mine === 'playlists') {
    return (
      <div className="m-page m-sub">
        <button type="button" className="m-text-btn" onClick={() => { onPlaylistOpen(false); onMine('menu'); }}>
          返回
        </button>
        <PlaylistBrowser
          playlists={library.playlists}
          active={library.active}
          mode={playlistOpen ? 'detail' : 'both'}
          onCreate={async (name) => {
            await library.createNamedPlaylist(name);
            onPlaylistOpen(true);
          }}
          onSelect={async (id) => {
            await library.selectPlaylist(id);
            onPlaylistOpen(true);
          }}
          onRename={library.renameNamedPlaylist}
          onDelete={async (id) => {
            await library.deleteNamedPlaylist(id);
            onPlaylistOpen(false);
          }}
          onRemoveTrack={library.removePlaylistTrack}
          onPlay={library.playPlaylist}
          onBack={playlistOpen ? () => onPlaylistOpen(false) : undefined}
          backLabel="返回歌单"
        />
      </div>
    );
  }

  return (
    <div className="m-page">
      <header className="m-hero">
        <img src="/icons/icon.svg" alt="" width={48} height={48} />
        <div>
          <p>{library.serverOk === false ? '服务未连接' : library.online ? '在线' : '离线'}</p>
          <h1>我的</h1>
        </div>
      </header>
      <ul className="m-menu">
        <li><button type="button" onClick={() => onMine('playlists')}>歌单<span>{library.playlists.length}</span></button></li>
        <li><button type="button" onClick={() => onMine('local')}>本地音乐</button></li>
        <li><button type="button" onClick={() => onMine('netease')}>网易云登录</button></li>
        <li><button type="button" onClick={() => onMine('custom')}>自定义音源</button></li>
        <li><button type="button" onClick={() => library.setSourcesOpen(true)}>音源开关</button></li>
      </ul>
      <p className="m-note">个人学习与自用。不绕过会员和版权限制。</p>
    </div>
  );
}
