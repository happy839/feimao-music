/** 同时问所有已启用音源。单个音源超时或报错，只记一条说明，不影响其他结果。 */

import type { SearchResponse } from '../../../shared/types';
import type { SourcePlugin } from '../plugins/types';
import { toMessage } from '../text';
import { dedupeTracks } from './dedup';

export async function searchAll(
  query: string,
  plugins: SourcePlugin[],
  timeoutMs: number,
): Promise<SearchResponse> {
  const q = query.trim();
  if (!q) return { query: '', tracks: [], sourceErrors: [] };
  if (q.length > 80) {
    return {
      query: q,
      tracks: [],
      sourceErrors: [{ source: 'search', name: '搜索', message: '关键词太长，请缩短到 80 字以内' }],
    };
  }

  const settled = await Promise.all(
    plugins.map(async (plugin) => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const tracks = await Promise.race([
          plugin.search(q, { signal: controller.signal }),
          new Promise<never>((_, reject) => {
            controller.signal.addEventListener('abort', () => reject(new Error('请求超时，已跳过该音源')), {
              once: true,
            });
          }),
        ]);
        if (!Array.isArray(tracks)) throw new Error('音源返回了无法识别的结果');
        return { plugin, tracks };
      } catch (error) {
        const message = controller.signal.aborted ? '请求超时，已跳过该音源' : toMessage(error);
        return { plugin, error: message };
      } finally {
        clearTimeout(timer);
      }
    }),
  );

  const mergedInputs = [];
  for (const item of settled) {
    if (!('tracks' in item) || !item.tracks) continue;
    for (const track of item.tracks) {
      mergedInputs.push({
        source: item.plugin.meta.id,
        sourceName: item.plugin.meta.name,
        track,
      });
    }
  }
  const merged = dedupeTracks(mergedInputs);

  return {
    query: q,
    tracks: merged,
    sourceErrors: settled
      .filter((item): item is { plugin: SourcePlugin; error: string } => 'error' in item)
      .map((item) => ({
        source: item.plugin.meta.id,
        name: item.plugin.meta.name,
        message: item.error,
      })),
  };
}
