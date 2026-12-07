import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { dedupeTracks } from '../src/services/dedup';
import { normalizeText } from '../src/text';
import type { SourceTrack } from '../src/plugins/types';

function track(partial: Partial<SourceTrack> & Pick<SourceTrack, 'title' | 'artist'>): SourceTrack {
  return {
    sourceTrackId: partial.sourceTrackId ?? '1',
    title: partial.title,
    artist: partial.artist,
    album: partial.album ?? '',
    durationMs: partial.durationMs ?? 1000,
    playable: partial.playable === undefined ? null : partial.playable,
    unavailableReason: partial.unavailableReason,
  };
}

describe('去重', () => {
  it('忽略空格、标点和全角半角', () => {
    assert.equal(normalizeText('晚风 邮局'), normalizeText('晚风邮局'));
    assert.equal(normalizeText('晚风（Live）'), normalizeText('晚风(Live)'));
  });

  it('歌名和歌手相同的结果合并，并优先可播放音源', () => {
    const merged = dedupeTracks([
      {
        source: 'kuwo',
        sourceName: '酷狗',
        track: track({
          sourceTrackId: '9',
          title: '晚风 邮局',
          artist: '林小北',
          playable: false,
          unavailableReason: '会员',
          durationMs: 1000,
        }),
      },
      {
        source: 'demo',
        sourceName: '演示',
        track: track({
          sourceTrackId: 'fm-night',
          title: '晚风邮局',
          artist: '林小北',
          album: '城市夜航',
          playable: true,
          durationMs: 40000,
        }),
      },
    ]);
    assert.equal(merged.length, 1);
    assert.equal(merged[0].title, '晚风 邮局');
    assert.equal(merged[0].album, '城市夜航');
    assert.equal(merged[0].durationMs, 40000);
    assert.equal(merged[0].sources[0].source, 'demo');
    assert.equal(merged[0].sources[1].playable, false);
    assert.equal(merged[0].sources[1].unavailableReason, '会员');
    assert.equal(merged[0].coverSource, 'demo');
  });

  it('歌手不同则不合并，空歌名丢弃', () => {
    const merged = dedupeTracks([
      { source: 'demo', sourceName: '演示', track: track({ title: '晚风邮局', artist: '林小北' }) },
      { source: 'kuwo', sourceName: '酷狗', track: track({ title: '晚风邮局', artist: '别人', sourceTrackId: '2' }) },
      { source: 'kuwo', sourceName: '酷狗', track: track({ title: '   ', artist: '林小北', sourceTrackId: '3' }) },
    ]);
    assert.equal(merged.length, 2);
  });
});
