import { useEffect, useRef, useState } from 'react';

interface Props {
  src: string;
  fallback?: boolean;
  playing: boolean;
  size: 'lg' | 'md' | 'mini';
  onClick?: () => void;
}

/** 黑胶唱片。封面在中心标签里，跟着唱片转，暂停时停在当前角度。 */
export function VinylRecord({ src, fallback = false, playing, size, onClick }: Props) {
  const rotor = useRef<HTMLSpanElement>(null);
  const angle = useRef(0);
  const playingRef = useRef(playing);
  playingRef.current = playing;
  const [shown, setShown] = useState(src);
  const [clear, setClear] = useState(true);

  useEffect(() => {
    if (src === shown) return;
    setClear(false);
    const timer = window.setTimeout(() => {
      setShown(src);
      requestAnimationFrame(() => setClear(true));
    }, 160);
    return () => window.clearTimeout(timer);
  }, [src, shown]);

  useEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let frame = 0;
    let last = performance.now();
    const degPerMs = 360 / 25000;
    let coast: { start: number } | null = null;
    let wasPlaying = false;
    const tick = (now: number) => {
      const dt = Math.min(48, now - last);
      last = now;
      const spinning = playingRef.current && !reduced;
      if (spinning) {
        coast = null;
        angle.current = (angle.current + dt * degPerMs) % 360;
        wasPlaying = true;
      } else if (wasPlaying) {
        coast = { start: now };
        wasPlaying = false;
      }
      if (coast) {
        const t = Math.min(1, (now - coast.start) / 520);
        const velocity = degPerMs * (1 - t) * (1 - t);
        angle.current = (angle.current + dt * velocity) % 360;
        if (t >= 1) coast = null;
      }
      if (rotor.current) rotor.current.style.transform = `rotate(${angle.current}deg)`;
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, []);

  return (
    <button type="button" className={`vinyl-stage vinyl-${size}${fallback ? '' : ' has-cover'}`} onClick={onClick} aria-label="唱片，点一下切换歌词">
      <span className="vinyl-rotor" ref={rotor} data-vinyl-rotor>
        <span className="vinyl-label">
          <img src={shown} alt="" className={fallback ? 'cover-fallback' : undefined} style={{ opacity: clear ? 1 : 0 }} />
        </span>
        <span className={fallback ? 'vinyl-hole is-hidden' : 'vinyl-hole'} />
      </span>
      <span className="vinyl-gloss" />
    </button>
  );
}
