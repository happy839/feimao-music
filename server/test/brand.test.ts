import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';

const root = path.resolve(import.meta.dirname, '../..');

function read(relative: string): string {
  return fs.readFileSync(path.join(root, relative), 'utf8');
}

describe('飞猫音乐名称', () => {
  it('界面、清单和包名使用约定的名字', () => {
    const html = read('client/index.html');
    const manifest = JSON.parse(read('client/public/manifest.webmanifest')) as {
      name: string;
      short_name: string;
    };
    const rootPackage = JSON.parse(read('package.json')) as { name: string };
    const serverPackage = JSON.parse(read('server/package.json')) as { name: string };
    const clientPackage = JSON.parse(read('client/package.json')) as { name: string };
    assert.match(html, /<title>飞猫音乐<\/title>/);
    assert.equal(manifest.name, '飞猫音乐');
    assert.equal(manifest.short_name, '飞猫音乐');
    assert.equal(rootPackage.name, 'feimao');
    assert.equal(serverPackage.name, 'feimao-server');
    assert.equal(clientPackage.name, 'feimao-client');
    for (const file of ['client/index.html', 'client/public/manifest.webmanifest', 'package.json']) {
      assert.equal(read(file).includes('飞猫播放器'), false, file);
    }
  });
});
