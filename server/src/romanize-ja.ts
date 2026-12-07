/** 桌面版用 kuroshiro 把含假名的日文（包括汉字）转成罗马字。 */

import { setJapaneseRomanizer } from '../../shared/lyrics';

export function enableJapaneseKanjiCached(): void {
  let converter: { convert: (text: string, options: { to: string; mode: string }) => Promise<string> } | null = null;
  let pending: Promise<void> | null = null;
  setJapaneseRomanizer(async (text) => {
    if (!converter) {
      pending ??= (async () => {
        const Kuroshiro = (await import('kuroshiro')).default;
        const Analyzer = (await import('kuroshiro-analyzer-kuromoji')).default;
        const instance = new Kuroshiro();
        await instance.init(new Analyzer());
        converter = instance;
      })();
      await pending;
    }
    if (!converter) return null;
    return converter.convert(text, { to: 'romaji', mode: 'spaced' });
  });
}
