# 同步适配器

默认适配器已经连接同源接口 `/api/snapshot`，无需再注入模板适配器。

模块职责：

- `src/js/sync/key-store.js`：保存设备本地的上传密钥和云端 ETag。
- `src/js/sync/adapter.js`：执行 GET/PUT、密钥重试、冲突确认和错误转换。
- `src/js/sync/service.js`：继续以一个完整快照为单位调用适配器。
- `functions/api/snapshot.js`：验证上传密钥，校验快照，并读写 R2。

为测试或特殊部署保留了自定义覆盖入口：

```js
window.VOCABTRIM_SYNC_ADAPTER = {
  async upload(snapshot) {},
  async download() {}
};
```

也可以在应用启动前设置不同的同源或跨源接口：

```js
window.VOCABTRIM_SYNC_ENDPOINT = "/another/snapshot-endpoint";
```

跨源接口需要由服务端自行正确配置 CORS；标准部署不需要该设置。
