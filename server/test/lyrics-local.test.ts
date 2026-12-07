import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import { enrichLyricLines, mergeLyricLines, romanizeChinese, romanizeHangul, romanizeKana } from '../../shared/lyrics';
import { attachAccountCookie } from '../src/plugins/netease';
import { openDatabase } from '../src/db';
import { initLocalLibrary, listLocalTracks, localLyrics, scanLocalFolder } from '../src/local/library';
import { renderWav } from '../src/plugins/demo-audio';
import { saveNeteaseCookie, readNeteaseCookie, initNeteaseSession } from '../src/netease/session';
import { rsaHex, weapiForm } from '../src/netease/weapi';

describe('三行歌词和本地曲库', () => {
  it('中文拼音、韩文和假名可以在本地转写，翻译按时间对齐', async () => {
    assert.match(romanizeChinese('晚风邮局'), /wan feng you ju/i);
    assert.equal(romanizeHangul('안녕'), 'annyeong');
    assert.equal(romanizeKana('ねこ'), 'neko');
    const merged = mergeLyricLines(
      [{ time: 0, text: '信箱在风里轻轻响' }, { time: 5, text: '第二行' }],
      [{ time: 0.2, text: 'The mailbox hums' }],
      [],
    );
    assert.equal(merged[0]?.translation, 'The mailbox hums');
    assert.equal(merged[1]?.translation, undefined);
    const enriched = await enrichLyricLines([{ time: 0, text: '你好' }]);
    assert.match(enriched[0]?.romanization ?? '', /ni hao/i);
  });

  it('登录 cookie 只附加在普通播放和歌词请求上', () => {
    const cookie = 'MUSIC_U=test';
    assert.match(attachAccountCookie('/song/url?id=1', cookie), /cookie=/);
    assert.match(attachAccountCookie('/lyric?id=1', cookie), /cookie=/);
    assert.equal(attachAccountCookie('/search?keywords=a', cookie), '/search?keywords=a');
    assert.equal(attachAccountCookie('/unblock?id=1', cookie), '/unblock?id=1');
    assert.equal(attachAccountCookie('/song/url/v1?id=1', cookie), '/song/url/v1?id=1');
    const form = weapiForm({ type: 1 });
    assert.equal(typeof form.params, 'string');
    assert.equal(rsaHex('a').length, 256);
  });

  it('扫描文件夹时收录音频和同名歌词，忽略其他文件', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'feimao-music-'));
    const data = fs.mkdtempSync(path.join(os.tmpdir(), 'feimao-data-'));
    fs.writeFileSync(path.join(dir, '晚风邮局.wav'), renderWav(3, 1));
    fs.writeFileSync(path.join(dir, '晚风邮局.lrc'), '[00:00.00]信箱在风里轻轻响\n');
    fs.writeFileSync(path.join(dir, '晚风邮局.tr.lrc'), '[00:00.00]The mailbox hums\n');
    fs.writeFileSync(path.join(dir, '说明.txt'), 'ignore');
    const db = openDatabase(data);
    initLocalLibrary(db, data);
    const scanned = await scanLocalFolder(dir);
    assert.equal(scanned.added, 1);
    const tracks = listLocalTracks();
    assert.equal(tracks[0]?.title, '晚风邮局');
    const lines = await localLyrics(tracks[0]?.id ?? '');
    assert.equal(lines[0]?.text, '信箱在风里轻轻响');
    assert.equal(lines[0]?.translation, 'The mailbox hums');
    assert.match(lines[0]?.romanization ?? '', /xin xiang/i);
    initNeteaseSession(data);
    saveNeteaseCookie('MUSIC_U=abc');
    assert.equal(readNeteaseCookie(), 'MUSIC_U=abc');
    const raw = fs.readFileSync(path.join(data, 'netease.session'));
    assert.equal(raw.includes(Buffer.from('MUSIC_U=abc')), false);
    db.close();
  });
});
