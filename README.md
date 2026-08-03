# vocabtrim-sync

基于 `vocabtrim-instant` 整理并实现的个人多端词表工具。

## 同步行为

- 不自动同步，也不在后台同步。
- “上传同步”一次上传全部词表、记录、标记、游标和设置。
- “下载同步”一次下载完整快照，经确认后覆盖本机全部词表。
- 下载无需密钥；上传使用一把长期固定的个人密钥。
- 多台设备共用同一把上传密钥，不登记设备。
- 使用 R2 ETag 检查云端版本，避免旧设备直接覆盖新数据。
- 冲突时由用户选择取消并先下载，或明确强制覆盖。
- 云端保留当前快照和上传前的一个备份。

## 运行方式

本地功能仍可直接使用预构建文件：

```text
dist/vocabtrim-sync.html
```

同步功能必须通过部署后的 HTTP/HTTPS 网址使用；`file://` 打开的单文件不会尝试连接云端。

## 开发

```bash
npm test
npm run build
npm run serve
```

构建会同时生成：

```text
dist/index.html
dist/vocabtrim-sync.html
```

`dist/index.html` 用于 Cloudflare Pages，`dist/vocabtrim-sync.html` 保留单文件使用方式。

本地模拟 Cloudflare Pages Functions：

```bash
cp .dev.vars.example .dev.vars
# 编辑 .dev.vars，填写本地上传密钥
npm run dev:cloudflare
```

## 云端结构

- Cloudflare Pages：托管前端。
- Pages Function：`functions/api/snapshot.js`。
- R2 binding：`VOCABTRIM_DATA`。
- 上传 Secret：`VOCABTRIM_UPLOAD_KEY`。
- R2 当前对象：`snapshots/current.json`。
- R2 上一版备份：`snapshots/previous.json`。

详细协议见 [`docs/SYNC_PROTOCOL.md`](docs/SYNC_PROTOCOL.md)，部署步骤见 [`docs/CLOUDFLARE_DEPLOYMENT.md`](docs/CLOUDFLARE_DEPLOYMENT.md)。

## 隐私边界

按照当前设计，下载接口不要求密钥。因此，只要知道部署地址，就可能读取云端完整快照。上传和强制覆盖始终需要正确的上传密钥。

## 上游

整理依据为 `ADAROSATAS/vocabtrim-instant`。仓库在整理时未见明确许可证文件；在许可证或授权关系明确前，建议仅用于个人开发，不公开再分发。
