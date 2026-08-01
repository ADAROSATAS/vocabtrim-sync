(function defineWordListModel(root) {
  "use strict";
  const VT = root.Vocabtrim;
  const { isObject, text, clone, uid } = VT.utils;

  function normalizeList(value) {
    if (!isObject(value) || !Array.isArray(value.records)) return null;
    const records = value.records.filter(isObject);
    const statuses = Array.isArray(value.statuses)
      ? records.map((_, index) => value.statuses[index] === "keep" || value.statuses[index] === "crossed" ? value.statuses[index] : "")
      : records.map(() => "");
    const cursor = Number.isInteger(value.cursor)
      ? Math.max(0, Math.min(value.cursor, Math.max(records.length - 1, 0)))
      : 0;
    return {
      id: text(value.id) || uid(),
      name: text(value.name) || "未命名词表.json",
      records,
      shape: isObject(value.shape) ? clone(value.shape) : { kind: "ndjson" },
      statuses,
      cursor,
      updatedAt: text(value.updatedAt) || new Date().toISOString()
    };
  }

  function parseWordList(raw) {
    const source = String(raw == null ? "" : raw).replace(/^\uFEFF/, "").trim();
    if (!source) throw new Error("这个文件是空的");
    try {
      const parsed = JSON.parse(source);
      if (Array.isArray(parsed)) {
        const records = parsed.filter(isObject);
        if (records.length !== parsed.length) throw new Error("词表数组中包含非对象条目");
        return { records, shape: { kind: "array" } };
      }
      if (!isObject(parsed)) throw new Error("JSON 顶层需要是词条对象或词条数组");
      for (const key of ["words", "items", "entries", "data"]) {
        if (!Array.isArray(parsed[key])) continue;
        const records = parsed[key].filter(isObject);
        if (records.length !== parsed[key].length) throw new Error("词表数组中包含非对象条目");
        return { records, shape: { kind: "wrapper", key, value: clone(parsed) } };
      }
      return { records: [parsed], shape: { kind: "single" } };
    } catch (wholeFileError) {
      const lines = source.split(/\r?\n/).filter((line) => line.trim());
      if (lines.length <= 1) throw wholeFileError instanceof Error ? wholeFileError : new Error("无法读取这个 JSON 文件");
      const records = lines.map((line, index) => {
        try {
          const record = JSON.parse(line);
          if (!isObject(record)) throw new Error("不是词条对象");
          return record;
        } catch (error) {
          throw new Error("第 " + (index + 1) + " 行不是有效的 JSON 词条");
        }
      });
      return { records, shape: { kind: "ndjson" } };
    }
  }

  function serializeWordList(records, shape) {
    const outputShape = isObject(shape) ? shape : { kind: "array" };
    if (outputShape.kind === "ndjson") return records.map((record) => JSON.stringify(record)).join("\n") + "\n";
    if (outputShape.kind === "single") return JSON.stringify(records[0] || {}, null, 2);
    if (outputShape.kind === "wrapper") {
      return JSON.stringify(Object.assign({}, outputShape.value, { [outputShape.key]: records }), null, 2);
    }
    return JSON.stringify(records, null, 2);
  }

  function getEntryContent(record) {
    const outer = isObject(record && record.content) ? record.content : {};
    const word = isObject(outer.word) ? outer.word : {};
    return isObject(word.content) ? word.content : {};
  }

  function getHeadword(record) {
    const outer = isObject(record && record.content) ? record.content : {};
    const word = isObject(outer.word) ? outer.word : {};
    return text(record && record.headWord) || text(word.wordHead) || text(record && record.word) || text(record && record.name) || "未命名单词";
  }

  function getDetails(record) {
    const content = getEntryContent(record || {});
    const uk = text(content.ukphone);
    const us = text(content.usphone);
    const fallbackPhone = text(content.phone) || text(record && record.phonetic);
    const translations = Array.isArray(content.trans) ? content.trans : [];
    const definitions = translations.filter(isObject).map((item) => ({
      pos: text(item.pos),
      chinese: text(item.tranCn),
      english: text(item.tranOther)
    })).filter((item) => item.chinese || item.english);
    if (!definitions.length) {
      const fallback = text(record && record.translation) || text(record && record.definition) || text(record && record.meaning);
      if (fallback) definitions.push({ pos: "", chinese: fallback, english: "" });
    }
    return { uk: uk || (!us ? fallbackPhone : ""), us, definitions };
  }

  function stem(name) {
    return String(name || "").replace(/\.json$/i, "");
  }

  function displayName(name) {
    return stem(text(name) || "未命名词表.json");
  }

  VT.wordList = Object.freeze({
    normalizeList,
    parseWordList,
    serializeWordList,
    getHeadword,
    getDetails,
    stem,
    displayName
  });
})(typeof globalThis !== "undefined" ? globalThis : window);
