/** 网易云二维码登录。优先走本机启动的 NeteaseCloudMusicApi，失败时直接请求网页普通接口。 */

import QRCode from 'qrcode';
import { readNeteaseCookie, saveNeteaseCookie } from './session';
import { weapiPost } from './weapi';

export interface QrStart {
  key: string;
  qrimg: string;
  message: string;
}

export interface QrStatus {
  code: number;
  message: string;
  loggedIn: boolean;
  nickname: string;
}

let apiBase = '';

export function setNeteaseApiBase(base: string): void {
  apiBase = base.replace(/\/$/, '');
}

export function neteaseApiBase(): string {
  return apiBase;
}

async function fromBundledApi(path: string): Promise<Record<string, unknown> | null> {
  if (!apiBase) return null;
  try {
    const response = await fetch(`${apiBase}${path}`, { signal: AbortSignal.timeout(8000) });
    if (!response.ok) return null;
    return (await response.json()) as Record<string, unknown>;
  } catch {
    return null;
  }
}

export async function startQrLogin(): Promise<QrStart> {
  const remote = await fromBundledApi('/login/qr/key');
  const remoteKey = remote?.data && typeof remote.data === 'object' ? (remote.data as { unikey?: string }).unikey : '';
  let key = remoteKey || '';
  if (!key) {
    const direct = await weapiPost('/weapi/login/qrcode/unikey', { type: 1 }, readNeteaseCookie());
    key = typeof direct.body.unikey === 'string' ? direct.body.unikey : '';
  }
  if (!key) throw new Error('没有拿到登录二维码，请检查网络后再试');
  const url = `https://music.163.com/login?codekey=${key}`;
  const qrimg = await QRCode.toDataURL(url, { margin: 1, width: 280 });
  return { key, qrimg, message: '请用网易云音乐 App 扫码，并在手机上确认登录' };
}

export async function pollQrLogin(key: string): Promise<QrStatus> {
  const remote = await fromBundledApi(`/login/qr/check?key=${encodeURIComponent(key)}`);
  const code = Number(remote?.code ?? NaN);
  if (Number.isFinite(code)) {
    if (code === 803 && typeof remote?.cookie === 'string') saveNeteaseCookie(remote.cookie);
    return {
      code,
      message: statusText(code),
      loggedIn: code === 803,
      nickname: '',
    };
  }
  const direct = await weapiPost('/weapi/login/qrcode/client/login', { key, type: 1 }, readNeteaseCookie());
  const directCode = Number(direct.body.code ?? 0);
  if (directCode === 803) {
    const cookie = [direct.cookie, typeof direct.body.cookie === 'string' ? direct.body.cookie : ''].filter(Boolean).join('; ');
    if (cookie) saveNeteaseCookie(cookie);
  }
  return { code: directCode, message: statusText(directCode), loggedIn: directCode === 803, nickname: '' };
}

function statusText(code: number): string {
  if (code === 801) return '等待扫码';
  if (code === 802) return '已扫码，请在手机上确认';
  if (code === 803) return '登录成功。之后播放会使用这个账号自己有权收听的地址';
  if (code === 800) return '二维码已过期，请重新生成';
  return '还在等待网易云的回应';
}

export function loginState(): { loggedIn: boolean } {
  return { loggedIn: Boolean(readNeteaseCookie()) };
}
