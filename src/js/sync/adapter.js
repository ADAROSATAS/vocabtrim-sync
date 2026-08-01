(function defineSyncAdapter(root) {
  "use strict";
  const VT = root.Vocabtrim;

  function createUnconfiguredAdapter() {
    return Object.freeze({
      async upload() {
        throw new Error("同步服务尚未配置");
      },
      async download() {
        throw new Error("同步服务尚未配置");
      }
    });
  }

  function resolveAdapter() {
    const custom = root.VOCABTRIM_SYNC_ADAPTER;
    if (custom && typeof custom.upload === "function" && typeof custom.download === "function") return custom;
    return createUnconfiguredAdapter();
  }

  VT.syncAdapter = Object.freeze({ createUnconfiguredAdapter, resolveAdapter });
})(typeof globalThis !== "undefined" ? globalThis : window);
