import { formatClock } from '../format';

interface SeekProps {
  current: number;
  duration: number;
  onSeek: (time: number) => void;
}

export function SeekBar({ current, duration, onSeek }: SeekProps) {
  const progress = duration > 0 ? Math.min(100, (current / duration) * 100) : 0;
  return (
    <label className="seek-label">
      <span className="time">{formatClock(current)}</span>
      <input
        className="seek"
        style={{ ['--p' as string]: `${progress}%` }}
        type="range"
        min={0}
        max={duration || 0}
        step={0.1}
        value={Math.min(current, duration || 0)}
        aria-label="播放进度"
        onChange={(event) => onSeek(Number(event.target.value))}
      />
      <span className="time">{formatClock(duration)}</span>
    </label>
  );
}

interface Props {
  playing: boolean;
  loading: boolean;
  disablePrev: boolean;
  disableNext: boolean;
  onPrev: () => void;
  onToggle: () => void;
  onNext: () => void;
}

/** 圆形的上一首、播放和下一首，手机和桌面用同一套。 */
export function Transport({ playing, loading, disablePrev, disableNext, onPrev, onToggle, onNext }: Props) {
  return (
    <div className="transport">
      <button type="button" className="transport-side" aria-label="上一首" onClick={onPrev} disabled={disablePrev}>
        <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
          <path fill="currentColor" d="M6 5h2.2v14H6V5zm12.8 0v14L9.2 12l9.6-7z" />
        </svg>
      </button>
      <button type="button" className="transport-play" aria-label={playing ? '暂停' : '播放'} onClick={onToggle} disabled={loading}>
        {playing ? (
          <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true">
            <path fill="currentColor" d="M6 4h4.2v16H6V4zm7.8 0H18v16h-4.2V4z" />
          </svg>
        ) : (
          <svg viewBox="0 0 24 24" width="28" height="28" aria-hidden="true">
            <path fill="currentColor" d="M8 5.2v13.6l11-6.8L8 5.2z" />
          </svg>
        )}
      </button>
      <button type="button" className="transport-side" aria-label="下一首" onClick={onNext} disabled={disableNext}>
        <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
          <path fill="currentColor" d="M15.8 5H18v14h-2.2V5zM5.2 5l9.6 7-9.6 7V5z" />
        </svg>
      </button>
    </div>
  );
}
