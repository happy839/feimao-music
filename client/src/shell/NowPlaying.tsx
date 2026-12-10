import { useEffect, useRef, useState, type TouchEvent } from 'react';
import { CoverWash } from '../components/CoverWash';
import { LyricStack } from '../components/LyricStack';
import { SeekBar, Transport } from '../components/Transport';
import { VinylRecord } from '../components/VinylRecord';
import { useOpenPure } from '../pure/context';
import { PureEntry } from '../pure/PureStage';
import { publishMediaSession, useCoverArt } from '../covers/useCoverArt';
import { activeLyricIndex } from '../format';
import { usePlayer } from '../player';

/** 手机全屏：上滑看歌词，下滑或点唱片回到黑胶。 */
export function NowPlaying() {
  const player = usePlayer();
  const openPure = useOpenPure();
  const [lyricsOn, setLyricsOn] = useState(false);
  const start = useRef<{ x: number; y: number } | null>(null);
  const swiped = useRef(false);
  const item = player.item;
  const duration = player.duration || (item ? item.durationMs / 1000 : 0);
  const playing = player.status === 'playing';
  const active = activeLyricIndex(player.lyrics, player.currentTime);

  const art = useCoverArt(
    item ? { source: item.source, trackId: item.sourceTrackId, title: item.title, artist: item.artist } : null,
  );
  useEffect(() => {
    if (!item) return;
    publishMediaSession(item.title, item.artist, item.album, art.url, art.fallback, playing);
  }, [item, art.url, art.fallback, playing]);

  if (!item) return null;

  function onTouchStart(event: TouchEvent) {
    const target = event.target as HTMLElement;
    if (target.closest('input, .lyric-toolbar, .lyric-scroll, .transport, .seek-label, .chevron')) return;
    const touch = event.changedTouches[0];
    start.current = { x: touch.clientX, y: touch.clientY };
  }

  function onTouchEnd(event: TouchEvent) {
    if (!start.current) return;
    const touch = event.changedTouches[0];
    const dx = touch.clientX - start.current.x;
    const dy = touch.clientY - start.current.y;
    start.current = null;
    if (Math.abs(dx) < 24 && Math.abs(dy) < 24) return;
    swiped.current = true;
    if (dy < -72 && Math.abs(dy) > Math.abs(dx) && !lyricsOn) {
      setLyricsOn(true);
      return;
    }
    if (dy > 72 && Math.abs(dy) > Math.abs(dx)) {
      if (lyricsOn) setLyricsOn(false);
      else player.setExpanded(false);
      return;
    }
    if (dx <= -72 && Math.abs(dx) > Math.abs(dy)) player.next();
    else if (dx >= 72 && Math.abs(dx) > Math.abs(dy)) player.prev();
  }

  return (
    <section
      className={lyricsOn ? 'm-now lyrics-mode' : 'm-now'}
      aria-label="正在播放"
      onTouchStart={onTouchStart}
      onTouchEnd={onTouchEnd}
    >
      <CoverWash src={art.url} />
      <PureEntry onOpen={openPure} />
      <button type="button" className="chevron" aria-label="关闭" onClick={() => player.setExpanded(false)}>
        <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
          <path d="M6 9.5 12 15l6-5.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      {lyricsOn ? (
        <div className="lyric-head">
          <VinylRecord src={art.url} fallback={art.fallback} playing={playing} size="mini" onClick={() => setLyricsOn(false)} />
          <div className="now-meta">
            <h2>{item.title}</h2>
            <p>
              {item.artist}
              {item.album ? ` · ${item.album}` : ''}
            </p>
          </div>
        </div>
      ) : (
        <div className="vinyl-slot">
          <VinylRecord
            src={art.url}
            fallback={art.fallback}
            playing={playing}
            size="lg"
            onClick={() => {
              if (swiped.current) {
                swiped.current = false;
                return;
              }
              setLyricsOn(true);
            }}
          />
          <div className="now-meta">
            <h2>{item.title}</h2>
            <p>
              {item.artist}
              {item.album ? ` · ${item.album}` : ''}
            </p>
          </div>
        </div>
      )}
      {lyricsOn && (
        <div className="m-lyrics">
          {player.lyricWarning && <p className="empty">{player.lyricWarning}</p>}
          <LyricStack lines={player.lyrics} active={active} onSeek={player.seek} />
        </div>
      )}
      {player.error && <p className="player-error">{player.error}</p>}
      <div className="m-now-foot">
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
      </div>
    </section>
  );
}
