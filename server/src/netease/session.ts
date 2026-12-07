/** 网易云登录 cookie 只放在本机，并用 AES-GCM 加密后保存。 */

import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

let dataDir = '';
let memoryCookie = '';

export function initNeteaseSession(dir: string): void {
  dataDir = dir;
  memoryCookie = readFromDisk();
}

function keyPath(): string {
  return path.join(dataDir, 'device.key');
}

function sessionPath(): string {
  return path.join(dataDir, 'netease.session');
}

function deviceKey(): Buffer | null {
  if (!dataDir) return null;
  fs.mkdirSync(dataDir, { recursive: true });
  if (!fs.existsSync(keyPath())) fs.writeFileSync(keyPath(), randomBytes(32));
  const key = fs.readFileSync(keyPath());
  return key.length === 32 ? key : null;
}

function readFromDisk(): string {
  const key = deviceKey();
  if (!key || !fs.existsSync(sessionPath())) return '';
  try {
    const blob = fs.readFileSync(sessionPath());
    const iv = blob.subarray(0, 12);
    const tag = blob.subarray(12, 28);
    const data = blob.subarray(28);
    const decipher = createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
  } catch {
    return '';
  }
}

export function readNeteaseCookie(): string {
  return memoryCookie;
}

export function saveNeteaseCookie(cookie: string): void {
  memoryCookie = cookie.trim();
  const key = deviceKey();
  if (!key) return;
  if (!memoryCookie) {
    if (fs.existsSync(sessionPath())) fs.rmSync(sessionPath());
    return;
  }
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(memoryCookie, 'utf8'), cipher.final()]);
  fs.writeFileSync(sessionPath(), Buffer.concat([iv, cipher.getAuthTag(), encrypted]));
}

export function clearNeteaseCookie(): void {
  saveNeteaseCookie('');
}
