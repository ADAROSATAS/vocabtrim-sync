const test = require("node:test");
const assert = require("node:assert/strict");
const VT = require("./load-modules.cjs");

test("旧版保存数据可迁移到带版本的完整快照", () => {
  const legacy = {
    lists: [{ id: "a", name: "A.json", records: [{ word: "allot" }], statuses: ["keep"], cursor: 0 }],
    settings: { keepDuration: 61, crossDuration: 203, defaultDetails: true },
    savedAt: 123
  };
  const snapshot = VT.snapshot.normalizeSnapshot(legacy);
  assert.equal(snapshot.format, "vocabtrim-snapshot");
  assert.equal(snapshot.schemaVersion, 1);
  assert.equal(snapshot.lists[0].statuses[0], "keep");
  assert.equal(snapshot.settings.keepDuration, 60);
  assert.equal(snapshot.settings.crossDuration, 205);
  assert.equal(snapshot.settings.defaultDetails, true);
});

test("完整快照包含全部词表和设置，往返后等价", () => {
  const data = {
    lists: [
      { id: "a", name: "A.json", records: [{ word: "a" }], shape: { kind: "array" }, statuses: ["keep"], cursor: 0, updatedAt: "2026-01-01" },
      { id: "b", name: "B.json", records: [{ word: "b" }], shape: { kind: "array" }, statuses: ["crossed"], cursor: 0, updatedAt: "2026-01-02" }
    ],
    settings: { keepDuration: 60, crossDuration: 205, defaultDetails: false }
  };
  const snapshot = VT.snapshot.createSnapshot(data, 456);
  const restored = VT.snapshot.normalizeSnapshot(JSON.stringify(snapshot));
  assert.equal(restored.lists.length, 2);
  assert.deepEqual(restored.settings, data.settings);
  assert.equal(restored.savedAt, 456);
});
