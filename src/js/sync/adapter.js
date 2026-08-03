(function defineSyncAdapter(root) {
  "use strict";
  const VT = root.Vocabtrim;
  const DEFAULT_ENDPOINT = "/api/snapshot";

  function createError(message, code) {
    const error = new Error(message);
    error.code = code || "SYNC_ERROR";
    return error;
  }

  function endpoint() {
    const custom = typeof root.VOCABTRIM_SYNC_ENDPOINT === "string"
      ? root.VOCABTRIM_SYNC_ENDPOINT.trim()
      : "";
    return custom || DEFAULT_ENDPOINT;
  }

  function assertAvailable() {
    if (root.location && root.location.protocol === "file:") {
      throw createError("同步功能需要通过已部署的网址使用", "FILE_PROTOCOL");
    }
    if (typeof root.fetch !== "function") {
      throw createError("当前浏览器不支持同步功能", "FETCH_UNAVAILABLE");
    }
  }

  function responseHeader(response, name) {
    return response && response.headers && typeof response.headers.get === "function"
      ? response.headers.get(name)
      : null;
  }

  async function readResponseData(response) {
    const contentType = responseHeader(response, "content-type") || "";
    try {
      if (/application\/json/i.test(contentType) && typeof response.json === "function") {
        return await response.json();
      }
      if (typeof response.text === "function") {
        const text = await response.text();
        if (!text) return null;
        try { return JSON.parse(text); } catch (error) { return { message: text }; }
      }
    } catch (error) {
      return null;
    }
    return null;
  }

  function messageForResponse(response, data, fallback) {
    const code = data && data.code;
    const messages = {
      NO_SNAPSHOT: "云端还没有可下载的数据",
      SYNC_NOT_CONFIGURED: "同步服务尚未完成部署配置",
      UNAUTHORIZED: "上传密钥不正确",
      INVALID_SNAPSHOT: "词表数据无法通过云端校验",
      SNAPSHOT_TOO_LARGE: "词表数据过大，无法上传",
      PRECONDITION_REQUIRED: "缺少云端版本信息，请先下载同步",
      SYNC_CONFLICT: "云端数据已被其他设备更新"
    };
    if (code && messages[code]) return messages[code];
    if (data && typeof data.message === "string" && data.message.trim()) return data.message.trim();
    if (response && response.status === 413) return messages.SNAPSHOT_TOO_LARGE;
    if (response && response.status === 503) return messages.SYNC_NOT_CONFIGURED;
    return fallback;
  }

  function promptForUploadKey(retry) {
    if (typeof root.prompt !== "function") {
      throw createError("当前环境无法输入上传密钥", "PROMPT_UNAVAILABLE");
    }
    const value = root.prompt(retry ? "上传密钥不正确，请重新输入" : "请输入上传密钥");
    if (value === null || !String(value).trim()) {
      throw createError("已取消上传同步", "UPLOAD_CANCELLED");
    }
    return String(value).trim();
  }

  function forceEndpoint(value) {
    return value + (value.includes("?") ? "&" : "?") + "force=1";
  }

  function snapshotSignature(snapshot) {
    if (!snapshot || typeof snapshot !== "object") return "";
    const lists = Array.isArray(snapshot.lists) ? snapshot.lists : [];
    return JSON.stringify({
      savedAt: Number(snapshot.savedAt) || 0,
      lists: lists.map((list) => [
        list && list.id,
        list && list.updatedAt,
        Array.isArray(list && list.records) ? list.records.length : -1,
        Array.isArray(list && list.statuses) ? list.statuses.length : -1
      ])
    });
  }

  function stageDownloadedEtag(snapshot, etag) {
    if (!etag) return;
    const expected = snapshotSignature(snapshot);
    const schedule = typeof root.setTimeout === "function" ? root.setTimeout.bind(root) : setTimeout;
    schedule(() => {
      const data = root.VOCABTRIM_APP && root.VOCABTRIM_APP.store && root.VOCABTRIM_APP.store.data;
      if (data && snapshotSignature(data) === expected) {
        VT.syncKeyStore.setCloudEtag(etag);
      }
    }, 0);
  }

  function createCloudflareAdapter() {
    async function requestUpload(snapshot, uploadKey, options) {
      const requestHeaders = {
        "Accept": "application/json",
        "Authorization": "Bearer " + uploadKey,
        "Content-Type": "application/json"
      };
      if (!options.force) {
        const etag = VT.syncKeyStore.getCloudEtag();
        if (etag) requestHeaders["If-Match"] = etag;
        else requestHeaders["If-None-Match"] = "*";
      }
      let body;
      try {
        body = JSON.stringify(snapshot);
      } catch (error) {
        throw createError("无法生成上传数据", "SERIALIZE_FAILED");
      }
      try {
        return await root.fetch(options.force ? forceEndpoint(endpoint()) : endpoint(), {
          method: "PUT",
          headers: requestHeaders,
          body,
          cache: "no-store",
          credentials: "same-origin"
        });
      } catch (error) {
        throw createError("无法连接同步服务", "NETWORK_ERROR");
      }
    }

    async function upload(snapshot) {
      assertAvailable();
      let uploadKey = VT.syncKeyStore.getUploadKey() || promptForUploadKey(false);
      let response = await requestUpload(snapshot, uploadKey, { force: false });

      if (response.status === 401) {
        VT.syncKeyStore.clearUploadKey();
        uploadKey = promptForUploadKey(true);
        response = await requestUpload(snapshot, uploadKey, { force: false });
      }

      if (response.status === 401) {
        VT.syncKeyStore.clearUploadKey();
        throw createError("上传密钥不正确", "UNAUTHORIZED");
      }

      if (response.status === 409) {
        VT.syncKeyStore.setUploadKey(uploadKey);
        const confirmOverwrite = typeof root.confirm === "function" && root.confirm(
          "云端数据已被其他设备更新。\n\n点击“确定”将用本机数据强制覆盖云端；点击“取消”可先下载同步。"
        );
        if (!confirmOverwrite) {
          throw createError("已取消上传，请先下载同步", "SYNC_CONFLICT");
        }
        response = await requestUpload(snapshot, uploadKey, { force: true });
      }

      const data = await readResponseData(response);
      if (!response.ok) {
        throw createError(
          messageForResponse(response, data, "上传同步失败"),
          data && data.code ? data.code : "UPLOAD_FAILED"
        );
      }

      VT.syncKeyStore.setUploadKey(uploadKey);
      const etag = responseHeader(response, "etag") || (data && data.etag);
      if (etag) VT.syncKeyStore.setCloudEtag(etag);
      return data || { ok: true };
    }

    async function download() {
      assertAvailable();
      let response;
      try {
        response = await root.fetch(endpoint(), {
          method: "GET",
          headers: { "Accept": "application/json" },
          cache: "no-store",
          credentials: "same-origin"
        });
      } catch (error) {
        throw createError("无法连接同步服务", "NETWORK_ERROR");
      }

      const data = await readResponseData(response);
      if (!response.ok) {
        if (response.status === 404) VT.syncKeyStore.clearCloudEtag();
        throw createError(
          messageForResponse(response, data, "下载同步失败"),
          data && data.code ? data.code : "DOWNLOAD_FAILED"
        );
      }
      if (!data || typeof data !== "object") {
        throw createError("下载的数据不是有效的 Vocabtrim 快照", "INVALID_DOWNLOAD");
      }
      stageDownloadedEtag(data, responseHeader(response, "etag"));
      return data;
    }

    return Object.freeze({ upload, download });
  }

  const defaultAdapter = createCloudflareAdapter();

  function resolveAdapter() {
    const custom = root.VOCABTRIM_SYNC_ADAPTER;
    if (custom && typeof custom.upload === "function" && typeof custom.download === "function") return custom;
    return defaultAdapter;
  }

  VT.syncAdapter = Object.freeze({ createCloudflareAdapter, resolveAdapter });
})(typeof globalThis !== "undefined" ? globalThis : window);
