import { useEffect, useRef, useState } from 'react';
import { activeLyricIndex, coverUrl, formatClock } from '../format';
import { usePlayer, type QueueItem } from '../player';

interface Props {
  layout: 'side' | 'overlay';
  onAdd?: (item: QueueItem) => void;
}

export function PlayerPanel({ layout, onAdd }: Props) {
  const player = usePlayer();
  const active = activeLyricIndex(player.lyrics, player.currentTime);
  const lineRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const duration = player.duration || (player.item ? player.item.durationMs / 1000 : 0);
  const playing = player.status === 'playing';
  const [showOriginal, setShowOriginal] = useState(true);
  const [showRomanization, setShowRomanization] = useState(true);
  const [showTranslation, setShowTranslation] = useState(true);

  useEffect(() => {
    if (active < 0) return;
    lineRefs.current[active]?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }, [active]);

  return (
    <aside className={layout === 'overlay' ? 'player-panel open' : 'player-panel'} aria-label="正在播放">
      {layout === 'overlay' && (
        <button type="button" className="ghost-button close-player" onClick={() => player.setExpanded(false)}>
          收起
        </button>
      )}
      {!player.item && (
        <div className="welcome">
          <img src="/icons/icon.svg" alt="" width={72} height={72} />
          <h2>飞猫音乐</h2>
          <p>搜索一首歌，或从歌单里点播放。演示音源不用配置，可以试「晚风」或「飞猫」。</p>
        </div>
      )}
      {player.item && (
        <>
          <div className={playing ? 'vinyl spinning' : 'vinyl'} aria-hidden="true">
            <img src={coverUrl(player.item.source, player.item.sourceTrackId)} alt="" />
          </div>
          <div className="now-meta">
            <h2>{player.item.title}</h2>
            <p>
              {player.item.artist}
              {player.item.album ? ` · ${player.item.album}` : ''}
            </p>
            <p className="source-line">来自{player.item.sourceName}</p>
          </div>
          {player.error && <p className="player-error">{player.error}</p>}
          <div className="controls">
            <button type="button" className="ghost-button" onClick={player.prev} disabled={player.index <= 0}>
              上一首
            </button>
            <button type="button" className="primary-button play-main" onClick={player.toggle} disabled={player.status === 'loading'}>
              {player.status === 'loading' ? '准备' : playing ? '暂停' : '播放'}
            </button>
            <button
              type="button"
              className="ghost-button"
              onClick={player.next}
              disabled={player.index >= player.queueLength - 1}
            >
              下一首
            </button>
          </div>
          <label className="seek-label">
            <span className="time">{formatClock(player.currentTime)}</span>
            <input
              type="range"
              min={0}
              max={duration || 0}
              step={0.1}
              value={Math.min(player.currentTime, duration || 0)}
              aria-label="播放进度"
              onChange={(event) => player.seek(Number(event.target.value))}
            />
            <span className="time">{formatClock(duration)}</span>
          </label>
          <div className="lyric-toggles" aria-label="歌词显示">
            <button type="button" className={showOriginal ? 'chip on' : 'chip'} onClick={() => setShowOriginal((value) => !value)}>原文</button>
            <button type="button" className={showRomanization ? 'chip on' : 'chip'} onClick={() => setShowRomanization((value) => !value)}>音译</button>
            <button type="button" className={showTranslation ? 'chip on' : 'chip'} onClick={() => setShowTranslation((value) => !value)}>翻译</button>
          </div>
          <div className="lyrics" aria-live="polite">
            {player.lyricWarning && <p className="empty">{player.lyricWarning}</p>}
            {!player.lyricWarning && player.lyrics.length === 0 && player.status !== 'loading' && (
              <p className="empty">暂无歌词。演示曲自带歌词；在线音源要等接口返回。</p>
            )}
            {player.lyrics.map((line, index) => (
              <button
                key={`${line.time}-${index}`}
                type="button"
                ref={(node) => {
                  lineRefs.current[index] = node;
                }}
                className={index === active ? 'lyric active' : 'lyric'}
                onClick={() => player.seek(line.time)}
              >
                {showOriginal && <span className="lyric-text">{line.text}</span>}
                {showRomanization && line.romanization && <span className="lyric-roma">{line.romanization}</span>}
                {showTranslation && line.translation && <span className="lyric-tr">{line.translation}</span>}
              </button>
            ))}
          </div>
          <p className="lyric-hint">点一行歌词，就会跳到那一句。</p>
          <label className="volume">
            音量
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={player.volume}
              aria-label="音量"
              onChange={(event) => player.setVolume(Number(event.target.value))}
            />
          </label>
          {onAdd && (
            <button type="button" className="ghost-button" onClick={() => player.item && onAdd(player.item)}>
              加入歌单
            </button>
          )}
        </>
      )}
    </aside>
  );
}
