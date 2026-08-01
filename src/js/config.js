(function defineConfig(root) {
  "use strict";
  const VT = root.Vocabtrim;
  VT.config = Object.freeze({
    snapshotFormat: "vocabtrim-snapshot",
    snapshotSchemaVersion: 1,
    storageKey: "word-sieve.static.v2",
    metadataKey: "word-sieve.static.v2.metadata",
    historyStateKey: "vocabtrimSavedState",
    historyMetadataKey: "vocabtrimSavedMetadata",
    windowNamePrefix: "__VOCABTRIM_STATE__:",
    databaseName: "vocabtrim-storage-v1",
    databaseStore: "app-state",
    databaseRecordKey: "current",
    maxHistoryStateLength: 1500000,
    maxWindowNameLength: 64000000,
    defaultKeepDuration: 60,
    defaultCrossDuration: 205,
    detailsToggleDuration: 220
  });
})(typeof globalThis !== "undefined" ? globalThis : window);
