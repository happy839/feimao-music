const { inflateDict } = require('./dict-pack.cjs');

exports.default = async function beforePack() {
  inflateDict();
};
