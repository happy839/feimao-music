import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import { buildApp } from '../src/app';
import { createDefaultPlugins } from '../src/plugins/registry';

describe('默认音源', () => {
  it('不注册演示、网易云和酷狗', () => {
    const ids = createDefaultPlugins().map((plugin) => plugin.meta.id);
    assert.deepEqual(ids, []);
  });

  it('新安装的接口里没有网易云登录，音源列表只有本地', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'feimao-default-'));
    const app = await buildApp({ dataDir: dir, plugins: createDefaultPlugins(), logger: false });
    try {
      const sources = await app.inject({ method: 'GET', url: '/api/sources' });
      const ids = (sources.json().sources as { id: string }[]).map((item) => item.id);
      assert.deepEqual(ids, ['local']);
      const login = await app.inject({ method: 'POST', url: '/api/netease/qr/start' });
      assert.equal(login.statusCode, 404);
    } finally {
      await app.close();
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
