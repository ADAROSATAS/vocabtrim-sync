const test = require("node:test");
const assert = require("node:assert/strict");
const VT = require("./load-modules.cjs");

test("手动上传以一个完整快照为单位", async () => {
  const previous = globalThis.VOCABTRIM_SYNC_ADAPTER;
  let uploaded = null;
  globalThis.VOCABTRIM_SYNC_ADAPTER = {
    async upload(snapshot) { uploaded = snapshot; },
    async download() { return null; }
  };
  try {
    const expected = VT.snapshot.createSnapshot({
      lists: [
        { id: "a", name: "A.json", records: [{ word: "a" }], shape: { kind: "array" }, statuses: ["keep"], cursor: 0, updatedAt: "2026-08-01" },
        { id: "b", name: "B.json", records: [{ word: "b" }], shape: { kind: "array" }, statuses: ["crossed"], cursor: 0, updatedAt: "2026-08-01" }
      ],
      settings: { keepDuration: 60, crossDuration: 205, defaultDetails: false }
    }, 123);
    const service = VT.syncService.create({ getSnapshot: () => expected, replaceSnapshot() {} });
    await service.uploadAll();
    assert.equal(uploaded, expected);
    assert.equal(uploaded.lists.length, 2);
    assert.deepEqual(uploaded.lists.map((list) => list.statuses[0]), ["keep", "crossed"]);
  } finally {
    if (previous === undefined) delete globalThis.VOCABTRIM_SYNC_ADAPTER;
    else globalThis.VOCABTRIM_SYNC_ADAPTER = previous;
  }
});
