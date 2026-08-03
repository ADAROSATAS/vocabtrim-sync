(function defineSyncKeyStore(root) {
  "use strict";
  const VT = root.Vocabtrim;
  const UPLOAD_KEY_STORAGE_KEY = "vocabtrim.upload-key.v1";
  const CLOUD_ETAG_STORAGE_KEY = "vocabtrim.cloud-etag.v1";

  function storage() {
    try {
      return root.localStorage || null;
    } catch (error) {
      return null;
    }
  }

  function read(key) {
    try {
      const value = storage() && storage().getItem(key);
      return typeof value === "string" ? value : "";
    } catch (error) {
      return "";
    }
  }

  function write(key, value) {
    try {
      const target = storage();
      if (!target) return false;
      if (value) target.setItem(key, value);
      else target.removeItem(key);
      return true;
    } catch (error) {
      return false;
    }
  }

  function getUploadKey() {
    return read(UPLOAD_KEY_STORAGE_KEY);
  }

  function setUploadKey(value) {
    const key = typeof value === "string" ? value.trim() : "";
    return write(UPLOAD_KEY_STORAGE_KEY, key);
  }

  function clearUploadKey() {
    return write(UPLOAD_KEY_STORAGE_KEY, "");
  }

  function getCloudEtag() {
    return read(CLOUD_ETAG_STORAGE_KEY);
  }

  function setCloudEtag(value) {
    const etag = typeof value === "string" ? value.trim() : "";
    return write(CLOUD_ETAG_STORAGE_KEY, etag);
  }

  function clearCloudEtag() {
    return write(CLOUD_ETAG_STORAGE_KEY, "");
  }

  VT.syncKeyStore = Object.freeze({
    getUploadKey,
    setUploadKey,
    clearUploadKey,
    getCloudEtag,
    setCloudEtag,
    clearCloudEtag
  });
})(typeof globalThis !== "undefined" ? globalThis : window);
