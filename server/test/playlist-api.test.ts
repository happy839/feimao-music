import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import { buildApp } from '../src/app';
import { createDemoPlugin } from '../src/plugins/demo';

function tempDir(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'feimao-playlist-'));
}

describe('歌单接口', () => {
  it('可以新建、改名、加入、去重、移除和删除', async () => {
    const dir = tempDir();
    const app = await buildApp({ dataDir: dir, plugins: [createDemoPlugin()], logger: false });
    try {
      const emptyName = await app.inject({ method: 'POST', url: '/api/playlists', payload: { name: '   ' } });
      assert.equal(emptyName.statusCode, 400);

      const created = await app.inject({ method: 'POST', url: '/api/playlists', payload: { name: ' 夜里 ' } });
      assert.equal(created.statusCode, 201);
      const playlist = created.json().playlist as { id: string; name: string; trackCount: number };
      assert.equal(playlist.name, '夜里');
      assert.equal(playlist.trackCount, 0);

      const renamed = await app.inject({
        method: 'PATCH',
        url: `/api/playlists/${playlist.id}`,
        payload: { name: '晚间歌单' },
      });
      assert.equal(renamed.json().playlist.name, '晚间歌单');

      const track = {
        source: 'demo',
        sourceTrackId: 'fm-night',
        title: '晚风邮局',
        artist: '林小北',
        album: '城市夜航',
        durationMs: 40000,
      };
      const added = await app.inject({
        method: 'POST',
        url: `/api/playlists/${playlist.id}/tracks`,
        payload: track,
      });
      assert.equal(added.statusCode, 201);
      const again = await app.inject({
        method: 'POST',
        url: `/api/playlists/${playlist.id}/tracks`,
        payload: track,
      });
      assert.equal(again.statusCode, 200);
      assert.equal(again.json().duplicate, true);

      const detail = await app.inject({ method: 'GET', url: `/api/playlists/${playlist.id}` });
      const body = detail.json().playlist as { trackCount: number; tracks: { id: string; title: string }[] };
      assert.equal(body.trackCount, 1);
      assert.equal(body.tracks[0].title, '晚风邮局');

      const missing = await app.inject({
        method: 'POST',
        url: '/api/playlists/missing-id/tracks',
        payload: track,
      });
      assert.equal(missing.statusCode, 404);

      const removed = await app.inject({
        method: 'DELETE',
        url: `/api/playlists/${playlist.id}/tracks/${body.tracks[0].id}`,
      });
      assert.equal(removed.statusCode, 200);
      const afterRemove = await app.inject({ method: 'GET', url: `/api/playlists/${playlist.id}` });
      assert.equal(afterRemove.json().playlist.trackCount, 0);

      const deleted = await app.inject({ method: 'DELETE', url: `/api/playlists/${playlist.id}` });
      assert.equal(deleted.statusCode, 200);
      const gone = await app.inject({ method: 'GET', url: `/api/playlists/${playlist.id}` });
      assert.equal(gone.statusCode, 404);
      const list = await app.inject({ method: 'GET', url: '/api/playlists' });
      assert.deepEqual(list.json().playlists, []);
    } finally {
      await app.close();
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('可以关闭演示音源，未配置的网易云不能被打开', async () => {
    const dir = tempDir();
    const netease = (await import('../src/plugins/netease')).createNeteasePlugin({ baseUrl: null });
    const app = await buildApp({
      dataDir: dir,
      plugins: [createDemoPlugin(), netease],
      logger: false,
    });
    try {
      const off = await app.inject({
        method: 'POST',
        url: '/api/sources/demo',
        payload: { enabled: false },
      });
      assert.equal(off.statusCode, 200);
      assert.equal(off.json().source.enabled, false);
      const search = await app.inject({ method: 'GET', url: '/api/search?q=' + encodeURIComponent('晚风') });
      assert.deepEqual(search.json().tracks, []);
      const blocked = await app.inject({
        method: 'POST',
        url: '/api/sources/netease',
        payload: { enabled: true },
      });
      assert.equal(blocked.statusCode, 400);
    } finally {
      await app.close();
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
