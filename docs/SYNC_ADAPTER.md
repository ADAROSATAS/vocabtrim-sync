# 同步适配器契约

界面的“上传同步”和“下载同步”不会自动同步。每次点击只执行一次完整快照操作。

在应用启动前设置全局适配器：

```html
<script>
window.VOCABTRIM_SYNC_ADAPTER = {
  async upload(snapshot) {
    // 把 snapshot 作为一个整体写入远端。
  },
  async download() {
    // 返回远端保存的完整 snapshot；不要返回单个词表。
  }
};
</script>
```

快照结构：

```json
{
  "format": "vocabtrim-snapshot",
  "schemaVersion": 1,
  "lists": [],
  "settings": {
    "keepDuration": 60,
    "crossDuration": 205,
    "defaultDetails": false
  },
  "savedAt": 1785580000000
}
```

## 约束

- `upload(snapshot)` 必须上传全部词表、全部记录、全部标记、游标和设置。
- `download()` 必须下载同样的完整快照。
- 下载由用户确认后整体覆盖本机数据，不做自动合并。
- 不要在页面加载、编辑、退出词表时调用远端接口。
- 凭据和远端实现只放在适配器中，不应进入 UI、模型或本地存储模块。
