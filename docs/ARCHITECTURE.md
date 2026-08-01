# 架构

## 数据流

```text
UI / Controller
      │
      ├── Store：持久数据与界面状态分离
      │
      ├── Snapshot Model：唯一的完整同步边界
      │
      ├── Local Store：localStorage / sessionStorage / history / window.name / IndexedDB
      │
      └── Sync Service → Sync Adapter → 未来的远端服务
```

## 模块职责

- `model/wordlist.js`：词表导入、导出、词头和释义解析。
- `model/snapshot.js`：完整快照、版本、旧数据迁移和元数据。
- `storage/local-store.js`：所有本地持久化细节。
- `sync/adapter.js`：远端实现的唯一替换点。
- `sync/service.js`：只允许手动上传全部或下载全部。
- `state/store.js`：`data` 与 `ui` 两套状态。
- `domain/list-operations.js`：副本、产出、排序等纯业务操作。
- `ui/view.js`：保持现有 HTML 结构与文字。
- `app/controller.js`：事件委托、动画时序和业务编排。

## 兼容性

继续读取原项目使用的 `word-sieve.static.v2` 存储键和旧版无版本 JSON。新保存内容会补充 `format` 与 `schemaVersion`。IndexedDB 也兼容旧的 `{ serialized, savedAt }` 记录。
