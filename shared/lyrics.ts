/** 三行歌词：原文、音译、翻译。音译在本机生成，翻译只采用已有文本。 */

import { pinyin } from 'pinyin-pro';
import type { LyricLine } from './types';

const HANGUL_CHO = ['g', 'kk', 'n', 'd', 'tt', 'r', 'm', 'b', 'pp', 's', 'ss', '', 'j', 'jj', 'ch', 'k', 't', 'p', 'h'];
const HANGUL_JUNG = ['a', 'ae', 'ya', 'yae', 'eo', 'e', 'yeo', 'ye', 'o', 'wa', 'wae', 'oe', 'yo', 'u', 'wo', 'we', 'wi', 'yu', 'eu', 'ui', 'i'];
const HANGUL_JONG = ['', 'k', 'k', 'k', 'n', 'n', 'n', 't', 'l', 'k', 'm', 'p', 'l', 'l', 'p', 'l', 'm', 'p', 'p', 't', 't', 'ng', 't', 't', 'k', 't', 'p', 't'];

const HIRA: Record<string, string> = {
  あ: 'a', い: 'i', う: 'u', え: 'e', お: 'o',
  か: 'ka', き: 'ki', く: 'ku', け: 'ke', こ: 'ko',
  さ: 'sa', し: 'shi', す: 'su', せ: 'se', そ: 'so',
  た: 'ta', ち: 'chi', つ: 'tsu', て: 'te', と: 'to',
  な: 'na', に: 'ni', ぬ: 'nu', ね: 'ne', の: 'no',
  は: 'ha', ひ: 'hi', ふ: 'fu', へ: 'he', ほ: 'ho',
  ま: 'ma', み: 'mi', む: 'mu', め: 'me', も: 'mo',
  や: 'ya', ゆ: 'yu', よ: 'yo',
  ら: 'ra', り: 'ri', る: 'ru', れ: 're', ろ: 'ro',
  わ: 'wa', を: 'o', ん: 'n',
  が: 'ga', ぎ: 'gi', ぐ: 'gu', げ: 'ge', ご: 'go',
  ざ: 'za', じ: 'ji', ず: 'zu', ぜ: 'ze', ぞ: 'zo',
  だ: 'da', ぢ: 'ji', づ: 'zu', で: 'de', ど: 'do',
  ば: 'ba', び: 'bi', ぶ: 'bu', べ: 'be', ぼ: 'bo',
  ぱ: 'pa', ぴ: 'pi', ぷ: 'pu', ぺ: 'pe', ぽ: 'po',
  ぁ: 'a', ぃ: 'i', ぅ: 'u', ぇ: 'e', ぉ: 'o',
  ゃ: 'ya', ゅ: 'yu', ょ: 'yo', っ: 'tsu',
};

function kataToHira(char: string): string {
  const code = char.charCodeAt(0);
  if (code >= 0x30a1 && code <= 0x30f6) return String.fromCharCode(code - 0x60);
  return char;
}

export function romanizeHangul(text: string): string {
  let out = '';
  for (const char of text) {
    const code = char.charCodeAt(0);
    if (code < 0xac00 || code > 0xd7a3) {
      out += char;
      continue;
    }
    const syllable = code - 0xac00;
    const cho = Math.floor(syllable / 588);
    const jung = Math.floor((syllable % 588) / 28);
    const jong = syllable % 28;
    out += `${HANGUL_CHO[cho] ?? ''}${HANGUL_JUNG[jung] ?? ''}${HANGUL_JONG[jong] ?? ''}`;
  }
  return out.replace(/\s+/g, ' ').trim();
}

export function romanizeKana(text: string): string {
  let out = '';
  const chars = [...text];
  for (let i = 0; i < chars.length; i += 1) {
    const current = kataToHira(chars[i] ?? '');
    const next = kataToHira(chars[i + 1] ?? '');
    if (current === 'っ' && HIRA[next]) {
      const roma = HIRA[next] ?? '';
      out += (roma[0] ?? '') + roma;
      i += 1;
      continue;
    }
    if ((current === 'ゃ' || current === 'ゅ' || current === 'ょ') && out.endsWith('i')) {
      out = out.slice(0, -1) + (HIRA[current] ?? '').slice(1);
      continue;
    }
    out += HIRA[current] ?? chars[i];
  }
  return out.replace(/\s+/g, ' ').trim();
}

export function romanizeChinese(text: string): string {
  return pinyin(text, { toneType: 'none', type: 'string', nonZh: 'consecutive' }).replace(/\s+/g, ' ').trim();
}

export function scriptOf(text: string): 'ko' | 'ja' | 'zh' | 'other' {
  if (/[\uac00-\ud7af]/.test(text)) return 'ko';
  if (/[\u3040-\u30ff]/.test(text)) return 'ja';
  if (/[\u4e00-\u9fff]/.test(text)) return 'zh';
  return 'other';
}

let japaneseRomanizer: (text: string) => Promise<string | null> = async () => null;

/** 桌面版在启动时接上 kuroshiro，把日文汉字也转成罗马字。 */
export function setJapaneseRomanizer(fn: (text: string) => Promise<string | null>): void {
  japaneseRomanizer = fn;
}

export async function romanizeText(text: string): Promise<string> {
  const kind = scriptOf(text);
  if (kind === 'zh') return romanizeChinese(text);
  if (kind === 'ko') return romanizeHangul(text);
  if (kind === 'ja') {
    try {
      const advanced = await japaneseRomanizer(text);
      if (advanced?.trim()) return advanced.trim();
    } catch {
      // 词典不可用时，至少把假名转成罗马字。
    }
    return romanizeKana(text);
  }
  return '';
}

function nearest(lines: LyricLine[], time: number): string {
  let best = '';
  let delta = 0.85;
  for (const line of lines) {
    const distance = Math.abs(line.time - time);
    if (distance < delta && line.text.trim()) {
      delta = distance;
      best = line.text.trim();
    }
  }
  return best;
}

export function mergeLyricLines(original: LyricLine[], translated: LyricLine[] = [], romanized: LyricLine[] = []): LyricLine[] {
  return original
    .filter((line) => line.text.trim())
    .map((line) => ({
      time: line.time,
      text: line.text,
      translation: line.translation?.trim() || nearest(translated, line.time) || undefined,
      romanization: line.romanization?.trim() || nearest(romanized, line.time) || undefined,
    }));
}

export async function enrichLyricLines(lines: LyricLine[]): Promise<LyricLine[]> {
  const merged = mergeLyricLines(lines);
  const result: LyricLine[] = [];
  for (const line of merged) {
    if (line.romanization) {
      result.push(line);
      continue;
    }
    const romanization = await romanizeText(line.text);
    result.push({ ...line, romanization: romanization || undefined });
  }
  return result;
}
