import { useRef, useState, type TouchEvent } from 'react';
import { activeLyricIndex, coverUrl, formatClock } from '../format';
import { usePlayer } from '../player';

/** 手机全屏播放：下滑关闭，左右滑切歌，点封面在封面和三行歌词之间切换。 */
export function NowPlaying() {
  const player = usePlayer();
  const [lyricsOn, setLyricsOn] = useState(false);
  const [dragY, setDragY] = useState(0);
  const start = useRef<{ x: number; y: number } | null>(null);
  const swiped = useRef(false);
  const item = player.item;
  const duration = player.duration || (item ? item.durationMs / 1000 : 0);
  const playing = player.status === 'playing';
  const active = activeLyricIndex(player.lyrics, player.currentTime);

  if (!item) return null;

  function onTouchStart(event: TouchEvent) {
    const target = event.target as HTMLElement;
    if (target.closest('input')) return;
    const touch = event.changedTouches[0];
    start.current = { x: touch.clientX, y: touch.clientY };
  }

  function onTouchMove(event: TouchEvent) {
    if (!start.current) return;
    const touch = event.changedTouches[0];
    const dy = touch.clientY - start.current.y;
    const dx = touch.clientX - start.current.x;
    if (dy > 0 && dy > Math.abs(dx)) setDragY(dy);
  }

  function onTouchEnd(event: TouchEvent) {
    if (!start.current) return;
    const touch = event.changedTouches[0];
    const dx = touch.clientX - start.current.x;
    const dy = touch.clientY - start.current.y;
    start.current = null;
    setDragY(0);
    const target = event.target as HTMLElement;
    const onControl = Boolean(target.closest('button, a'));
    if (Math.abs(dx) < 18 && Math.abs(dy) < 18) {
      if (!onControl) setLyricsOn((value) => !value);
      return;
    }
    swiped.current = true;
    if (dy > 72 && dy > Math.abs(dx)) {
      player.setExpanded(false);
      return;
    }
    if (dx <= -72 && Math.abs(dx) > Math.abs(dy)) player.next();
    else if (dx >= 72 && Math.abs(dx) > Math.abs(dy)) player.prev();
  }

  return (
    <section
      className="m-now"
      style={{ transform: dragY ? `translateY(${Math.min(dragY, 180)}px)` : undefined }}
      aria-label="正在播放"
      onTouchStart={onTouchStart}
      onTouchMove={onTouchMove}
      onTouchEnd={onTouchEnd}
    >
      <div className="m-now-top">
        <button type="button" className="m-text-btn" onClick={() => player.setExpanded(false)}>
          下滑关闭
        </button>
        <p>来自{item.sourceName}</p>
      </div>
      <button
        type="button"
        className={lyricsOn ? 'm-cover small' : 'm-cover'}
        onClick={() => {
          if (swiped.current) {
            swiped.current = false;
            return;
          }
          setLyricsOn((value) => !value);
        }}
      >
        <img src={coverUrl(item.source, item.sourceTrackId)} alt="" />
      </button>
      <div className="m-now-meta">
        <h2>{item.title}</h2>
        <p>
          {item.artist}
          {item.album ? ` · ${item.album}` : ''}
        </p>
      </div>
      {lyricsOn ? (
        <div className="m-lyrics" aria-live="polite">
          {player.lyricWarning && <p className="m-empty">{player.lyricWarning}</p>}
          {!player.lyricWarning && player.lyrics.length === 0 && <p className="m-empty">这首歌还没有歌词。</p>}
          {player.lyrics.map((line, index) => (
            <button
              key={`${line.time}-${index}`}
              type="button"
              className={index === active ? 'm-line on' : 'm-line'}
              onClick={() => player.seek(line.time)}
            >
              <span>{line.text}</span>
              {line.romanization && <span className="m-roma">{line.romanization}</span>}
              {line.translation && <span className="m-tr">{line.translation}</span>}
            </button>
          ))}
        </div>
      ) : (
        <p className="m-hint">轻点封面看原文、音译和翻译。左右滑切歌。</p>
      )}
      {player.error && <p className="m-error">{player.error}</p>}
      <label className="m-seek">
        <span>{formatClock(player.currentTime)}</span>
        <input
          type="range"
          min={0}
          max={duration || 0}
          step={0.1}
          value={Math.min(player.currentTime, duration || 0)}
          aria-label="播放进度"
          onChange={(event) => player.seek(Number(event.target.value))}
        />
        <span>{formatClock(duration)}</span>
      </label>
      <div className="m-transport">
        <button type="button" onClick={player.prev} disabled={player.index <= 0}>
          上一首
        </button>
        <button type="button" className="m-play" onClick={player.toggle} disabled={player.status === 'loading'}>
          {player.status === 'loading' ? '准备' : playing ? '暂停' : '播放'}
        </button>
        <button type="button" onClick={player.next} disabled={player.index >= player.queueLength - 1}>
          下一首
        </button>
      </div>
    </section>
  );
}
