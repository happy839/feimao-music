import { useRef, type PointerEvent } from 'react';
import type { LyricLine } from '../../../shared/types';
import { LYRIC_ROLE_LABEL, moveLyricRole, type LyricRole } from '../../../shared/lyric-order';
import { useLyricOrder } from '../lyric-order';

interface Props {
  lines: LyricLine[];
  active: number;
  variant: 'desktop' | 'mobile';
  onSeek: (time: number) => void;
  registerLine?: (index: number, node: HTMLDivElement | null) => void;
}

function textOf(line: LyricLine, role: LyricRole): string {
  if (role === 'original') return line.text || '（暂无原文）';
  if (role === 'romanization') return line.romanization || '（暂无音译）';
  return line.translation || '（暂无翻译）';
}

/** 每一句都同时显示三行，并按记住的顺序排列。按住把手拖动可换顺序。 */
export function LyricStack({ lines, active, variant, onSeek, registerLine }: Props) {
  const [order, setOrder] = useLyricOrder();
  const drag = useRef<{ role: LyricRole; startY: number; row: number; snapshot: LyricRole[]; pointerId: number } | null>(null);
  const orderRef = useRef(order);
  orderRef.current = order;
  const lineClass = variant === 'mobile' ? 'm-line' : 'lyric';

  function onPointerDown(event: PointerEvent<HTMLElement>, role: LyricRole) {
    event.preventDefault();
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    const row = event.currentTarget.parentElement?.getBoundingClientRect().height || 36;
    drag.current = { role, startY: event.clientY, row: Math.max(28, row), snapshot: orderRef.current, pointerId: event.pointerId };
  }

  function onPointerMove(event: PointerEvent<HTMLElement>) {
    const current = drag.current;
    if (!current || event.pointerId !== current.pointerId) return;
    const shift = Math.round((event.clientY - current.startY) / current.row);
    const from = current.snapshot.indexOf(current.role);
    setOrder(moveLyricRole(current.snapshot, current.role, from + shift));
  }

  function onPointerUp(event: PointerEvent<HTMLElement>) {
    if (!drag.current || event.pointerId !== drag.current.pointerId) return;
    drag.current = null;
  }

  return (
    <>
      <p className="lyric-order-hint">三行都保持显示。按住左侧把手上下拖，可以改顺序，并会记住。</p>
      {lines.map((line, index) => (
        <div
          key={`${line.time}-${index}`}
          ref={(node) => registerLine?.(index, node)}
          className={index === active ? `${lineClass} active on` : lineClass}
          role="button"
          tabIndex={0}
          onClick={() => onSeek(line.time)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') onSeek(line.time);
          }}
        >
          {order.map((role) => (
            <div key={role} className={`lyric-part lyric-part-${role}${textOf(line, role).startsWith('（暂无') ? ' missing' : ''}`}>
              <span
                className="lyric-handle"
                data-lyric-handle
                data-role={role}
                role="button"
                tabIndex={0}
                aria-label={`拖动${LYRIC_ROLE_LABEL[role]}`}
                onPointerDown={(event) => onPointerDown(event, role)}
                onPointerMove={onPointerMove}
                onPointerUp={onPointerUp}
                onPointerCancel={onPointerUp}
                onClick={(event) => event.stopPropagation()}
              >
                ⋮⋮
              </span>
              <span className="lyric-label">{LYRIC_ROLE_LABEL[role]}</span>
              <span className={`lyric-value lyric-value-${role}`}>{textOf(line, role)}</span>
            </div>
          ))}
        </div>
      ))}
    </>
  );
}
