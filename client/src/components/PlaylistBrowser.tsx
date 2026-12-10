import { useState, type FormEvent } from 'react';
import type { PlaylistDetail, PlaylistSummary, PlaylistTrack } from '../../../shared/types';
import { CoverImage } from './CoverImage';
import { formatDuration } from '../format';
import { usePlayer } from '../player';

interface Props {
  playlists: PlaylistSummary[];
  active: PlaylistDetail | null;
  mode: 'list' | 'detail' | 'both';
  onCreate: (name: string) => Promise<void>;
  onSelect: (id: string) => void;
  onRename: (id: string, name: string) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onRemoveTrack: (playlistId: string, itemId: string) => Promise<void>;
  onPlay: (tracks: PlaylistTrack[], index: number) => void;
  onBack?: () => void;
  backLabel?: string;
  rail?: boolean;
}

export function PlaylistBrowser({
  playlists,
  active,
  mode,
  onCreate,
  onSelect,
  onRename,
  onDelete,
  onRemoveTrack,
  onPlay,
  onBack,
  backLabel = '返回搜索',
  rail = false,
}: Props) {
  const player = usePlayer();
  const [name, setName] = useState('');
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);

  async function create(event: FormEvent) {
    event.preventDefault();
    const next = name.trim();
    if (!next || busy) return;
    setName('');
    setAdding(false);
    setBusy(true);
    try {
      await onCreate(next);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="playlist-browser">
      {mode !== 'detail' && rail && (
        <div className="playlist-list rail-list">
          <div className="rail-head">
            <h2>歌单</h2>
            <button type="button" className="rail-plus" aria-label="新建歌单" onClick={() => setAdding(true)}>
              +
            </button>
          </div>
          {adding && (
            <form className="create-row" onSubmit={(event) => void create(event)}>
              <input
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="歌单名称"
                aria-label="新歌单名称"
                maxLength={30}
                autoFocus
              />
            </form>
          )}
          {playlists.length === 0 && !adding && (
            <button type="button" className="rail-empty" onClick={() => setAdding(true)}>
              + 新建歌单
            </button>
          )}
          <ul>
            {playlists.map((playlist) => (
              <li key={playlist.id}>
                <button
                  type="button"
                  className={active?.id === playlist.id ? 'rail-item on' : 'rail-item'}
                  onClick={() => onSelect(playlist.id)}
                >
                  <strong>{playlist.name}</strong>
                  <span>{playlist.trackCount}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      {mode !== 'detail' && !rail && (
        <div className="playlist-list">
          <h2>歌单</h2>
          <form className="create-row" onSubmit={(event) => void create(event)}>
            <input
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="新歌单名称"
              aria-label="新歌单名称"
              maxLength={30}
            />
            <button className="primary-button" type="submit" disabled={busy}>
              新建
            </button>
          </form>
          {playlists.length === 0 && <p className="empty">还没有歌单。先建一个，再把搜索结果加进来。</p>}
          <ul>
            {playlists.map((playlist) => (
              <li key={playlist.id}>
                <button
                  type="button"
                  className={active?.id === playlist.id ? 'playlist-item active' : 'playlist-item'}
                  onClick={() => onSelect(playlist.id)}
                >
                  <strong>{playlist.name}</strong>
                  <span>{playlist.trackCount} 首</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      {mode !== 'list' && (
        <div className="playlist-detail">
          {onBack && (
            <button type="button" className="ghost-button" onClick={onBack}>
              {backLabel}
            </button>
          )}
          {!active && <p className="empty">选一个歌单，查看里面的歌。</p>}
          {active && (
            <>
              <div className="detail-head">
                {editing ? (
                  <form
                    className="create-row"
                    onSubmit={(event) => {
                      event.preventDefault();
                      void onRename(active.id, draft).then(() => setEditing(false));
                    }}
                  >
                    <input value={draft} onChange={(event) => setDraft(event.target.value)} maxLength={30} aria-label="歌单新名称" />
                    <button className="primary-button" type="submit">
                      保存
                    </button>
                  </form>
                ) : (
                  <h2>{active.name}</h2>
                )}
                <div className="track-actions">
                  <button
                    type="button"
                    className="ghost-button"
                    onClick={() => {
                      setDraft(active.name);
                      setEditing((value) => !value);
                    }}
                  >
                    改名
                  </button>
                  {confirmDelete ? (
                    <>
                      <button type="button" className="danger-button" onClick={() => void onDelete(active.id)}>
                        确认删除
                      </button>
                      <button type="button" className="ghost-button" onClick={() => setConfirmDelete(false)}>
                        取消
                      </button>
                    </>
                  ) : (
                    <button type="button" className="danger-button" onClick={() => setConfirmDelete(true)}>
                      删除歌单
                    </button>
                  )}
                </div>
              </div>
              {active.tracks.length === 0 && <p className="empty">这个歌单还是空的。去搜索里点「加入歌单」。</p>}
              <div className="track-list">
                {active.tracks.map((track, index) => (
                  <article
                    className={
                      player.item && player.item.source === track.source && player.item.sourceTrackId === track.sourceTrackId
                        ? 'track is-playing'
                        : 'track'
                    }
                    key={track.id}
                    onClick={() => onPlay(active.tracks, index)}
                  >
                    <CoverImage source={track.source} trackId={track.sourceTrackId} title={track.title} artist={track.artist} alt="" width={56} height={56} />
                    <div className="track-text">
                      <h3>{track.title}</h3>
                      <p>
                        {track.artist}
                        {track.album ? ` · ${track.album}` : ''}
                      </p>
                      <div className="badges">
                        <span className="badge">{track.source === 'demo' ? '演示' : track.source}</span>
                        <span className="duration">{formatDuration(track.durationMs)}</span>
                      </div>
                    </div>
                    <div className="track-actions">
                      <button
                        type="button"
                        className="add-dot"
                        aria-label="移出歌单"
                        onClick={(event) => {
                          event.stopPropagation();
                          void onRemoveTrack(active.id, track.id);
                        }}
                      >
                        –
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
