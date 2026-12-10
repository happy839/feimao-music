import { useEffect, useState } from 'react';
import { itunesCoverEnabled, setItunesCoverEnabled } from './itunes';

/** 没有内嵌封面时，是否按歌名向 iTunes 只要一张图。默认开。 */
export function CoverSetting() {
  const [on, setOn] = useState(itunesCoverEnabled);
  useEffect(() => {
    const sync = () => setOn(itunesCoverEnabled());
    window.addEventListener('feimao-cover-setting', sync);
    return () => window.removeEventListener('feimao-cover-setting', sync);
  }, []);
  return (
    <div className="cover-setting">
      <span>没有封面时按歌名补一张图</span>
      <button type="button" className={on ? 'gold-switch on' : 'gold-switch'} aria-pressed={on} aria-label="网上补封面" onClick={() => setItunesCoverEnabled(!on)} />
    </div>
  );
}
