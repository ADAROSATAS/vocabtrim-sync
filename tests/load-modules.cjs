const path = require("node:path");
const root = path.resolve(__dirname, "..");
const files = [
  "src/js/namespace.js",
  "src/js/config.js",
  "src/js/core/utils.js",
  "src/js/model/wordlist.js",
  "src/js/model/snapshot.js",
  "src/js/storage/local-store.js",
  "src/js/sync/key-store.js",
  "src/js/sync/adapter.js",
  "src/js/sync/service.js",
  "src/js/state/store.js",
  "src/js/domain/list-operations.js",
  "src/js/ui/view.js"
];
for (const file of files) require(path.join(root, file));
module.exports = globalThis.Vocabtrim;
