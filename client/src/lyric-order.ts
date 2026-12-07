import { useState } from 'react';
import { parseLyricOrder, type LyricRole } from '../../shared/lyric-order';

const STORAGE_KEY = 'feimao.lyric.order';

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
