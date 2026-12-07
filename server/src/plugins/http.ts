/** 插件共用的请求工具。只接受公网 http(s)，避免音频代理被拿去访问内网。 */

export const BROWSER_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

/** 公网地址，或用户明确填写的那个接口来源（可以是本机自建服务）。 */
export function isAllowedPlayUrl(value: string, trustedOrigin?: string): boolean {
  if (isPublicHttpUrl(value)) return true;
  if (!trustedOrigin) return false;
  try {
    const url = new URL(value);
    const trusted = new URL(trustedOrigin);
    return (url.protocol === 'http:' || url.protocol === 'https:') && url.origin === trusted.origin;
  } catch {
    return false;
  }
}

export function isPublicHttpUrl(value: string): boolean {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return false;
  const host = url.hostname.replace(/^\[|\]$/g, '').toLowerCase();
  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host === '0.0.0.0' ||
    host === '::1' ||
    host === '::'
  ) {
    return false;
  }
  const ipv4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (!ipv4) return true;
  const parts = ipv4.slice(1).map(Number);
  if (parts.some((part) => part > 255)) return false;
  const [a, b] = parts;
  if (a === 10 || a === 127 || a === 0) return false;
  if (a === 169 && b === 254) return false;
  if (a === 192 && b === 168) return false;
  if (a === 172 && b >= 16 && b <= 31) return false;
  if (a === 100 && b >= 64 && b <= 127) return false;
  return true;
}

export function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

export async function fetchJson(
  url: string,
  signal: AbortSignal,
  fetchImpl: typeof fetch = fetch,
  headers?: Record<string, string>,
): Promise<unknown> {
  const response = await fetchImpl(url, {
    signal,
    redirect: 'follow',
    headers: {
      'User-Agent': BROWSER_UA,
      Accept: 'application/json,text/plain,*/*',
      ...headers,
    },
  });
  if (!response.ok) throw new Error(`接口返回 ${response.status}`);
  return response.json();
}
