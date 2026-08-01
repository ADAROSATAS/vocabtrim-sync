const test = require("node:test");
const assert = require("node:assert/strict");
const VT = require("./load-modules.cjs");

test("支持数组、包装对象和 NDJSON 词表", () => {
  assert.equal(VT.wordList.parseWordList('[{"word":"a"}]').shape.kind, "array");
  assert.equal(VT.wordList.parseWordList('{"words":[{"word":"a"}]}').shape.kind, "wrapper");
  assert.equal(VT.wordList.parseWordList('{"word":"a"}\n{"word":"b"}\n').shape.kind, "ndjson");
});

test("产出词表只保留明确标记为保留的词", () => {
  const source = {
    id: "source",
    name: "IELTS.json",
    records: [{ word: "a" }, { word: "b" }, { word: "c" }],
    shape: { kind: "array" },
    statuses: ["keep", "crossed", ""],
    cursor: 0,
    updatedAt: ""
  };
  const output = VT.listOperations.produceList([source], source);
  assert.deepEqual(output.records, [{ word: "a" }]);
  assert.equal(output.name, "IELTS-新.json");
});
