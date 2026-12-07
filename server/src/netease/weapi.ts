/**
 * 网易云网页普通请求的加密格式，和官方网页以及 MIT 项目 NeteaseCloudMusicApi 使用的是同一套。
 * 只用于登录二维码、搜索、歌词和 /song/url 对应的普通播放地址。
 * 不实现解锁、灰源，也不解密 ncm。
 */

import CryptoJS from 'crypto-js';

const AES_KEY = '0CoJUm6Qyw8W8jud';
const IV = '0102030405060708';
const RSA_MODULUS = '00e0b509f6259df8642dbc35662901477df22677ec152b5ff68ace615bb7b725152b3ab17a876aea8a5aa76d2e417629ec4ee341f56135fccf695280104e0312ecbda92557c93870114af6c9d05c4f7f0c3685b7a46bee255932575cce10b424d813cfe4875d3e82047b97ddef52741d546b8e289dc6935b3ece0462db0a22b8e7';

function aesEncrypt(text: string, key: string): string {
  return CryptoJS.AES.encrypt(text, CryptoJS.enc.Utf8.parse(key), {
    iv: CryptoJS.enc.Utf8.parse(IV),
    mode: CryptoJS.mode.CBC,
    padding: CryptoJS.pad.Pkcs7,
  }).toString();
}

function randomKey(): string {
  const chars = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  let value = '';
  for (let i = 0; i < 16; i += 1) value += chars[Math.floor(Math.random() * chars.length)];
  return value;
}

export function rsaHex(secret: string): string {
  const reversed = secret.split('').reverse().join('');
  let hex = '';
  for (const char of reversed) hex += char.charCodeAt(0).toString(16);
  const base = BigInt(`0x${hex}`);
  const modulus = BigInt(`0x${RSA_MODULUS}`);
  let result = 1n;
  let factor = base % modulus;
  let exponent = 0x10001n;
  while (exponent > 0n) {
    if (exponent & 1n) result = (result * factor) % modulus;
    factor = (factor * factor) % modulus;
    exponent >>= 1n;
  }
  return result.toString(16).padStart(256, '0');
}

export function weapiForm(data: unknown): { params: string; encSecKey: string } {
  const secret = randomKey();
  return {
    params: aesEncrypt(aesEncrypt(JSON.stringify(data), AES_KEY), secret),
    encSecKey: rsaHex(secret),
  };
}

export const NETEASE_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

export async function weapiPost(
  path: string,
  data: unknown,
  cookie: string,
  fetchImpl: typeof fetch = fetch,
): Promise<{ body: Record<string, unknown>; cookie: string }> {
  if (/unlock|unblock/i.test(path)) throw new Error('已拒绝解锁接口');
  const form = weapiForm({ ...((data && typeof data === 'object') ? data as object : {}), csrf_token: '' });
  const response = await fetchImpl(`https://music.163.com${path}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      Referer: 'https://music.163.com/',
      'User-Agent': NETEASE_UA,
      Cookie: cookie,
    },
    body: new URLSearchParams(form).toString(),
  });
  const rawCookies = typeof response.headers.getSetCookie === 'function' ? response.headers.getSetCookie() : [];
  const merged = [...rawCookies, response.headers.get('set-cookie') || '']
    .join(';')
    .split(/,(?=[^;]+?=)/)
    .map((item) => item.split(';')[0]?.trim() ?? '')
    .filter((item) => item.includes('='))
    .join('; ');
  const body = (await response.json()) as Record<string, unknown>;
  return { body, cookie: merged };
}
