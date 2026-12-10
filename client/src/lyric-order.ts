import { useEffect, useState } from 'react';
import { parseLyricOrder, parseLyricVisibility, type LyricRole, type LyricVisibility } from '../../shared/lyric-order';

const STORAGE_KEY = 'feimao.lyric.order';
const VISIBILITY_KEY = 'feimao.lyric.visible';

export function readLyricOrder(): LyricRole[] {
  try {
    return parseLyricOrder(localStorage.getItem(STORAGE_KEY));
  } catch {
    return parseLyricOrder(null);
  }
}

export function writeLyricOrder(order: LyricRole[]): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(order));
}

export function useLyricOrder(): [LyricRole[], (order: LyricRole[]) => void] {
  const [order, setOrder] = useState<LyricRole[]>(readLyricOrder);
  useEffect(() => {
    const sync = () => setOrder(readLyricOrder());
    window.addEventListener('feimao-lyric-order', sync);
    return () => window.removeEventListener('feimao-lyric-order', sync);
  }, []);
  function update(next: LyricRole[]) {
    writeLyricOrder(next);
    setOrder(next);
    window.dispatchEvent(new Event('feimao-lyric-order'));
  }
  return [order, update];
}

export function readLyricVisibility(): LyricVisibility {
  try {
    return parseLyricVisibility(localStorage.getItem(VISIBILITY_KEY));
  } catch {
    return parseLyricVisibility(null);
  }
}

export function useLyricVisibility(): [LyricVisibility, (role: LyricRole, shown: boolean) => void] {
  const [shown, setShown] = useState<LyricVisibility>(readLyricVisibility);
  useEffect(() => {
    const sync = () => setShown(readLyricVisibility());
    window.addEventListener('feimao-lyric-visible', sync);
    return () => window.removeEventListener('feimao-lyric-visible', sync);
  }, []);
  function update(role: LyricRole, visible: boolean) {
    const next = { ...readLyricVisibility(), [role]: visible };
    localStorage.setItem(VISIBILITY_KEY, JSON.stringify(next));
    setShown(next);
    window.dispatchEvent(new Event('feimao-lyric-visible'));
  }
  return [shown, update];
}
