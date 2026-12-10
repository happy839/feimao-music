import { useRef, useState } from 'react';
import type { AggregatedTrack } from '../../../shared/types';
import { searchTracks } from '../api';
import { CustomSources } from '../components/CustomSources';
import { LocalMusic } from '../components/LocalMusic';
import { PlaylistBrowser } from '../components/PlaylistBrowser';
import { CoverImage } from '../components/CoverImage';
import { CoverSetting } from '../covers/CoverSetting';
import { formatDuration, preferredVariant } from '../format';
import { usePlayer } from '../player';
import { StatusBanners, useLibrary } from './library';
import { NowPlaying } from './NowPlaying';
import '../mobile.css';
import '../chrome.css';

type Tab = 'discover' | 'search' | 'mine';
type Mine = 'menu' | 'playlists' | 'local' | 'custom';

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
        {tab === 'discover' && (
          <Discover
            onOpenPlaylist={() => { setTab('mine'); setMine('playlists'); setPlaylistOpen(true); }}
            onAddSource={() => { setTab('mine'); setMine('custom'); }}
            onLocal={() => { setTab('mine'); setMine('local'); }}
          />
        )}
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
            <CoverImage source={player.item.source} trackId={player.item.sourceTrackId} title={player.item.title} artist={player.item.artist} alt="" />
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
      {!(tab === 'mine' && mine === 'custom') && <nav className="m-tabs" aria-label="手机导航">
        <button type="button" aria-selected={tab === 'discover'} onClick={() => setTab('discover')}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" strokeWidth="1.6"/><path d="M12 8l2 6-6-2z" fill="currentColor"/></svg>
          发现
        </button>
        <button type="button" aria-selected={tab === 'search'} onClick={() => setTab('search')}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6" fill="none" stroke="currentColor" strokeWidth="1.6"/><path d="M16 16l4 4" stroke="currentColor" strokeWidth="1.6"/></svg>
          搜索
        </button>
        <button type="button" aria-selected={tab === 'mine'} onClick={() => setTab('mine')}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="9" r="3" fill="none" stroke="currentColor" strokeWidth="1.6"/><path d="M6 18c1.2-2.4 3-3.6 6-3.6S16.8 15.6 18 18" fill="none" stroke="currentColor" strokeWidth="1.6"/></svg>
          我的
        </button>
      </nav>}
      {player.expanded && <NowPlaying />}
    </div>
  );
}

function progress(current: number, duration: number): number {
  if (!duration) return 0;
  return Math.max(0, Math.min(100, (current / duration) * 100));
}

function Discover({ onOpenPlaylist, onAddSource, onLocal }: { onOpenPlaylist: () => void; onAddSource: () => void; onLocal: () => void }) {
  const library = useLibrary();

  return (
    <div className="m-page">
      <h1 className="m-discover-title">发现</h1>
      {library.playlists.length === 0 ? (
        <>
          <section className="m-guide">
            <div className="m-guide-art" aria-hidden="true">
              <span className="vinyl-stage"><span className="vinyl-rotor"><span className="vinyl-label"><img src="/icons/cover-fallback.png" alt="" className="cover-fallback" /></span></span></span>
            </div>
            <h2>开始搭建你的音乐库</h2>
            <p>添加一个音源或导入本地音乐，<br />就能开始听歌。</p>
            <button type="button" className="primary-button" onClick={onAddSource}>添加音源</button>
            <button type="button" className="ghost-button" onClick={onLocal}>导入本地音乐</button>
          </section>
          <section className="m-recent">
            <h2>最近播放</h2>
            <div className="m-recent-row" aria-hidden="true"><span>♪</span><span>♪</span><span>♪</span></div>
            <small>播放后会出现在这里</small>
          </section>
        </>
      ) : (
        <section>
          <h2>我的歌单</h2>
          <div className="m-cards">
            {library.playlists.map((playlist) => (
              <button key={playlist.id} type="button" className="m-card" onClick={() => { void library.selectPlaylist(playlist.id).then(onOpenPlaylist); }}>
                <strong>{playlist.name}</strong>
                <span>{playlist.trackCount} 首</span>
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

function MobileSearch() {
  const library = useLibrary();
  const [query, setQuery] = useState('');
  const [tracks, setTracks] = useState<AggregatedTrack[]>([]);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('先添加音源，或播放本地音乐和歌单。');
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
              <CoverImage
                source={variant?.source || 'local'}
                trackId={variant?.sourceTrackId || track.key}
                title={track.title}
                artist={track.artist}
                alt=""
              />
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
  if (mine === 'custom') {
    return (
      <div className="m-page m-sub">
        <div className="m-subnav">
          <button type="button" aria-label="返回" onClick={() => onMine('menu')}>
            <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path d="M14.5 5 L7.5 12 L14.5 19" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/></svg>
          </button>
          <h1>添加音源</h1>
          <span />
        </div>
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

  const sourceCount = library.sources.filter((source) => source.id.startsWith('c-')).length;
  return (
    <div className="m-page">
      <h1 className="m-discover-title">我的</h1>
      <div className="m-overview">
        <div><strong>{library.playlists.length}</strong><span>歌单</span></div>
        <div><strong>0</strong><span>本地歌曲</span></div>
        <div><strong>{sourceCount}</strong><span>音源</span></div>
        {library.playlists.length === 0 && sourceCount === 0 && (
          <button type="button" className="m-add-link" onClick={() => onMine('custom')}>添加第一个音源 →</button>
        )}
      </div>
      <ul className="m-group">
        <li><button type="button" onClick={() => onMine('playlists')}><i className="m-ico gold" aria-hidden="true"><svg viewBox="0 0 24 24" width="16" height="16"><path d="M7 6h10M7 12h10M7 18h10" fill="none" stroke="currentColor" strokeWidth="1.6"/></svg></i>歌单<em>{library.playlists.length}</em></button></li>
        <li><button type="button" onClick={() => onMine('local')}><i className="m-ico orange" aria-hidden="true"><svg viewBox="0 0 24 24" width="16" height="16"><path d="M4 8h6l2 2h8v8H4V8z" fill="none" stroke="currentColor" strokeWidth="1.6"/></svg></i>本地音乐<em>0</em></button></li>
        <li><button type="button" onClick={() => onMine('custom')}><i className="m-ico brown" aria-hidden="true"><svg viewBox="0 0 24 24" width="16" height="16"><path d="M10 13a5 5 0 0 0 7 0l2-2a5 5 0 0 0-7-7l-1 1" fill="none" stroke="currentColor" strokeWidth="1.6"/><path d="M14 11a5 5 0 0 0-7 0l-2 2a5 5 0 0 0 7 7l1-1" fill="none" stroke="currentColor" strokeWidth="1.6"/></svg></i>音源<em>{sourceCount}</em></button></li>
      </ul>
      <CoverSetting />
      <p className="m-legal">v0.5.6 · 个人学习与自用。不绕过会员和版权限制。</p>
    </div>
  );
}
