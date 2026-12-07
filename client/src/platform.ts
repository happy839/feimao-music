import { Capacitor } from '@capacitor/core';
import { useEffect, useState } from 'react';

const DESKTOP_QUERY = '(min-width: 980px)';

/** 原生 App 一律用手机布局；浏览器和桌面壳按窗口宽度选择。 */
export function useAppLayout(): 'mobile' | 'desktop' {
  const native = Capacitor.isNativePlatform();
  const [wide, setWide] = useState(() => window.matchMedia(DESKTOP_QUERY).matches);
  useEffect(() => {
    const media = window.matchMedia(DESKTOP_QUERY);
    const onChange = () => setWide(media.matches);
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, []);
  if (native) return 'mobile';
  return wide ? 'desktop' : 'mobile';
}
