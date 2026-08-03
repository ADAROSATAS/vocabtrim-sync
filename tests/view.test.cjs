const test = require("node:test");
const assert = require("node:assert/strict");
const VT = require("./load-modules.cjs");

test("列表页左侧显示标题，右侧按顺序显示三个数据入口", () => {
  const store = VT.store.create(VT.snapshot.createEmptySnapshot());
  const html = VT.view.render(store.data, store.ui);

  for (const label of ["词表速筛", "上传同步", "下载同步", "本地导入", "暂无词表"]) {
    assert.match(html, new RegExp(label));
  }

  assert.ok(html.indexOf("词表速筛") < html.indexOf("上传同步"));
  assert.ok(html.indexOf("上传同步") < html.indexOf("下载同步"));
  assert.ok(html.indexOf("下载同步") < html.indexOf("本地导入"));
});

test("工作区保留原有操作文字", () => {
  const store = VT.store.create({
    lists: [{ id: "a", name: "A.json", records: [{ word: "allot" }], shape: { kind: "array" }, statuses: [""], cursor: 0, updatedAt: "" }],
    settings: { keepDuration: 60, crossDuration: 205, defaultDetails: false },
    savedAt: 0
  });
  store.ui.screen = "workspace";
  store.ui.listId = "a";
  const html = VT.view.render(store.data, store.ui);
  for (const label of ["退出", "更多", "产出新词表", "下个", "上个", "音义", "去除", "保留"]) assert.match(html, new RegExp(label));
});
