import { useState } from 'react';

interface Props {
  src: string;
}

function sampleWarm(img: HTMLImageElement): string {
  const canvas = document.createElement('canvas');
  canvas.width = 12;
  canvas.height = 12;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return 'rgb(120, 62, 36)';
  ctx.drawImage(img, 0, 0, 12, 12);
  const data = ctx.getImageData(0, 0, 12, 12).data;
  let r = 0;
  let g = 0;
  let b = 0;
  let n = 0;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 24) continue;
    r += data[i];
    g += data[i + 1];
    b += data[i + 2];
    n += 1;
  }
  if (!n) return 'rgb(120, 62, 36)';
  r /= n;
  g /= n;
  b /= n;
  if (b > r * 0.9) {
    r = r * 0.65 + 88;
    g = g * 0.55 + 42;
    b *= 0.35;
  }
  return `rgb(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)})`;
}

/** 封面铺满底层并压暗，再叠一层上浅下深的暖色渐变。 */
export function CoverWash({ src }: Props) {
  const [tint, setTint] = useState('rgb(92, 48, 28)');
  return (
    <div className="cover-wash" aria-hidden="true">
      <img
        src={src}
        alt=""
        onError={(event) => {
          if (!event.currentTarget.src.endsWith('/icons/cover-fallback.png')) {
            event.currentTarget.src = '/icons/cover-fallback.png';
          }
        }}
        onLoad={(event) => {
          try {
            setTint(sampleWarm(event.currentTarget));
          } catch {
            setTint('rgb(92, 48, 28)');
          }
        }}
      />
      <div
        className="cover-wash-shade"
        style={{
          background: `linear-gradient(180deg, color-mix(in srgb, ${tint} 55%, rgba(28,16,12,0.2)) 0%, rgba(22,14,11,0.72) 46%, rgba(12,9,8,0.94) 100%)`,
        }}
      />
    </div>
  );
}
