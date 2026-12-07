import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { moveLyricRole, parseLyricOrder, parseLyricVisibility, reorderVisibleLyric } from '../../shared/lyric-order';

describe('歌词三行顺序', () => {
  it('默认是原文、音译、翻译，坏数据退回默认', () => {
    assert.deepEqual(parseLyricOrder(null), ['original', 'romanization', 'translation']);
    assert.deepEqual(parseLyricOrder('{"no":1}'), ['original', 'romanization', 'translation']);
    assert.deepEqual(parseLyricOrder('["translation","original","romanization"]'), [
      'translation',
      'original',
      'romanization',
    ]);
  });

  it('把翻译或音译拖到最上面时，这一行变成第一行', () => {
    const start = parseLyricOrder(null);
    assert.deepEqual(moveLyricRole(start, 'translation', 0), ['translation', 'original', 'romanization']);
    assert.deepEqual(moveLyricRole(start, 'romanization', 0), ['romanization', 'original', 'translation']);
    assert.deepEqual(moveLyricRole(start, 'original', 0), start);
  });

  it('藏起一行后再拖，只改看得到的行', () => {
    const shown = parseLyricVisibility('{"original":false,"romanization":true,"translation":true}');
    assert.equal(shown.original, false);
    const start = parseLyricOrder(null);
    assert.deepEqual(reorderVisibleLyric(start, shown, 'translation', 0), ['original', 'translation', 'romanization']);
  });
});
