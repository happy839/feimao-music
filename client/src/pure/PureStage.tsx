import { useEffect, useRef, useState, type TouchEvent } from 'react';
import { LyricStack } from '../components/LyricStack';
import { SeekBar } from '../components/Transport';
import { useCoverArt } from '../covers/useCoverArt';
import { activeLyricIndex } from '../format';
import { useLyricOrder, useLyricVisibility } from '../lyric-order';
import { usePlayer } from '../player';
import type { LyricLine } from '../../../shared/types';
import { LYRIC_ROLE_LABEL, moveLyricRole, type LyricRole } from '../../../shared/lyric-order';
import { setSystemImmersive, watchSystemExit } from './immersive';
import { isLiked, toggleLiked } from './likes';
import './pure.css';

const VIEW_KEY = 'feimao.pure.view';
const WIDE_QUERY = '(min-width: 980px)';
const ROLES: LyricRole[] = ['original', 'romanization', 'translation'];

function lineText(line: LyricLine | undefined, order: LyricRole[], shown: Record<LyricRole, boolean>): string {
  if (!line) return '';
  for (const role of order) {
    if (!shown[role]) continue;
    const value = role === 'original' ? line.text : role === 'romanization' ? line.romanization : line.translation;
    if (value?.trim()) return value.trim();
  }
  return line.text.trim();
}

export function PureEntry({ onOpen }: { onOpen: () => void }) {
  return (
    <button type="button" className="pure-entry" title="纯享" aria-label="纯享" onClick={onOpen}>
      <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
        <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
      </svg>
    </button>
  );
}

export function PureStage({ open, onClose }: { open: boolean; onClose: () => void }) {
  const player = usePlayer();
  const item = player.item;
  const art = useCoverArt(item ? { source: item.source, trackId: item.sourceTrackId, title: item.title, artist: item.artist } : null);
  const [view, setView] = useState<'cover' | 'lyrics'>(() => (localStorage.getItem(VIEW_KEY) === 'lyrics' ? 'lyrics' : 'cover'));
  const [wide, setWide] = useState(() => window.matchMedia(WIDE_QUERY).matches);
  const [awake, setAwake] = useState(true);
  const [liked, setLiked] = useState(false);
  const [more, setMore] = useState(false);
  const [bg, setBg] = useState(art.url);
  const idle = useRef(0);
  const awakeRef = useRef(true);
  const skipClick = useRef(false);
  const moreOpen = useRef(false);
  const suppressExit = useRef(false);
  const moreButton = useRef<HTMLButtonElement>(null);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const [anchor, setAnchor] = useState({ right: 24, bottom: 96 });
  const [order] = useLyricOrder();
  const [shown] = useLyricVisibility();
  moreOpen.current = more;

  useEffect(() => {
    const media = window.matchMedia(WIDE_QUERY);
    const onChange = () => setWide(media.matches);
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    if (!open) return;
    void setSystemImmersive(true);
    const stop = watchSystemExit(() => {
      if (suppressExit.current || moreOpen.current) {
        moreOpen.current = false;
        setMore(false);
        void setSystemImmersive(true);
        return;
      }
      onClose();
    });
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (moreOpen.current) {
        event.preventDefault();
        moreOpen.current = false;
        suppressExit.current = true;
        setMore(false);
        window.setTimeout(() => {
          suppressExit.current = false;
        }, 400);
        return;
      }
      onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      stop();
      window.removeEventListener('keydown', onKey);
      void setSystemImmersive(false);
    };
  }, [open, onClose]);

  useEffect(() => {
    if (!item) return;
    setLiked(isLiked(`${item.source}:${item.sourceTrackId}`));
  }, [item]);

  useEffect(() => {
    if (art.url === bg) return;
    setBg(art.url);
  }, [art.url, bg]);

  function wake(fromPointer = false) {
    if (fromPointer && !awakeRef.current) skipClick.current = true;
    awakeRef.current = true;
    setAwake(true);
    window.clearTimeout(idle.current);
    if (moreOpen.current) return;
    idle.current = window.setTimeout(() => {
      if (moreOpen.current) return;
      awakeRef.current = false;
      setAwake(false);
    }, 3000);
  }

  useEffect(() => {
    if (!open) return;
    wake();
    return () => window.clearTimeout(idle.current);
  }, [open]);

  if (!open || !item) return null;
  const active = activeLyricIndex(player.lyrics, player.currentTime);
  const current = lineText(player.lyrics[active], order, shown);
  const duration = player.duration || item.durationMs / 1000;

  function switchView() {
    if (wide || moreOpen.current || skipClick.current) {
      skipClick.current = false;
      return;
    }
    const next = view === 'cover' ? 'lyrics' : 'cover';
    setView(next);
    localStorage.setItem(VIEW_KEY, next);
  }

  function onTouchStart(event: TouchEvent) {
    const target = event.target as HTMLElement;
    if (target.closest('.lyric-scroll, .pure-controls, .pure-exit, .pure-more, .pure-more-backdrop')) return;
    const point = event.changedTouches[0];
    touch.current = { x: point.clientX, y: point.clientY };
  }

  function onTouchEnd(event: TouchEvent) {
    if (!touch.current) return;
    const point = event.changedTouches[0];
    const dy = point.clientY - touch.current.y;
    const dx = point.clientX - touch.current.x;
    touch.current = null;
    if (dy > 90 && dy > Math.abs(dx)) onClose();
  }

  function openMore() {
    const box = moreButton.current?.getBoundingClientRect();
    if (box) {
      setAnchor({
        right: window.innerWidth - box.right,
        bottom: window.innerHeight - box.top + 12,
      });
    }
    setMore(true);
    window.clearTimeout(idle.current);
    awakeRef.current = true;
    setAwake(true);
  }

  function closeMore() {
    moreOpen.current = false;
    setMore(false);
    wake();
  }

  const cover = (
    <button type="button" className="pure-cover-block" onClick={switchView}>
      <img key={art.url} src={art.url} alt="" className="pure-cover" />
      <h2>{item.title}</h2>
      <p className="pure-artist">{item.artist}</p>
      {current && <p className="pure-now-line">{current}</p>}
    </button>
  );

  return (
    <section
      className={`pure ${wide ? 'pure-wide' : 'pure-stack'} ${awake ? '' : 'idle'} ${more ? 'more-open' : ''}`}
      aria-label="纯享"
      onMouseMove={() => wake(false)}
      onPointerDown={() => wake(true)}
      onTouchStart={onTouchStart}
      onTouchEnd={onTouchEnd}
    >
      <div className={art.fallback ? 'pure-bg plain' : 'pure-bg'} style={art.fallback ? undefined : { backgroundImage: `url(${bg})` }} />
      <div className="pure-shade" />
      <button type="button" className="pure-exit pure-chrome" aria-label="退出纯享" onClick={onClose}>
        <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
          <path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
        </svg>
      </button>
      <div className="pure-body">
        {wide ? (
          <>
            <div className="pure-side">{cover}</div>
            <div className="pure-lyrics">
              <LyricStack pure lines={player.lyrics} active={active} onSeek={player.seek} />
            </div>
          </>
        ) : view === 'cover' ? (
          cover
        ) : (
          <div
            className="pure-lyrics"
            onClick={(event) => {
              const target = event.target as HTMLElement;
              if (target.closest('.verse, button')) return;
              switchView();
            }}
          >
            <LyricStack pure lines={player.lyrics} active={active} onSeek={player.seek} />
          </div>
        )}
      </div>
      <div className="pure-controls pure-chrome">
        <div className="pure-controls-inner">
          {!wide && (
            <div className="pure-dots" aria-hidden="true">
              <i className={view === 'cover' ? 'on' : ''} />
              <i className={view === 'lyrics' ? 'on' : ''} />
            </div>
          )}
          <SeekBar current={player.currentTime} duration={duration} onSeek={player.seek} />
          <div className="pure-transport">
            <button type="button" aria-label={liked ? '取消喜欢' : '喜欢'} onClick={() => setLiked(toggleLiked(`${item.source}:${item.sourceTrackId}`))}>
              <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
                <path d="M12 19s-6.2-3.8-6.2-8.2A3.4 3.4 0 0 1 12 8a3.4 3.4 0 0 1 6.2 2.8C18.2 15.2 12 19 12 19z" fill={liked ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.6" />
              </svg>
            </button>
            <button type="button" aria-label="上一首" onClick={player.prev} disabled={player.playMode !== 'loop' && player.index <= 0}>
              <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path fill="currentColor" d="M6 5h2.2v14H6V5zm12.8 0v14L9.2 12l9.6-7z" /></svg>
            </button>
            <button type="button" className="pure-play" aria-label={player.status === 'playing' ? '暂停' : '播放'} onClick={player.toggle}>
              {player.status === 'playing' ? (
                <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><path fill="currentColor" d="M6 4h4.2v16H6V4zm7.8 0H18v16h-4.2V4z" /></svg>
              ) : (
                <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><path fill="currentColor" d="M8 5.2v13.6l11-6.8L8 5.2z" /></svg>
              )}
            </button>
            <button type="button" aria-label="下一首" onClick={player.next} disabled={player.playMode === 'order' && player.index >= player.queueLength - 1}>
              <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path fill="currentColor" d="M15.8 5H18v14h-2.2V5zM5.2 5l9.6 7-9.6 7V5z" /></svg>
            </button>
            <button type="button" ref={moreButton} aria-label="歌词设置" aria-expanded={more} onClick={() => (more ? closeMore() : openMore())}>
              <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
                <circle cx="6" cy="12" r="1.7" fill="currentColor" />
                <circle cx="12" cy="12" r="1.7" fill="currentColor" />
                <circle cx="18" cy="12" r="1.7" fill="currentColor" />
              </svg>
            </button>
          </div>
        </div>
      </div>
      {more && <PureMore wide={wide} anchor={anchor} onClose={closeMore} />}
    </section>
  );
}

function PureMore({
  wide,
  anchor,
  onClose,
}: {
  wide: boolean;
  anchor: { right: number; bottom: number };
  onClose: () => void;
}) {
  const [order, setOrder] = useLyricOrder();
  const [shown, setShown] = useLyricVisibility();
  const [sorting, setSorting] = useState(false);
  const [hint, setHint] = useState<string | null>(null);
  const visibleCount = ROLES.filter((item) => shown[item]).length;
  const leading = LYRIC_ROLE_LABEL[order[0] ?? 'original'];

  useEffect(() => {
    if (!hint) return;
    const timer = window.setTimeout(() => setHint(null), 1600);
    return () => window.clearTimeout(timer);
  }, [hint]);

  function toggle(role: LyricRole) {
    if (shown[role] && visibleCount <= 1) {
      setHint('至少保留一种');
      return;
    }
    setShown(role, !shown[role]);
  }

  return (
    <>
      <button type="button" className="pure-more-backdrop" aria-label="关闭歌词设置" onClick={onClose} />
      <div
        className="pure-more"
        role="dialog"
        aria-label="歌词设置"
        style={wide ? { right: anchor.right, bottom: anchor.bottom } : undefined}
      >
        <div className="pure-more-handle" aria-hidden="true" />
        {sorting ? (
          <>
            <div className="pure-more-row pure-more-head">
              <button type="button" onClick={() => setSorting(false)}>返回</button>
              <span>排序</span>
            </div>
            {order.map((role, index) => (
              <div className="pure-more-row" key={role}>
                <span>{LYRIC_ROLE_LABEL[role]}</span>
                <span className="pure-more-arrows">
                  <button type="button" aria-label={`上移${LYRIC_ROLE_LABEL[role]}`} disabled={index === 0} onClick={() => setOrder(moveLyricRole(order, role, index - 1))}>
                    ↑
                  </button>
                  <button type="button" aria-label={`下移${LYRIC_ROLE_LABEL[role]}`} disabled={index === order.length - 1} onClick={() => setOrder(moveLyricRole(order, role, index + 1))}>
                    ↓
                  </button>
                </span>
              </div>
            ))}
          </>
        ) : (
          <>
            {ROLES.map((role) => {
              const locked = shown[role] && visibleCount <= 1;
              return (
                <div className="pure-more-row" key={role}>
                  <span>{LYRIC_ROLE_LABEL[role]}</span>
                  <button
                    type="button"
                    className={shown[role] ? `gold-switch on${locked ? ' is-locked' : ''}` : 'gold-switch'}
                    aria-pressed={shown[role]}
                    aria-disabled={locked}
                    aria-label={LYRIC_ROLE_LABEL[role]}
                    onClick={() => toggle(role)}
                  />
                </div>
              );
            })}
            <button type="button" className="pure-more-row pure-more-sort" onClick={() => setSorting(true)}>
              <span>排序</span>
              <span className="pure-more-sort-side">
                <span className="pure-more-sort-hint">{leading}在前</span>
                <span className="pure-more-chevron" aria-hidden="true">›</span>
              </span>
            </button>
          </>
        )}
      </div>
      {hint && <div className="pure-hint" role="status">{hint}</div>}
    </>
  );
}
