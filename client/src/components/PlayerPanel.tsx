import { activeLyricIndex, coverUrl } from '../format';
import { usePlayer, type QueueItem } from '../player';
import { CoverWash } from './CoverWash';
import { LyricStack } from './LyricStack';
import { SeekBar, Transport } from './Transport';
import { VinylRecord } from './VinylRecord';

interface Props {
  layout: 'side' | 'overlay';
  onAdd?: (item: QueueItem) => void;
}

export function PlayerPanel({ layout, onAdd }: Props) {
  const player = usePlayer();
  const playing = player.status === 'playing';
  const duration = player.duration || (player.item ? player.item.durationMs / 1000 : 0);
  const active = activeLyricIndex(player.lyrics, player.currentTime);

  return (
    <aside className={layout === 'overlay' ? 'player-panel open' : 'player-panel'} aria-label="正在播放">
      {!player.item && (
        <div className="welcome">
          <img src="/icons/icon.svg" alt="" width={72} height={72} />
          <h2>飞猫音乐</h2>
          <p>搜索一首歌，或从歌单里点播放。演示音源不用配置，可以试「晚风」或「飞猫」。</p>
        </div>
      )}
      {player.item && (
        <>
          <CoverWash src={coverUrl(player.item.source, player.item.sourceTrackId)} />
          <div className="player-split">
            <div className="player-disc">
              <VinylRecord src={coverUrl(player.item.source, player.item.sourceTrackId)} playing={playing} size="md" />
              <div className="now-title-row">
                <div className="now-meta">
                  <h2>{player.item.title}</h2>
                  <p>
                    {player.item.artist}
                    {player.item.album ? ` · ${player.item.album}` : ''}
                  </p>
                </div>
                {onAdd && (
                  <button type="button" className="add-dot" aria-label="加入歌单" onClick={() => player.item && onAdd(player.item)}>
                    +
                  </button>
                )}
              </div>
              {player.error && <p className="player-error">{player.error}</p>}
              <SeekBar current={player.currentTime} duration={duration} onSeek={player.seek} />
              <Transport
                playing={playing}
                loading={player.status === 'loading'}
                disablePrev={player.index <= 0}
                disableNext={player.index >= player.queueLength - 1}
                onPrev={player.prev}
                onToggle={player.toggle}
                onNext={player.next}
              />
              <label className="volume-slim">
                <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
                  <path fill="currentColor" d="M4 9h3.2L12 5.2v13.6L7.2 15H4V9z" />
                  <path d="M14.2 10.2a3.2 3.2 0 0 1 0 3.6" stroke="currentColor" strokeWidth="1.6" fill="none" />
                </svg>
                <input
                  className="seek volume-range"
                  type="range"
                  min={0}
                  max={1}
                  step={0.01}
                  value={player.volume}
                  aria-label="音量"
                  style={{ ['--p' as string]: `${player.volume * 100}%` }}
                  onChange={(event) => player.setVolume(Number(event.target.value))}
                />
              </label>
            </div>
            <div className="player-lyrics">
              {player.lyricWarning && <p className="empty">{player.lyricWarning}</p>}
              {!player.lyricWarning && player.lyrics.length === 0 && player.status !== 'loading' && (
                <p className="empty">暂无歌词。演示曲自带歌词；在线音源要等接口返回。</p>
              )}
              <LyricStack lines={player.lyrics} active={active} onSeek={player.seek} />
            </div>
          </div>
        </>
      )}
    </aside>
  );
}
