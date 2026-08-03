# 同步协议

## 原则

同步是手动触发的完整快照传输。客户端不轮询、不监听远端、不做逐词表或逐词合并。

## 接口

### 下载

```http
GET /api/snapshot
Accept: application/json
```

- 不需要密钥。
- 成功返回 `200`、完整快照和 `ETag`。
- 云端尚无数据返回 `404 NO_SNAPSHOT`。
- 客户端仅在用户确认并真正应用下载内容后保存该 `ETag`。

### 普通上传

```http
PUT /api/snapshot
Authorization: Bearer <长期上传密钥>
Content-Type: application/json
If-Match: "<上次下载或上传得到的 etag>"
```

从未见过云端版本的设备使用：

```http
If-None-Match: *
```

- 密钥错误返回 `401 UNAUTHORIZED`。
- 云端版本发生变化返回 `409 SYNC_CONFLICT`。
- 缺少版本条件返回 `428 PRECONDITION_REQUIRED`。
- 成功返回新的 `ETag`。

### 强制上传

```http
PUT /api/snapshot?force=1
Authorization: Bearer <长期上传密钥>
Content-Type: application/json
```

只在用户看到冲突提示并明确确认后调用。强制上传仍然必须通过密钥验证。

## 客户端凭据

上传密钥和云端 ETag 分开存储：

```text
vocabtrim.upload-key.v1
vocabtrim.cloud-etag.v1
```

它们不属于词表快照，不会随上传或下载传输。

首次上传要求输入密钥；成功后保存在当前设备。收到 `401` 时删除旧密钥并允许重新输入一次。

## R2 对象

```text
snapshots/current.json
snapshots/previous.json
```

每次写入当前对象之前，服务端将原当前对象复制为上一版备份。应用不提供远程删除接口。

## 快照限制

服务端接受 `vocabtrim-snapshot` schema version 1，并限制为 24 MiB。服务端校验：

- 顶层格式和版本；
- 词表、设置和保存时间；
- 每个词表的记录、标记、游标和格式信息；
- `records` 与 `statuses` 数量一致；
- 标记只允许空值、`keep`、`crossed`。
