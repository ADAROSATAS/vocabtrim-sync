# Cloudflare 部署清单

代码已经包含同步实现，但首次上线仍需在你自己的 Cloudflare 账户中完成资源创建和 Secret 设置。

## 需要的资源

1. 一个 Cloudflare Pages 项目，名称建议为 `vocabtrim-sync`。
2. 一个 R2 bucket，名称为 `vocabtrim-sync-data`。
3. Pages Function 的 R2 binding：
   - Variable name：`VOCABTRIM_DATA`
   - R2 bucket：`vocabtrim-sync-data`
4. 一个加密 Secret：
   - Name：`VOCABTRIM_UPLOAD_KEY`
   - Value：你准备长期使用的上传密码或口令。

仓库中的 `wrangler.jsonc` 已声明输出目录和 R2 binding 名称，但真实 Cloudflare 资源与 Secret 仍由账户持有人创建。

## Git 集成时的构建配置

```text
Build command: npm run build
Build output directory: dist
Root directory: /
```

部署完成后，通过 Pages 提供的 HTTPS 地址使用同步。不要用本地 `file://` 页面测试云端同步。

## 本地测试

复制示例 Secret 文件：

```bash
cp .dev.vars.example .dev.vars
```

填写密钥后运行：

```bash
npm run dev:cloudflare
```

`.dev.vars` 已被 `.gitignore` 排除，真实密钥不要提交到 GitHub。

## 安全说明

- 上传密钥只保存在 Cloudflare Secret 和各设备浏览器本地。
- 密钥不写入源码、Wrangler 配置、R2 快照或 URL。
- 下载按当前产品要求公开免密。
- 怀疑密钥泄露时，只需替换 `VOCABTRIM_UPLOAD_KEY`；各设备下次上传会重新询问。
