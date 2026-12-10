const KEY = 'feimao.liked.v1';

function read(): string[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(KEY) || '[]') as string[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function isLiked(id: string): boolean {
  return read().includes(id);
}

export function toggleLiked(id: string): boolean {
  const current = read();
  const next = current.includes(id) ? current.filter((item) => item !== id) : [id, ...current];
  localStorage.setItem(KEY, JSON.stringify(next));
  return next.includes(id);
}
