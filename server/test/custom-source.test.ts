import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import { buildApp } from '../src/app';
import { demoHttpExample } from '../src/custom/examples';
import { asText, fillTemplate, getByPath, readDuration } from '../src/custom/mapping';
import { createCustomPlugin } from '../src/custom/plugin';
import type { CustomSourceConfig } from '../../shared/types';
import { createDemoPlugin } from '../src/plugins/demo';

const signal = AbortSignal.timeout(2000);

function config(partial: Partial<CustomSourceConfig> = {}): CustomSourceConfig {
  return {
    id: 'c-testsrc',
    name: '测试音源',
    enabled: true,
    baseUrl: 'http://music.example',
    headers: {},
    search: {
      method: 'GET',
      path: '/search?q={keyword}&page={page}',
      listPath: 'result.songs',
      idPath: 'id',
      titlePath: 'name',
      artistPath: 'artists',
      albumPath: 'album.name',
      durationPath: 'duration',
      durationUnit: 's',
    },
    getPlayUrl: {
      method: 'GET',
      path: '/song/url?id={id}',
      urlPath: 'data.0.url',
    },
    ...partial,
  };
}

describe('自定义音源映射', () => {
  it('按点号和数组下标取值，并把秒换算成毫秒', () => {
    const payload = { result: { songs: [{ id: 7 }] }, data: [{ url: 'https://cdn.example/a.mp3' }] };
    assert.equal(getByPath(payload, 'result.songs.0.id'), 7);
    assert.equal(getByPath(payload, 'data.0.url'), 'https://cdn.example/a.mp3');
    assert.equal(asText([{ name: '林小北' }, { name: '南风' }]), '林小北、南风');
    assert.equal(readDuration('40', 's'), 40000);
    assert.equal(fillTemplate('/search?q={keyword}&page={page}', { keyword: '晚风 邮局', page: '1' }, true), '/search?q=%E6%99%9A%E9%A3%8E%20%E9%82%AE%E5%B1%80&page=1');
  });

  it('按配置解析搜索结果，空播放地址不再请求别的接口', async () => {
    const calls: string[] = [];
    const plugin = createCustomPlugin(config(), {
      fetchImpl: async (input) => {
        const url = String(input);
        calls.push(url);
        if (url.includes('/search')) {
          return Response.json({
            result: {
              songs: [
                {
                  id: '7',
                  name: '晚风邮局',
                  artists: [{ name: '林小北' }],
                  album: { name: '城市夜航' },
                  duration: 40,
                },
              ],
            },
          });
        }
        return Response.json({ data: [{ url: '' }] });
      },
    });
    const found = await plugin.search('晚风', { signal });
    assert.equal(found[0]?.title, '晚风邮局');
    assert.equal(found[0]?.artist, '林小北');
    assert.equal(found[0]?.album, '城市夜航');
    assert.equal(found[0]?.durationMs, 40000);
    assert.match(calls[0] ?? '', /q=%E6%99%9A%E9%A3%8E/);
    assert.match(calls[0] ?? '', /page=1/);
    const play = await plugin.getPlayUrl('7', { signal });
    assert.equal(play.playable, false);
    assert.match(play.reason ?? '', /没有返回可播放地址/);
    assert.equal(calls.length, 2);
    assert.ok(calls.every((url) => !/unlock|unblock|\/song\/url\/v1/i.test(url)));
  });

  it('带解锁字样的路径不会发出请求，没填的歌词能力直接为空', async () => {
    const calls: string[] = [];
    const plugin = createCustomPlugin(
      config({
        getPlayUrl: { method: 'GET', path: '/unblock?id={id}', urlPath: 'url' },
        getLyric: undefined,
      }),
      {
        fetchImpl: async () => {
          calls.push('no');
          return Response.json({});
        },
      },
    );
    const play = await plugin.getPlayUrl('1', { signal });
    assert.equal(play.playable, false);
    assert.match(play.reason ?? '', /解锁/);
    assert.deepEqual(await plugin.getLyric('1', { signal }), []);
    assert.equal(calls.length, 0);
  });

  it('可以保存、导出，测试连接失败时给出说明，搜索仍保留其他音源', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'feimao-custom-'));
    const app = await buildApp({ dataDir: dir, plugins: [createDemoPlugin()], logger: false, selfBaseUrl: 'http://127.0.0.1:3780' });
    try {
      const created = await app.inject({
        method: 'POST',
        url: '/api/custom-sources',
        payload: config({ baseUrl: 'http://127.0.0.1:1', enabled: true }),
      });
      assert.equal(created.statusCode, 201);
      const listed = await app.inject({ method: 'GET', url: '/api/custom-sources' });
      assert.equal(listed.json().sources.length, 1);
      const exported = await app.inject({ method: 'GET', url: '/api/custom-sources/export' });
      assert.equal(exported.json().sources[0].name, '测试音源');
      const tested = await app.inject({
        method: 'POST',
        url: '/api/custom-sources/test',
        payload: {
          keyword: '晚风',
          config: config({
            baseUrl: 'http://127.0.0.1:1',
            search: { method: 'GET', path: '/unblock?q={keyword}', listPath: 'list' },
          }),
        },
      });
      assert.equal(tested.statusCode, 200);
      assert.equal(tested.json().ok, false);
      assert.match(tested.json().error, /解锁/);
      const demo = await app.inject({ method: 'GET', url: '/api/open/demo/search?keyword=' + encodeURIComponent('晚风') });
      assert.equal(demo.json().list[0].title, '晚风邮局');
      const search = await app.inject({ method: 'GET', url: '/api/search?q=' + encodeURIComponent('晚风') });
      const body = search.json() as { tracks: { title: string }[]; sourceErrors: { source: string }[] };
      assert.ok(body.tracks.some((track) => track.title === '晚风邮局'));
      assert.ok(body.sourceErrors.some((item) => item.source === 'c-testsrc'));
      const removed = await app.inject({ method: 'DELETE', url: '/api/custom-sources/c-testsrc' });
      assert.equal(removed.statusCode, 200);
      assert.equal(demoHttpExample('http://127.0.0.1:3780').search?.listPath, 'list');
    } finally {
      await app.close();
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
