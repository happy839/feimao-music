import { useEffect, useState } from 'react';
import { PlayerPanel } from '../components/PlayerPanel';
import { PlaylistBrowser } from '../components/PlaylistBrowser';
import { SearchView } from '../components/SearchView';
import { localTracks } from '../api';
import { usePlayer } from '../player';
import { CoverSetting } from '../covers/CoverSetting';
import { SourcesPage } from './SourcesPage';
import { LocalMusic } from '../components/LocalMusic';
import { StatusBanners, useLibrary } from './library';
import '../chrome.css';

/** 桌面：左侧歌单、中间内容、右侧播放。不随宽度再缩成手机页。 */
export function DesktopShell() {
  const library = useLibrary();
  const player = usePlayer();
  const [center, setCenter] = useState<'search' | 'playlist' | 'recent' | 'liked'>('search');
  const [sourceTab, setSourceTab] = useState<'list' | 'edit'>('edit');
  const [showHelp, setShowHelp] = useState(false);
  const [localCount, setLocalCount] = useState(0);

  useEffect(() => {
    void localTracks().then((body) => setLocalCount(body.tracks.length)).catch(() => setLocalCount(0));
  }, [library.panel]);

  const customCount = library.sources.filter((source) => source.id.startsWith('c-')).length;
  const libraryEmpty = library.playlists.length === 0 && customCount === 0 && localCount === 0;

  return (
    <div className={player.item ? 'app has-track' : 'app'}>
      <header className="topbar">
        <div className="brand">
          <img src="/icons/icon-36.png" alt="" width={36} height={36} />
          <h1>飞猫音乐</h1>
        </div>
        <div className="header-actions">
          <button
            type="button"
            className={library.panel === 'sources' ? 'nav-item on' : 'nav-item'}
            onClick={() => {
              setSourceTab('list');
              library.setPanel(library.panel === 'sources' ? 'none' : 'sources');
            }}
          >
            音源
          </button>
          <span className="nav-rule" />
          <span className={library.online && library.serverOk !== false ? 'net-dot ok' : 'net-dot'}>
            {library.serverOk === false ? '未连接' : library.online ? '在线' : '离线'}
          </span>
        </div>
      </header>
      <StatusBanners />
      {library.panel === 'sources' ? (
        <div className="custom-wrap">
          <SourcesPage startOn={sourceTab} forceHelp={showHelp} />
        </div>
      ) : library.panel === 'local' ? (
        <div className="custom-wrap">
          <LocalMusic onClose={() => library.setPanel('none')} />
        </div>
      ) : (
        <div className="workspace">
          <aside className="sidebar rail">
            <nav className="rail-links" aria-label="资料库">
              <button type="button" className={center === 'recent' ? 'on' : ''} onClick={() => setCenter('recent')}>
                <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" strokeWidth="1.6"/><path d="M12 8v5l3 2" fill="none" stroke="currentColor" strokeWidth="1.6"/></svg>
                最近播放
              </button>
              <button type="button" className={center === 'liked' ? 'on' : ''} onClick={() => setCenter('liked')}>
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19s-6-3.6-6-8a3.5 3.5 0 0 1 6-2 3.5 3.5 0 0 1 6 2c0 4.4-6 8-6 8z" fill="none" stroke="currentColor" strokeWidth="1.6"/></svg>
                我喜欢
              </button>
              <button type="button" onClick={() => library.setPanel('local')}>
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8h6l2 2h8v8H4V8z" fill="none" stroke="currentColor" strokeWidth="1.6"/></svg>
                本地音乐
              </button>
            </nav>
            <PlaylistBrowser
              rail
              playlists={library.playlists}
              active={library.active}
              mode="list"
              onCreate={async (name) => {
                await library.createNamedPlaylist(name);
                setCenter('playlist');
              }}
              onSelect={async (id) => {
                await library.selectPlaylist(id);
                setCenter('playlist');
              }}
              onRename={async () => undefined}
              onDelete={async () => undefined}
              onRemoveTrack={async () => undefined}
              onPlay={library.playPlaylist}
            />
            <CoverSetting />
            <p className="rail-legal">v0.5.8 · 个人学习与自用。不绕过会员和版权限制。</p>
          </aside>
          <main>
            {libraryEmpty && center === 'search' ? (
              <EmptyLibrary
                onAdd={() => {
                  setSourceTab('edit');
                  library.setPanel('sources');
                }}
                onLocal={() => library.setPanel('local')}
                onHelp={() => {
                  setShowHelp(true);
                  setSourceTab('edit');
                  library.setPanel('sources');
                }}
              />
            ) : center === 'playlist' ? (
              <PlaylistBrowser
                playlists={library.playlists}
                active={library.active}
                mode="detail"
                onCreate={library.createNamedPlaylist}
                onSelect={(id) => void library.selectPlaylist(id)}
                onRename={library.renameNamedPlaylist}
                onDelete={async (id) => {
                  await library.deleteNamedPlaylist(id);
                  setCenter('search');
                }}
                onRemoveTrack={library.removePlaylistTrack}
                onPlay={library.playPlaylist}
                onBack={() => setCenter('search')}
              />
            ) : center === 'recent' || center === 'liked' ? (
              <p className="quiet-page">{center === 'recent' ? '播放后会出现在这里。' : '还没有收藏。'}</p>
            ) : (
              <SearchView onPlay={library.playAggregated} onAdd={library.askAdd} />
            )}
          </main>
          <PlayerPanel
            layout="side"
            onAdd={(item) =>
              library.askAdd({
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
        </div>
      )}
    </div>
  );
}

function EmptyLibrary({ onAdd, onLocal, onHelp }: { onAdd: () => void; onLocal: () => void; onHelp: () => void }) {
  return (
    <div className="empty-library">
      <form className="search-row" onSubmit={(event) => event.preventDefault()}>
        <input disabled placeholder="添加音源后即可搜索" aria-label="搜索" />
        <button className="ghost-button" type="button" disabled>
          搜索
        </button>
      </form>
      <div className="empty-stage">
      <div className="empty-hero">
        <div className="empty-art" aria-hidden="true">
          <span className="vinyl-stage">
            <span className="vinyl-rotor">
              <span className="vinyl-label">
                <img src="/icons/cover-fallback.png" alt="" className="cover-fallback" />
              </span>
            </span>
          </span>
        </div>
        <h2>开始搭建你的音乐库</h2>
        <p>飞猫音乐不带内置曲库。添加一个音源或导入本地音乐，<br />就能开始听歌。</p>
        <div className="empty-cards">
          <article>
            <span className="empty-icon gold" aria-hidden="true">
              <svg viewBox="0 0 24 24"><path d="M10 13a5 5 0 0 0 7 0l2-2a5 5 0 0 0-7-7l-1 1" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"/><path d="M14 11a5 5 0 0 0-7 0l-2 2a5 5 0 0 0 7 7l1-1" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"/></svg>
            </span>
            <h3>添加音源</h3>
            <p>填入接口地址，或导入 JSON</p>
            <button type="button" className="primary-button" onClick={onAdd}>
              添加第一个音源
            </button>
          </article>
          <article>
            <span className="empty-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24"><path d="M4 8h6l2 2h8v8H4V8z" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round"/></svg>
            </span>
            <h3>导入本地音乐</h3>
            <p>选择电脑里的音乐文件夹</p>
            <button type="button" className="ghost-button" onClick={onLocal}>
              导入本地音乐
            </button>
          </article>
        </div>
        <button type="button" className="text-link" onClick={onHelp}>
          不知道怎么填？查看音源说明
        </button>
      </div>
      </div>
    </div>
  );
}
