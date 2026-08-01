(function defineSnapshotModel(root) {
  "use strict";
  const VT = root.Vocabtrim;
  const config = VT.config;
  const { isObject, parseJSON, normalizeDuration, clone } = VT.utils;
  const { normalizeList } = VT.wordList;

  function createEmptySnapshot() {
    return {
      format: config.snapshotFormat,
      schemaVersion: config.snapshotSchemaVersion,
      lists: [],
      settings: {
        keepDuration: config.defaultKeepDuration,
        crossDuration: config.defaultCrossDuration,
        defaultDetails: false
      },
      savedAt: 0
    };
  }

  function normalizeSnapshot(value) {
    const saved = parseJSON(value);
    if (!isObject(saved)) return null;
    const settings = isObject(saved.settings) ? saved.settings : {};
    const snapshot = createEmptySnapshot();
    snapshot.lists = Array.isArray(saved.lists) ? saved.lists.map(normalizeList).filter(Boolean) : [];
    snapshot.settings = {
      keepDuration: normalizeDuration(settings.keepDuration, config.defaultKeepDuration),
      crossDuration: normalizeDuration(settings.crossDuration, config.defaultCrossDuration),
      defaultDetails: settings.defaultDetails === true
    };
    snapshot.savedAt = Number.isFinite(Number(saved.savedAt)) ? Number(saved.savedAt) : 0;
    return snapshot;
  }

  function createSnapshot(dataState, savedAt) {
    const timestamp = Number.isFinite(Number(savedAt)) ? Number(savedAt) : Date.now();
    return {
      format: config.snapshotFormat,
      schemaVersion: config.snapshotSchemaVersion,
      lists: clone(dataState.lists),
      settings: clone(dataState.settings),
      savedAt: timestamp
    };
  }

  function createMetadata(snapshot) {
    return {
      format: config.snapshotFormat + "-metadata",
      schemaVersion: config.snapshotSchemaVersion,
      lists: snapshot.lists.map((list) => ({
        id: list.id,
        name: list.name,
        statuses: list.statuses,
        cursor: list.cursor,
        updatedAt: list.updatedAt
      })),
      settings: clone(snapshot.settings),
      savedAt: snapshot.savedAt
    };
  }

  function applyMetadata(snapshot, metadataValue) {
    const metadata = parseJSON(metadataValue);
    if (!snapshot || !isObject(metadata) || !Array.isArray(metadata.lists)) return snapshot;
    if (Number(metadata.savedAt) < Number(snapshot.savedAt)) return snapshot;
    const byId = new Map(snapshot.lists.map((list) => [list.id, list]));
    const lists = metadata.lists.map((item) => {
      if (!isObject(item) || !byId.has(item.id)) return null;
      const list = byId.get(item.id);
      list.name = typeof item.name === "string" && item.name.trim() ? item.name.trim() : list.name;
      list.statuses = list.records.map((_, index) => item.statuses && (item.statuses[index] === "keep" || item.statuses[index] === "crossed") ? item.statuses[index] : "");
      list.cursor = Math.max(0, Math.min(Number.isInteger(item.cursor) ? item.cursor : 0, Math.max(list.records.length - 1, 0)));
      list.updatedAt = typeof item.updatedAt === "string" && item.updatedAt ? item.updatedAt : list.updatedAt;
      return list;
    }).filter(Boolean);
    const normalized = normalizeSnapshot({
      lists,
      settings: metadata.settings || snapshot.settings,
      savedAt: Number(metadata.savedAt) || snapshot.savedAt
    });
    return normalized || snapshot;
  }

  function isNewer(candidate, current) {
    if (!candidate) return false;
    if (!current) return true;
    if (candidate.savedAt !== current.savedAt) return candidate.savedAt > current.savedAt;
    if (candidate.lists.length !== current.lists.length) return candidate.lists.length > current.lists.length;
    const candidateRecords = candidate.lists.reduce((sum, list) => sum + list.records.length, 0);
    const currentRecords = current.lists.reduce((sum, list) => sum + list.records.length, 0);
    return candidateRecords > currentRecords;
  }

  VT.snapshot = Object.freeze({
    createEmptySnapshot,
    normalizeSnapshot,
    createSnapshot,
    createMetadata,
    applyMetadata,
    isNewer
  });
})(typeof globalThis !== "undefined" ? globalThis : window);
