(function (root) {
  const SS = (root.SS = root.SS || {});

  document.addEventListener("DOMContentLoaded", function () {
    const params = new URLSearchParams(window.location.search);
    const debugMode = params.get("debug") === "1";
    const seedParam = params.has("seed") ? Number(params.get("seed")) : undefined;

    const engine = SS.Engine.create();
    const ui = SS.UI.create(engine, {
      debugMode: debugMode,
      seed: seedParam,
    });
    ui.init();

    // Expose for convenient browser console inspection
    SS._engine = engine;
    SS._ui = ui;
  });
})(typeof globalThis !== "undefined" ? globalThis : window);
