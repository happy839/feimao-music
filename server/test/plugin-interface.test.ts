import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, describe, it } from 'node:test';
import { buildApp } from '../src/app';
import { createDemoPlugin } from '../src/plugins/demo';
import { isPublicHttpUrl } from '../src/plugins/http';
import { parseLrc } from '../src/plugins/lrc';
import { createKuwoPlugin, decodeKuwoText, isOrdinaryPlayable, parseSingleQuoted } from '../src/plugins/kuwo';
import { createNeteasePlugin } from '../src/plugins/netease';
import type { PluginMeta, SourcePlugin } from '../src/plugins/types';
import { searchAll } from '../src/services/search';

const methods = ['search', 'getPlayUrl', 'getLyric', 'getCover', 'getPlaylist'] as const;

function tempDir(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'feimao-'));
}

function stub(meta: PluginMeta, impl: Partial<SourcePlugin> = {}): SourcePlugin {
  return {
    meta,
    search: async () => [],
    getPlayUrl: async () => ({ playable: false, reason: '无' }),
    getLyric: async () => [],
    getCover: async () => null,
    getPlaylist: async () => null,
    ...impl,
  };
}

const signal = AbortSignal.timeout(2000);

describe('插件接口', () => {
  it('演示音源实现全部方法，并能搜索、出歌词、给出可播放地址', async () => {
    const plugin = createDemoPlugin();
    for (const name of methods) assert.equal(typeof plugin[name], 'function');
    const found = await plugin.search('晚风', { signal });
    assert.equal(found[0]?.sourceTrackId, 'fm-night');
    assert.equal(found[0]?.playable, true);
    const cat = await plugin.search('飞猫', { signal });
    assert.equal(cat[0]?.title, '橘猫步进');
    const play = await plugin.getPlayUrl('fm-night', { signal });
    assert.equal(play.playable, true);
    assert.equal(play.url, 'internal://demo/fm-night');
    const lyrics = await plugin.getLyric('fm-night', { signal });
    assert.ok(lyrics.length >= 2);
    assert.ok(lyrics[1].time > lyrics[0].time);
    const playlist = await plugin.getPlaylist('demo-night', { signal });
    assert.equal(playlist?.tracks.length, 3);
    assert.equal(await plugin.getCover('fm-night', { signal }), null);
  });

  it('某个音源抛错或超时时，其他音源的结果仍然返回', async () => {
    const broken = stub(
      {
        id: 'broken',
        name: '坏音源',
        stability: 'unstable',
        configured: true,
        defaultEnabled: true,
        description: '',
        stabilityNote: '',
      },
      { search: async () => Promise.reject(new Error('接口挂了')) },
    );
    const slow = stub(
      {
        id: 'slow',
        name: '慢音源',
        stability: 'unstable',
        configured: true,
        defaultEnabled: true,
        description: '',
        stabilityNote: '',
      },
      {
        search: (_query, ctx) =>
          new Promise((resolve, reject) => {
            const timer = setTimeout(() => resolve([]), 5000);
            ctx.signal.addEventListener('abort', () => {
              clearTimeout(timer);
              reject(new Error('aborted'));
            });
          }),
      },
    );
    const started = Date.now();
    const result = await searchAll('晚风', [createDemoPlugin(), broken, slow], 80);
    assert.ok(Date.now() - started < 2000);
    assert.ok(result.tracks.some((track) => track.title === '晚风邮局'));
    assert.deepEqual(
      result.sourceErrors.map((item) => item.source).sort(),
      ['broken', 'slow'],
    );
    assert.match(result.sourceErrors.find((item) => item.source === 'slow')?.message ?? '', /超时/);
  });

  it('网易云只请求普通歌曲地址，空地址和试听都不可播放', async () => {
    const calls: string[] = [];
    const fetchImpl: typeof fetch = async (input) => {
      const url = String(input);
      calls.push(url);
      if (url.includes('freeTrial')) {
        return Response.json({ data: [{ id: 1, url: 'https://music.example/trial.mp3', freeTrialInfo: { end: 30 } }] });
      }
      if (url.endsWith('id=2')) return Response.json({ data: [{ id: 2, url: 'https://music.example/full.mp3' }] });
      return Response.json({ data: [{ id: 1, url: null }] });
    };
    const plugin = createNeteasePlugin({ baseUrl: 'http://netease.local', fetchImpl });
    for (const name of methods) assert.equal(typeof plugin[name], 'function');
    const missing = await plugin.getPlayUrl('1', { signal });
    const trialPlugin = createNeteasePlugin({
      baseUrl: 'http://netease.local',
      fetchImpl: async (input) => {
        calls.push(String(input));
        return Response.json({ data: [{ url: 'https://music.example/trial.mp3', freeTrialInfo: { end: 30 } }] });
      },
    });
    const trialResult = await trialPlugin.getPlayUrl('8', { signal });
    const okPlugin = createNeteasePlugin({
      baseUrl: 'http://netease.local',
      fetchImpl: async (input) => {
        calls.push(String(input));
        return Response.json({ data: [{ url: 'https://music.example/full.mp3', freeTrialInfo: null }] });
      },
    });
    const ok = await okPlugin.getPlayUrl('2', { signal });
    assert.equal(missing.playable, false);
    assert.equal(trialResult.playable, false);
    assert.equal(ok.playable, true);
    assert.ok(calls.every((url) => url.includes('/song/url?id=') && !url.includes('/v1') && !/unlock|unblock/i.test(url)));
    assert.equal(calls.filter((url) => url.endsWith('id=1')).length, 1);
  });

  it('网易云歌词和搜索按社区接口的普通字段解析', async () => {
    const plugin = createNeteasePlugin({
      baseUrl: 'http://netease.local',
      fetchImpl: async (input) => {
        const url = String(input);
        if (url.includes('/search')) {
          return Response.json({
            result: { songs: [{ id: 7, name: '晚风邮局', artists: [{ name: '林小北' }], album: { name: '城市夜航' }, duration: 40000 }] },
          });
        }
        if (url.includes('/lyric')) return Response.json({ lrc: { lyric: '[00:00.00]信箱在风里轻轻响\n[00:05.00]我把今天折成一张纸' } });
        if (url.includes('/playlist')) {
          return Response.json({ playlist: { name: '测试歌单', tracks: [{ id: 7, name: '晚风邮局', artists: [{ name: '林小北' }] }] } });
        }
        return Response.json({ songs: [{ al: { picUrl: 'https://img.example/a.jpg' } }] });
      },
    });
    const found = await plugin.search('晚风', { signal });
    assert.equal(found[0]?.artist, '林小北');
    assert.equal(found[0]?.playable, null);
    const lyrics = await plugin.getLyric('7', { signal });
    assert.equal(lyrics[1]?.text, '我把今天折成一张纸');
    assert.equal(parseLrc('[00:01]一行')[0]?.time, 1);
    const playlist = await plugin.getPlaylist('7', { signal });
    assert.equal(playlist?.name, '测试歌单');
    assert.equal(await plugin.getCover('7', { signal }), 'https://img.example/a.jpg');
  });

  it('酷狗付费曲目不会去要播放地址，免费曲目只请求普通 mp3', async () => {
    const calls: string[] = [];
    const paid = createKuwoPlugin({
      fetchImpl: async (input) => {
        const url = String(input);
        calls.push(url);
        if (url.includes('anti.s')) throw new Error('付费曲目不应该请求播放地址');
        return new Response(
          "{'abslist':[{'PAY':'1','tpay':'0','fpay':'0','svip_preview':'0','ONLINE':'1','SONGNAME':'会员歌'}]}",
          { status: 200 },
        );
      },
    });
    const denied = await paid.getPlayUrl('42', { signal });
    assert.equal(denied.playable, false);
    assert.match(denied.reason ?? '', /付费|会员/);
    assert.ok(calls.every((url) => !url.includes('anti.s')));

    const freeCalls: string[] = [];
    const free = createKuwoPlugin({
      fetchImpl: async (input) => {
        const url = String(input);
        freeCalls.push(url);
        if (url.includes('anti.s')) return new Response('https://cdn.example.com/a.mp3');
        return new Response(
          "{'abslist':[{'PAY':'0','tpay':'0','fpay':'0','svip_preview':'0','ONLINE':'1','DC_TARGETID':'42','SONGNAME':'晚风邮局','ARTIST':'林小北','DURATION':'40','web_artistpic_short':'120/a.jpg'}]}",
        );
      },
    });
    const allowed = await free.getPlayUrl('42', { signal });
    assert.equal(allowed.playable, true);
    assert.equal(allowed.url, 'https://cdn.example.com/a.mp3');
    const playCall = freeCalls.find((url) => url.includes('anti.s')) ?? '';
    assert.match(playCall, /format=mp3/);
    assert.doesNotMatch(playCall, /br=|flac|ape|unlock/i);
    assert.equal(isOrdinaryPlayable({ pay: '0', tpay: '0', fpay: '0', svip: '0', online: '1' }), true);
    assert.equal(isOrdinaryPlayable({ pay: '1', tpay: '0', fpay: '0', svip: '0', online: '1' }), false);
    const parsed = parseSingleQuoted("{'abslist':[{'NAME':'晚风'}]}") as { abslist: { NAME: string }[] };
    assert.equal(parsed.abslist[0].NAME, '晚风');
    assert.equal(decodeKuwoText('周杰伦\\u0026五月天'), '周杰伦&五月天');
    assert.equal(decodeKuwoText('周杰伦\\\\u0026五月天'), '周杰伦&五月天');
  });

  it('拒绝内网和本机音频地址', () => {
    assert.equal(isPublicHttpUrl('https://music.example/a.mp3'), true);
    assert.equal(isPublicHttpUrl('http://127.0.0.1/a.mp3'), false);
    assert.equal(isPublicHttpUrl('http://10.0.0.8/a.mp3'), false);
    assert.equal(isPublicHttpUrl('http://localhost/a.mp3'), false);
    assert.equal(isPublicHttpUrl('file:///tmp/a.mp3'), false);
  });

  it('演示曲可以通过接口播放，内网地址会被拒绝', async () => {
    const dir = tempDir();
    const evil = stub(
      {
        id: 'evil',
        name: '坏',
        stability: 'unstable',
        configured: true,
        defaultEnabled: true,
        description: '',
        stabilityNote: '',
      },
      { getPlayUrl: async () => ({ playable: true, url: 'http://127.0.0.1/secret.mp3' }) },
    );
    const app = await buildApp({ dataDir: dir, plugins: [createDemoPlugin(), evil], logger: false });
    after(() => {
      fs.rmSync(dir, { recursive: true, force: true });
    });
    try {
      const playback = await app.inject({ method: 'GET', url: '/api/playback?source=demo&trackId=fm-night' });
      assert.equal(playback.statusCode, 200);
      const body = playback.json() as { playable: boolean; streamUrl: string };
      assert.equal(body.playable, true);
      const audio = await app.inject({ method: 'GET', url: body.streamUrl });
      assert.equal(audio.statusCode, 200);
      assert.equal(audio.rawPayload.subarray(0, 4).toString(), 'RIFF');
      const ranged = await app.inject({
        method: 'GET',
        url: '/api/stream?source=demo&trackId=fm-night',
        headers: { range: 'bytes=0-15' },
      });
      assert.equal(ranged.statusCode, 206);
      assert.equal(ranged.rawPayload.length, 16);
      const blocked = await app.inject({ method: 'GET', url: '/api/playback?source=evil&trackId=1' });
      assert.equal(blocked.statusCode, 422);
      const search = await app.inject({ method: 'GET', url: '/api/search?q=' + encodeURIComponent('晚风') });
      const found = search.json() as { tracks: { title: string }[]; sourceErrors: unknown[] };
      assert.equal(found.tracks[0]?.title, '晚风邮局');
      const cover = await app.inject({ method: 'GET', url: '/api/cover?source=demo&trackId=fm-night' });
      assert.equal(cover.statusCode, 200);
      assert.match(String(cover.headers['content-type']), /png/);
      assert.equal(cover.headers['x-feimao-cover'], 'fallback');
      assert.equal(cover.rawPayload.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
    } finally {
      await app.close();
    }
  });
});
