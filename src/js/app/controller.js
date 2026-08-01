(function defineAppController(root) {
  "use strict";
  const VT = root.Vocabtrim;
  const { text, normalizeDuration } = VT.utils;
  const { displayName, stem, parseWordList, serializeWordList, getHeadword } = VT.wordList;

  function createController(options) {
    const app = options.app;
    const fileInput = options.fileInput;
    const store = options.store;
    const localStore = options.localStore;
    const data = store.data;
    const ui = store.ui;
    const canHover = typeof root.matchMedia === "function" && root.matchMedia("(hover: hover) and (pointer: fine)").matches;

    const syncService = VT.syncService.create({
      getSnapshot() {
        persist();
        return VT.snapshot.createSnapshot(data, data.savedAt);
      },
      replaceSnapshot(snapshot) {
        store.replaceData(snapshot);
        localStore.save(VT.snapshot.createSnapshot(data, data.savedAt));
        applyMotionSettings();
      }
    });

    function getList() {
      return data.lists.find((list) => list.id === ui.listId) || null;
    }

    function clampIndex(list, value) {
      const numeric = Number.isFinite(Number(value)) ? Math.round(Number(value)) : 0;
      return Math.max(0, Math.min(numeric, Math.max(list.records.length - 1, 0)));
    }

    function applyMotionSettings() {
      if (!root.document || !root.document.documentElement) return;
      root.document.documentElement.style.setProperty("--keep-motion-duration", data.settings.keepDuration + "ms");
      root.document.documentElement.style.setProperty("--cross-motion-duration", data.settings.crossDuration + "ms");
      root.document.documentElement.style.setProperty("--details-motion-duration", VT.config.detailsToggleDuration + "ms");
    }

    function persist() {
      data.savedAt = Math.max(Date.now(), Number(data.savedAt || 0) + 1);
      data.revision += 1;
      const snapshot = VT.snapshot.createSnapshot(data, data.savedAt);
      localStore.save(snapshot);
      return snapshot;
    }

    function render() {
      app.innerHTML = VT.view.render(data, ui);
      const renameInput = root.document.getElementById("rename-dialog-input");
      if (renameInput) {
        renameInput.focus();
        renameInput.select();
      }
    }

    function cleanNoticeMessage(message) {
      return String(message == null ? "" : message).replace(/[。．.]+$/g, "").trim();
    }

    function showNotice(message, isError) {
      const clean = cleanNoticeMessage(message);
      root.clearTimeout(ui.noticeTimer);
      root.clearTimeout(ui.noticeCloseTimer);
      ui.notice = isError ? "" : clean;
      ui.error = isError ? clean : "";
      ui.noticeClosing = false;
      ui.noticeTimer = root.setTimeout(dismissNotice, 2700);
      render();
    }

    function dismissNotice() {
      root.clearTimeout(ui.noticeTimer);
      if ((!ui.notice && !ui.error) || ui.noticeClosing) return;
      ui.noticeClosing = true;
      render();
      ui.noticeCloseTimer = root.setTimeout(() => {
        ui.notice = "";
        ui.error = "";
        ui.noticeClosing = false;
        ui.noticeCloseTimer = 0;
        render();
      }, 220);
    }

    function closeMore(suppressHover) {
      ui.moreOpen = false;
      ui.moreOpenByClick = false;
      root.clearTimeout(ui.moreSuppressTimer);
      ui.moreSuppressTimer = 0;
      ui.moreHoverSuppressed = Boolean(suppressHover);
      if (suppressHover) {
        ui.moreSuppressTimer = root.setTimeout(() => {
          ui.moreHoverSuppressed = false;
          ui.moreSuppressTimer = 0;
        }, 120);
      }
    }

    function resetWorkspace() {
      store.resetWorkspace();
      closeMore(false);
    }

    function rememberPosition(list, value, shouldPersist) {
      if (!list) return;
      list.cursor = clampIndex(list, value);
      if (shouldPersist) persist();
    }

    function enterList(id) {
      const list = data.lists.find((item) => item.id === id);
      if (!list || !list.records.length) {
        ui.openingId = "";
        showNotice("这个词表没有词条", true);
        return;
      }
      ui.openingId = "";
      ui.listId = id;
      ui.screen = "workspace";
      ui.index = clampIndex(list, list.cursor);
      ui.details = data.settings.defaultDetails;
      ui.detailsHiding = false;
      ui.detailsReturnStartY = -24;
      ui.detailsReturnEndY = 0;
      ui.detailsToken += 1;
      ui.marking = "";
      closeMore(false);
      ui.markToken += 1;
      render();
    }

    function openList(id, row) {
      if (ui.openingId) return;
      const list = data.lists.find((item) => item.id === id);
      if (!list) return;
      if (!list.records.length) {
        showNotice("这个词表没有词条", true);
        return;
      }
      ui.openingId = id;
      if (row) row.classList.add("is-opening");
      root.setTimeout(() => {
        if (ui.openingId === id && ui.screen === "list") enterList(id);
      }, 250);
    }

    function leaveOpen() {
      const list = getList();
      if (list) rememberPosition(list, ui.index, true);
      resetWorkspace();
      render();
    }

    function beginRename(id) {
      const list = data.lists.find((item) => item.id === id);
      if (!list) return;
      ui.renamingId = id;
      ui.renameDraft = displayName(list.name);
      render();
    }

    function cancelRename() {
      if (!ui.renamingId) return;
      ui.renamingId = "";
      ui.renameDraft = null;
      render();
    }

    function commitRename() {
      if (!ui.renamingId) return;
      const list = data.lists.find((item) => item.id === ui.renamingId);
      const input = root.document.getElementById("rename-dialog-input");
      const value = input ? input.value : ui.renameDraft;
      if (!list) return cancelRename();
      const clean = text(value).replace(/\.json$/i, "").trim();
      if (!clean) return showNotice("词表名称不能为空", true);
      const nextName = clean + ".json";
      const duplicate = data.lists.some((item) => item.id !== list.id && item.name.toLowerCase() === nextName.toLowerCase());
      if (duplicate) return showNotice("已经有同名词表", true);
      list.name = nextName;
      list.updatedAt = new Date().toISOString();
      ui.renamingId = "";
      ui.renameDraft = null;
      persist();
      render();
      showNotice("已重命名为：" + clean);
    }

    function deleteList(id) {
      const index = data.lists.findIndex((item) => item.id === id);
      if (index < 0) return;
      const list = data.lists[index];
      if (!root.confirm("确定删除“" + displayName(list.name) + "”吗？")) return;
      data.lists.splice(index, 1);
      persist();
      render();
      showNotice("已删除：" + displayName(list.name));
    }

    function createCopy(id) {
      const source = data.lists.find((list) => list.id === id);
      if (!source) return;
      const copy = VT.listOperations.createCopy(data.lists, source);
      data.lists.unshift(copy);
      persist();
      render();
      showNotice("已创建副本：" + displayName(copy.name));
    }

    function downloadBlob(content, filename, type) {
      const blob = new Blob([content], { type: type || "application/json;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const anchor = root.document.createElement("a");
      anchor.href = url;
      anchor.download = filename;
      root.document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      root.setTimeout(() => URL.revokeObjectURL(url), 0);
    }

    function exportList(id) {
      const list = data.lists.find((item) => item.id === id);
      if (!list) return;
      downloadBlob(serializeWordList(list.records, list.shape), list.name);
      showNotice("已导出：" + displayName(list.name));
    }

    function importFile(file) {
      if (!file) return;
      if (!/\.json$/i.test(file.name)) return showNotice("请选择 .json 词表文件", true);
      file.text().then((raw) => {
        const imported = parseWordList(raw);
        if (!imported.records.length) throw new Error("词表中没有可用词条");
        const list = VT.listOperations.createImportedList(data.lists, file.name, imported);
        data.lists.unshift(list);
        persist();
        resetWorkspace();
        render();
        showNotice("已导入：" + displayName(list.name));
      }).catch((error) => showNotice(error && error.message ? error.message : "无法读取这个词表", true));
    }

    function produceList() {
      const list = getList();
      if (!list) return;
      const output = VT.listOperations.produceList(data.lists, list);
      if (!output.records.length) return showNotice("请至少保留一个词");
      data.lists.unshift(output);
      persist();
      resetWorkspace();
      render();
      showNotice("已产出新词表：" + displayName(output.name));
    }

    function previousWord() {
      const list = getList();
      if (!list || ui.marking || ui.detailsHiding || ui.index <= 0) return;
      ui.index -= 1;
      rememberPosition(list, ui.index, true);
      ui.detailsToken += 1;
      ui.details = data.settings.defaultDetails;
      render();
    }

    function nextWord() {
      const list = getList();
      if (!list || ui.marking || ui.detailsHiding || ui.index >= list.records.length - 1) return;
      ui.index += 1;
      rememberPosition(list, ui.index, true);
      ui.detailsToken += 1;
      ui.details = data.settings.defaultDetails;
      render();
    }

    function markCurrent(status) {
      const list = getList();
      if (!list || ui.screen !== "workspace" || ui.marking || ui.detailsHiding || ui.index >= list.records.length) return;
      const markedIndex = ui.index;
      list.statuses[markedIndex] = status;
      list.updatedAt = new Date().toISOString();
      list.cursor = clampIndex(list, markedIndex + 1);
      ui.marking = status;
      const token = ++ui.markToken;
      persist();
      render();
      root.setTimeout(() => {
        if (ui.listId !== list.id || ui.screen !== "workspace" || ui.marking !== status || ui.markToken !== token) return;
        ui.index = clampIndex(list, markedIndex + 1);
        rememberPosition(list, ui.index, false);
        ui.marking = "";
        ui.detailsHiding = false;
        ui.detailsToken += 1;
        ui.details = data.settings.defaultDetails;
        render();
      }, status === "crossed" ? data.settings.crossDuration : data.settings.keepDuration);
    }

    function markAll(status, onlyUnmarked) {
      const list = getList();
      if (!list || !list.records.length || ui.marking) return;
      let changed = 0;
      list.statuses = list.records.map((_, index) => {
        const current = list.statuses[index] || "";
        if (onlyUnmarked && current) return current;
        if (current !== status) changed += 1;
        return status;
      });
      list.cursor = clampIndex(list, ui.index);
      list.updatedAt = new Date().toISOString();
      ui.details = data.settings.defaultDetails;
      closeMore(true);
      ui.markToken += 1;
      persist();
      render();
      const message = status === "" ? "已清空全部标记" : !changed && onlyUnmarked ? "没有未标记的词" : onlyUnmarked ? status === "keep" ? "已保留全部未标记词" : "已去除全部未标记词" : status === "keep" ? "已全部标记为保留" : "已全部标记为去除";
      showNotice(message);
    }

    function reorderCurrentList(mode) {
      const list = getList();
      if (!list || list.records.length < 2 || ui.marking || ui.detailsHiding) return;
      ui.index = VT.listOperations.reorder(list, mode, ui.index);
      ui.details = data.settings.defaultDetails;
      closeMore(true);
      persist();
      render();
      showNotice(mode === "alpha" ? "已按字母重整词序" : "已打乱词序");
    }

    function toggleDefaultDetails() {
      data.settings.defaultDetails = !data.settings.defaultDetails;
      ui.details = Boolean(data.settings.defaultDetails && getList());
      ui.detailsToken += 1;
      closeMore(true);
      persist();
      render();
    }

    function getTranslateY(element) {
      if (!element || typeof root.getComputedStyle !== "function") return -24;
      const transform = root.getComputedStyle(element).transform;
      if (!transform || transform === "none") return 0;
      try {
        if (typeof root.DOMMatrixReadOnly === "function") return new root.DOMMatrixReadOnly(transform).m42;
      } catch (error) {
        // 继续使用字符串解析。
      }
      const match = transform.match(/^matrix(3d)?\((.+)\)$/);
      if (!match) return -24;
      const values = match[2].split(",").map(Number);
      const value = match[1] ? values[13] : values[5];
      return Number.isFinite(value) ? value : -24;
    }

    function measureDetailsReturn() {
      const word = root.document.getElementById("current-word");
      const area = word && word.closest(".word-area");
      const wrap = word && word.parentElement;
      if (!word || !area || !wrap || typeof area.getBoundingClientRect !== "function") {
        return { start: -24, end: 0 };
      }
      const wordRect = word.getBoundingClientRect();
      const areaRect = area.getBoundingClientRect();
      const style = root.getComputedStyle(area);
      const paddingTop = parseFloat(style.paddingTop) || 0;
      const paddingBottom = parseFloat(style.paddingBottom) || 0;
      const minimumHeight = parseFloat(style.minHeight) || areaRect.height;
      const finalHeight = Math.max(minimumHeight, paddingTop + wordRect.height + paddingBottom);
      const finalCenter = areaRect.top + paddingTop + (finalHeight - paddingTop - paddingBottom) / 2;
      const currentCenter = wordRect.top + wordRect.height / 2;
      const start = getTranslateY(wrap);
      return { start, end: start + finalCenter - currentCenter };
    }

    function disableWorkspaceControls() {
      const range = root.document.getElementById("open-range");
      if (range) range.disabled = true;
      app.querySelectorAll(".fixed-actions button").forEach((button) => { button.disabled = true; });
    }

    function toggleDetails() {
      const list = getList();
      if (!list || ui.screen !== "workspace" || ui.marking || ui.index >= list.records.length || ui.detailsHiding) return;
      if (!ui.details) {
        ui.details = true;
        ui.detailsReturnStartY = -24;
        ui.detailsReturnEndY = 0;
        ui.detailsToken += 1;
        render();
        return;
      }
      const motion = measureDetailsReturn();
      ui.detailsReturnStartY = motion.start;
      ui.detailsReturnEndY = motion.end;
      ui.detailsHiding = true;
      const token = ++ui.detailsToken;
      const currentWord = root.document.getElementById("current-word");
      const area = currentWord && currentWord.closest(".word-area");
      if (!area) return;
      area.style.setProperty("--word-return-start", ui.detailsReturnStartY + "px");
      area.style.setProperty("--word-return-end", ui.detailsReturnEndY + "px");
      void area.offsetWidth;
      area.classList.add("is-hiding");
      disableWorkspaceControls();
      root.setTimeout(() => {
        if (ui.screen !== "workspace" || !ui.detailsHiding || ui.detailsToken !== token) return;
        ui.details = false;
        ui.detailsHiding = false;
        ui.detailsReturnStartY = -24;
        ui.detailsReturnEndY = 0;
        render();
      }, VT.config.detailsToggleDuration);
    }

    function toggleMore() {
      if (ui.moreOpen && ui.moreOpenByClick) closeMore(true);
      else {
        root.clearTimeout(ui.moreSuppressTimer);
        ui.moreOpen = true;
        ui.moreOpenByClick = true;
        ui.moreHoverSuppressed = false;
      }
      render();
    }

    function updateRangePreview(value) {
      const list = getList();
      const range = root.document.getElementById("open-range");
      if (!list || !range) return;
      ui.index = clampIndex(list, value);
      rememberPosition(list, ui.index, false);
      ui.detailsHiding = false;
      ui.detailsToken += 1;
      ui.detailsReturnStartY = -24;
      ui.detailsReturnEndY = 0;
      ui.details = data.settings.defaultDetails;
      const word = root.document.getElementById("current-word");
      const panel = root.document.getElementById("definition-panel");
      const count = root.document.getElementById("range-count");
      const area = word ? word.closest(".word-area") : null;
      const record = list.records[ui.index];
      if (!record || !word || !area) {
        render();
        return;
      }
      word.textContent = getHeadword(record);
      word.className = VT.view.currentWordClass(list, ui) + " is-clickable";
      area.className = ui.details ? "word-area has-details" : "word-area";
      if (panel) {
        panel.innerHTML = ui.details ? VT.view.detailsMarkup(record) : "";
        panel.hidden = !ui.details;
      }
      if (count) count.textContent = (ui.index + 1) + " / " + list.records.length;
      const previous = app.querySelector('[data-action="previous"]');
      const next = app.querySelector('[data-action="next"]');
      const details = app.querySelector('[data-action="details"]');
      const keep = app.querySelector('[data-action="keep"]');
      const cross = app.querySelector('[data-action="cross"]');
      if (previous) previous.disabled = ui.index <= 0 || Boolean(ui.marking || ui.detailsHiding);
      if (next) next.disabled = ui.index >= list.records.length - 1 || Boolean(ui.marking || ui.detailsHiding);
      if (details) details.disabled = Boolean(ui.marking || ui.detailsHiding);
      if (keep) keep.disabled = Boolean(ui.marking || ui.detailsHiding);
      if (cross) cross.disabled = Boolean(ui.marking || ui.detailsHiding);
    }

    function setMotionDuration(kind, value, shouldPersist) {
      const key = kind === "keep" ? "keepDuration" : "crossDuration";
      data.settings[key] = normalizeDuration(value, data.settings[key]);
      applyMotionSettings();
      const output = root.document.getElementById(kind + "-duration-value");
      if (output) output.textContent = VT.view.formatMotionDuration(data.settings[key]);
      if (shouldPersist) persist();
    }

    function legacyCopy(value) {
      const textarea = root.document.createElement("textarea");
      textarea.value = value;
      textarea.setAttribute("readonly", "");
      textarea.style.position = "fixed";
      textarea.style.opacity = "0";
      root.document.body.appendChild(textarea);
      textarea.select();
      const copied = typeof root.document.execCommand === "function" && root.document.execCommand("copy");
      textarea.remove();
      if (!copied) throw new Error("copy failed");
    }

    function copyCurrentWord() {
      const list = getList();
      if (!list || ui.screen !== "workspace" || ui.marking || ui.detailsHiding) return;
      const word = getHeadword(list.records[ui.index]);
      const clipboard = root.navigator && root.navigator.clipboard;
      const promise = clipboard && typeof clipboard.writeText === "function" ? clipboard.writeText(word).catch(() => legacyCopy(word)) : Promise.resolve().then(() => legacyCopy(word));
      promise.then(() => showNotice("已复制：" + word)).catch(() => showNotice("无法复制这个单词", true));
    }

    async function uploadAll() {
      if (ui.syncBusy) return;
      ui.syncBusy = "upload";
      render();
      try {
        await syncService.uploadAll();
        ui.syncBusy = "";
        showNotice("已上传全部词表");
      } catch (error) {
        ui.syncBusy = "";
        showNotice(error && error.message ? error.message : "上传失败", true);
      }
    }

    async function downloadAll() {
      if (ui.syncBusy) return;
      const adapter = VT.syncAdapter.resolveAdapter();
      if (adapter === null) return;
      ui.syncBusy = "download";
      render();
      try {
        const raw = await adapter.download();
        const snapshot = VT.snapshot.normalizeSnapshot(raw);
        if (!snapshot) throw new Error("下载的数据不是有效的 Vocabtrim 快照");
        if (!root.confirm("下载会用远端数据覆盖本机全部词表，确定继续吗？")) {
          ui.syncBusy = "";
          render();
          return;
        }
        store.replaceData(snapshot);
        localStore.save(VT.snapshot.createSnapshot(data, data.savedAt));
        applyMotionSettings();
        ui.syncBusy = "";
        render();
        showNotice("已下载全部词表");
      } catch (error) {
        ui.syncBusy = "";
        showNotice(error && error.message ? error.message : "下载失败", true);
      }
    }

    function handleAction(action, element) {
      const row = element.closest("[data-list-id]");
      const id = row ? row.getAttribute("data-list-id") : ui.listId;
      const actions = {
        import() { fileInput.value = ""; fileInput.click(); },
        upload: uploadAll,
        download: downloadAll,
        home() { resetWorkspace(); render(); },
        back: leaveOpen,
        copy() { createCopy(id); },
        rename() { beginRename(id); },
        "confirm-rename": commitRename,
        "cancel-rename": cancelRename,
        delete() { deleteList(id); },
        export() { exportList(id); },
        produce: produceList,
        "toggle-more": toggleMore,
        "toggle-default-details": toggleDefaultDetails,
        "sort-alpha"() { reorderCurrentList("alpha"); },
        "shuffle-order"() { reorderCurrentList("shuffle"); },
        "clear-all"() { markAll("", false); },
        "mark-unmarked-keep"() { markAll("keep", true); },
        "mark-unmarked-cross"() { markAll("crossed", true); },
        "mark-all-keep"() { markAll("keep", false); },
        "mark-all-cross"() { markAll("crossed", false); },
        details: toggleDetails,
        keep() { markCurrent("keep"); },
        cross() { markCurrent("crossed"); },
        next: nextWord,
        previous: previousWord,
        dismiss: dismissNotice
      };
      if (actions[action]) actions[action]();
    }

    function onClick(event) {
      const actionElement = event.target.closest("[data-action]");
      if (actionElement && app.contains(actionElement)) {
        event.stopPropagation();
        handleAction(actionElement.getAttribute("data-action"), actionElement);
        return;
      }
      const word = event.target.closest("#current-word");
      if (word) return copyCurrentWord();
      const backdrop = event.target.closest(".rename-backdrop");
      if (backdrop && event.target === backdrop) return cancelRename();
      const row = event.target.closest(".list-row");
      if (row && !event.target.closest("button, input, textarea, select")) openList(row.getAttribute("data-list-id"), row);
    }

    function onKeydown(event) {
      if (event.target.id === "rename-dialog-input") {
        if (event.key === "Enter") { event.preventDefault(); commitRename(); }
        else if (event.key === "Escape") { event.preventDefault(); cancelRename(); }
        return;
      }
      if ((event.key === "Enter" || event.key === " ") && event.target.id === "current-word") {
        event.preventDefault();
        copyCurrentWord();
        return;
      }
      if ((event.key === "Enter" || event.key === " ") && event.target.classList.contains("list-row")) {
        event.preventDefault();
        openList(event.target.getAttribute("data-list-id"), event.target);
      }
    }

    function onInput(event) {
      if (event.target.id === "rename-dialog-input") ui.renameDraft = event.target.value;
      else if (event.target.id === "open-range") updateRangePreview(event.target.value);
      else if (event.target.hasAttribute("data-motion")) setMotionDuration(event.target.getAttribute("data-motion"), event.target.value, false);
    }

    function onChange(event) {
      if (event.target.id === "open-range") {
        const list = getList();
        if (list) rememberPosition(list, ui.index, true);
      } else if (event.target.hasAttribute("data-motion")) {
        setMotionDuration(event.target.getAttribute("data-motion"), event.target.value, true);
      }
    }

    function onMouseOver(event) {
      if (!canHover) return;
      const menu = event.target.closest(".more-menu");
      if (!menu || (event.relatedTarget && menu.contains(event.relatedTarget)) || ui.moreHoverSuppressed || ui.moreOpen) return;
      ui.moreOpen = true;
      ui.moreOpenByClick = false;
      render();
    }

    function onMouseOut(event) {
      if (!canHover) return;
      const menu = event.target.closest(".more-menu");
      if (!menu || (event.relatedTarget && menu.contains(event.relatedTarget))) return;
      closeMore(false);
      render();
    }

    function onDocumentClick(event) {
      if (!ui.moreOpen || (event.target.closest && event.target.closest(".more-menu"))) return;
      closeMore(false);
      render();
    }

    function hydrateFromDatabase() {
      const revision = data.revision;
      localStore.loadAsync().then((snapshot) => {
        if (!snapshot || data.revision !== revision) return;
        const current = VT.snapshot.createSnapshot(data, data.savedAt);
        if (!VT.snapshot.isNewer(snapshot, current)) return;
        store.replaceData(snapshot);
        applyMotionSettings();
        render();
      }).catch(() => {});
    }

    function start() {
      applyMotionSettings();
      app.addEventListener("click", onClick);
      app.addEventListener("keydown", onKeydown);
      app.addEventListener("input", onInput);
      app.addEventListener("change", onChange);
      app.addEventListener("mouseover", onMouseOver);
      app.addEventListener("mouseout", onMouseOut);
      fileInput.addEventListener("change", () => {
        const file = fileInput.files && fileInput.files[0];
        if (file) importFile(file);
      });
      root.document.addEventListener("click", onDocumentClick);
      render();
      hydrateFromDatabase();
    }

    return Object.freeze({ start, render, persist, showNotice, uploadAll, downloadAll });
  }

  VT.appController = Object.freeze({ create: createController });
})(typeof globalThis !== "undefined" ? globalThis : window);
