(function defineListOperations(root) {
  "use strict";
  const VT = root.Vocabtrim;
  const { clone, uid } = VT.utils;
  const { stem, getHeadword } = VT.wordList;

  function uniqueName(lists, name) {
    const names = new Set(lists.map((list) => list.name));
    if (!names.has(name)) return name;
    const base = stem(name);
    let number = 2;
    while (names.has(base + " (" + number + ").json")) number += 1;
    return base + " (" + number + ").json";
  }

  function createImportedList(lists, filename, imported) {
    return {
      id: uid(),
      name: uniqueName(lists, filename),
      records: imported.records,
      shape: imported.shape,
      statuses: imported.records.map(() => ""),
      cursor: 0,
      updatedAt: new Date().toISOString()
    };
  }

  function createCopy(lists, source) {
    return {
      id: uid(),
      name: uniqueName(lists, stem(source.name) + " 副本.json"),
      records: clone(source.records),
      shape: clone(source.shape),
      statuses: source.records.map(() => ""),
      cursor: 0,
      updatedAt: new Date().toISOString()
    };
  }

  function produceList(lists, source) {
    const records = source.records.filter((_, index) => source.statuses[index] === "keep");
    return {
      id: uid(),
      name: uniqueName(lists, stem(source.name) + "-新.json"),
      records: clone(records),
      shape: clone(source.shape),
      statuses: records.map(() => ""),
      cursor: 0,
      updatedAt: new Date().toISOString()
    };
  }

  function reorder(list, mode, currentIndex) {
    const currentRecord = list.records[currentIndex];
    const entries = list.records.map((record, index) => ({ record, status: list.statuses[index] || "" }));
    if (mode === "alpha") {
      let collator;
      try { collator = new Intl.Collator("en", { numeric: true, sensitivity: "base" }); } catch (error) { collator = null; }
      entries.sort((left, right) => {
        const a = getHeadword(left.record);
        const b = getHeadword(right.record);
        return collator ? collator.compare(a, b) : a.toLowerCase().localeCompare(b.toLowerCase());
      });
    } else {
      for (let index = entries.length - 1; index > 0; index -= 1) {
        const randomIndex = Math.floor(Math.random() * (index + 1));
        [entries[index], entries[randomIndex]] = [entries[randomIndex], entries[index]];
      }
    }
    list.records = entries.map((entry) => entry.record);
    list.statuses = entries.map((entry) => entry.status);
    const nextIndex = list.records.indexOf(currentRecord);
    list.cursor = nextIndex >= 0 ? nextIndex : 0;
    list.updatedAt = new Date().toISOString();
    return list.cursor;
  }

  VT.listOperations = Object.freeze({ uniqueName, createImportedList, createCopy, produceList, reorder });
})(typeof globalThis !== "undefined" ? globalThis : window);
