const CURRENT_OBJECT_KEY = "snapshots/current.json";
const MAX_SNAPSHOT_BYTES = 24 * 1024 * 1024;
const encoder = new TextEncoder();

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
  if (request.headers.get("If-None-Match") === "*") {
    return new Headers({ "If-None-Match": "*" });
  }
  return null;
}

function validateUploadRequest(request) {
  const contentType = request.headers.get("Content-Type") || "";
  if (!/^application\/json(?:\s*;|$)/i.test(contentType)) {
    return jsonResponse({ code: "UNSUPPORTED_MEDIA_TYPE", message: "只接受 JSON 数据" }, 415);
  }

  const declaredLength = Number(request.headers.get("Content-Length"));
  if (Number.isFinite(declaredLength) && declaredLength > MAX_SNAPSHOT_BYTES) {
    return jsonResponse({ code: "SNAPSHOT_TOO_LARGE", message: "快照超过 24 MiB 限制" }, 413);
  }
  if (!request.body) {
    return jsonResponse({ code: "INVALID_SNAPSHOT", message: "上传内容为空" }, 400);
  }
  return null;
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

  const requestError = validateUploadRequest(request);
  if (requestError) return requestError;

  const current = await bucket.head(CURRENT_OBJECT_KEY);
  const uploadId = crypto.randomUUID();
  const putOptions = {
    httpMetadata: {
      contentType: "application/json; charset=utf-8",
      cacheControl: "no-store"
    },
    customMetadata: {
      uploadId,
      uploadedAt: new Date().toISOString()
    }
  };
  if (conditions) putOptions.onlyIf = conditions;

  let result;
  try {
    // 关键：不再 request.text()、JSON.parse()、JSON.stringify()，
    // 而是把浏览器请求体直接流式写入 R2。
    result = await bucket.put(CURRENT_OBJECT_KEY, request.body, putOptions);
  } catch (error) {
    // 某些连接错误发生在 R2 已写入、但响应尚未返回之后。
    // 用本次 uploadId 检查，避免把实际成功误报为失败。
    try {
      const observed = await bucket.head(CURRENT_OBJECT_KEY);
      if (observed && observed.customMetadata && observed.customMetadata.uploadId === uploadId) {
        result = observed;
      }
    } catch (headError) {
      console.warn("vocabtrim upload verification failed", headError);
    }

    if (!result) {
      console.error("vocabtrim streaming upload failed", error);
      return jsonResponse({
        code: "UPLOAD_RETRYABLE",
        message: "上传连接中断，请再点一次上传同步"
      }, 503);
    }
  }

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
