/** 桌面版用 kuroshiro 把含假名的日文（包括汉字）转成罗马字。 */

import zlib from 'node:zlib';
import { setJapaneseRomanizer } from '../../shared/lyrics';

/**
 * 安装包里的词典是解压后的原始数据（仍沿用 .dat.gz 文件名），
 * 这样安装包可以再压缩一遍，体积更小。真正的 gzip 词典照常解压。
 */
function acceptRawDictionary(): void {
  const orig = zlib.gunzip;
  if ((orig as { __feimao?: boolean }).__feimao) return;
  const wrapped = function gunzip(
    buffer: zlib.InputType,
    options?: zlib.ZlibOptions | ((err: Error | null, result: Buffer) => void),
    callback?: (err: Error | null, result: Buffer) => void,
  ) {
    let cb = callback;
    let opts = options;
    if (typeof options === 'function') {
      cb = options;
      opts = undefined;
    }
    const bytes = Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer as Uint8Array);
    if (bytes.length >= 2 && bytes[0] === 0x1f && bytes[1] === 0x8b) {
      return opts ? orig(buffer, opts as zlib.ZlibOptions, cb!) : orig(buffer, cb!);
    }
    if (cb) cb(null, bytes);
    return bytes;
  };
  (wrapped as { __feimao?: boolean }).__feimao = true;
  zlib.gunzip = wrapped as typeof zlib.gunzip;
}

export function enableJapaneseKanjiCached(): void {
  let converter: { convert: (text: string, options: { to: string; mode: string }) => Promise<string> } | null = null;
  let pending: Promise<void> | null = null;
  setJapaneseRomanizer(async (text) => {
    if (!converter) {
      pending ??= (async () => {
        acceptRawDictionary();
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
