(function defineView(root) {
  "use strict";
  const VT = root.Vocabtrim;
  const { escapeHTML } = VT.utils;
  const { displayName, getHeadword, getDetails } = VT.wordList;

  function phone(value) {
    if (!value) return "—";
    return value.charAt(0) === "/" && value.charAt(value.length - 1) === "/" ? value : "/" + value + "/";
  }

  function detailsMarkup(record) {
    const details = getDetails(record);
    const definitions = details.definitions.length
      ? details.definitions.map((item) => '<div class="definition"><span>' + escapeHTML(item.pos || "释义") + '</span><div>' +
          (item.chinese ? '<p>' + escapeHTML(item.chinese) + '</p>' : "") +
          (item.english ? '<p class="english">' + escapeHTML(item.english) + '</p>' : "") +
        '</div></div>').join("")
      : '<p class="definition">该词条未提供释义</p>';
    return '<div class="phonetics">' +
      '<p><span>英</span>' + escapeHTML(phone(details.uk)) + '</p>' +
      '<p><span>美</span>' + escapeHTML(phone(details.us)) + '</p>' +
      '</div><div class="definitions">' + definitions + '</div>';
  }

  function renderToast(ui) {
    const leaving = ui.noticeClosing ? " is-leaving" : "";
    if (ui.error) return '<div class="notice error' + leaving + '" data-action="dismiss" role="alert" aria-live="assertive">' + escapeHTML(ui.error) + '</div>';
    if (ui.notice) return '<div class="notice' + leaving + '" data-action="dismiss" role="status" aria-live="polite">' + escapeHTML(ui.notice) + '</div>';
    return "";
  }

  function renderRenameDialog(data, ui) {
    if (!ui.renamingId) return "";
    const list = data.lists.find((item) => item.id === ui.renamingId);
    if (!list) return "";
    const value = ui.renameDraft == null ? displayName(list.name) : ui.renameDraft;
    return '<div class="rename-backdrop"><section class="rename-dialog" role="dialog" aria-modal="true" aria-labelledby="rename-dialog-title">' +
      '<h2 id="rename-dialog-title">重命名</h2>' +
      '<input id="rename-dialog-input" type="text" value="' + escapeHTML(value) + '" maxlength="160" autocomplete="off" aria-label="新词表名称">' +
      '<div class="rename-dialog-actions"><button data-action="cancel-rename">取消</button><button class="rename-confirm" data-action="confirm-rename">确定</button></div>' +
      '</section></div>';
  }

  function renderList(data, ui) {
    const rows = data.lists.slice().sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt))).map((list) => {
      const kept = list.statuses.filter((status) => status === "keep").length;
      const crossed = list.statuses.filter((status) => status === "crossed").length;
      return '<article class="list-row" data-list-id="' + escapeHTML(list.id) + '" tabindex="0" role="button" aria-label="打开' + escapeHTML(displayName(list.name)) + '">' +
        '<div class="list-title"><h2 class="list-name">' + escapeHTML(displayName(list.name)) + '</h2>' +
        '<p class="list-meta">' + list.records.length.toLocaleString("zh-CN") + ' 词' + (kept || crossed ? ' · 保留 ' + kept + ' · 去除 ' + crossed : "") + '</p></div>' +
        '<div class="list-actions">' +
        '<button data-action="copy">创建副本</button>' +
        '<button data-action="rename">重命名</button>' +
        '<button data-action="export">导出</button>' +
        '<button class="delete-action" data-action="delete">删除</button>' +
        '</div></article>';
    }).join("");
    const busy = ui.syncBusy ? " disabled" : "";
    return '<div class="shell"><header class="topbar">' +
  '<div class="brand">词表速筛</div>' +
  '<div class="topbar-actions">' +
  '<button class="topbar-action" data-action="upload"' + busy + '>上传同步</button>' +
  '<button class="topbar-action" data-action="download"' + busy + '>下载同步</button>' +
  '<button class="topbar-action" data-action="import">本地导入</button>' +
  '</div></header><main class="page">' +
      (rows ? '<section class="list">' + rows + '</section>' : '<section class="empty"><p>暂无词表</p></section>') +
      '</main>' + renderRenameDialog(data, ui) + renderToast(ui) + '</div>';
  }

  function currentWordClass(list, ui) {
    const status = list && list.statuses[ui.index] ? list.statuses[ui.index] : "";
    const classes = ["word"];
    if (status === "keep") classes.push("is-kept");
    if (status === "crossed") classes.push("is-crossed");
    if (ui.marking === "crossed" && status === "crossed") classes.push("is-animating");
    return classes.join(" ");
  }

  function formatMotionDuration(value) {
    return Number(value) === 0 ? "即时" : Number(value) + " 毫秒";
  }

  function renderWorkspace(data, ui) {
    const list = data.lists.find((item) => item.id === ui.listId);
    if (!list || !list.records.length) return renderList(data, ui);
    ui.index = Math.max(0, Math.min(ui.index, list.records.length - 1));
    const current = list.records[ui.index];
    const disabled = ui.marking || ui.detailsHiding;
    const progress = '<div class="progress-line range-wrap"><span class="progress-name">' + escapeHTML(displayName(list.name)) + '</span>' +
      '<input id="open-range" type="range" min="0" max="' + Math.max(list.records.length - 1, 0) + '" value="' + ui.index + '"' + (list.records.length <= 1 || disabled ? " disabled" : "") + '>' +
      '<span id="range-count">' + (ui.index + 1) + ' / ' + list.records.length + '</span></div>';
    const morePanel = ui.moreOpen ? '<div class="more-panel"><div class="more-actions">' +
      '<button data-action="toggle-default-details">' + (data.settings.defaultDetails ? "默认隐藏音义" : "默认显示音义") + '</button>' +
      '<button data-action="sort-alpha">词序按字母重整</button>' +
      '<button data-action="shuffle-order">词序打乱</button>' +
      '<button data-action="clear-all">清空全部标记</button>' +
      '<button data-action="mark-unmarked-keep">保留全部未标记</button>' +
      '<button data-action="mark-unmarked-cross">去除全部未标记</button>' +
      '<button data-action="mark-all-keep">保留全部</button>' +
      '<button data-action="mark-all-cross">去除全部</button>' +
      '</div>' +
      '<label class="motion-control" for="keep-duration"><span class="motion-control-head"><span>「保留」动效时长</span><output id="keep-duration-value" class="motion-value">' + formatMotionDuration(data.settings.keepDuration) + '</output></span><input id="keep-duration" data-motion="keep" type="range" min="0" max="1000" step="5" value="' + data.settings.keepDuration + '"></label>' +
      '<label class="motion-control" for="cross-duration"><span class="motion-control-head"><span>「去除」动效时长</span><output id="cross-duration-value" class="motion-value">' + formatMotionDuration(data.settings.crossDuration) + '</output></span><input id="cross-duration" data-motion="cross" type="range" min="0" max="1000" step="5" value="' + data.settings.crossDuration + '"></label></div>' : "";
    const more = '<div class="more-menu"><button class="more-button" data-action="toggle-more" aria-expanded="' + (ui.moreOpen ? "true" : "false") + '">更多</button>' + morePanel + '</div>';
    const wordAreaClass = ["word-area", ui.details ? "has-details" : "", ui.details && ui.detailsHiding ? "is-hiding" : "", ui.details && ui.marking ? "is-marking" : "", ui.details && ui.marking === "crossed" ? "is-cross-marking" : ""].filter(Boolean).join(" ");
    const wordAreaStyle = ui.detailsHiding ? ' style="--word-return-start:' + ui.detailsReturnStartY + 'px;--word-return-end:' + ui.detailsReturnEndY + 'px"' : "";
    const wordContent = '<section class="' + wordAreaClass + '"' + wordAreaStyle + '><div class="word-wrap"><h1 id="current-word" class="' + currentWordClass(list, ui) + ' is-clickable" tabindex="0" role="button" aria-label="复制单词">' + escapeHTML(getHeadword(current)) + '</h1></div>' +
      '<div id="definition-panel" class="details-panel"' + (ui.details ? "" : " hidden") + '>' + (ui.details ? detailsMarkup(current) : "") + '</div></section>';
    const fixed = '<div class="fixed-actions"><button data-action="next"' + (ui.index >= list.records.length - 1 || disabled ? " disabled" : "") + '>下个</button>' +
      '<button data-action="previous"' + (ui.index <= 0 || disabled ? " disabled" : "") + '>上个</button>' +
      '<button data-action="details"' + (disabled ? " disabled" : "") + '>音义</button>' +
      '<button data-action="cross"' + (disabled ? " disabled" : "") + '>去除</button>' +
      '<button data-action="keep"' + (disabled ? " disabled" : "") + '>保留</button></div>';
    return '<div class="shell"><main class="page workspace-page"><div class="workspace-top">' +
      '<button class="back-button" data-action="back">退出</button>' + more +
      '<button class="produce-button" data-action="produce">产出新词表</button></div>' +
      '<section class="progress-area">' + progress + '</section>' + wordContent + '</main>' + fixed + renderToast(ui) + '</div>';
  }

  function render(data, ui) {
    return ui.screen === "list" ? renderList(data, ui) : renderWorkspace(data, ui);
  }

  VT.view = Object.freeze({ render, detailsMarkup, currentWordClass, formatMotionDuration });
})(typeof globalThis !== "undefined" ? globalThis : window);
