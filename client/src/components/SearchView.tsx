import { useRef, useState } from 'react';
import type { AggregatedTrack } from '../../../shared/types';
import { searchTracks } from '../api';
import { coverUrl, formatDuration, preferredVariant } from '../format';
import { usePlayer } from '../player';

const CHIPS = ['晚风', '飞猫', '月亮', '港口'];

interface Props {
  onPlay: (track: AggregatedTrack, list: AggregatedTrack[]) => void;
  onAdd: (track: AggregatedTrack) => void;
}

export function SearchView({ onPlay, onAdd }: Props) {
  const player = usePlayer();
  const [query, setQuery] = useState('');
  const [tracks, setTracks] = useState<AggregatedTrack[]>([]);
  const [errors, setErrors] = useState<{ source: string; name: string; message: string }[]>([]);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('输入歌名、歌手，或点下面的词。演示曲不需要外网接口。');
  const [searched, setSearched] = useState(false);
  const seq = useRef(0);

  async function run(text: string) {
    const q = text.trim();
    if (!q) return;
    setQuery(q);
    const id = ++seq.current;
    setLoading(true);
    setMessage('');
    try {
      const result = await searchTracks(q);
      if (id !== seq.current) return;
      setTracks(result.tracks);
      setErrors(result.sourceErrors);
      setSearched(true);
      if (!result.tracks.length) setMessage(result.sourceErrors.length ? '这次没有可用结果。' : '没有找到歌曲。');
      else setMessage('');
    } catch (error) {
      if (id !== seq.current) return;
      setTracks([]);
      setErrors([]);
      setSearched(true);
      setMessage(error instanceof Error ? error.message : '搜索失败');
    } finally {
      if (id === seq.current) setLoading(false);
    }
  }

  return (
    <section className="panel">
      <form
        className="search-row"
        onSubmit={(event) => {
          event.preventDefault();
          void run(query);
        }}
      >
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="搜索歌名、歌手或专辑"
          aria-label="搜索"
          maxLength={80}
        />
        <button className="primary-button" type="submit" disabled={loading}>
          {loading ? '搜索中' : '搜索'}
        </button>
      </form>
      <div className="chips">
        {CHIPS.map((chip) => (
          <button key={chip} type="button" className="chip" onClick={() => void run(chip)}>
            {chip}
          </button>
        ))}
      </div>
      {errors.length > 0 && (
        <ul className="source-errors">
          {errors.map((error) => (
            <li key={error.source}>
              {error.name}：{error.message}
            </li>
          ))}
        </ul>
      )}
      {message && <p className="empty">{message}</p>}
      {searched && tracks.length > 0 && (
        <p className="result-count">
          {tracks.length} 首结果。同一首歌的不同音源已经合并，播放时会选能播的那个。
        </p>
      )}
      <div className="track-list">
        {tracks.map((track) => {
          const variant = preferredVariant(track);
          const blocked = !variant;
          const current = Boolean(
            variant && player.item && player.item.source === variant.source && player.item.sourceTrackId === variant.sourceTrackId,
          );
          return (
            <article className={current ? 'track is-playing' : 'track'} key={track.key} onClick={() => !blocked && onPlay(track, tracks)}>
              <img
                src={coverUrl(track.coverSource, track.coverTrackId)}
                alt=""
                width={56}
                height={56}
              />
              <div className="track-text">
                <h3>{track.title}</h3>
                <p>
                  {track.artist}
                  {track.album ? ` · ${track.album}` : ''}
                </p>
                <div className="badges">
                  {track.sources.map((source) => (
                    <span
                      key={`${source.source}-${source.sourceTrackId}`}
                      className={source.playable === false ? 'badge bad' : source.source === 'demo' ? 'badge demo' : 'badge'}
                      title={source.unavailableReason || source.sourceName}
                    >
                      {source.sourceName}
                      {source.playable === false ? ' 不可播' : ''}
                    </span>
                  ))}
                  <span className="duration">{formatDuration(track.durationMs)}</span>
                </div>
              </div>
              <div className="track-actions">
                <button
                  type="button"
                  className="add-dot"
                  disabled={blocked}
                  aria-label="加入歌单"
                  onClick={(event) => {
                    event.stopPropagation();
                    onAdd(track);
                  }}
                >
                  +
                </button>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
