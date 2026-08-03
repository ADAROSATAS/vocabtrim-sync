# 验证记录

本次同步实现完成后执行了以下检查：

- 新增和修改的 JavaScript / MJS 文件全部通过 `node --check`。
- 客户端适配器测试通过：首次密钥输入、长期本地保存、ETag 保存、冲突确认后强制覆盖、401 后重新输入一次。
- Pages Function 模拟测试通过：下载免密、上传必须认证、首次条件写入、ETag 下载、旧版本冲突拒绝、强制覆盖和上一版备份。
- 补丁可对当前 GitHub 基线通过 `git apply --check`。
- 构建脚本会同时生成 `dist/index.html` 与 `dist/vocabtrim-sync.html`，并重新生成 `CHECKSUMS.txt`。

在真实 Cloudflare 环境中的端到端测试，需要账户持有人创建 R2 bucket、设置 R2 binding 和上传 Secret 后进行。
