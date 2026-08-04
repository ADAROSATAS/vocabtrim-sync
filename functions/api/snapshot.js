const CURRENT_OBJECT_KEY = "snapshots/current.json";
const PREVIOUS_OBJECT_KEY = "snapshots/previous.json";
const MAX_SNAPSHOT_BYTES = 24 * 1024 * 1024;
const R2_RETRY_ATTEMPTS = 3;
const encoder = new TextEncoder();

function isTransientR2Error(error) {
  const message = String(error && error.message ? error.message : error || "");
  return /Network connection lost|daemonDown|connection reset|temporarily unavailable/i.test(message);
}

function wait(milliseconds) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

async function retryR2(operation) {
  let lastError;
  for (let attempt = 0; attempt < R2_RETRY_ATTEMPTS; attempt += 1) {
    try {
      return await operation(attempt);
    } catch (error) {
      lastError = error;
      if (!isTransientR2Error(error) || attempt === R2_RETRY_ATTEMPTS - 1) throw error;
      await wait(150 * (2 ** attempt));
    }
  }
  throw lastError;
}

function baseHeaders() {
  return new Headers({
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff"
  });
}

function jsonResponse(body, status = 200, extraHeaders) {
  const headers = baseHeaders();
  headers.set("Content-Type", "application/json; charset=utf-8");
  if (extraHeaders) {
    for (const [name, value] of Object.entries(extraHeaders)) {
      if (value !== undefined && value !== null) headers.set(name, String(value));
    }
  }
  return new Response(JSON.stringify(body), { status, headers });
}

function isObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function validateSnapshot(snapshot) {
  if (!isObject(snapshot)) return "快照顶层必须是对象";
  if (snapshot.format !== "vocabtrim-snapshot") return "快照格式不正确";
  if (snapshot.schemaVersion !== 1) return "快照版本不受支持";
  if (!Array.isArray(snapshot.lists)) return "快照缺少词表数组";
  if (snapshot.lists.length > 1000) return "词表数量过多";
  if (!isObject(snapshot.settings)) return "快照缺少设置";
  if (!Number.isFinite(Number(snapshot.savedAt)) || Number(snapshot.savedAt) <= 0) return "快照保存时间不正确";

  for (const list of snapshot.lists) {
    if (!isObject(list)) return "词表结构不正确";
    if (typeof list.id !== "string" || !list.id.trim()) return "词表缺少 ID";
    if (typeof list.name !== "string" || !list.name.trim()) return "词表缺少名称";
    if (!Array.isArray(list.records) || !Array.isArray(list.statuses)) return "词表记录或标记不正确";
    if (list.records.length !== list.statuses.length) return "词表记录与标记数量不一致";
    if (!list.statuses.every((status) => status === "" || status === "keep" || status === "crossed")) {
      return "词表包含未知标记";
    }
    if (!Number.isInteger(list.cursor) || list.cursor < 0 || list.cursor > Math.max(list.records.length - 1, 0)) {
      return "词表游标不正确";
    }
    if (!isObject(list.shape)) return "词表格式信息不正确";
    if (typeof list.updatedAt !== "string") return "词表更新时间不正确";
  }
  return "";
}

async function secretMatches(provided, expected) {
  if (!provided || !expected) return false;
  const [providedHash, expectedHash] = await Promise.all([
    crypto.subtle.digest("SHA-256", encoder.encode(provided)),
    crypto.subtle.digest("SHA-256", encoder.encode(expected))
  ]);
  if (typeof crypto.subtle.timingSafeEqual === "function") {
    return crypto.subtle.timingSafeEqual(providedHash, expectedHash);
  }
  const left = new Uint8Array(providedHash);
  const right = new Uint8Array(expectedHash);
  let difference = 0;
  for (let index = 0; index < left.length; index += 1) difference |= left[index] ^ right[index];
  return difference === 0;
}

async function isAuthorized(request, expectedSecret) {
  const authorization = request.headers.get("Authorization") || "";
  const match = authorization.match(/^Bearer\s+(.+)$/i);
  return secretMatches(match ? match[1] : "", expectedSecret || "");
}

function conditionalHeaders(request) {
  const ifMatch = request.headers.get("If-Match");
  if (ifMatch) return new Headers({ "If-Match": ifMatch });
  if (request.headers.get("If-None-Match") === "*") return new Headers({ "If-None-Match": "*" });
  return null;
}

async function readAndValidateSnapshot(request) {
  const contentType = request.headers.get("Content-Type") || "";
  if (!/^application\/json(?:\s*;|$)/i.test(contentType)) {
    return { error: jsonResponse({ code: "UNSUPPORTED_MEDIA_TYPE", message: "只接受 JSON 数据" }, 415) };
  }
  const declaredLength = Number(request.headers.get("Content-Length"));
  if (Number.isFinite(declaredLength) && declaredLength > MAX_SNAPSHOT_BYTES) {
    return { error: jsonResponse({ code: "SNAPSHOT_TOO_LARGE", message: "快照超过 24 MiB 限制" }, 413) };
  }

  let raw;
  try {
    raw = await request.text();
  } catch (error) {
    return { error: jsonResponse({ code: "INVALID_SNAPSHOT", message: "无法读取上传数据" }, 400) };
  }
  if (encoder.encode(raw).byteLength > MAX_SNAPSHOT_BYTES) {
    return { error: jsonResponse({ code: "SNAPSHOT_TOO_LARGE", message: "快照超过 24 MiB 限制" }, 413) };
  }

  let snapshot;
  try {
    snapshot = JSON.parse(raw);
  } catch (error) {
    return { error: jsonResponse({ code: "INVALID_SNAPSHOT", message: "上传内容不是有效 JSON" }, 400) };
  }
  const validationError = validateSnapshot(snapshot);
  if (validationError) {
    return { error: jsonResponse({ code: "INVALID_SNAPSHOT", message: validationError }, 400) };
  }
  return { snapshot, serialized: JSON.stringify(snapshot) };
}

async function downloadSnapshot(bucket) {
  const object = await bucket.get(CURRENT_OBJECT_KEY);
  if (!object) {
    return jsonResponse({ code: "NO_SNAPSHOT", message: "云端还没有同步数据" }, 404);
  }
  const headers = baseHeaders();
  object.writeHttpMetadata(headers);
  headers.set("Content-Type", "application/json; charset=utf-8");
  headers.set("ETag", object.httpEtag);
  headers.set("Last-Modified", object.uploaded.toUTCString());
  headers.set("Content-Length", String(object.size));
  return new Response(object.body, { status: 200, headers });
}

async function backupCurrent(bucket, current) {
  if (!current) return true;
  try {
    await retryR2(async (attempt) => {
      const source = attempt === 0 ? current : await bucket.get(CURRENT_OBJECT_KEY);
      if (!source) return;
      const bytes = await source.arrayBuffer();
      await bucket.put(PREVIOUS_OBJECT_KEY, bytes, {
        httpMetadata: {
          contentType: "application/json; charset=utf-8",
          cacheControl: "no-store"
        },
        customMetadata: {
          sourceEtag: source.etag,
          backedUpAt: new Date().toISOString()
        }
      });
    });
    return true;
  } catch (error) {
    console.warn("vocabtrim previous snapshot backup failed; continuing upload", error);
    return false;
  }
}

async function putCurrentWithRecovery(bucket, value, options, savedAt) {
  let lastError;
  for (let attempt = 0; attempt < R2_RETRY_ATTEMPTS; attempt += 1) {
    try {
      const result = await bucket.put(CURRENT_OBJECT_KEY, value, options);
      if (result) return result;
      const observed = await bucket.head(CURRENT_OBJECT_KEY);
      if (observed && observed.customMetadata && observed.customMetadata.savedAt === String(savedAt)) {
        return observed;
      }
      return null;
    } catch (error) {
      lastError = error;
      if (!isTransientR2Error(error)) throw error;
      try {
        const observed = await bucket.head(CURRENT_OBJECT_KEY);
        if (observed && observed.customMetadata && observed.customMetadata.savedAt === String(savedAt)) {
          return observed;
        }
      } catch (headError) {
        if (!isTransientR2Error(headError)) throw headError;
      }
      if (attempt === R2_RETRY_ATTEMPTS - 1) throw error;
      await wait(150 * (2 ** attempt));
    }
  }
  throw lastError;
}

async function uploadSnapshot(request, env, bucket) {
  if (!env.VOCABTRIM_UPLOAD_KEY) {
    return jsonResponse({ code: "SYNC_NOT_CONFIGURED", message: "上传密钥尚未配置" }, 503);
  }
  if (!(await isAuthorized(request, env.VOCABTRIM_UPLOAD_KEY))) {
    return jsonResponse({ code: "UNAUTHORIZED", message: "上传密钥不正确" }, 401, {
      "WWW-Authenticate": "Bearer"
    });
  }

  const force = new URL(request.url).searchParams.get("force") === "1";
  const conditions = force ? null : conditionalHeaders(request);
  if (!force && !conditions) {
    return jsonResponse({ code: "PRECONDITION_REQUIRED", message: "上传必须携带云端版本条件" }, 428);
  }

  const parsed = await readAndValidateSnapshot(request);
  if (parsed.error) return parsed.error;

  const current = await retryR2(() => bucket.get(CURRENT_OBJECT_KEY));
  await backupCurrent(bucket, current);

  const putOptions = {
    httpMetadata: {
      contentType: "application/json; charset=utf-8",
      cacheControl: "no-store"
    },
    customMetadata: {
      savedAt: String(parsed.snapshot.savedAt),
      uploadedAt: new Date().toISOString()
    }
  };
  if (conditions) putOptions.onlyIf = conditions;

  const result = await putCurrentWithRecovery(bucket, parsed.serialized, putOptions, parsed.snapshot.savedAt);
  if (!result) {
    return jsonResponse({
      code: "SYNC_CONFLICT",
      message: "云端数据已被其他设备更新",
      currentEtag: current ? current.httpEtag : null
    }, 409);
  }

  return jsonResponse({
    ok: true,
    etag: result.httpEtag,
    updatedAt: result.uploaded.toISOString(),
    size: result.size
  }, 200, { "ETag": result.httpEtag });
}

export async function onRequest(context) {
  const { request, env } = context;
  const bucket = env && env.VOCABTRIM_DATA;
  if (!bucket) {
    return jsonResponse({ code: "SYNC_NOT_CONFIGURED", message: "R2 存储尚未绑定" }, 503);
  }

  try {
    if (request.method === "GET") return await downloadSnapshot(bucket);
    if (request.method === "PUT") return await uploadSnapshot(request, env, bucket);
    if (request.method === "OPTIONS") {
      const headers = baseHeaders();
      headers.set("Allow", "GET, PUT, OPTIONS");
      return new Response(null, { status: 204, headers });
    }
    return jsonResponse({ code: "METHOD_NOT_ALLOWED", message: "不支持这个请求方法" }, 405, {
      "Allow": "GET, PUT, OPTIONS"
    });
  } catch (error) {
    console.error("vocabtrim sync function failed", error);
    return jsonResponse({ code: "INTERNAL_ERROR", message: "同步服务暂时不可用" }, 500);
  }
}
