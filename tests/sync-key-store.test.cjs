const test = require("node:test");
const assert = require("node:assert/strict");
const VT = require("./load-modules.cjs");

function createMemoryStorage() {
  const values = new Map();
  return {
    getItem(key) { return values.has(key) ? values.get(key) : null; },
    setItem(key, value) { values.set(key, String(value)); },
    removeItem(key) { values.delete(key); }
  };
}

test("上传密钥与云端 ETag 独立保存在设备本地", () => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: createMemoryStorage()
  });
  try {
    VT.syncKeyStore.setUploadKey("  fixed-key  ");
    VT.syncKeyStore.setCloudEtag('"etag-1"');
    assert.equal(VT.syncKeyStore.getUploadKey(), "fixed-key");
    assert.equal(VT.syncKeyStore.getCloudEtag(), '"etag-1"');
    VT.syncKeyStore.clearUploadKey();
    assert.equal(VT.syncKeyStore.getUploadKey(), "");
    assert.equal(VT.syncKeyStore.getCloudEtag(), '"etag-1"');
  } finally {
    if (previous) Object.defineProperty(globalThis, "localStorage", previous);
    else delete globalThis.localStorage;
  }
});
