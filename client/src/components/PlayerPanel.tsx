import { useEffect } from 'react';
import { publishMediaSession, useCoverArt } from '../covers/useCoverArt';
import { activeLyricIndex } from '../format';
import { usePlayer, type QueueItem } from '../player';
import { CoverWash } from './CoverWash';
import { LyricStack } from './LyricStack';
import { SeekBar, Transport } from './Transport';
import { VinylRecord } from './VinylRecord';
import { useOpenPure } from '../pure/context';
import { PureEntry } from '../pure/PureStage';

interface Props {
  layout: 'side' | 'overlay';
  onAdd?: (item: QueueItem) => void;
}

export function PlayerPanel({ layout, onAdd }: Props) {
  const player = usePlayer();
  const openPure = useOpenPure();
  const playing = player.status === 'playing';
  const duration = player.duration || (player.item ? player.item.durationMs / 1000 : 0);
  const active = activeLyricIndex(player.lyrics, player.currentTime);
  const art = useCoverArt(
    player.item
      ? { source: player.item.source, trackId: player.item.sourceTrackId, title: player.item.title, artist: player.item.artist }
      : null,
  );
  useEffect(() => {
    if (!player.item) return;
    publishMediaSession(player.item.title, player.item.artist, player.item.album, art.url, art.fallback, playing);
  }, [player.item, art.url, art.fallback, playing]);

  return (
    <aside className={layout === 'overlay' ? 'player-panel open' : 'player-panel'} aria-label="正在播放">
      {!player.item && (
        <div className="standby">
          <div className="vinyl-stage vinyl-md standby-disc" aria-hidden="true">
            <span className="vinyl-rotor">
              <span className="vinyl-label standby-label">
                <img src="/icons/cover-fallback.png" alt="" className="cover-fallback" />
              </span>
              <span className="vinyl-hole" />
            </span>
            <span className="vinyl-gloss" />
          </div>
          <p>还没有在播放的歌</p>
          <label className="seek-label standby-seek">
            <span className="time">0:00</span>
            <input className="seek" type="range" min={0} max={1} value={0} disabled aria-label="播放进度" />
            <span className="time">0:00</span>
          </label>
          <div className="transport standby-transport">
            <button type="button" className="transport-side" disabled aria-label="上一首">
              <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="M6 5h2.2v14H6V5zm12.8 0v14L9.2 12l9.6-7z" /></svg>
            </button>
            <button type="button" className="transport-play" disabled aria-label="播放">
              <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path fill="currentColor" d="M8 5.2v13.6l11-6.8L8 5.2z" /></svg>
            </button>
            <button type="button" className="transport-side" disabled aria-label="下一首">
              <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="M15.8 5H18v14h-2.2V5zM5.2 5l9.6 7-9.6 7V5z" /></svg>
            </button>
          </div>
        </div>
      )}
      {player.item && (
        <>
          <PureEntry onOpen={openPure} />
          <CoverWash src={art.url} />
          <div className="player-split">
            <div className="player-disc">
              <VinylRecord src={art.url} fallback={art.fallback} playing={playing} size="md" />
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
                <p className="empty">暂无歌词。音源返回了歌词才会显示在这里。</p>
              )}
              <LyricStack lines={player.lyrics} active={active} onSeek={player.seek} />
            </div>
          </div>
        </>
      )}
    </aside>
  );
}
