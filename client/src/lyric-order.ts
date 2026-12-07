import { useState } from 'react';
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
  function update(next: LyricRole[]) {
    setOrder(next);
    writeLyricOrder(next);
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
  function update(role: LyricRole, visible: boolean) {
    setShown((current) => {
      const next = { ...current, [role]: visible };
      localStorage.setItem(VISIBILITY_KEY, JSON.stringify(next));
      return next;
    });
  }
  return [shown, update];
}
