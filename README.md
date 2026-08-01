# vocabtrim-sync 开发基础

这是基于 `vocabtrim-instant` 整理出的模块化基础，目标是继续开发“手动、全量、个人使用”的多端同步。

## 直接使用

打开预构建文件：

```text
dist/vocabtrim-sync.html
```

未配置远端适配器时，原有本地功能可以正常使用；点击“上传同步”或“下载同步”会提示同步服务尚未配置。

## 开发

```bash
npm test
npm run build
npm run serve
```

然后访问 `http://localhost:4173/`。项目没有第三方运行时依赖，也不需要安装前端框架。

## 重要设计

- 不自动同步。
- 上传和下载都以一个完整快照为单位。
- 不区分词表，不做逐词合并。
- 下载经确认后整体覆盖本地全部词表。
- 列表页左上角依次提供“上传同步”“下载同步”“本地导入”三个同款按钮；其余界面沿用原有结构、样式和文字。
- 继续读取原项目的本地数据。

同步接入见 [`docs/SYNC_ADAPTER.md`](docs/SYNC_ADAPTER.md) 和 [`examples/sync-adapter.template.js`](examples/sync-adapter.template.js)，模块边界见 [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md)，验证结果见 [`docs/VALIDATION.md`](docs/VALIDATION.md)。

## 上游

整理依据：`https://github.com/ADAROSATAS/vocabtrim-instant` 的 `vocabtrim-instant.html`。仓库在整理时未见明确许可证文件；在许可证或授权关系明确前，建议仅用于个人开发，不公开再分发。
