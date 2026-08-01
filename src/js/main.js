(function boot(root) {
  "use strict";
  const VT = root.Vocabtrim;
  const localStore = VT.localStore.create(root);
  const store = VT.store.create(localStore.loadSync());
  const controller = VT.appController.create({
    app: root.document.getElementById("app"),
    fileInput: root.document.getElementById("file-input"),
    store,
    localStore
  });
  root.VOCABTRIM_APP = Object.freeze({ store, controller, localStore });
  controller.start();
})(typeof globalThis !== "undefined" ? globalThis : window);
