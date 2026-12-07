/** 一句歌词里原文、音译、翻译的上下顺序。三行都保留，只改先后。 */

export type LyricRole = 'original' | 'romanization' | 'translation';

export const DEFAULT_LYRIC_ORDER: LyricRole[] = ['original', 'romanization', 'translation'];

export const LYRIC_ROLE_LABEL: Record<LyricRole, string> = {
  original: '原文',
  romanization: '音译',
  translation: '翻译',
};

export function parseLyricOrder(raw: string | null | undefined): LyricRole[] {
  if (!raw) return [...DEFAULT_LYRIC_ORDER];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [...DEFAULT_LYRIC_ORDER];
    const roles = parsed.filter((item): item is LyricRole => item === 'original' || item === 'romanization' || item === 'translation');
    if (roles.length !== 3 || new Set(roles).size !== 3) return [...DEFAULT_LYRIC_ORDER];
    return roles;
  } catch {
    return [...DEFAULT_LYRIC_ORDER];
  }
}

export type LyricVisibility = Record<LyricRole, boolean>;

export const DEFAULT_LYRIC_VISIBILITY: LyricVisibility = {
  original: true,
  romanization: true,
  translation: true,
};

export function parseLyricVisibility(raw: string | null | undefined): LyricVisibility {
  const next = { ...DEFAULT_LYRIC_VISIBILITY };
  if (!raw) return next;
  try {
    const parsed = JSON.parse(raw) as Partial<Record<LyricRole, unknown>>;
    for (const role of DEFAULT_LYRIC_ORDER) {
      if (typeof parsed?.[role] === 'boolean') next[role] = parsed[role];
    }
  } catch {
    return { ...DEFAULT_LYRIC_VISIBILITY };
  }
  return next;
}

/** 只在当前看得到的几行里换位置，藏起来的行留在原来的空位上。 */
export function reorderVisibleLyric(
  order: LyricRole[],
  shown: LyricVisibility,
  role: LyricRole,
  toVisibleIndex: number,
): LyricRole[] {
  const visible = order.filter((item) => shown[item]);
  const from = visible.indexOf(role);
  const to = Math.max(0, Math.min(visible.length - 1, toVisibleIndex));
  if (from < 0 || from === to) return order;
  const nextVisible = visible.slice();
  nextVisible.splice(from, 1);
  nextVisible.splice(to, 0, role);
  const slots = order.flatMap((item, index) => (shown[item] ? [index] : []));
  const next = order.slice();
  slots.forEach((slot, index) => {
    next[slot] = nextVisible[index];
  });
  return next;
}

/** 把某个角色挪到新的位置，其余两行跟着让开。 */
export function moveLyricRole(order: LyricRole[], role: LyricRole, toIndex: number): LyricRole[] {
  const from = order.indexOf(role);
  const to = Math.max(0, Math.min(order.length - 1, toIndex));
  if (from < 0 || from === to) return order;
  const next = order.slice();
  next.splice(from, 1);
  next.splice(to, 0, role);
  return next;
}
