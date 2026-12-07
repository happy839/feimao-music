/** 向音源要普通播放地址，并短时间记住结果，避免点一次播放打两次接口。 */

import type { PlayUrlResult } from '../plugins/types';
import type { Registry } from '../plugins/registry';
import { toMessage } from '../text';

export function createPlayback(registry: Registry, timeoutMs: number) {
  const cache = new Map<string, { expires: number; result: PlayUrlResult }>();

  async function resolve(source: string, trackId: string, signal: AbortSignal): Promise<PlayUrlResult> {
    const plugin = registry.get(source);
    if (!plugin || !registry.isEnabled(plugin)) {
      return { playable: false, reason: '这个音源已关闭或不存在' };
    }
    const key = `${source}:${trackId}`;
    const hit = cache.get(key);
    if (hit && hit.expires > Date.now()) return hit.result;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const onAbort = () => controller.abort();
    signal.addEventListener('abort', onAbort);
    try {
      const result = await plugin.getPlayUrl(trackId, { signal: controller.signal });
      cache.set(key, { expires: Date.now() + (result.playable ? 120_000 : 5_000), result });
      return result;
    } catch (error) {
      const reason = controller.signal.aborted ? '获取播放地址超时' : toMessage(error);
      return { playable: false, reason };
    } finally {
      clearTimeout(timer);
      signal.removeEventListener('abort', onAbort);
    }
  }

  return { resolve };
}

export type Playback = ReturnType<typeof createPlayback>;
