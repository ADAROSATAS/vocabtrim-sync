(function defineUtils(root) {
  "use strict";
  const VT = root.Vocabtrim;

  function isObject(value) {
    return value !== null && typeof value === "object" && !Array.isArray(value);
  }

  function text(value) {
    return typeof value === "string" ? value.trim() : "";
  }

  function clone(value) {
    if (typeof structuredClone === "function") return structuredClone(value);
    return JSON.parse(JSON.stringify(value));
  }

  function escapeHTML(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, (character) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      "\"": "&quot;",
      "'": "&#39;"
    })[character]);
  }

  function uid() {
    if (root.crypto && typeof root.crypto.randomUUID === "function") {
      return root.crypto.randomUUID();
    }
    return "list-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2);
  }

  function normalizeDuration(value, fallback) {
    const duration = Number(value);
    if (!Number.isFinite(duration)) return fallback;
    return Math.max(0, Math.min(1000, Math.round(duration / 5) * 5));
  }

  function clamp(value, minimum, maximum) {
    return Math.max(minimum, Math.min(value, maximum));
  }

  function parseJSON(value) {
    if (!value) return null;
    try {
      return typeof value === "string" ? JSON.parse(value) : value;
    } catch (error) {
      return null;
    }
  }

  VT.utils = Object.freeze({
    isObject,
    text,
    clone,
    escapeHTML,
    uid,
    normalizeDuration,
    clamp,
    parseJSON
  });
})(typeof globalThis !== "undefined" ? globalThis : window);
