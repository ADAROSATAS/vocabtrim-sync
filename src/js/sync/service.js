(function defineSyncService(root) {
  "use strict";
  const VT = root.Vocabtrim;

  function createSyncService(options) {
    const getSnapshot = options.getSnapshot;
    const replaceSnapshot = options.replaceSnapshot;

    async function uploadAll() {
      const snapshot = getSnapshot();
      await VT.syncAdapter.resolveAdapter().upload(snapshot);
      return snapshot;
    }

    async function downloadAll() {
      const raw = await VT.syncAdapter.resolveAdapter().download();
      const snapshot = VT.snapshot.normalizeSnapshot(raw);
      if (!snapshot) throw new Error("下载的数据不是有效的 Vocabtrim 快照");
      replaceSnapshot(snapshot);
      return snapshot;
    }

    return Object.freeze({ uploadAll, downloadAll });
  }

  VT.syncService = Object.freeze({ create: createSyncService });
})(typeof globalThis !== "undefined" ? globalThis : window);
