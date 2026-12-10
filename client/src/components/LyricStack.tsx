import { useEffect, useRef, useState, type PointerEvent } from 'react';
import type { LyricLine } from '../../../shared/types';
import { LYRIC_ROLE_LABEL, moveLyricRole, type LyricRole } from '../../../shared/lyric-order';
import { useLyricOrder, useLyricVisibility } from '../lyric-order';

interface Props {
  lines: LyricLine[];
  active: number;
  onSeek: (time: number) => void;
  /** 纯享里不画顶部开关，当前行对准歌词区域 45% 的高度。 */
  pure?: boolean;
}

function textOf(line: LyricLine, role: LyricRole): string {
  if (role === 'original') return line.text.trim();
  if (role === 'romanization') return (line.romanization || '').trim();
  return (line.translation || '').trim();
}

/** 播放时只显示歌词本身。勾选和排序都在顶部工具条里，拖动的是三层，不是每一句。 */
export function LyricStack({ lines, active, onSeek, pure = false }: Props) {
  const [order, setOrder] = useLyricOrder();
  const [shown, setShown] = useLyricVisibility();
  const [sorting, setSorting] = useState(false);
  const orderRef = useRef(order);
  orderRef.current = order;
  const scroller = useRef<HTMLDivElement>(null);
  const lineRefs = useRef<Array<HTMLDivElement | null>>([]);
  const drag = useRef<{ role: LyricRole; startX: number; width: number; snapshot: LyricRole[]; pointerId: number } | null>(null);

  useEffect(() => {
    let frame = 0;
    let stopped = false;
    const measure = () => {
      const node = lineRefs.current[active];
      const port = scroller.current;
      if (!node || !port || active < 0) return;
      const nodeBox = node.getBoundingClientRect();
      const portBox = port.getBoundingClientRect();
      const vinyl = pure ? null : port.closest('.player-split')?.querySelector('.vinyl-stage');
      const vinylBox = vinyl?.getBoundingClientRect();
      const targetMid = vinylBox
        ? vinylBox.top + vinylBox.height / 2 + 14
        : portBox.top + portBox.height * (pure ? 0.45 : 0.5);
      const delta = nodeBox.top + nodeBox.height / 2 - targetMid;
      const start = port.scrollTop;
      const max = Math.max(0, port.scrollHeight - port.clientHeight);
      const end = Math.max(0, Math.min(max, start + delta));
      if (Math.abs(end - start) < 2) return;
      const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (!pure || reduce) {
        port.scrollTop = end;
        return;
      }
      const t0 = performance.now();
      const tick = (now: number) => {
        if (stopped) return;
        const progress = Math.min(1, (now - t0) / 300);
        const eased = 1 - (1 - progress) ** 3;
        port.scrollTop = start + (end - start) * eased;
        if (progress < 1) frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(measure);
    });
    return () => {
      stopped = true;
      cancelAnimationFrame(frame);
    };
  }, [active, lines, order, shown, pure]);

  function onPointerDown(event: PointerEvent<HTMLButtonElement>, role: LyricRole) {
    if (!sorting) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = {
      role,
      startX: event.clientX,
      width: Math.max(56, event.currentTarget.getBoundingClientRect().width + 8),
      snapshot: orderRef.current,
      pointerId: event.pointerId,
    };
  }

  function onPointerMove(event: PointerEvent<HTMLButtonElement>) {
    const current = drag.current;
    if (!current || event.pointerId !== current.pointerId) return;
    const from = current.snapshot.indexOf(current.role);
    const shift = Math.round((event.clientX - current.startX) / current.width);
    setOrder(moveLyricRole(current.snapshot, current.role, from + shift));
  }

  function onPointerUp(event: PointerEvent<HTMLButtonElement>) {
    if (!drag.current || event.pointerId !== drag.current.pointerId) return;
    drag.current = null;
  }

  const visible = order.filter((role) => shown[role]);

  return (
    <div className="lyric-sheet">
      {pure ? null : <div className="lyric-toolbar">
        {order.map((role) => (
          <button
            key={role}
            type="button"
            className={shown[role] ? 'lyric-chip on' : 'lyric-chip'}
            onClick={() => {
              if (sorting) return;
              const visibleCount = order.filter((item) => shown[item]).length;
              if (shown[role] && visibleCount <= 1) return;
              setShown(role, !shown[role]);
            }}
            onPointerDown={(event) => onPointerDown(event, role)}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
          >
            {sorting ? '⋮⋮ ' : ''}
            {LYRIC_ROLE_LABEL[role]}
          </button>
        ))}
        <button type="button" className={sorting ? 'lyric-chip sort active' : 'lyric-chip sort'} onClick={() => setSorting((value) => !value)}>
          排序
        </button>
      </div>}
      <div className="lyric-scroll" ref={scroller}>
        {lines.map((line, index) => (
          <div
            key={`${line.time}-${index}`}
            ref={(node) => {
              lineRefs.current[index] = node;
            }}
            className={index === active ? 'verse on' : 'verse'}
            onClick={() => onSeek(line.time)}
            role="button"
            tabIndex={0}
            onKeyDown={(event) => {
              if (event.key === 'Enter') onSeek(line.time);
            }}
          >
            {visible.map((role) => {
              const text = textOf(line, role);
              if (!text) return null;
              return (
                <span key={role} className={`verse-text verse-text-${role}`}>
                  {text}
                </span>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}
