const test = require("node:test");
const assert = require("node:assert/strict");
const VT = require("./load-modules.cjs");

test("浏览器拒绝访问 Web Storage 时仍可启动和保存", async () => {
  const environment = {
    get localStorage() { throw new DOMException("denied", "SecurityError"); },
    get sessionStorage() { throw new DOMException("denied", "SecurityError"); },
    get indexedDB() { throw new DOMException("denied", "SecurityError"); },
    history: null,
    name: ""
  };
  const store = VT.localStore.create(environment);
  const snapshot = store.loadSync();
  assert.equal(snapshot.format, "vocabtrim-snapshot");
  assert.deepEqual(snapshot.lists, []);
  assert.doesNotThrow(() => store.save(snapshot));
  await assert.rejects(store.loadAsync());
});
