/** 打包前把 kuromoji 的 gzip 词典换成原始字节，让安装包压缩得更小。运行时仍能读。 */

const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');

const dictDir = path.join(__dirname, '..', 'node_modules', 'kuromoji', 'dict');
const backupDir = path.join(__dirname, '..', '.dict-backup');

function inflateDict() {
  if (!fs.existsSync(dictDir)) return;
  fs.mkdirSync(backupDir, { recursive: true });
  for (const name of fs.readdirSync(dictDir)) {
    if (!name.endsWith('.dat.gz')) continue;
    const src = path.join(dictDir, name);
    const data = fs.readFileSync(src);
    if (data.length < 2 || data[0] !== 0x1f || data[1] !== 0x8b) continue;
    const bak = path.join(backupDir, name);
    if (!fs.existsSync(bak)) fs.writeFileSync(bak, data);
    fs.writeFileSync(src, zlib.gunzipSync(data));
  }
}

function restoreDict() {
  if (!fs.existsSync(backupDir)) return;
  for (const name of fs.readdirSync(backupDir)) {
    const dest = path.join(dictDir, name);
    if (fs.existsSync(dest)) fs.copyFileSync(path.join(backupDir, name), dest);
  }
  fs.rmSync(backupDir, { recursive: true, force: true });
}

module.exports = { inflateDict, restoreDict };
