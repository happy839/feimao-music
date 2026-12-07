/** 安装包只留简体中文和英文，并还原开发用的 gzip 词典。 */

const fs = require('node:fs');
const path = require('node:path');
const { restoreDict } = require('./dict-pack.cjs');

const KEEP = new Set(['en-US.pak', 'zh-CN.pak']);

exports.default = async function afterPack(context) {
  const locales = path.join(context.appOutDir, 'locales');
  if (fs.existsSync(locales)) {
    for (const name of fs.readdirSync(locales)) {
      if (!KEEP.has(name)) fs.rmSync(path.join(locales, name));
    }
  }
  for (const name of ['vk_swiftshader.dll', 'vk_swiftshader_icd.json']) {
    const file = path.join(context.appOutDir, name);
    if (fs.existsSync(file)) fs.rmSync(file);
  }
  restoreDict();
};
