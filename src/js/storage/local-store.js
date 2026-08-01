(function defineLocalStore(root) {
  "use strict";
  const VT = root.Vocabtrim;
  const config = VT.config;
  const snapshotModel = VT.snapshot;

  function safeProperty(object, key) {
    try { return object && object[key]; } catch (error) { return null; }
  }

  function safeGet(storage, key) {
    try { return storage && storage.getItem(key); } catch (error) { return null; }
  }

  function safeSet(storage, key, value) {
    try { storage && storage.setItem(key, value); return true; } catch (error) { return false; }
  }

  function createLocalStore(environment) {
    const env = environment || root;
    let databasePromise = null;
    let databaseUnavailable = false;
    let pendingDatabaseRecord = null;
    let databaseWriteInFlight = false;

    function loadSync() {
      const candidates = [];
      const collect = (value) => {
        const candidate = snapshotModel.normalizeSnapshot(value);
        if (candidate) candidates.push(candidate);
      };
      const localStorage = safeProperty(env, "localStorage");
      const sessionStorage = safeProperty(env, "sessionStorage");
      collect(safeGet(localStorage, config.storageKey));
      collect(safeGet(sessionStorage, config.storageKey));
      try {
        const state = env.history && env.history.state;
        collect(state && state[config.historyStateKey]);
      } catch (error) { /* unavailable */ }
      try {
        if (typeof env.name === "string" && env.name.indexOf(config.windowNamePrefix) === 0) {
          collect(env.name.slice(config.windowNamePrefix.length));
        }
      } catch (error) { /* unavailable */ }
      const newest = candidates.reduce((best, candidate) => snapshotModel.isNewer(candidate, best) ? candidate : best, null) || snapshotModel.createEmptySnapshot();
      const metadataCandidates = [
        safeGet(localStorage, config.metadataKey),
        safeGet(sessionStorage, config.metadataKey)
      ];
      try {
        const state = env.history && env.history.state;
        if (state && state[config.historyMetadataKey]) metadataCandidates.push(state[config.historyMetadataKey]);
      } catch (error) { /* unavailable */ }
      return metadataCandidates.reduce((value, metadata) => snapshotModel.applyMetadata(value, metadata), newest);
    }

    function openDatabase() {
      if (databaseUnavailable) return Promise.reject(new Error("IndexedDB unavailable"));
      if (databasePromise) return databasePromise;
      databasePromise = new Promise((resolve, reject) => {
        let request;
        try {
          const indexedDB = safeProperty(env, "indexedDB");
          if (!indexedDB || typeof indexedDB.open !== "function") throw new Error("IndexedDB unavailable");
          request = indexedDB.open(config.databaseName, 1);
        } catch (error) {
          reject(error);
          return;
        }
        request.onupgradeneeded = () => {
          const database = request.result;
          if (!database.objectStoreNames.contains(config.databaseStore)) database.createObjectStore(config.databaseStore);
        };
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error || new Error("IndexedDB open failed"));
        request.onblocked = () => reject(new Error("IndexedDB blocked"));
      }).catch((error) => {
        databaseUnavailable = true;
        databasePromise = null;
        throw error;
      });
      return databasePromise;
    }

    function readDatabase() {
      return openDatabase().then((database) => new Promise((resolve, reject) => {
        let request;
        try {
          const transaction = database.transaction(config.databaseStore, "readonly");
          request = transaction.objectStore(config.databaseStore).get(config.databaseRecordKey);
        } catch (error) { reject(error); return; }
        request.onsuccess = () => {
          const record = request.result;
          resolve(snapshotModel.normalizeSnapshot(record && typeof record.serialized === "string" ? record.serialized : record));
        };
        request.onerror = () => reject(request.error || new Error("IndexedDB read failed"));
      }));
    }

    function writeDatabase(record) {
      return openDatabase().then((database) => new Promise((resolve, reject) => {
        let transaction;
        try {
          transaction = database.transaction(config.databaseStore, "readwrite");
          transaction.objectStore(config.databaseStore).put(record, config.databaseRecordKey);
        } catch (error) { reject(error); return; }
        transaction.oncomplete = resolve;
        transaction.onerror = () => reject(transaction.error || new Error("IndexedDB write failed"));
        transaction.onabort = () => reject(transaction.error || new Error("IndexedDB write aborted"));
      }));
    }

    function flushDatabaseQueue() {
      if (databaseWriteInFlight || !pendingDatabaseRecord) return;
      databaseWriteInFlight = true;
      const record = pendingDatabaseRecord;
      pendingDatabaseRecord = null;
      writeDatabase(record).catch(() => {}).finally(() => {
        databaseWriteInFlight = false;
        flushDatabaseQueue();
      });
    }

    function save(snapshot) {
      const serialized = JSON.stringify(snapshot);
      const metadata = JSON.stringify(snapshotModel.createMetadata(snapshot));
      const localStorage = safeProperty(env, "localStorage");
      const sessionStorage = safeProperty(env, "sessionStorage");
      safeSet(localStorage, config.storageKey, serialized);
      safeSet(localStorage, config.metadataKey, metadata);
      safeSet(sessionStorage, config.storageKey, serialized);
      safeSet(sessionStorage, config.metadataKey, metadata);
      try {
        const state = Object.assign({}, env.history && env.history.state);
        if (serialized.length <= config.maxHistoryStateLength) state[config.historyStateKey] = snapshot;
        state[config.historyMetadataKey] = snapshotModel.createMetadata(snapshot);
        env.history && env.history.replaceState(state, "");
      } catch (error) { /* unavailable */ }
      try {
        const windowNameValue = config.windowNamePrefix + serialized;
        if (windowNameValue.length <= config.maxWindowNameLength) env.name = windowNameValue;
      } catch (error) { /* unavailable */ }
      pendingDatabaseRecord = snapshot;
      flushDatabaseQueue();
      return snapshot;
    }

    return Object.freeze({ loadSync, loadAsync: readDatabase, save });
  }

  VT.localStore = Object.freeze({ create: createLocalStore });
})(typeof globalThis !== "undefined" ? globalThis : window);
