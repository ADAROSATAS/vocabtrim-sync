(function defineStore(root) {
  "use strict";
  const VT = root.Vocabtrim;

  function createStore(initialSnapshot) {
    const normalized = VT.snapshot.normalizeSnapshot(initialSnapshot) || VT.snapshot.createEmptySnapshot();
    const data = {
      lists: normalized.lists,
      settings: normalized.settings,
      savedAt: normalized.savedAt,
      revision: 0
    };
    const ui = {
      screen: "list",
      listId: "",
      index: 0,
      details: false,
      detailsHiding: false,
      detailsReturnStartY: -24,
      detailsReturnEndY: 0,
      detailsToken: 0,
      marking: "",
      markToken: 0,
      moreOpen: false,
      moreOpenByClick: false,
      moreHoverSuppressed: false,
      moreSuppressTimer: 0,
      openingId: "",
      renamingId: "",
      renameDraft: null,
      notice: "",
      error: "",
      noticeTimer: 0,
      noticeCloseTimer: 0,
      noticeClosing: false,
      syncBusy: ""
    };

    function replaceData(snapshot) {
      const value = VT.snapshot.normalizeSnapshot(snapshot);
      if (!value) throw new Error("无效快照");
      data.lists = value.lists;
      data.settings = value.settings;
      data.savedAt = value.savedAt;
      data.revision += 1;
      resetWorkspace();
    }

    function resetWorkspace() {
      ui.screen = "list";
      ui.listId = "";
      ui.index = 0;
      ui.details = false;
      ui.detailsHiding = false;
      ui.marking = "";
      ui.moreOpen = false;
      ui.openingId = "";
      ui.renamingId = "";
      ui.renameDraft = null;
      ui.detailsToken += 1;
      ui.markToken += 1;
    }

    return Object.freeze({ data, ui, replaceData, resetWorkspace });
  }

  VT.store = Object.freeze({ create: createStore });
})(typeof globalThis !== "undefined" ? globalThis : window);
