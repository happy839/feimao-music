import { useState } from 'react';
import { CustomSources } from '../components/CustomSources';
import { LocalMusic } from '../components/LocalMusic';
import { NeteaseLogin } from '../components/NeteaseLogin';
import { PlayerPanel } from '../components/PlayerPanel';
import { PlaylistBrowser } from '../components/PlaylistBrowser';
import { SearchView } from '../components/SearchView';
import { usePlayer } from '../player';
import { StatusBanners, useLibrary } from './library';

/** 桌面：左侧歌单、中间内容、右侧播放。不随宽度再缩成手机页。 */
export function DesktopShell() {
  const library = useLibrary();
  const player = usePlayer();
  const [center, setCenter] = useState<'search' | 'playlist'>('search');

  return (
    <div className={player.item ? 'app has-track' : 'app'}>
      <header className="topbar">
        <div className="brand">
          <img src="/icons/icon.svg" alt="" width={40} height={40} />
          <div>
            <h1>飞猫音乐</h1>
            <p>多个音源，收在这一页</p>
          </div>
        </div>
        <div className="header-actions">
          <span className={library.online && library.serverOk ? 'net-pill ok' : 'net-pill'}>
            {library.serverOk === false ? '服务未连接' : library.online ? '在线' : '离线'}
          </span>
          <button type="button" className="ghost-button" onClick={() => library.setPanel(library.panel === 'netease' ? 'none' : 'netease')}>
            网易云登录
          </button>
          <button type="button" className="ghost-button" onClick={() => library.setPanel(library.panel === 'local' ? 'none' : 'local')}>
            本地音乐
          </button>
          <button type="button" className="ghost-button" onClick={() => library.setPanel(library.panel === 'custom' ? 'none' : 'custom')}>
            自定义音源
          </button>
          <button type="button" className="ghost-button" onClick={() => library.setSourcesOpen(true)}>
            音源
          </button>
        </div>
      </header>
      <StatusBanners />
      {library.panel !== 'none' ? (
        <div className="custom-wrap">
          {library.panel === 'custom' && <CustomSources onChanged={() => void library.reloadSources().catch(() => undefined)} />}
          {library.panel === 'netease' && <NeteaseLogin onClose={() => library.setPanel('none')} />}
          {library.panel === 'local' && <LocalMusic onClose={() => library.setPanel('none')} />}
        </div>
      ) : (
        <div className="workspace">
          <aside className="sidebar">
            <PlaylistBrowser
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
            <p className="footer-note">个人学习与自用。不绕过会员和版权限制。平台没有返回可播放地址时，歌曲会显示为不可播。</p>
          </aside>
          <main>
            <div hidden={center !== 'search'}>
              <SearchView onPlay={library.playAggregated} onAdd={library.askAdd} />
            </div>
            {center === 'playlist' && (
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
