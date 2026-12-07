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
