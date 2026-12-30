/**
 * FourPlayer v1.4.0 — TV Runtime Enhancement Suite
 *
 * 1. Single-shot deterministic Back navigation (window.__fourplayerOnBack) —
 *    eliminates Android WebView KEYCODE_ESCAPE repeat storms that previously
 *    blew past Home/Settings/LiveTV -> MainMenu -> ExitOverlay and froze focus.
 * 2. Live TV -> Channel -> Back returns straight to the 5-channel EPG Grid
 *    (focused on the channel just watched, sidebar closed); Back from EPG
 *    opens the sidebar menu cleanly.
 * 3. Sidebar OK/Centre button immediately enters any highlighted section.
 * 4. Native-integrated "FourPlayer Options" item directly inside Channel 4's
 *    Settings list (right below Sign Out) — zero floating overlays.
 * 5. Rock-steady 5-channel Live TV EPG Grid (locked horizontal viewport on
 *    Up/Down, edge-triggered Left/Right panning, Today/Tomorrow headers).
 * 6. Cinema-grade unified Player OSD: crisp inline SVG Play/Pause + Skip ±10s
 *    icons integrated directly alongside the interactive time slider on one
 *    clean horizontal bar (zero clunky buttons underneath).
 */
(function () {
  if (window.__fourplayInitialized) {
    return;
  }
  window.__fourplayInitialized = true;

  // ---------------------------------------------------------------------------
  // 0. Bounded In-Memory Diagnostics Ring Buffer (Zero Disk I/O, Zero Personal Data)
  // ---------------------------------------------------------------------------
  var MAX_DIAG_EVENTS = 40;
  var diagEvents = [];
  function logDiag(msg) {
    var s = String(msg || "").replace(/[\r\n]+/g, " ").trim();
    if (s.length > 115) s = s.slice(0, 115);
    var d = new Date();
    var ts =
      String(d.getHours()).padStart(2, "0") + ":" +
      String(d.getMinutes()).padStart(2, "0") + ":" +
      String(d.getSeconds()).padStart(2, "0");
    diagEvents.push("[" + ts + "] " + s);
    if (diagEvents.length > MAX_DIAG_EVENTS) diagEvents.shift();
  }
  logDiag("FourPlay v1.3.1 init");

  window.addEventListener("error", function (ev) {
    if (ev && ev.message) logDiag("JS err: " + ev.message);
  });
  window.addEventListener("unhandledrejection", function (ev) {
    var r = ev && ev.reason;
    logDiag("Promise rej: " + (r && r.message ? r.message : String(r || "unknown")));
  });
  (function () {
    var origErr = console.error;
    console.error = function () {
      try {
        var parts = [];
        for (var i = 0; i < Math.min(arguments.length, 3); i++) {
          parts.push(String(arguments[i]));
        }
        logDiag("console.error: " + parts.join(" "));
      } catch (e) {}
      if (origErr) return origErr.apply(console, arguments);
    };
  })();

  // ---------------------------------------------------------------------------
  // 1. Native Exit Bridge & Styles
  // ---------------------------------------------------------------------------
  window.close = function () {
    logDiag("window.close -> closeApp");
    if (window.FourPlayBridge && window.FourPlayBridge.closeApp) {
      window.FourPlayBridge.closeApp();
    }
  };

  var BASE_CSS = [
    "html, body {",
    "  margin: 0 !important; padding: 0 !important;",
    "  background: #000 !important; overflow: hidden !important; cursor: none !important;",
    "}",
    "* { -webkit-tap-highlight-color: transparent !important; outline: none; }",

    /* Prevent Channel 4's underlying Live TV Now/Next cards from ever flashing when EPG Grid mode is active */
    "body:not(.fp-epg-classic) [data-test-id='view-live-tv'],",
    "body.fp-epg-active [data-test-id='view-live-tv'] {",
    "  visibility: hidden !important;",
    "  opacity: 0 !important;",
    "  pointer-events: none !important;",
    "}",

    /* Keep Channel 4 Left Sidebar Menu cleanly above our solid EPG Grid */
    "[data-test-id='component-main-menu'] {",
    "  z-index: 2147483000 !important;",
    "}",

    /* Keep Channel 4 exit/playback confirmation modals above video */
    "[data-test-id='component-notification'],",
    "[data-test-id='component-exit-playback-overlay'],",
    "[data-test-id='component-exit-overlay'] {",
    "  z-index: 2147483600 !important;",
    "  transform: translateZ(0) !important;",
    "}",

    ".fp-modal-btn-focus {",
    "  background: #98F470 !important;",
    "  color: #070B14 !important;",
    "  box-shadow: 0 0 0 4px #98F470, 0 8px 28px rgba(0,0,0,0.65) !important;",
    "  transform: scale(1.04) !important;",
    "}",

    /* Hide Channel 4's redundant native HUD while our Media OSD is active */
    "body.fp-osd-open [class*='livePlayerUI_'],",
    "body.fp-osd-open [class*='playerUI_'],",
    "body.fp-osd-open [class*='PlayerControls'],",
    "body.fp-osd-open [class*='ControlBar'] {",
    "  opacity: 0 !important;",
    "  pointer-events: none !important;",
    "}",

    /* ==================== NATIVE-INTEGRATED FOURPLAY SETTINGS & APP INFO ==================== */
    "#fp-settings-nav-item, #fp-appinfo-nav-item {",
    "  height: 69px; box-sizing: border-box; display: flex; align-items: center;",
    "  padding: 0 18px; font-family: sans-serif; font-size: 27px; font-weight: 400;",
    "  color: #E2E8F0; background: transparent; cursor: none; white-space: nowrap;",
    "}",
    "#fp-settings-nav-item.fp-nav-active, #fp-appinfo-nav-item.fp-nav-active {",
    "  background: #000000; color: #FFFFFF; font-weight: 700;",
    "}",
    "#fp-settings-nav-item.fp-nav-focused, #fp-appinfo-nav-item.fp-nav-focused {",
    "  background: #98F470 !important; color: #000000 !important; font-weight: 700 !important;",
    "}",
    ".fp-signout-divider {",
    "  border-top: 1px solid rgba(255,255,255,0.18) !important;",
    "  margin-top: 8px !important; padding-top: 8px !important;",
    "}",

    /* When FourPlay Options or App Info tab is selected inside Settings, suppress native highlight & header */
    "body.fp-settings-tab-open [data-test-id='view-settings-page'] [data-test-id='component-scrollable-list'] [class*='focused'],",
    "body.fp-settings-tab-open [data-test-id='view-settings-page'] [data-test-id='component-scrollable-list'] [class*='active'],",
    "body.fp-settings-tab-open [data-test-id='view-settings-menu'] [class*='focused'],",
    "body.fp-settings-tab-open [data-test-id='view-settings-menu'] [class*='active'] {",
    "  background: transparent !important; color: #E2E8F0 !important;",
    "}",
    "body.fp-settings-tab-open [data-test-id='view-settings-page'] [class*='header'],",
    "body.fp-settings-tab-open [data-test-id='view-settings-page'] [class*='Header'],",
    "body.fp-settings-tab-open [data-test-id='view-settings-page'] [class*='breadcrumb'] {",
    "  visibility: hidden !important; opacity: 0 !important;",
    "}",

    "#fp-settings-pane {",
    "  position: fixed; top: 0; left: 520px; right: 0; bottom: 0; z-index: 2147482500;",
    "  padding: 120px 96px 60px 64px; box-sizing: border-box;",
    "  background: #1D1D1D; color: #FFFFFF; font-family: sans-serif;",
    "  display: none; flex-direction: column;",
    "}",
    "#fp-settings-pane.fp-pane-visible { display: flex; }",
    "#fp-settings-pane.fp-pane-modal {",
    "  left: 0; background: rgba(12, 12, 12, 0.94); align-items: center; justify-content: center; padding: 48px;",
    "}",
    "#fp-settings-breadcrumb {",
    "  position: fixed; top: 118px; left: 120px; z-index: 2147482600;",
    "  padding: 6px 24px 6px 0; background: #1D1D1D;",
    "  font-size: 44px; font-weight: 800; font-style: italic; color: #FFFFFF;",
    "  letter-spacing: -0.5px; pointer-events: none;",
    "}",
    "#fp-settings-pane.fp-pane-modal #fp-settings-breadcrumb { display: none; }",
    "#fp-settings-breadcrumb span { color: #9CA3AF; font-weight: 700; }",
    "#fp-settings-box {",
    "  width: 100%; max-width: 860px; margin-top: 150px; display: flex; flex-direction: column;",
    "}",
    "#fp-settings-pane.fp-pane-modal #fp-settings-box {",
    "  margin-top: 0; background: #1D1D1D; border: 1px solid rgba(255,255,255,0.16);",
    "  padding: 36px 42px; box-shadow: 0 24px 64px rgba(0,0,0,0.8);",
    "}",
    "#fp-settings-rows {",
    "  border-top: 1px solid rgba(255,255,255,0.14); border-bottom: 1px solid rgba(255,255,255,0.14);",
    "}",
    ".fp-set-row {",
    "  display: flex; align-items: center; justify-content: space-between; gap: 24px;",
    "  padding: 19px 22px; background: transparent;",
    "  border-bottom: 1px solid rgba(255,255,255,0.1); color: #F3F4F6;",
    "}",
    ".fp-set-row:last-child { border-bottom: none; }",
    ".fp-set-text { display: flex; flex-direction: column; gap: 3px; min-width: 0; }",
    ".fp-set-label { font-size: 24px; font-weight: 500; color: #FFFFFF; }",
    ".fp-set-desc { font-size: 16px; color: #9CA3AF; font-weight: 400; }",
    ".fp-set-val { font-size: 21px; font-weight: 700; color: #D1D5DB; white-space: nowrap; }",
    ".fp-set-row.fp-set-focused {",
    "  background: #98F470 !important; color: #000000 !important;",
    "}",
    ".fp-set-row.fp-set-focused .fp-set-label { color: #000000 !important; font-weight: 700; }",
    ".fp-set-row.fp-set-focused .fp-set-desc { color: #1A2E12 !important; }",
    ".fp-set-row.fp-set-focused .fp-set-val { color: #000000 !important; font-weight: 800; }",
    "#fp-settings-footer {",
    "  margin-top: 22px; font-size: 16px; color: #737373;",
    "}",

    /* App Information unified with Channel 4's native System Information screen */
    "#fp-settings-pane.fp-appinfo-mode #fp-settings-box {",
    "  margin-top: 230px; max-width: 1030px; flex: 1; justify-content: space-between;",
    "}",
    ".fp-info-grid {",
    "  display: grid; grid-template-columns: 310px 28px 1fr; row-gap: 10px;",
    "  font-size: 24px; line-height: 1.4;",
    "}",
    ".fp-info-k { color: #FFFFFF; font-weight: 500; }",
    ".fp-info-c { color: #A3A3A3; text-align: center; }",
    ".fp-info-v { color: #D4D4D4; font-weight: 400; font-variant-numeric: tabular-nums; }",
    ".fp-info-v.fp-info-lime { color: #98F470; font-weight: 600; }",
    ".fp-info-actions {",
    "  display: flex; justify-content: flex-end; gap: 20px; margin-top: 40px; padding-bottom: 24px;",
    "}",
    ".fp-info-btn {",
    "  padding: 18px 34px; font-size: 25px; font-weight: 500;",
    "  background: #3D3D3D; color: #FFFFFF;",
    "}",
    ".fp-info-btn.fp-set-focused {",
    "  background: #98F470 !important; color: #000000 !important; font-weight: 700;",
    "}",

    /* Main Left-Hand Sidebar Update Entry + Full Right-Hand Native Update Page */
    "#fp-main-update-item {",
    "  height: 68px; box-sizing: border-box; display: flex; align-items: center;",
    "  padding: 0 28px 0 60px; font-family: sans-serif; font-size: 27px; font-weight: 400;",
    "  color: #E5E7EB; background: transparent; white-space: nowrap;",
    "}",
    "#fp-main-update-item.fp-upd-focused {",
    "  background: #98F470 !important; color: #000000 !important; font-weight: 700 !important;",
    "}",
    "#fp-main-update-item.fp-upd-active {",
    "  background: #000000 !important; color: #FFFFFF !important; font-weight: 700 !important;",
    "}",
    "body.fp-main-upd-focused [data-test-id='component-main-menu'] [class*='focused'],",
    "body.fp-main-upd-focused [data-test-id='component-main-menu'] [class*='active'] {",
    "  background: transparent !important; color: #D4D4D4 !important;",
    "}",

    "#fp-update-pane {",
    "  position: fixed; top: 0; left: 360px; right: 0; bottom: 0; z-index: 2147482900;",
    "  background: #1D1D1D; color: #FFFFFF; font-family: sans-serif;",
    "  padding: 118px 110px 80px 96px; box-sizing: border-box;",
    "  display: none; flex-direction: column; justify-content: space-between;",
    "}",
    "#fp-update-pane.fp-upd-visible { display: flex; }",
    "#fp-update-pane.fp-upd-fullscreen { left: 0; z-index: 2147483480; padding: 118px 160px 80px 160px; }",
    "#fp-update-main { max-width: 1020px; display: flex; flex-direction: column; gap: 36px; }",
    "#fp-update-title { font-size: 44px; font-weight: 800; font-style: italic; color: #FFFFFF; letter-spacing: -0.5px; }",
    "#fp-update-notes-sec { display: flex; flex-direction: column; gap: 14px; }",
    "#fp-update-notes-hdr { font-size: 16px; font-weight: 700; letter-spacing: 0.9px; text-transform: uppercase; color: #9CA3AF; }",
    "#fp-update-notes-list { border-top: 1px solid rgba(255,255,255,0.14); padding-top: 18px; display: flex; flex-direction: column; gap: 12px; font-size: 22px; color: #E5E7EB; line-height: 1.45; }",
    ".fp-upd-note-line { display: flex; gap: 14px; align-items: flex-start; }",
    ".fp-upd-bullet { color: #98F470; font-weight: 800; }",
    "#fp-update-status-msg { font-size: 21px; color: #D4D4D4; line-height: 1.45; display: none; }",
    "#fp-update-prog-wrap { display: none; flex-direction: column; gap: 12px; max-width: 780px; }",
    "#fp-update-prog-wrap.fp-prog-active { display: flex; }",
    "#fp-update-prog-top { display: flex; justify-content: space-between; font-size: 22px; font-weight: 700; }",
    "#fp-update-prog-pct { color: #98F470; font-variant-numeric: tabular-nums; }",
    "#fp-update-prog-track { width: 100%; height: 10px; background: rgba(255,255,255,0.16); overflow: hidden; }",
    "#fp-update-prog-fill { height: 100%; width: 0%; background: #98F470; transition: width 0.14s linear; }",
    "#fp-update-prog-sub { display: flex; justify-content: space-between; font-size: 17px; color: #9CA3AF; }",
    "#fp-update-foot { display: flex; align-items: center; justify-content: space-between; padding-top: 24px; }",
    "#fp-update-hint { font-size: 17px; color: #737373; }",
    "#fp-update-btns { display: flex; gap: 18px; }",
    ".fp-upd-btn {",
    "  padding: 18px 36px; font-size: 25px; font-weight: 500;",
    "  background: #3D3D3D; color: #FFFFFF;",
    "}",
    ".fp-upd-btn.fp-set-focused { background: #98F470 !important; color: #000000 !important; font-weight: 700; }",

    /* ==================== 100% SOLID 5-CHANNEL EPG GRID ==================== */
    "#fp-epg-root {",
    "  position: fixed; top: 0; left: 0; right: 0; bottom: 0;",
    "  background: #070B14; color: #F1F5F9;",
    "  font-family: sans-serif; z-index: 2147482000;",
    "  display: none; flex-direction: column; overflow: hidden;",
    "  user-select: none; opacity: 1 !important;",
    "  transform: translate3d(0, 0, 0); will-change: transform;",
    "  transition: transform 0.18s cubic-bezier(0.2, 0, 0, 1);",
    "}",
    "#fp-epg-root.fp-visible { display: flex; }",
    "#fp-epg-root.fp-menu-open { transform: translate3d(360px, 0, 0); }",

    "#fp-epg-scrim {",
    "  position: absolute; top: 0; left: 0; right: 0; bottom: 0;",
    "  background: rgba(5, 8, 15, 0.62); z-index: 50;",
    "  display: none; pointer-events: none;",
    "}",
    "#fp-epg-root.fp-menu-open #fp-epg-scrim { display: block; }",

    "#fp-epg-hero {",
    "  height: 326px; min-height: 326px; display: flex; flex-direction: row;",
    "  justify-content: space-between; box-sizing: border-box;",
    "  padding: 26px 42px 20px 42px;",
    "  background: linear-gradient(180deg, #0E1525 0%, #070B14 100%);",
    "  border-bottom: 1px solid rgba(255,255,255,0.09); position: relative;",
    "}",
    "#fp-epg-hero-info {",
    "  flex: 1; display: flex; flex-direction: column;",
    "  justify-content: space-between; padding-right: 34px; z-index: 2;",
    "}",
    "#fp-epg-top-bar {",
    "  display: flex; align-items: center; justify-content: space-between; margin-bottom: 6px;",
    "}",
    "#fp-epg-badges { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }",
    ".fp-badge {",
    "  display: inline-flex; align-items: center; padding: 4px 11px; border-radius: 5px;",
    "  font-size: 15px; font-weight: 700; letter-spacing: 0.4px;",
    "  background: rgba(255,255,255,0.1); color: #E2E8F0;",
    "  border: 1px solid rgba(255,255,255,0.1);",
    "}",
    ".fp-badge-live { background: #98F470; color: #070B14; border-color: #98F470; }",
    ".fp-badge-amber { background: #F59E0B; color: #070B14; border-color: #F59E0B; }",
    ".fp-badge-ch { background: #141E33; color: #FFFFFF; font-size: 16px; border: 1px solid rgba(255,255,255,0.16); }",
    "#fp-epg-clock {",
    "  font-size: 22px; font-weight: 700; color: #94A3B8; font-variant-numeric: tabular-nums;",
    "}",
    "#fp-epg-title {",
    "  font-size: 36px; font-weight: 800; color: #FFFFFF; line-height: 1.15;",
    "  margin: 4px 0 6px 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;",
    "}",
    "#fp-epg-time-row {",
    "  display: flex; align-items: center; gap: 16px; font-size: 19px; color: #98F470;",
    "  font-weight: 700; margin-bottom: 8px; font-variant-numeric: tabular-nums;",
    "}",
    "#fp-epg-prog-wrap {",
    "  width: 240px; height: 6px; background: rgba(255,255,255,0.14); border-radius: 3px; overflow: hidden;",
    "}",
    "#fp-epg-prog-fill { height: 100%; background: #98F470; width: 0%; }",
    "#fp-epg-summary {",
    "  font-size: 20px; line-height: 1.4; color: #CBD5E1; max-height: 84px; overflow: hidden;",
    "  display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical;",
    "}",
    "#fp-epg-hints {",
    "  display: flex; align-items: center; gap: 22px; font-size: 15px; color: #64748B; margin-top: 8px;",
    "}",
    ".fp-key-cap {",
    "  display: inline-block; padding: 2px 8px; border-radius: 4px; background: #131B2E;",
    "  color: #E2E8F0; font-weight: 700; font-size: 13px; margin-right: 5px;",
    "  border: 1px solid rgba(255,255,255,0.14);",
    "}",
    "#fp-epg-art-wrap {",
    "  display: none; width: 492px; min-width: 492px; height: 276px; border-radius: 10px; overflow: hidden;",
    "  background: #070B14; position: relative; border: none;",
    "}",
    "#fp-epg-root.fp-pip-active #fp-epg-art-wrap { display: block; }",
    "#fp-epg-art { display: none !important; }",

    "#fp-epg-grid-area { flex: 1; display: flex; flex-direction: column; overflow: hidden; position: relative; }",
    "#fp-epg-header-row {",
    "  height: 48px; min-height: 48px; display: flex; flex-direction: row;",
    "  background: #0A101E; border-bottom: 1px solid rgba(255,255,255,0.1);",
    "}",
    "#fp-epg-corner {",
    "  width: 210px; min-width: 210px; display: flex; align-items: center; justify-content: center;",
    "  font-size: 14px; font-weight: 800; color: #98F470; letter-spacing: 1px;",
    "  border-right: 1px solid rgba(255,255,255,0.1); background: #0A101E; z-index: 5;",
    "}",
    "#fp-epg-ruler-viewport { flex: 1; overflow: hidden; position: relative; }",
    "#fp-epg-ruler-track { position: absolute; top: 0; bottom: 0; left: 0; transition: transform 0.16s ease-out; }",
    ".fp-ruler-tick {",
    "  position: absolute; top: 0; bottom: 0; border-left: 1px solid rgba(255,255,255,0.09);",
    "  padding-left: 10px; display: flex; align-items: center; font-variant-numeric: tabular-nums;",
    "  font-size: 17px; font-weight: 600; color: #94A3B8; box-sizing: border-box;",
    "}",
    ".fp-ruler-tick.fp-tick-midnight { color: #98F470; font-weight: 800; border-left-color: rgba(152,244,112,0.45); }",
    "#fp-epg-rows-wrap { flex: 1; display: flex; flex-direction: column; overflow: hidden; position: relative; }",
    ".fp-epg-row {",
    "  flex: 1; display: flex; flex-direction: row; border-bottom: 1px solid rgba(255,255,255,0.06);",
    "  min-height: 112px; position: relative;",
    "}",
    ".fp-epg-ch-cell {",
    "  width: 210px; min-width: 210px; background: #0A101E; border-right: 1px solid rgba(255,255,255,0.09);",
    "  display: flex; align-items: center; justify-content: center; padding: 0 18px; box-sizing: border-box; z-index: 5;",
    "}",
    ".fp-epg-row.fp-row-active .fp-epg-ch-cell {",
    "  background: #131D33; border-right: 3px solid #98F470;",
    "}",
    ".fp-ch-logo { display: inline-flex; align-items: center; justify-content: center; }",
    ".fp-pip-logo { display: inline-flex; align-items: center; vertical-align: middle; margin-left: 4px; }",
    ".fp-epg-track-viewport { flex: 1; overflow: hidden; position: relative; background: #070B14; }",
    ".fp-epg-track { position: absolute; top: 7px; bottom: 7px; left: 0; transition: transform 0.16s ease-out; }",
    ".fp-prog-cell {",
    "  position: absolute; top: 0; bottom: 0; box-sizing: border-box;",
    "  background: #101726; border: 1px solid rgba(255,255,255,0.08); border-radius: 7px;",
    "  padding: 10px 14px; overflow: hidden; display: flex; flex-direction: column; justify-content: center;",
    "}",
    ".fp-prog-cell.fp-is-now { background: #162138; border-color: rgba(152,244,112,0.35); }",
    ".fp-prog-cell.fp-is-past { opacity: 0.55; }",
    ".fp-prog-cell.fp-focused {",
    "  background: #98F470 !important; border-color: #FFFFFF !important;",
    "  color: #070B14 !important; z-index: 4;",
    "  box-shadow: 0 6px 24px rgba(152,244,112,0.35);",
    "}",
    ".fp-cell-title {",
    "  font-size: 20px; font-weight: 700; color: #F1F5F9;",
    "  white-space: nowrap; overflow: hidden; text-overflow: ellipsis;",
    "}",
    ".fp-cell-meta {",
    "  font-size: 15px; color: #94A3B8; margin-top: 4px; font-variant-numeric: tabular-nums;",
    "  white-space: nowrap; overflow: hidden; text-overflow: ellipsis;",
    "}",
    ".fp-prog-cell.fp-focused .fp-cell-title { color: #070B14 !important; font-weight: 800; }",
    ".fp-prog-cell.fp-focused .fp-cell-meta { color: #162312 !important; font-weight: 700; }",
    "#fp-now-line {",
    "  position: absolute; top: 0; bottom: 0; width: 2px; background: #98F470;",
    "  box-shadow: 0 0 10px rgba(152,244,112,0.95); z-index: 3; pointer-events: none;",
    "  transition: left 0.16s ease-out;",
    "}",
    "#fp-now-dot {",
    "  position: absolute; top: -5px; left: -4px; width: 10px; height: 10px;",
    "  border-radius: 50%; background: #98F470;",
    "}",

    /* ==================== UNIFIED CINEMA-GRADE SVG TRANSPORT & SLIDER OSD ==================== */
    "#fp-osd {",
    "  position: fixed; left: 0; right: 0; bottom: 0; z-index: 2147483200;",
    "  padding: 84px 56px 40px 56px; box-sizing: border-box;",
    "  background: linear-gradient(180deg, rgba(7,11,20,0) 0%, rgba(7,11,20,0.82) 42%, rgba(7,11,20,0.97) 100%);",
    "  color: #F8FAFC; font-family: sans-serif; display: none; flex-direction: column; gap: 22px;",
    "  transform: translateZ(0);",
    "}",
    "#fp-osd.fp-osd-visible { display: flex; }",
    "#fp-osd-top {",
    "  display: flex; align-items: flex-end; justify-content: space-between; gap: 24px;",
    "}",
    "#fp-osd-meta { display: flex; flex-direction: column; gap: 6px; min-width: 0; flex: 1; }",
    "#fp-osd-badges { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }",
    "#fp-osd-title {",
    "  font-size: 36px; font-weight: 800; color: #FFFFFF; letter-spacing: -0.3px;",
    "  white-space: nowrap; overflow: hidden; text-overflow: ellipsis;",
    "}",
    "#fp-osd-sub {",
    "  font-size: 18px; color: #94A3B8; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;",
    "}",
    "#fp-osd-clock {",
    "  font-size: 26px; font-weight: 700; color: #CBD5E1; font-variant-numeric: tabular-nums;",
    "}",

    /* Unified single-line transport icons + interactive time slider */
    "#fp-osd-transport-bar {",
    "  display: flex; align-items: center; gap: 14px;",
    "}",
    ".fp-icon-btn {",
    "  width: 48px; height: 48px; min-width: 48px; border-radius: 50%;",
    "  display: inline-flex; align-items: center; justify-content: center;",
    "  background: rgba(255,255,255,0.12); color: #F1F5F9;",
    "  border: 2px solid transparent; transition: transform 0.12s ease, background 0.12s ease;",
    "}",
    ".fp-icon-btn.fp-icon-primary {",
    "  width: 58px; height: 58px; min-width: 58px;",
    "  background: rgba(255,255,255,0.2); color: #FFFFFF;",
    "}",
    ".fp-icon-btn.fp-icon-pill {",
    "  width: auto; min-width: 48px; padding: 0 16px; border-radius: 24px;",
    "  font-size: 15px; font-weight: 800; letter-spacing: 0.4px; gap: 7px;",
    "}",
    ".fp-icon-btn.fp-icon-active {",
    "  border-color: rgba(152,244,112,0.65); color: #98F470;",
    "}",
    ".fp-icon-btn.fp-icon-amber {",
    "  border-color: rgba(245,158,11,0.85); color: #FBBF24;",
    "}",
    ".fp-icon-btn.fp-osd-focused {",
    "  background: #98F470 !important; color: #070B14 !important;",
    "  border-color: #FFFFFF !important; transform: scale(1.1);",
    "  box-shadow: 0 0 22px rgba(152,244,112,0.55);",
    "}",

    /* Inline Time Slider */
    "#fp-slider-wrap {",
    "  flex: 1; display: flex; align-items: center; gap: 14px; margin: 0 8px;",
    "}",
    ".fp-slider-time {",
    "  font-size: 17px; font-weight: 700; color: #CBD5E1; font-variant-numeric: tabular-nums;",
    "  min-width: 48px;",
    "}",
    "#fp-slider-track-box {",
    "  flex: 1; height: 32px; display: flex; align-items: center; position: relative;",
    "}",
    "#fp-slider-track {",
    "  width: 100%; height: 6px; border-radius: 4px; background: rgba(255,255,255,0.22);",
    "  position: relative; transition: height 0.12s ease;",
    "}",
    "#fp-slider-wrap.fp-slider-focused #fp-slider-track {",
    "  height: 10px; background: rgba(255,255,255,0.32);",
    "}",
    "#fp-slider-fill {",
    "  position: absolute; left: 0; top: 0; bottom: 0; width: 0%;",
    "  background: #98F470; border-radius: 4px;",
    "}",
    "#fp-slider-thumb {",
    "  position: absolute; top: 50%; left: 0%; width: 16px; height: 16px;",
    "  border-radius: 50%; background: #FFFFFF; transform: translate(-50%, -50%);",
    "  box-shadow: 0 0 8px rgba(0,0,0,0.65); transition: width 0.12s ease, height 0.12s ease;",
    "}",
    "#fp-slider-wrap.fp-slider-focused #fp-slider-thumb {",
    "  width: 24px; height: 24px; background: #98F470; border: 3px solid #FFFFFF;",
    "  box-shadow: 0 0 18px rgba(152,244,112,0.9);",
    "}",
    "#fp-slider-hint {",
    "  position: absolute; top: -32px; left: 50%; transform: translateX(-50%);",
    "  padding: 3px 10px; border-radius: 6px; background: #98F470; color: #070B14;",
    "  font-size: 13px; font-weight: 800; white-space: nowrap; display: none;",
    "}",
    "#fp-slider-wrap.fp-slider-focused #fp-slider-hint { display: block; }",

    /* ==================== TUNING VEIL ==================== */

    "#fp-tuning-veil {",
    "  position: fixed; top: 0; left: 0; right: 0; bottom: 0; z-index: 2147483280;",
    "  background: #070B14; display: none; flex-direction: column;",
    "  align-items: center; justify-content: center; gap: 14px;",
    "  color: #F8FAFC; font-family: sans-serif; pointer-events: none;",
    "  transform: translateZ(0); will-change: transform;",
    "}",
    "#fp-tuning-veil.fp-tuning-visible { display: flex; }",
    "#fp-tuning-ch { font-size: 34px; font-weight: 800; color: #FFFFFF; }",
    "#fp-tuning-sub { font-size: 18px; color: #98F470; font-weight: 700; }",

    /* ==================== TIVIMATE-STYLE NOW & NEXT ZAP BANNER ==================== */
    "#fp-zap-toast {",
    "  position: fixed; left: 50%; bottom: 48px; transform: translateX(-50%); z-index: 2147483300;",
    "  background: rgba(10, 16, 30, 0.96); border: 1px solid rgba(255,255,255,0.16);",
    "  border-radius: 14px; padding: 18px 26px; width: 760px; max-width: 90vw;",
    "  display: none; align-items: stretch; gap: 18px; color: #FFFFFF; font-family: sans-serif;",
    "  box-shadow: 0 18px 44px rgba(0,0,0,0.75);",
    "}",
    "#fp-zap-toast.fp-zap-visible { display: flex; }",
    "#fp-zap-bar { width: 8px; border-radius: 4px; background: #98F470; }",
    "#fp-zap-body { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 6px; }",
    "#fp-zap-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; }",
    "#fp-zap-ch-wrap { display: flex; align-items: center; gap: 10px; }",
    "#fp-zap-num { display: inline-flex; align-items: center; justify-content: center; width: 28px; height: 28px; border-radius: 6px; background: rgba(255,255,255,0.14); font-size: 15px; font-weight: 800; color: #98F470; }",
    "#fp-zap-ch { font-size: 24px; font-weight: 800; color: #FFFFFF; }",
    "#fp-zap-time { font-size: 16px; font-weight: 700; color: #94A3B8; font-variant-numeric: tabular-nums; }",
    "#fp-zap-prog { font-size: 20px; font-weight: 700; color: #F8FAFC; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }",
    "#fp-zap-track { width: 100%; height: 5px; border-radius: 3px; background: rgba(255,255,255,0.16); overflow: hidden; }",
    "#fp-zap-fill { height: 100%; background: #98F470; width: 0%; }",
    "#fp-zap-next { font-size: 15px; color: #94A3B8; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }",

    /* ==================== REMINDER & AUTO-SWITCH MODAL + BANNER ==================== */
    "#fp-rem-modal {",
    "  position: fixed; top: 0; left: 0; right: 0; bottom: 0; z-index: 2147483400;",
    "  background: rgba(5, 8, 15, 0.78); display: none; align-items: center; justify-content: center;",
    "  font-family: sans-serif; color: #F8FAFC; transform: translateZ(0); will-change: transform;",
    "}",
    "#fp-rem-modal.fp-rem-visible { display: flex; }",
    "#fp-rem-box {",
    "  width: 640px; max-width: 90vw; background: #0E1525; border: 1px solid rgba(255,255,255,0.16);",
    "  border-radius: 14px; padding: 28px 32px; box-shadow: 0 24px 60px rgba(0,0,0,0.8);",
    "  display: flex; flex-direction: column; gap: 16px;",
    "}",
    "#fp-rem-kicker { font-size: 14px; font-weight: 800; color: #98F470; letter-spacing: 0.6px; text-transform: uppercase; }",
    "#fp-rem-title { font-size: 28px; font-weight: 800; color: #FFFFFF; line-height: 1.2; }",
    "#fp-rem-meta { font-size: 17px; color: #94A3B8; }",
    "#fp-rem-rows { display: flex; flex-direction: column; gap: 10px; margin-top: 6px; }",
    ".fp-rem-row {",
    "  display: flex; align-items: center; justify-content: space-between; padding: 15px 20px;",
    "  border-radius: 10px; background: #141E33; border: 2px solid transparent;",
    "  font-size: 20px; font-weight: 700; color: #E2E8F0;",
    "}",
    ".fp-rem-row.fp-rem-focused {",
    "  background: #98F470; color: #070B14; border-color: #FFFFFF;",
    "  box-shadow: 0 6px 22px rgba(152,244,112,0.35);",
    "}",
    "#fp-rem-toast {",
    "  position: fixed; top: 36px; right: 48px; z-index: 2147483450;",
    "  background: rgba(10, 16, 30, 0.96); border: 2px solid #98F470;",
    "  border-radius: 14px; padding: 18px 24px; width: 520px; max-width: 88vw;",
    "  display: none; flex-direction: column; gap: 8px; color: #FFFFFF; font-family: sans-serif;",
    "  box-shadow: 0 18px 44px rgba(0,0,0,0.8); transform: translateZ(0); will-change: transform;",
    "}",
    "#fp-rem-toast.fp-rem-toast-visible { display: flex; }",
    "#fp-rem-toast-head { font-size: 15px; font-weight: 800; color: #98F470; letter-spacing: 0.4px; }",
    "#fp-rem-toast-title { font-size: 22px; font-weight: 800; color: #FFFFFF; }",
    "#fp-rem-toast-hint { font-size: 15px; color: #CBD5E1; }",

    /* ==================== DIAGNOSTICS / REPORT ISSUE MODAL ==================== */
    "#fp-diag-modal {",
    "  position: fixed; top: 0; left: 0; right: 0; bottom: 0; z-index: 2147483460;",
    "  background: rgba(5, 8, 15, 0.86); display: none; align-items: center; justify-content: center;",
    "  font-family: sans-serif; color: #F8FAFC; transform: translateZ(0); will-change: transform;",
    "}",
    "#fp-diag-modal.fp-diag-visible { display: flex; }",
    "#fp-diag-box {",
    "  width: 920px; max-width: 92vw; background: #0E1525; border: 1px solid rgba(255,255,255,0.16);",
    "  border-radius: 14px; padding: 28px 34px; box-shadow: 0 24px 60px rgba(0,0,0,0.85);",
    "  display: flex; flex-direction: column; gap: 14px;",
    "}",
    "#fp-diag-head { display: flex; align-items: center; justify-content: space-between; }",
    "#fp-diag-title { font-size: 26px; font-weight: 800; color: #FFFFFF; }",
    "#fp-diag-sub { font-size: 16px; color: #98F470; font-weight: 700; }",
    "#fp-diag-body { display: flex; gap: 24px; align-items: flex-start; }",
    "#fp-diag-left { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 12px; }",
    "#fp-diag-qr-wrap { width: 224px; min-width: 224px; background: #FFFFFF; border-radius: 12px; padding: 12px; display: flex; flex-direction: column; align-items: center; gap: 8px; box-sizing: border-box; }",
    "#fp-diag-qr { width: 200px; height: 200px; display: block; }",
    "#fp-diag-qr-cap { font-size: 13px; font-weight: 800; color: #070B14; text-align: center; }",
    "#fp-diag-meta { font-size: 15px; color: #CBD5E1; background: #141E33; padding: 12px 16px; border-radius: 8px; font-family: monospace; line-height: 1.5; }",
    "#fp-diag-log { font-size: 14px; color: #94A3B8; background: #070B14; padding: 14px 16px; border-radius: 8px; font-family: monospace; line-height: 1.45; max-height: 240px; overflow: hidden; white-space: pre-wrap; }",
    "#fp-diag-foot { font-size: 15px; color: #94A3B8; display: flex; justify-content: space-between; }"
  ].join("\n");

  // Crisp inline SVG icons for unified Player OSD
  var SVG_PLAY =
    "<svg width='26' height='26' viewBox='0 0 24 24' fill='currentColor'><path d='M8 5.14v14l11-7-11-7z'/></svg>";
  var SVG_PAUSE =
    "<svg width='26' height='26' viewBox='0 0 24 24' fill='currentColor'><rect x='6' y='5' width='4.2' height='14' rx='1.2'/><rect x='13.8' y='5' width='4.2' height='14' rx='1.2'/></svg>";
  var SVG_SKIP_BACK =
    "<svg width='24' height='24' viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='2.1' stroke-linecap='round' stroke-linejoin='round'>" +
    "<path d='M3 12a9 9 0 1 0 3-6.7L3 8'/><path d='M3 3v5h5'/>" +
    "<text x='12' y='15.2' text-anchor='middle' font-size='7.8' font-weight='800' fill='currentColor' stroke='none'>10</text></svg>";
  var SVG_SKIP_FWD =
    "<svg width='24' height='24' viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='2.1' stroke-linecap='round' stroke-linejoin='round'>" +
    "<path d='M21 12a9 9 0 1 1-3-6.7L21 8'/><path d='M21 3v5h-5'/>" +
    "<text x='12' y='15.2' text-anchor='middle' font-size='7.8' font-weight='800' fill='currentColor' stroke='none'>10</text></svg>";
  var SVG_RESTART =
    "<svg width='22' height='22' viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='2.2' stroke-linecap='round' stroke-linejoin='round'>" +
    "<path d='M4 4v6h6'/><path d='M20 12a8 8 0 0 0-14.3-4.9L4 10'/><path d='M4 14a8 8 0 0 0 15.2 2'/></svg>";
  var SVG_CC =
    "<svg width='24' height='24' viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'>" +
    "<rect x='2.5' y='5' width='19' height='14' rx='2.5'/>" +
    "<path d='M10.2 10.2a2 2 0 1 0 0 3.6'/><path d='M16.2 10.2a2 2 0 1 0 0 3.6'/></svg>";

  function ensureStyles() {
    if (!document.getElementById("fourplay-tv-style")) {
      var st = document.createElement("style");
      st.id = "fourplay-tv-style";
      st.textContent = BASE_CSS;
      (document.head || document.documentElement).appendChild(st);
    }
  }

  function fitRoot() {
    var r = document.getElementById("appRoot");
    if (!r) return;
    var rw = r.offsetWidth || 1920;
    var rh = r.offsetHeight || 1080;
    var vw = window.innerWidth;
    var vh = window.innerHeight;
    if (vw > 0 && vh > 0 && (Math.abs(vw - rw) > 8 || Math.abs(vh - rh) > 8)) {
      var s = Math.min(vw / rw, vh / rh);
      var ox = Math.max(0, Math.floor((vw - rw * s) / 2));
      var oy = Math.max(0, Math.floor((vh - rh * s) / 2));
      r.style.transformOrigin = "0 0";
      r.style.transform = "translate(" + ox + "px," + oy + "px) scale(" + s + ")";
      var lw = document.getElementById("loader-wrapper");
      if (lw) {
        lw.style.transformOrigin = "0 0";
        lw.style.transform = "translate(" + ox + "px," + oy + "px) scale(" + s + ")";
      }
    }
  }

  ensureStyles();
  fitRoot();
  window.addEventListener("resize", fitRoot);
  setTimeout(fitRoot, 600);

  // ---------------------------------------------------------------------------
  // 2. Clean Synthetic Key Helpers & React Fiber Utilities
  // ---------------------------------------------------------------------------
  function dispatchSyntheticKey(key, code, keyCode, holdMs) {
    var evDown = new KeyboardEvent("keydown", {
      key: key, code: code, keyCode: keyCode, which: keyCode, bubbles: true, cancelable: true
    });
    evDown.__fpSynthetic = true;
    document.dispatchEvent(evDown);
    setTimeout(function () {
      var evUp = new KeyboardEvent("keyup", {
        key: key, code: code, keyCode: keyCode, which: keyCode, bubbles: true, cancelable: true
      });
      evUp.__fpSynthetic = true;
      document.dispatchEvent(evUp);
      syncMenuScrimState();
    }, holdMs || 85);
  }

  function dispatchSingleEscape(holdMs) {
    dispatchSyntheticKey("Escape", "Escape", 27, holdMs || 90);
  }

  function dispatchSyntheticArrowRight() {
    dispatchSyntheticKey("ArrowRight", "ArrowRight", 39, 55);
  }

  function invokeReactOnClick(el) {
    if (!el) return false;
    var keys = Object.keys(el);
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i];
      if (k.indexOf("__reactProps$") === 0 && el[k] && typeof el[k].onClick === "function") {
        el[k].onClick({ preventDefault: function () {}, stopPropagation: function () {} });
        return true;
      }
    }
    for (var j = 0; j < keys.length; j++) {
      var fk = keys[j];
      if (fk.indexOf("__reactFiber$") === 0 || fk.indexOf("__reactInternalInstance$") === 0) {
        var cur = el[fk];
        for (var d = 0; cur && d < 10; d++, cur = cur.return) {
          var p = cur.memoizedProps || cur.pendingProps;
          if (p && typeof p.onClick === "function") {
            p.onClick({ preventDefault: function () {}, stopPropagation: function () {} });
            return true;
          }
        }
      }
    }
    el.click();
    return true;
  }

  function getReactRouterHistory() {
    var root = document.getElementById("appRoot");
    if (!root) return null;
    var startNode = null;
    var rKeys = Object.keys(root);
    for (var i = 0; i < rKeys.length; i++) {
      if (rKeys[i].indexOf("__reactContainer$") === 0 || rKeys[i].indexOf("__reactFiber$") === 0) {
        startNode = root[rKeys[i]];
        break;
      }
    }
    if (!startNode && root.firstElementChild) {
      var cKeys = Object.keys(root.firstElementChild);
      for (var j = 0; j < cKeys.length; j++) {
        if (cKeys[j].indexOf("__reactFiber$") === 0 || cKeys[j].indexOf("__reactInternalInstance$") === 0) {
          startNode = root.firstElementChild[cKeys[j]];
          break;
        }
      }
    }
    var queue = startNode ? [startNode] : [];
    var visited = 0;
    while (queue.length > 0 && visited < 450) {
      var node = queue.shift();
      visited++;
      var p = node.memoizedProps || node.pendingProps;
      if (p && p.history && typeof p.history.push === "function" && p.history.location) {
        return p.history;
      }
      if (node.child) queue.push(node.child);
      if (node.sibling) queue.push(node.sibling);
    }
    return null;
  }

  function navigateRouter(path) {
    var hist = getReactRouterHistory();
    if (hist) {
      hist.push(path);
    } else {
      window.location.hash = "#" + path;
    }
  }

  var modalSelectedIdx = 0;
  var lastModalEl = null;

  function getActiveConfirmModal() {
    return (
      document.querySelector("[data-test-id='component-exit-playback-overlay']") ||
      document.querySelector("[data-test-id='component-exit-overlay']")
    );
  }

  function getModalButtons(modal) {
    if (!modal) return [];
    var btns = Array.prototype.slice.call(
      modal.querySelectorAll(
        "[data-test-id$='exit-button'], [data-test-id$='cancel-button'], " +
        "[class*='exitOverlay_button'], [class*='exitPlaybackOverlay_button'], [class*='button_button']"
      )
    );
    return btns.filter(function (b) {
      return b.offsetWidth > 0 && b.offsetHeight > 0;
    });
  }

  function syncModalFocusVisuals(modal) {
    var btns = getModalButtons(modal);
    if (!btns.length) return;
    if (modal !== lastModalEl) {
      lastModalEl = modal;
      modalSelectedIdx = 0;
    }
    if (modalSelectedIdx >= btns.length) modalSelectedIdx = 0;
    for (var i = 0; i < btns.length; i++) {
      if (i === modalSelectedIdx) {
        btns[i].classList.add("fp-modal-btn-focus");
      } else {
        btns[i].classList.remove("fp-modal-btn-focus");
      }
    }
  }

  // ---------------------------------------------------------------------------
  // 3. Cinema-Grade Unified SVG Transport & Time Slider OSD
  // ---------------------------------------------------------------------------
  // Genuine official Channel 4 network SVG vector marks (dark-mode white 4 segments + official accents)
  var SVG_CH_C4 =
    "<svg viewBox='0 0 180 240' height='38' fill='#98F470' aria-label='Channel 4'>" +
    "<polygon points='76.8,170.7 99.4,170.7 99.4,240 76.8,240'/>" +
    "<polygon points='109.5,217.4 160.4,217.4 160.4,240 109.5,240'/>" +
    "<polygon points='142.1,138.1 177.6,138.1 177.6,160.7 142.1,160.7'/>" +
    "<polygon points='44.1,217.4 66.7,217.4 66.7,240 44.1,240'/>" +
    "<polygon points='66.7,89.4 66.7,53.5 6.4,128 35.5,128'/>" +
    "<polygon points='76.8,128 99.4,128 99.4,13.3 76.8,41.1'/>" +
    "<polygon points='132.1,31.8 109.5,59.7 109.5,207.4 132.1,207.4'/>" +
    "<polygon points='0,138.1 99.4,138.1 99.4,160.7 0,160.7'/>" +
    "<polygon points='112.6,0 109.5,3.9 109.5,43.7 132.1,15.8'/></svg>";
  var SVG_CH_E4 =
    "<svg viewBox='0 0 72.5 100' height='38' aria-label='E4'>" +
    "<g fill-rule='evenodd' transform='translate(-338.76 -482.36)'>" +
    "<path fill='#FFFFFF' d='m357.31511 582.36218v-8.1178h8.11779v8.1178zm26.67245-13.3364v-14.4967h8.1178v14.4967zm1.2015-86.6636 6.30822 5.1083-7.50993 9.2742v-12.8985zm12.13488 66.949v-8.1178h13.91622v8.1178zm-13.33638 33.051v-8.1178h20.29449v8.1178zm-13.33638 0v-27.8321h8.11749v27.8321zm8.1178-79.1734-1.26201 1.5586h-10.4457l11.70771-14.4571zm13.33638 1.5587h-7.8833l7.8833-9.7349z'/>" +
    "<path fill='#A03BFF' d='m392.5241 530.54448v-1.812c0-1.9071-1.54584-3.4529-3.45317-3.4529h-25.60779c-.72602 0-1.1277-.8424-.6709-1.4067l3.68371-4.5489c.32768-.4047.82073-.6398 1.3418-.6398h21.25318c1.90733 0 3.45317-1.5462 3.45317-3.4532v-1.8117c0-1.9073-1.54584-3.4532-3.45317-3.4532h-23.76471c-1.5626 0-3.04174.7057-4.0251 1.9199l-21.36708 26.3858c-.74673.9225-1.1542 2.073-1.1542 3.2598v3.8945c0 2.1455 1.73922 3.8847 3.8847 3.8847h46.42639c1.90733 0 3.45317-1.5459 3.45317-3.4529v-1.812c0-1.907-1.54584-3.4532-3.45317-3.4532h-38.00832c-.72602 0-1.1277-.842-.67089-1.4063l3.6837-4.5489c.32768-.4048.82073-.6399 1.3418-.6399h33.65371c1.90733 0 3.45317-1.5461 3.45317-3.4531'/>" +
    "</g></svg>";
  var SVG_CH_F4 =
    "<svg viewBox='0 0 105.5 100' height='38' aria-label='Film4'>" +
    "<g fill='none' transform='scale(.30487805)'>" +
    "<path fill='#FFFFFF' d='m152.4573 0 20.714 16.755355-24.66 30.419149v-42.3069207zm-21.0812 68.310883-4.145 5.11331-34.299-.000999 38.444-47.419231zm43.792 5.113011h-25.886l25.886-31.930468zm-26.6571 210.832786v-91.29041h26.657v91.29041zm.001 43.74332v-26.62637h66.64v26.62637zm43.792-108.40736v-26.62637h45.696v26.62637zm-87.584 108.40736v-135.03373h26.655v135.03373zm-43.791 0v-26.62637h26.656v26.62637zm-60.929-108.40736v-26.62637h43.793v26.62637zm43.7935-85.554v41.81047h-33.896z'/>" +
    "<path fill='#E30613' d='m131.56381 116.52921h-43.86361l-.001 23.29161h43.86461v25.52921h-43.86461v54.64997h-26.6992v-129h70.56381zm17.16442 59.74622v-85.274432h26.6992v85.274432zm70.56572-22.92347h19.07057v22.92317h-45.77178v-85.274431h26.70121zm97.42257-62.351261h29.28348v85.274431h-24.01876v-51.49276l-16.45124 33.12667h-13.81887l-16.45124-32.14316v50.50925h-24.01876v-85.274431h29.28348l18.4245 35.421181z'/>" +
    "</g></svg>";
  var SVG_CH_M4 =
    "<svg viewBox='0 0 35.3 26.5' height='38' aria-label='More4'>" +
    "<g fill-rule='evenodd' transform='translate(-53.42 -112.17)'>" +
    "<path fill='#FFFFFF' d='m65.708139 112.16964 1.66905 1.35158-1.987 2.45378v-3.41271zm-7.37498 26.45834v-2.14784h2.14775v2.14784zm7.05708-3.52859v-7.36408h2.14784v7.36408zm0 3.52859v-2.14784h5.36959v2.14784zm-3.52858 0v-7.36392h2.14775v7.36392zm7.05717-8.74475v-2.14784h3.682v2.14784zm-15.49509 0v-2.14784h10.58576v2.14784zm10.58567-12.203-1.07375 1.32579-1.3818-1.70643 2.45555-3.03232zm-7.05701 5.30172v3.37267h-2.73121z'/>" +
    "<path fill='#56BE3C' d='m83.746009 122.27213c.18524-.84693.68812-1.24393 1.42918-1.24393.6882 0 1.2175.397 1.45568 1.24393zm-11.53685 2.32908c-.89988 0-1.50863-.68813-1.50863-1.69388 0-1.03217.60875-1.69386 1.50863-1.69386.89987 0 1.50854.66169 1.50854 1.69386 0 1.00575-.60867 1.69388-1.50854 1.69388m0-5.3463c-2.17032 0-3.67894 1.45568-3.67894 3.65242 0 2.17024 1.50862 3.65243 3.67894 3.65243 2.17023 0 3.67885-1.48219 3.67885-3.65243 0-2.19674-1.50862-3.65242-3.67885-3.65242m16.48615 3.62597c0 .26461-.0265.55582-.0529.74106h-4.86985c.23818.74106.79399 1.16457 1.66735 1.16457.60876 0 1.16457-.21176 1.53506-.60876l1.32338 1.24394c-.58232.74105-1.6145 1.13805-2.85844 1.13805-2.32904 0-3.78473-1.45569-3.78473-3.65243 0-2.11729 1.45569-3.65243 3.52004-3.65243 2.03793 0 3.52012 1.53514 3.52012 3.626zm-9.87212-2.03796c.23818-.87344.95281-1.45568 1.95856-1.45568.15881 0 .31755.0265.42343.0529v2.11737c-.15882-.0265-.42343-.0529-.58225-.0529-1.03218 0-1.66744.58224-1.66744 1.79975v3.05028h-2.09086v-6.88135h1.95856zm-18.34224 5.51178h-2.14783v-9.4755c0-.34397.18548-.52914.42383-.52914.13246 0 .26493.0264.50336.31747l3.68191 4.52442 3.6621-4.52442c.1987-.24471.35099-.31747.52318-.31747.23843 0 .41054.18517.41054.52914v9.4755h-2.14784v-4.88323l-1.99764 2.5184c-.13907.17203-.25824.24479-.45034.24479-.11917 0-.29136-.0463-.45034-.24479l-2.01093-2.5051z'/>" +
    "</g></svg>";
  var SVG_CH_4S =
    "<svg viewBox='0 0 74.1 100' height='38' aria-label='4seven'>" +
    "<g fill='none' transform='matrix(.30453915 0 0 .30453915 0 0)'>" +
    "<path fill='#FFFFFF' d='m152.4573 0-3.946 4.872v42.355l24.66-30.453zm-47.737 58.949v117.095h26.655v-150.011zm43.791 15.508v101.587h26.657v-134.505zm-138.614 101.587h34.297l43.384-53.573v-42.353zm-9.897 43.793h131.376v-26.656h-131.376v26.656zm104.72 108.528h26.655v-91.392h-26.655zm-43.791 0h26.655v-26.656h-26.655z'/>" +
    "<path fill='#00C9C8' d='m148.5117 193.1805v26.656h68.15l-68.15 84.158v24.37h14.566l80.245-99.095v-36.089z'/>" +
    "</g></svg>";

  function channelLogoHtml(ch, heightPx) {
    var svg = ch && ch.logoSvg ? ch.logoSvg : "";
    if (heightPx && svg) {
      svg = svg.replace(/height='\d+'/, "height='" + heightPx + "'");
    }
    return svg || escapeHtml(ch ? ch.name : "Channel 4");
  }

  var CHANNELS = [
    { id: "C4", name: "Channel 4", color: "#98F470", logoSvg: SVG_CH_C4 },
    { id: "E4", name: "E4", color: "#9B4DFF", logoSvg: SVG_CH_E4 },
    { id: "F4", name: "Film4", color: "#FF3344", logoSvg: SVG_CH_F4 },
    { id: "M4", name: "More4", color: "#00D4D2", logoSvg: SVG_CH_M4 },
    { id: "4S", name: "4seven", color: "#4DA6FF", logoSvg: SVG_CH_4S }
  ];

  var currentLiveChannelId = "C4";
  try {
    var savedCh = localStorage.getItem("fp_last_channel");
    if (savedCh) currentLiveChannelId = savedCh;
  } catch (e) {}

  var osdEl = null;
  var osdVisible = false;
  var osdHideTimer = null;
  var osdFocusIdx = 1; // Default focus: Play/Pause icon
  var osdSliderFocused = false;
  var osdButtons = [];
  var zapToastEl = null;
  var zapToastTimer = null;
  var justExitedLivePlayerUntil = 0;

  function getActiveVideo() {
    var vids = document.querySelectorAll("video");
    for (var i = 0; i < vids.length; i++) {
      var v = vids[i];
      if (v.offsetWidth > 200 && v.offsetHeight > 120) {
        return v;
      }
    }
    return null;
  }

  function getPlayerMode() {
    if (
      document.getElementById("media-live-player") ||
      document.querySelector("[class*='livePlayerUI']") ||
      document.querySelector("[data-test-id*='live-player']")
    ) {
      return "live";
    }
    if (
      document.querySelector("[data-test-id='view-player']") ||
      document.querySelector("[class*='playerUI_']") ||
      getActiveVideo()
    ) {
      return "vod";
    }
    return null;
  }

  function isLivePlayerActive() {
    return getPlayerMode() !== null;
  }

  function formatDuration(sec) {
    if (!isFinite(sec) || sec < 0) return "0:00";
    var s = Math.floor(sec);
    var h = Math.floor(s / 3600);
    var m = Math.floor((s % 3600) / 60);
    var r = s % 60;
    if (h > 0) {
      return h + ":" + ("0" + m).slice(-2) + ":" + ("0" + r).slice(-2);
    }
    return m + ":" + ("0" + r).slice(-2);
  }

  function getSeekRange(video) {
    if (!video) return null;
    if (video.seekable && video.seekable.length > 0) {
      var st = video.seekable.start(0);
      var en = video.seekable.end(video.seekable.length - 1);
      if (isFinite(st) && isFinite(en) && en > st + 2) {
        return { start: st, end: en };
      }
    }
    if (isFinite(video.duration) && video.duration > 2) {
      return { start: 0, end: video.duration };
    }
    return null;
  }

  function seekVideoBy(deltaSec) {
    var v = getActiveVideo();
    var range = getSeekRange(v);
    if (!v || !range) return;
    if (getPlayerMode() === "vod" && (range.end - range.start) <= 95) return;
    var target = Math.max(range.start + 0.5, Math.min(range.end - 1, v.currentTime + deltaSec));
    try {
      v.currentTime = target;
    } catch (e) {}
  }

  function seekVideoToStart() {
    var v = getActiveVideo();
    var range = getSeekRange(v);
    if (!v || !range) return;
    try {
      v.currentTime = range.start + 1;
      if (v.paused) v.play();
    } catch (e) {}
  }

  function seekVideoToLiveEdge() {
    var v = getActiveVideo();
    var range = getSeekRange(v);
    if (!v || !range) return;
    try {
      v.currentTime = Math.max(range.start, range.end - 1);
      if (v.paused) v.play();
    } catch (e) {}
  }

  function getSubtitlesEnabled(video) {
    if (!video || !video.textTracks) return false;
    for (var i = 0; i < video.textTracks.length; i++) {
      if (video.textTracks[i].mode === "showing") return true;
    }
    return false;
  }

  var lastSubtitleAppliedVideo = null;

  function getSavedSubtitlePreference() {
    var st = getNativeSettingsState();
    if (typeof st.preferSubtitles === "boolean") return st.preferSubtitles;
    try { return localStorage.getItem("fp_prefer_subtitles") === "1"; } catch (e) {}
    return false;
  }

  function applySavedSubtitlePreference(video) {
    if (!video || !video.textTracks || !video.textTracks.length) return;
    if (video === lastSubtitleAppliedVideo) return;
    lastSubtitleAppliedVideo = video;
    var want = getSavedSubtitlePreference();
    for (var i = 0; i < video.textTracks.length; i++) {
      video.textTracks[i].mode = (want && i === 0) ? "showing" : "hidden";
    }
  }

  function toggleVideoSubtitles(video) {
    if (!video || !video.textTracks || !video.textTracks.length) return;
    var nextOn = !getSubtitlesEnabled(video);
    for (var i = 0; i < video.textTracks.length; i++) {
      video.textTracks[i].mode = (nextOn && i === 0) ? "showing" : "hidden";
    }
    try { localStorage.setItem("fp_prefer_subtitles", nextOn ? "1" : "0"); } catch (e) {}
    try {
      if (window.FourPlayBridge && window.FourPlayBridge.setPreferSubtitles) {
        window.FourPlayBridge.setPreferSubtitles(nextOn);
      }
    } catch (e) {}
  }

  function buildOsdDom() {
    if (osdEl) return osdEl;
    ensureStyles();
    var el = document.createElement("div");
    el.id = "fp-osd";
    el.innerHTML = [
      "<div id='fp-osd-top'>",
      "  <div id='fp-osd-meta'>",
      "    <div id='fp-osd-badges'></div>",
      "    <div id='fp-osd-title'>Channel 4</div>",
      "    <div id='fp-osd-sub'></div>",
      "  </div>",
      "  <div id='fp-osd-clock'></div>",
      "</div>",
      "<div id='fp-osd-transport-bar'></div>"
    ].join("");
    document.body.appendChild(el);
    osdEl = el;
    return el;
  }

  function showZapBanner(chObj) {
    ensureStyles();
    if (!zapToastEl) {
      zapToastEl = document.createElement("div");
      zapToastEl.id = "fp-zap-toast";
      zapToastEl.innerHTML = [
        "<div id='fp-zap-bar'></div>",
        "<div id='fp-zap-body'>",
        "  <div id='fp-zap-head'>",
        "    <div id='fp-zap-ch-wrap'>",
        "      <span id='fp-zap-num'></span>",
        "      <span id='fp-zap-ch'></span>",
        "      <span class='fp-badge fp-badge-live'>LIVE HD</span>",
        "    </div>",
        "    <span id='fp-zap-time'></span>",
        "  </div>",
        "  <div id='fp-zap-prog'></div>",
        "  <div id='fp-zap-track'><div id='fp-zap-fill'></div></div>",
        "  <div id='fp-zap-next'></div>",
        "</div>"
      ].join("");
      document.body.appendChild(zapToastEl);
    }
    var chIdx = 0;
    for (var i = 0; i < CHANNELS.length; i++) {
      if (CHANNELS[i].id === chObj.id) chIdx = i;
    }
    var now = Date.now();
    var sched = epgSchedules[chIdx] || [];
    var curIdx = findIndexAtTime(sched, now);
    var nowProg = sched[curIdx];
    var nextProg = sched[curIdx + 1];

    document.getElementById("fp-zap-bar").style.background = chObj.color;
    document.getElementById("fp-zap-num").textContent = String(chIdx + 1);
    document.getElementById("fp-zap-ch").textContent = chObj.name;
    document.getElementById("fp-zap-prog").textContent = nowProg ? nowProg.title : "Live HD";

    if (nowProg && nowProg.endMs > nowProg.startMs) {
      var pct = Math.max(2, Math.min(100, Math.round(((now - nowProg.startMs) / (nowProg.endMs - nowProg.startMs)) * 100)));
      document.getElementById("fp-zap-time").textContent =
        formatUkTime(nowProg.startMs) + " – " + formatUkTime(nowProg.endMs);
      document.getElementById("fp-zap-fill").style.width = pct + "%";
    } else {
      document.getElementById("fp-zap-time").textContent = formatUkTime(now);
      document.getElementById("fp-zap-fill").style.width = "100%";
    }

    document.getElementById("fp-zap-next").textContent = nextProg
      ? "Next " + formatUkTime(nextProg.startMs) + "  •  " + nextProg.title
      : "Channel 4 Live";

    zapToastEl.classList.add("fp-zap-visible");
    if (zapToastTimer) clearTimeout(zapToastTimer);
    zapToastTimer = setTimeout(function () {
      if (zapToastEl) zapToastEl.classList.remove("fp-zap-visible");
    }, 4000);
  }

  function zapLiveChannel(delta) {
    var idx = 0;
    for (var i = 0; i < CHANNELS.length; i++) {
      if (CHANNELS[i].id === currentLiveChannelId) idx = i;
    }
    var nextIdx = (idx + delta + CHANNELS.length) % CHANNELS.length;
    tuneChannelByIndex(nextIdx);
  }

  function tuneChannelByIndex(idx) {
    if (idx < 0 || idx >= CHANNELS.length) return;
    var nextCh = CHANNELS[idx];
    hideOsd();
    setFpSettingsMode("off");
    if (epgPipActive && currentLiveChannelId === nextCh.id) {
      exitEpgPipToFullscreen();
      showZapBanner(nextCh);
      return;
    }
    currentLiveChannelId = nextCh.id;
    logDiag("Tune -> " + nextCh.id);
    try { localStorage.setItem("fp_last_channel", nextCh.id); } catch (e) {}
    showZapBanner(nextCh);
    if (epgPipActive) {
      restorePipVideo();
      hideEpg();
      showTuningVeil(nextCh.name);
      exitPlayerToLiveTvThenTune(nextCh.id);
    } else if (isLivePlayerActive()) {
      showTuningVeil(nextCh.name);
      exitPlayerToLiveTvThenTune(nextCh.id);
    } else {
      showTuningVeil(nextCh.name);
      launchLiveChannel(nextCh.id);
    }
  }

  function renderOsd() {
    var mode = getPlayerMode();
    if (!mode || !osdVisible) return;
    buildOsdDom();

    var video = getActiveVideo();
    var paused = video ? video.paused : false;
    var subOn = getSubtitlesEnabled(video);
    var range = getSeekRange(video);
    var now = Date.now();
    document.getElementById("fp-osd-clock").textContent = formatUkTime(now);

    var badges = [];
    var titleText = "Channel 4";
    var subText = "";
    var tCur = "0:00";
    var tEnd = "0:00";
    var pct = 0;
    var behindLiveSec = 0;
    var sliderHint = "◀ / ▶ Seek ±15s";

    if (video && video.videoHeight >= 1000) {
      badges.push("<span class='fp-badge'>1080p HD</span>");
    } else if (video && video.videoHeight >= 700) {
      badges.push("<span class='fp-badge'>720p HD</span>");
    }

    if (mode === "live") {
      if (video && range) {
        var span = range.end - range.start;
        var diff = range.end - video.currentTime;
        if (isFinite(span) && span > 5 && span < 21600 && diff >= 0 && diff < 21600) {
          behindLiveSec = Math.round(diff);
        }
      }
      var chIdx = 0;
      for (var ci = 0; ci < CHANNELS.length; ci++) {
        if (CHANNELS[ci].id === currentLiveChannelId) chIdx = ci;
      }
      var chObj = CHANNELS[chIdx];
      if (behindLiveSec >= 15) {
        var behindLabel = behindLiveSec >= 60
          ? "−" + Math.floor(behindLiveSec / 60) + "m behind live"
          : "−" + behindLiveSec + "s behind live";
        badges.unshift("<span class='fp-badge fp-badge-amber'>" + behindLabel + "</span>");
        sliderHint = behindLabel + "  •  ◀ / ▶ Timeshift";
      } else {
        badges.unshift("<span class='fp-badge fp-badge-live'>LIVE</span>");
        sliderHint = "LIVE  •  ◀ / ▶ Timeshift";
      }
      badges.unshift("<span class='fp-badge fp-badge-ch'>" + escapeHtml(chObj.name) + "</span>");

      var sched = epgSchedules[chIdx] || [];
      var nowIdx = findIndexAtTime(sched, now);
      var curProg = sched[nowIdx];
      var nextProg = sched[nowIdx + 1];
      if (curProg) {
        titleText = curProg.title + (curProg.subTitle ? " — " + curProg.subTitle : "");
        tCur = formatUkTime(curProg.startMs);
        tEnd = formatUkTime(curProg.endMs);
        var effectiveNow = now - behindLiveSec * 1000;
        pct = Math.max(2, Math.min(100, Math.round(((effectiveNow - curProg.startMs) / Math.max(1, curProg.endMs - curProg.startMs)) * 100)));
        var minsLeft = Math.max(1, Math.ceil((curProg.endMs - now) / 60000));
        subText = (paused ? "Paused  •  " : "") + minsLeft + " min left" +
          (nextProg ? "  •  Next: " + nextProg.title + " (" + formatUkTime(nextProg.startMs) + ")" : "");
      } else {
        titleText = chObj.name + " Live";
        tCur = paused ? "PAUSED" : "LIVE";
        tEnd = "";
        pct = 100;
        subText = paused ? "Paused — Timeshift active" : "Live HD Stream";
      }
    } else {
      badges.unshift("<span class='fp-badge fp-badge-live'>ON DEMAND</span>");
      var domTitle =
        document.querySelector("[data-test-id*='title']") ||
        document.querySelector("h1");
      titleText = (domTitle && domTitle.textContent && domTitle.textContent.trim()) || "Now Playing";
      var curSec = video ? video.currentTime : 0;
      var durSec = video && isFinite(video.duration) ? video.duration : 0;
      tCur = formatDuration(curSec);
      tEnd = durSec > 0 ? formatDuration(durSec) : "--:--";
      pct = durSec > 0 ? Math.max(0, Math.min(100, Math.round((curSec / durSec) * 100))) : 0;
      subText = paused ? "Paused" : "Playing";
      sliderHint = tCur + " / " + tEnd + "  •  ◀ / ▶ Seek ±15s";
    }

    // Build inline SVG transport actions (left of slider + right of slider — ONE unified bar!)
    var leftBtns = [
      {
        html: SVG_SKIP_BACK,
        cls: "fp-icon-btn",
        run: function () { seekVideoBy(-10); resetOsdTimer(); renderOsd(); }
      },
      {
        html: paused ? SVG_PLAY : SVG_PAUSE,
        cls: "fp-icon-btn fp-icon-primary",
        run: function () {
          var v = getActiveVideo();
          if (v) { if (v.paused) v.play(); else v.pause(); }
          resetOsdTimer();
          renderOsd();
        }
      },
      {
        html: SVG_SKIP_FWD,
        cls: "fp-icon-btn",
        run: function () { seekVideoBy(10); resetOsdTimer(); renderOsd(); }
      }
    ];

    var rightBtns = [];
    if (mode === "live") {
      rightBtns.push({
        html: SVG_RESTART,
        cls: "fp-icon-btn",
        run: function () { seekVideoToStart(); resetOsdTimer(); renderOsd(); }
      });
      rightBtns.push({
        html: "<span>● LIVE</span>",
        cls: "fp-icon-btn fp-icon-pill " + (behindLiveSec >= 15 ? "fp-icon-amber" : "fp-icon-active"),
        run: function () { seekVideoToLiveEdge(); resetOsdTimer(); renderOsd(); }
      });
    }
    rightBtns.push({
      html: SVG_CC,
      cls: "fp-icon-btn" + (subOn ? " fp-icon-active" : ""),
      run: function () { toggleVideoSubtitles(getActiveVideo()); resetOsdTimer(); renderOsd(); }
    });

    osdButtons = leftBtns.concat(rightBtns);
    if (osdFocusIdx >= osdButtons.length) osdFocusIdx = 1;

    document.getElementById("fp-osd-badges").innerHTML = badges.join("");
    document.getElementById("fp-osd-title").textContent = titleText;
    document.getElementById("fp-osd-sub").textContent = subText;

    var barParts = [];
    for (var l = 0; l < leftBtns.length; l++) {
      var lb = leftBtns[l];
      var lCls = lb.cls + (!osdSliderFocused && osdFocusIdx === l ? " fp-osd-focused" : "");
      barParts.push("<div class='" + lCls + "'>" + lb.html + "</div>");
    }

    // Inline Interactive Time Slider directly in the same horizontal bar!
    barParts.push(
      "<div id='fp-slider-wrap' class='" + (osdSliderFocused ? "fp-slider-focused" : "") + "'>" +
        "<span class='fp-slider-time'>" + escapeHtml(tCur) + "</span>" +
        "<div id='fp-slider-track-box'>" +
          "<div id='fp-slider-hint'>" + escapeHtml(sliderHint) + "</div>" +
          "<div id='fp-slider-track'>" +
            "<div id='fp-slider-fill' style='width:" + pct + "%'></div>" +
            "<div id='fp-slider-thumb' style='left:" + pct + "%'></div>" +
          "</div>" +
        "</div>" +
        "<span class='fp-slider-time' style='text-align:right'>" + escapeHtml(tEnd) + "</span>" +
      "</div>"
    );

    for (var r = 0; r < rightBtns.length; r++) {
      var rb = rightBtns[r];
      var bIdx = leftBtns.length + r;
      var rCls = rb.cls + (!osdSliderFocused && osdFocusIdx === bIdx ? " fp-osd-focused" : "");
      barParts.push("<div class='" + rCls + "'>" + rb.html + "</div>");
    }

    document.getElementById("fp-osd-transport-bar").innerHTML = barParts.join("");
  }

  function resetOsdTimer() {
    if (osdHideTimer) clearTimeout(osdHideTimer);
    osdHideTimer = setTimeout(hideOsd, 4500);
  }

  function showOsd() {
    if (!getPlayerMode()) return;
    buildOsdDom();
    if (!osdVisible) {
      osdVisible = true;
      osdSliderFocused = false;
      osdFocusIdx = 1; // Default directly on crisp Play/Pause SVG icon
      osdEl.classList.add("fp-osd-visible");
      document.body.classList.add("fp-osd-open");
    }
    renderOsd();
    resetOsdTimer();
  }

  function hideOsd() {
    if (osdHideTimer) {
      clearTimeout(osdHideTimer);
      osdHideTimer = null;
    }
    osdVisible = false;
    osdSliderFocused = false;
    if (osdEl) {
      osdEl.classList.remove("fp-osd-visible");
    }
    document.body.classList.remove("fp-osd-open");
  }

  // ---------------------------------------------------------------------------
  // 3b. Live EPG PiP Mini-Player & Clean Tuning Veil (Zero Static Card Flash)
  // ---------------------------------------------------------------------------
  var epgPipActive = false;
  var pipVideoEl = null;
  var pipPrevCssText = "";
  var tuningVeilEl = null;
  var tuningVeilTimer = null;

  function showTuningVeil(channelName) {
    ensureStyles();
    if (!tuningVeilEl) {
      tuningVeilEl = document.createElement("div");
      tuningVeilEl.id = "fp-tuning-veil";
      tuningVeilEl.innerHTML =
        "<div id='fp-tuning-ch'></div><div id='fp-tuning-sub'>Tuning Live HD...</div>";
      document.body.appendChild(tuningVeilEl);
    }
    document.getElementById("fp-tuning-ch").textContent = channelName || "Channel 4";
    tuningVeilEl.classList.add("fp-tuning-visible");
    if (tuningVeilTimer) clearTimeout(tuningVeilTimer);
    tuningVeilTimer = setTimeout(hideTuningVeil, 7000);
  }

  function hideTuningVeil() {
    if (tuningVeilTimer) {
      clearTimeout(tuningVeilTimer);
      tuningVeilTimer = null;
    }
    if (tuningVeilEl) {
      tuningVeilEl.classList.remove("fp-tuning-visible");
    }
  }

  function getChannelObjById(id) {
    for (var i = 0; i < CHANNELS.length; i++) {
      if (CHANNELS[i].id === id) return CHANNELS[i];
    }
    return CHANNELS[0];
  }

  function syncPipRect() {
    if (!epgPipActive) return;
    var artWrap = document.getElementById("fp-epg-art-wrap");
    if (!artWrap) return;
    var r = artWrap.getBoundingClientRect();
    if (!r || r.width < 50 || r.height < 50) return;

    var v = getActiveVideo() || pipVideoEl;
    if (v && v !== pipVideoEl) {
      pipVideoEl = v;
      pipPrevCssText = v.style.cssText || "";
    }
    if (pipVideoEl) {
      pipVideoEl.style.setProperty("position", "fixed", "important");
      pipVideoEl.style.setProperty("left", Math.round(r.left) + "px", "important");
      pipVideoEl.style.setProperty("top", Math.round(r.top) + "px", "important");
      pipVideoEl.style.setProperty("width", Math.round(r.width) + "px", "important");
      pipVideoEl.style.setProperty("height", Math.round(r.height) + "px", "important");
      pipVideoEl.style.setProperty("max-width", "none", "important");
      pipVideoEl.style.setProperty("max-height", "none", "important");
      pipVideoEl.style.setProperty("margin", "0", "important");
      pipVideoEl.style.setProperty("object-fit", "cover", "important");
      pipVideoEl.style.setProperty("z-index", "2147483240", "important");
      pipVideoEl.style.setProperty("border-radius", "10px", "important");
      pipVideoEl.style.setProperty("border", "none", "important");
      pipVideoEl.style.setProperty("box-shadow", "0 14px 36px rgba(0,0,0,0.75)", "important");
      pipVideoEl.style.setProperty("pointer-events", "none", "important");
      pipVideoEl.style.setProperty("display", "block", "important");
      pipVideoEl.style.setProperty("visibility", "visible", "important");
      pipVideoEl.style.setProperty("opacity", "1", "important");
    }
  }

  function restorePipVideo() {
    epgPipActive = false;
    if (epgRoot) {
      epgRoot.classList.remove("fp-pip-active");
    }
    if (pipVideoEl) {
      pipVideoEl.style.cssText = pipPrevCssText || "";
      pipVideoEl = null;
      pipPrevCssText = "";
    }
  }

  function enterEpgPip() {
    var video = getActiveVideo();
    if (!video) {
      // Fallback if no active <video> is mounted yet
      exitLivePlayerToEpgFallback();
      return;
    }
    hideOsd();
    epgPipActive = true;
    pipVideoEl = video;
    pipPrevCssText = video.style.cssText || "";
    showEpg(true);
    if (epgRoot) {
      epgRoot.classList.add("fp-pip-active");
    }
    syncPipRect();
    setTimeout(syncPipRect, 60);
  }

  function exitEpgPipToFullscreen() {
    restorePipVideo();
    hideEpg();
  }

  function exitLivePlayerToEpgFallback() {
    hideOsd();
    justExitedLivePlayerUntil = Date.now() + 1800;
    dispatchSingleEscape(90);
    var checks = 0;
    var guard = setInterval(function () {
      checks++;
      if (!isLivePlayerActive() && isOnLiveTvRoute()) {
        if (isMainMenuOpen()) {
          dispatchSyntheticArrowRight();
        }
        if (!epgClassicMode && !isEpgVisible()) {
          showEpg(false);
        }
        syncMenuScrimState();
      }
      if (checks >= 16 || Date.now() > justExitedLivePlayerUntil) {
        clearInterval(guard);
      }
    }, 110);
  }

  var suppressAutoEpgUntil = 0;

  function exitEpgPipToSidebar() {
    logDiag("exitEpgPipToSidebar");
    suppressAutoEpgUntil = Date.now() + 2600;
    restorePipVideo();
    hideEpg();
    dispatchSingleEscape(90);
    var checks = 0;
    var openedSidebar = false;
    var guard = setInterval(function () {
      checks++;
      if (!openedSidebar && !isLivePlayerActive() && isOnLiveTvRoute()) {
        openedSidebar = true;
        if (!isMainMenuOpen()) {
          dispatchSingleEscape(90);
        }
      }
      if (isMainMenuOpen() || checks >= 20 || Date.now() > suppressAutoEpgUntil) {
        clearInterval(guard);
      }
    }, 110);
  }

  function exitLivePlayerToEpg() {
    if (!epgClassicMode && getActiveVideo()) {
      logDiag("Live -> EPG PiP (" + currentLiveChannelId + ")");
      enterEpgPip();
      return;
    }
    exitLivePlayerToEpgFallback();
  }

  function exitPlayerToLiveTvThenTune(channelCode) {
    justExitedLivePlayerUntil = Date.now() + 1800;
    dispatchSingleEscape(90);
    var attempts = 0;
    var waitTimer = setInterval(function () {
      attempts++;
      if (!isLivePlayerActive() && document.querySelector("[data-test-id='view-live-tv']")) {
        clearInterval(waitTimer);
        if (isMainMenuOpen()) dispatchSyntheticArrowRight();
        setTimeout(function () { launchLiveChannel(channelCode); }, 180);
      } else if (attempts > 25) {
        clearInterval(waitTimer);
      }
    }, 130);
  }

  // ---------------------------------------------------------------------------
  // 4. Native-Integrated "App Information" & "FourPlay Options" + Left Menu Update
  // ---------------------------------------------------------------------------
  var settingsPaneEl = null;
  var fpSettingsMode = "off"; // "off" | "nav" | "panel" | "modal" | "appinfo-nav" | "appinfo-panel"
  var fpSettingsEnteredFrom = "above"; // "above" | "below"
  var settingsSelectedIdx = 0;
  var appInfoBtnIdx = 0;
  var appInfoCheckStatus = "";
  var epgClassicMode = false;
  try {
    epgClassicMode = localStorage.getItem("fp_epg_classic") === "1";
  } catch (e) {}
  document.body.classList.toggle("fp-epg-classic", epgClassicMode);

  // Main Left Sidebar Update Entry & Full Right-Hand Update Page
  var mainUpdateMode = "off"; // "off" | "nav" | "panel" | "modal"
  var updatePaneEl = null;
  var updateModalDownloading = false;

  function isOnChannel4SettingsPage() {
    if (isLivePlayerActive() || isEpgVisible()) return false;
    return !!document.querySelector("[data-test-id='view-settings-page']");
  }

  function getSettingsMenuListContainer() {
    var page = document.querySelector("[data-test-id='view-settings-page']");
    if (!page) return null;
    var menu =
      page.querySelector("[data-test-id='view-settings-menu']") ||
      page.querySelector("[data-test-id='component-scrollable-list']");
    if (!menu) return null;
    return menu.firstElementChild || menu;
  }

  function getNativeSettingsItems() {
    var container = getSettingsMenuListContainer();
    if (!container) return [];
    var out = [];
    for (var i = 0; i < container.children.length; i++) {
      var ch = container.children[i];
      if (ch.id !== "fp-settings-nav-item" && ch.id !== "fp-appinfo-nav-item") {
        out.push(ch);
      }
    }
    return out;
  }

  function getSettingsAnchorIndices() {
    var nativeItems = getNativeSettingsItems();
    var sysIdx = -1;
    var signOutIdx = nativeItems.length - 1;
    for (var i = 0; i < nativeItems.length; i++) {
      var txt = (nativeItems[i].textContent || "").toLowerCase();
      if (txt.indexOf("system info") !== -1) sysIdx = i;
      if (txt.indexOf("sign out") !== -1) signOutIdx = i;
    }
    return { count: nativeItems.length, sysIdx: sysIdx, signOutIdx: signOutIdx, items: nativeItems };
  }

  function ensureSettingsNavItemsInjected() {
    if (!isOnChannel4SettingsPage()) return { optItem: null, infoItem: null };
    var container = getSettingsMenuListContainer();
    if (!container) return { optItem: null, infoItem: null };
    var anchors = getSettingsAnchorIndices();
    if (!anchors.count) return { optItem: null, infoItem: null };

    // 1. App Information directly below System Information
    var infoItem = document.getElementById("fp-appinfo-nav-item");
    if (!infoItem) {
      infoItem = document.createElement("div");
      infoItem.id = "fp-appinfo-nav-item";
      infoItem.textContent = "App Information";
    }
    var sysEl = anchors.sysIdx >= 0 ? anchors.items[anchors.sysIdx] : null;
    if (sysEl && sysEl.parentNode === container) {
      if (infoItem.previousElementSibling !== sysEl) {
        container.insertBefore(infoItem, sysEl.nextElementSibling);
      }
    } else if (infoItem.parentNode !== container) {
      container.appendChild(infoItem);
    }

    // 2. FourPlay Options directly above Sign Out, with divider on Sign Out
    var optItem = document.getElementById("fp-settings-nav-item");
    if (!optItem) {
      optItem = document.createElement("div");
      optItem.id = "fp-settings-nav-item";
      optItem.textContent = "FourPlay Options";
    }
    var signOutEl = anchors.signOutIdx >= 0 ? anchors.items[anchors.signOutIdx] : null;
    if (signOutEl && signOutEl.parentNode === container) {
      if (!signOutEl.classList.contains("fp-signout-divider")) {
        signOutEl.classList.add("fp-signout-divider");
      }
      if (optItem.nextElementSibling !== signOutEl) {
        container.insertBefore(optItem, signOutEl);
      }
    } else if (optItem.parentNode !== container) {
      container.appendChild(optItem);
    }

    return { optItem: optItem, infoItem: infoItem };
  }

  function getNativeSettingsState() {
    var def = {
      useFallbackEndpoint: false,
      startOnEpg: false,
      preferSubtitles: false,
      version: "1.3.1",
      latestVersion: "",
      latestNotes: "",
      updateAvailable: false
    };
    try {
      if (window.FourPlayBridge && window.FourPlayBridge.getSettingsJson) {
        return JSON.parse(window.FourPlayBridge.getSettingsJson());
      }
    } catch (e) {}
    return def;
  }

  function getSettingsItems() {
    var st = getNativeSettingsState();
    var items = [];
    if (st.updateAvailable && st.latestVersion) {
      items.push({
        label: "Install Update (v" + st.latestVersion + ")",
        desc: "Download and install the latest FourPlay release from GitHub",
        value: "Install",
        run: function () { openUpdateModal(); }
      });
    }
    items.push(
      {
        label: "Live TV Guide Style",
        desc: "Choose between the 5-channel EPG grid or Channel 4's default cards",
        value: epgClassicMode ? "Classic Cards" : "EPG Grid",
        run: function () {
          epgClassicMode = !epgClassicMode;
          document.body.classList.toggle("fp-epg-classic", epgClassicMode);
          try { localStorage.setItem("fp_epg_classic", epgClassicMode ? "1" : "0"); } catch (e) {}
          renderSettingsPane();
        }
      },
      {
        label: "Startup Screen",
        desc: "Screen shown when FourPlay launches",
        value: st.startOnEpg ? "Live TV EPG" : "Channel 4 Home",
        run: function () {
          if (window.FourPlayBridge && window.FourPlayBridge.toggleStartOnEpg) {
            window.FourPlayBridge.toggleStartOnEpg();
            setTimeout(renderSettingsPane, 120);
          }
        }
      },
      {
        label: "Streaming Endpoint",
        desc: "Switch to YouView fallback only if Google TV streams fail",
        value: st.useFallbackEndpoint ? "YouView" : "Google TV",
        run: function () {
          if (window.FourPlayBridge && window.FourPlayBridge.toggleEndpoint) {
            window.FourPlayBridge.toggleEndpoint();
          }
        }
      },
      {
        label: "Reload Channel 4",
        desc: "Refresh the active web session without signing out",
        value: "Reload",
        run: function () {
          if (window.FourPlayBridge && window.FourPlayBridge.reloadApp) {
            window.FourPlayBridge.reloadApp();
          } else {
            window.location.reload();
          }
        }
      },
      {
        label: "Diagnostics & Report Issue",
        desc: "View bounded runtime log and scan QR code to file a GitHub issue",
        value: "Open",
        run: function () { openDiagModal(); }
      },
      {
        label: "Clear Cache & Sign Out",
        desc: "Wipe cookies, WebView cache, and local session data",
        value: "Reset",
        run: function () {
          if (window.FourPlayBridge && window.FourPlayBridge.clearCacheAndSignOut) {
            window.FourPlayBridge.clearCacheAndSignOut();
          }
        }
      }
    );
    return items;
  }

  function getAppInfoActions() {
    var st = getNativeSettingsState();
    return [
      {
        label: (st.updateAvailable && st.latestVersion)
          ? "Install Update v" + st.latestVersion
          : "Check for Updates",
        run: function () {
          var cur = getNativeSettingsState();
          if (cur.updateAvailable && cur.latestVersion) {
            openUpdateModal();
          } else if (window.FourPlayBridge && window.FourPlayBridge.checkForUpdatesNow) {
            appInfoCheckStatus = "Checking GitHub…";
            renderSettingsPane();
            window.FourPlayBridge.checkForUpdatesNow();
          }
        }
      },
      {
        label: "Diagnostics & Report Issue",
        run: function () { openDiagModal(); }
      }
    ];
  }

  window.__fourplayOnUpdateCheck = function (hasUpdate, latestVer) {
    appInfoCheckStatus = hasUpdate && latestVer ? ("Update v" + latestVer + " available") : "Up to date";
    ensureMainMenuUpdateItem();
    if (fpSettingsMode !== "off") renderSettingsPane();
  };

  function getMainMenuListContainer() {
    var menu = document.querySelector("[data-test-id='component-main-menu']");
    if (!menu) return null;
    var list = menu.querySelector("ul, [data-test-id='component-scrollable-list'], [class*='list'], [class*='List']");
    if (list && list.firstElementChild && list.children.length === 1) {
      return list.firstElementChild;
    }
    return list || menu;
  }

  function ensureMainMenuUpdateItem() {
    var st = getNativeSettingsState();
    var existing = document.getElementById("fp-main-update-item");
    if (!st.updateAvailable || !st.latestVersion) {
      if (existing && existing.parentNode) existing.parentNode.removeChild(existing);
      if (mainUpdateMode === "nav" || mainUpdateMode === "panel") {
        setMainUpdateMode("off");
      }
      return null;
    }
    var container = getMainMenuListContainer();
    if (!container) return null;
    if (!existing) {
      existing = document.createElement("div");
      existing.id = "fp-main-update-item";
      existing.textContent = "Update";
      container.appendChild(existing);
    } else if (existing.parentNode !== container || existing !== container.lastElementChild) {
      container.appendChild(existing);
    }
    existing.classList.toggle("fp-upd-focused", mainUpdateMode === "nav");
    existing.classList.toggle("fp-upd-active", mainUpdateMode === "panel");
    document.body.classList.toggle("fp-main-upd-focused", mainUpdateMode === "nav" || mainUpdateMode === "panel");
    return existing;
  }

  function buildUpdatePaneDom() {
    if (updatePaneEl) return updatePaneEl;
    ensureStyles();
    updatePaneEl = document.createElement("div");
    updatePaneEl.id = "fp-update-pane";
    updatePaneEl.innerHTML = [
      "<div id='fp-update-main'>",
      "  <div id='fp-update-title'>FourPlay Update</div>",
      "  <div id='fp-update-spec' class='fp-info-grid'></div>",
      "  <div id='fp-update-notes-sec'>",
      "    <div id='fp-update-notes-hdr'>What's New</div>",
      "    <div id='fp-update-notes-list'></div>",
      "  </div>",
      "  <div id='fp-update-status-msg'></div>",
      "  <div id='fp-update-prog-wrap'>",
      "    <div id='fp-update-prog-top'><span id='fp-update-prog-label'>Downloading…</span><span id='fp-update-prog-pct'>0%</span></div>",
      "    <div id='fp-update-prog-track'><div id='fp-update-prog-fill'></div></div>",
      "    <div id='fp-update-prog-sub'><span id='fp-update-prog-bytes'></span><span>Launching Android installer automatically when complete</span></div>",
      "  </div>",
      "</div>",
      "<div id='fp-update-foot'>",
      "  <span id='fp-update-hint'></span>",
      "  <div id='fp-update-btns'>",
      "    <div id='fp-upd-btn-install' class='fp-upd-btn'>Install Update</div>",
      "  </div>",
      "</div>"
    ].join("");
    document.body.appendChild(updatePaneEl);
    return updatePaneEl;
  }

  function parseReleaseNoteLines(raw) {
    if (!raw) return ["Bug fixes and performance improvements."];
    var lines = String(raw).split(/\r?\n/);
    var out = [];
    for (var i = 0; i < lines.length; i++) {
      var ln = lines[i].trim();
      if (!ln || ln.indexOf("#") === 0) continue;
      ln = ln.replace(/^[-*•]\s+/, "").replace(/\*\*(.*?)\*\*/g, "$1").replace(/`([^`]+)`/g, "$1").trim();
      if (ln) out.push(ln);
      if (out.length >= 5) break;
    }
    return out.length ? out : ["Bug fixes and performance improvements."];
  }

  function formatByteSize(bytes) {
    if (!bytes || bytes <= 0) return "0 KB";
    if (bytes >= 1024 * 1024) return (bytes / (1024 * 1024)).toFixed(2) + " MB";
    return Math.max(1, Math.round(bytes / 1024)) + " KB";
  }

  function renderUpdatePane() {
    ensureMainMenuUpdateItem();
    if (mainUpdateMode === "off") {
      if (updatePaneEl) {
        updatePaneEl.classList.remove("fp-upd-visible", "fp-upd-fullscreen");
      }
      return;
    }
    buildUpdatePaneDom();
    var st = getNativeSettingsState();
    var curVer = st.version || "1.3.1";
    var nextVer = st.latestVersion || "";
    updatePaneEl.classList.add("fp-upd-visible");
    updatePaneEl.classList.toggle("fp-upd-fullscreen", mainUpdateMode === "modal");

    document.getElementById("fp-update-spec").innerHTML =
      "<div class='fp-info-k'>Installed Version</div><div class='fp-info-c'>:</div><div class='fp-info-v'>v" + escapeHtml(curVer) + "</div>" +
      "<div class='fp-info-k'>Available Version</div><div class='fp-info-c'>:</div><div class='fp-info-v fp-info-lime'>v" + escapeHtml(nextVer) + "</div>" +
      "<div class='fp-info-k'>Release Source</div><div class='fp-info-c'>:</div><div class='fp-info-v'>GitHub Releases (mehmehspezumweh/fourplay)</div>";

    document.getElementById("fp-update-notes-hdr").textContent =
      nextVer ? ("What's New in v" + nextVer) : "What's New";
    var noteLines = parseReleaseNoteLines(st.latestNotes);
    var nHtml = [];
    for (var i = 0; i < noteLines.length; i++) {
      nHtml.push(
        "<div class='fp-upd-note-line'><span class='fp-upd-bullet'>•</span><span>" +
          escapeHtml(noteLines[i]) + "</span></div>"
      );
    }
    document.getElementById("fp-update-notes-list").innerHTML = nHtml.join("");

    var btn = document.getElementById("fp-upd-btn-install");
    var btnsWrap = document.getElementById("fp-update-btns");
    var hint = document.getElementById("fp-update-hint");
    if (!updateModalDownloading) {
      btnsWrap.style.display = "flex";
      btn.textContent = nextVer ? ("Install Update v" + nextVer) : "Install Update";
      btn.classList.toggle("fp-set-focused", mainUpdateMode === "panel" || mainUpdateMode === "modal");
      if (mainUpdateMode === "nav") {
        hint.textContent = "Press OK or RIGHT to install FourPlay v" + nextVer;
      } else {
        hint.textContent = "Press OK to download & install  ·  LEFT or BACK to return";
      }
    }
  }

  function setMainUpdateMode(mode) {
    mainUpdateMode = mode;
    if (mode === "off") {
      updateModalDownloading = false;
      if (updatePaneEl) {
        var pw = document.getElementById("fp-update-prog-wrap");
        if (pw) pw.classList.remove("fp-prog-active");
        var sm = document.getElementById("fp-update-status-msg");
        if (sm) sm.style.display = "none";
      }
    }
    renderUpdatePane();
  }

  function openUpdateModal() {
    updateModalDownloading = false;
    setMainUpdateMode("modal");
  }

  window.__fourplayOnUpdateProgress = function (state, pct, loaded, total, msg) {
    if (!updatePaneEl) buildUpdatePaneDom();
    var progWrap = document.getElementById("fp-update-prog-wrap");
    var btns = document.getElementById("fp-update-btns");
    var statusEl = document.getElementById("fp-update-status-msg");
    var hintEl = document.getElementById("fp-update-hint");
    if (state === "downloading") {
      updateModalDownloading = true;
      statusEl.style.display = "none";
      progWrap.classList.add("fp-prog-active");
      btns.style.display = "none";
      var st = getNativeSettingsState();
      document.getElementById("fp-update-prog-label").textContent =
        msg || ("Downloading FourPlay v" + (st.latestVersion || "") + "…");
      document.getElementById("fp-update-prog-pct").textContent = pct + "%";
      document.getElementById("fp-update-prog-fill").style.width = pct + "%";
      document.getElementById("fp-update-prog-bytes").textContent =
        formatByteSize(loaded) + (total > 0 ? (" / " + formatByteSize(total)) : "");
      hintEl.textContent = "Downloading update — your Channel 4 login and settings are preserved";
    } else if (state === "installing") {
      updateModalDownloading = false;
      progWrap.classList.add("fp-prog-active");
      document.getElementById("fp-update-prog-label").textContent = "Download complete — launching Android installer…";
      document.getElementById("fp-update-prog-pct").textContent = "100%";
      document.getElementById("fp-update-prog-fill").style.width = "100%";
      statusEl.textContent = "Select Update on the Android system prompt to finish installing. Your Channel 4 login and settings are preserved.";
      statusEl.style.display = "block";
      btns.style.display = "flex";
      var btn = document.getElementById("fp-upd-btn-install");
      btn.textContent = "Retry Installer";
      btn.classList.add("fp-set-focused");
      hintEl.textContent = "Press BACK to return";
    } else if (state === "permission" || state === "error") {
      updateModalDownloading = false;
      progWrap.classList.remove("fp-prog-active");
      statusEl.textContent = msg || "Update could not complete.";
      statusEl.style.display = "block";
      btns.style.display = "flex";
      var errBtn = document.getElementById("fp-upd-btn-install");
      errBtn.textContent = "Try Again";
      errBtn.classList.add("fp-set-focused");
      hintEl.textContent = "Press OK to retry  ·  BACK to return";
    }
  };

  var diagModalEl = null;
  var diagModalOpen = false;

  function getMergedDiagnosticsLines(limit) {
    var all = diagEvents.slice();
    try {
      if (window.FourPlayBridge && window.FourPlayBridge.getNativeLogsJson) {
        var nat = JSON.parse(window.FourPlayBridge.getNativeLogsJson());
        if (Array.isArray(nat)) all = all.concat(nat);
      }
    } catch (e) {}
    all.sort();
    return all.slice(-(limit || 12));
  }

  function openDiagModal() {
    ensureStyles();
    if (!diagModalEl) {
      diagModalEl = document.createElement("div");
      diagModalEl.id = "fp-diag-modal";
      diagModalEl.innerHTML = [
        "<div id='fp-diag-box'>",
        "  <div id='fp-diag-head'>",
        "    <span id='fp-diag-title'>FourPlay Diagnostics</span>",
        "    <span id='fp-diag-sub'>github.com/mehmehspezumweh/fourplay/issues</span>",
        "  </div>",
        "  <div id='fp-diag-body'>",
        "    <div id='fp-diag-left'>",
        "      <div id='fp-diag-meta'></div>",
        "      <div id='fp-diag-log'></div>",
        "    </div>",
        "    <div id='fp-diag-qr-wrap'>",
        "      <img id='fp-diag-qr' alt='Scan to report issue on GitHub' />",
        "      <div id='fp-diag-qr-cap'>Scan to open a pre-filled GitHub Issue</div>",
        "    </div>",
        "  </div>",
        "  <div id='fp-diag-foot'><span>In-memory ring buffer (zero storage used) — scan QR with your phone</span><span>Press BACK to close</span></div>",
        "</div>"
      ].join("");
      document.body.appendChild(diagModalEl);
    }
    var dev = { manufacturer: "", model: "Android TV", android: "?", sdk: "?", version: "1.3.0" };
    try {
      if (window.FourPlayBridge && window.FourPlayBridge.getDeviceInfoJson) {
        dev = JSON.parse(window.FourPlayBridge.getDeviceInfoJson());
      }
    } catch (e) {}
    var uaMatch = (navigator.userAgent || "").match(/Chrome\/([0-9.]+)/);
    var wvVer = uaMatch ? uaMatch[1] : "unknown";
    var hist = getReactRouterHistory();
    var route = (hist && hist.location && hist.location.pathname) || window.location.hash || "/";
    var deviceLabel = (dev.manufacturer ? dev.manufacturer + " " : "") + dev.model;
    var recentLog = getMergedDiagnosticsLines(12).join("\n") || "(no events recorded yet)";
    document.getElementById("fp-diag-meta").textContent =
      "App: FourPlay v" + (dev.version || "1.3.0") +
      "  |  Device: " + deviceLabel +
      "  |  Android " + dev.android + " (API " + dev.sdk + ")\n" +
      "WebView Chrome/" + wvVer +
      "  |  Viewport: " + window.innerWidth + "x" + window.innerHeight +
      "  |  Route: " + route;
    document.getElementById("fp-diag-log").textContent = recentLog;

    var qrLog = getMergedDiagnosticsLines(10).join("\n") || "(no events)";
    var issueTitle = "Bug report (" + deviceLabel + ", v" + (dev.version || "1.3.0") + ")";
    var issueBody =
      "### What happened?\n(Describe the issue here)\n\n" +
      "### Diagnostics\n" +
      "- App: FourPlay v" + (dev.version || "1.3.0") + "\n" +
      "- Device: " + deviceLabel + " (Android " + dev.android + ", API " + dev.sdk + ")\n" +
      "- WebView: Chrome/" + wvVer + " (" + window.innerWidth + "x" + window.innerHeight + ")\n" +
      "- Route: `" + route + "`\n\n" +
      "```text\n" + qrLog + "\n```";
    var issueUrl =
      "https://github.com/mehmehspezumweh/fourplay/issues/new?title=" +
      encodeURIComponent(issueTitle) +
      "&body=" +
      encodeURIComponent(issueBody);
    var qrWrap = document.getElementById("fp-diag-qr-wrap");
    var qrImg = document.getElementById("fp-diag-qr");
    qrWrap.style.display = "flex";
    qrImg.onerror = function () { qrWrap.style.display = "none"; };
    qrImg.src = "https://quickchart.io/qr?size=220&margin=2&text=" + encodeURIComponent(issueUrl);

    diagModalOpen = true;
    diagModalEl.classList.add("fp-diag-visible");
  }

  function closeDiagModal() {
    diagModalOpen = false;
    if (diagModalEl) diagModalEl.classList.remove("fp-diag-visible");
  }

  function buildSettingsPaneDom() {
    if (settingsPaneEl) return settingsPaneEl;
    ensureStyles();
    var el = document.createElement("div");
    el.id = "fp-settings-pane";
    el.innerHTML = [
      "<div id='fp-settings-breadcrumb'><span>Settings | </span><b id='fp-settings-bc-title'>FourPlay Options</b></div>",
      "<div id='fp-settings-box'>",
      "  <div id='fp-settings-rows'></div>",
      "  <div id='fp-settings-footer'></div>",
      "</div>"
    ].join("");
    document.body.appendChild(el);
    settingsPaneEl = el;
    return el;
  }

  function renderSettingsPane() {
    var injected = ensureSettingsNavItemsInjected();
    if (injected.optItem) {
      injected.optItem.classList.remove("fp-nav-focused", "fp-nav-active");
      if (fpSettingsMode === "nav") injected.optItem.classList.add("fp-nav-focused");
      else if (fpSettingsMode === "panel") injected.optItem.classList.add("fp-nav-active");
    }
    if (injected.infoItem) {
      injected.infoItem.classList.remove("fp-nav-focused", "fp-nav-active");
      if (fpSettingsMode === "appinfo-nav") injected.infoItem.classList.add("fp-nav-focused");
      else if (fpSettingsMode === "appinfo-panel") injected.infoItem.classList.add("fp-nav-active");
    }

    if (fpSettingsMode === "off") {
      document.body.classList.remove("fp-settings-tab-open");
      if (settingsPaneEl) {
        settingsPaneEl.classList.remove("fp-pane-visible", "fp-pane-modal");
      }
      return;
    }

    buildSettingsPaneDom();
    if (fpSettingsMode === "modal") {
      document.body.classList.remove("fp-settings-tab-open");
      settingsPaneEl.classList.add("fp-pane-visible", "fp-pane-modal");
    } else {
      document.body.classList.add("fp-settings-tab-open");
      settingsPaneEl.classList.add("fp-pane-visible");
      settingsPaneEl.classList.remove("fp-pane-modal");
    }

    var isAppInfo = (fpSettingsMode === "appinfo-nav" || fpSettingsMode === "appinfo-panel");
    settingsPaneEl.classList.toggle("fp-appinfo-mode", isAppInfo);
    var bcTitle = document.getElementById("fp-settings-bc-title");
    if (bcTitle) bcTitle.textContent = isAppInfo ? "App Information" : "FourPlay Options";
    var rowsEl = document.getElementById("fp-settings-rows");
    var footEl = document.getElementById("fp-settings-footer");

    if (isAppInfo) {
      var st = getNativeSettingsState();
      var dev = { manufacturer: "", model: "Android TV", android: "?", sdk: "?", version: st.version || "1.3.1" };
      try {
        if (window.FourPlayBridge && window.FourPlayBridge.getDeviceInfoJson) {
          dev = JSON.parse(window.FourPlayBridge.getDeviceInfoJson());
        }
      } catch (e) {}
      var uaMatch = (navigator.userAgent || "").match(/Chrome\/([0-9.]+)/);
      var wvVer = uaMatch ? "Chrome " + uaMatch[1] : "Android WebView";
      var devName = (dev.manufacturer ? dev.manufacturer + " " : "") + dev.model;
      var updStatus = appInfoCheckStatus ||
        (st.updateAvailable && st.latestVersion ? "Update v" + st.latestVersion + " available" : "Up to date");
      var rows = [
        ["Application", "FourPlay for Android TV", false],
        ["App Version", "v" + (dev.version || "1.3.1"), false],
        ["Update Status", updStatus, true],
        ["Active Endpoint", st.useFallbackEndpoint ? "YouView Big Screen" : "Google TV Big Screen", false],
        ["Live TV Guide", epgClassicMode ? "Classic Cards" : "EPG Grid (5 Channels)", false],
        ["Device", devName, false],
        ["Operating System", "Android " + dev.android + " (API " + dev.sdk + ")", false],
        ["WebView Engine", wvVer, false],
        ["Viewport", window.innerWidth + " x " + window.innerHeight, false],
        ["Repository", "github.com/mehmehspezumweh/fourplay", false]
      ];
      var actions = getAppInfoActions();
      if (appInfoBtnIdx >= actions.length) appInfoBtnIdx = 0;
      var gridHtml = ["<div class='fp-info-grid'>"];
      for (var r = 0; r < rows.length; r++) {
        gridHtml.push(
          "<div class='fp-info-k'>" + escapeHtml(rows[r][0]) + "</div>" +
          "<div class='fp-info-c'>:</div>" +
          "<div class='fp-info-v" + (rows[r][2] ? " fp-info-lime" : "") + "'>" + escapeHtml(rows[r][1]) + "</div>"
        );
      }
      gridHtml.push("</div><div class='fp-info-actions'>");
      for (var a = 0; a < actions.length; a++) {
        var aCls = "fp-info-btn" + (fpSettingsMode === "appinfo-panel" && a === appInfoBtnIdx ? " fp-set-focused" : "");
        gridHtml.push("<div class='" + aCls + "'>" + escapeHtml(actions[a].label) + "</div>");
      }
      gridHtml.push("</div>");
      rowsEl.style.borderTop = "none";
      rowsEl.style.borderBottom = "none";
      rowsEl.innerHTML = gridHtml.join("");
      footEl.textContent = "";
      return;
    }

    rowsEl.style.borderTop = "";
    rowsEl.style.borderBottom = "";
    var items = getSettingsItems();
    if (settingsSelectedIdx >= items.length) settingsSelectedIdx = 0;
    var rowsFocused = (fpSettingsMode === "panel" || fpSettingsMode === "modal");
    var html = [];
    for (var i = 0; i < items.length; i++) {
      var cls = "fp-set-row" + (rowsFocused && i === settingsSelectedIdx ? " fp-set-focused" : "");
      html.push(
        "<div class='" + cls + "'>" +
          "<div class='fp-set-text'>" +
            "<span class='fp-set-label'>" + escapeHtml(items[i].label) + "</span>" +
            "<span class='fp-set-desc'>" + escapeHtml(items[i].desc || "") + "</span>" +
          "</div>" +
          "<span class='fp-set-val'>" + escapeHtml(items[i].value) + "</span>" +
        "</div>"
      );
    }
    rowsEl.innerHTML = html.join("");
    if (fpSettingsMode === "nav") {
      footEl.textContent = "Press OK or RIGHT to edit FourPlay options";
    } else if (fpSettingsMode === "panel") {
      footEl.textContent = "OK to change setting  ·  LEFT or BACK to return to Settings menu";
    } else {
      footEl.textContent = "OK to change setting  ·  BACK to close";
    }
  }

  function setFpSettingsMode(mode, enteredFrom) {
    fpSettingsMode = mode;
    if (enteredFrom) fpSettingsEnteredFrom = enteredFrom;
    if (mode === "panel" || mode === "modal") settingsSelectedIdx = 0;
    if (mode === "appinfo-panel") appInfoBtnIdx = 0;
    renderSettingsPane();
  }

  window.__fourplayToggleSettings = function () {
    if (fpSettingsMode !== "off") {
      setFpSettingsMode("off");
    } else if (isOnChannel4SettingsPage() && !isMainMenuOpen()) {
      setFpSettingsMode("panel");
    } else {
      setFpSettingsMode("modal");
    }
  };

  // ---------------------------------------------------------------------------
  // 5. Rock-Steady Solid 5-Channel Live TV EPG Grid
  // ---------------------------------------------------------------------------
  var PX_PER_MIN = 12;
  var epgData = null;
  var epgLoading = false;
  var epgForceModal = false;
  var epgRow = 0;
  var epgCol = 0;
  var epgCursorTimeMs = Date.now();
  var epgScrollLeftPx = 0;
  var epgWindowStartMs = 0;
  var epgWindowEndMs = 0;
  var epgRoot = null;
  var epgSchedules = [];
  var epgGridRendered = false;

  function isOnLiveTvRoute() {
    if (isLivePlayerActive()) return false;
    if (document.querySelector("[data-test-id='view-live-tv']")) {
      return true;
    }
    var h = window.location.hash || "";
    return h.indexOf("/live-tv") !== -1 && h.indexOf("/live-player") === -1;
  }

  function isMainMenuOpen() {
    var m = document.querySelector("[data-test-id='component-main-menu']");
    if (!m) return false;
    return (m.className || "").indexOf("open") !== -1;
  }

  function isEpgVisible() {
    return !!(epgRoot && epgRoot.classList.contains("fp-visible"));
  }

  function isEpgCapturingKeys() {
    if (!isEpgVisible()) return false;
    if (getActiveConfirmModal()) return false;
    if (fpSettingsMode !== "off") return false;
    if (!epgForceModal && isMainMenuOpen()) return false;
    return true;
  }

  function formatUkTime(ms) {
    try {
      return new Date(ms).toLocaleTimeString("en-GB", {
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
        timeZone: "Europe/London"
      });
    } catch (e) {
      var d = new Date(ms);
      return ("0" + d.getHours()).slice(-2) + ":" + ("0" + d.getMinutes()).slice(-2);
    }
  }

  function getUkDayKey(ms) {
    try {
      return new Date(ms).toLocaleDateString("en-GB", { timeZone: "Europe/London" });
    } catch (e) {
      var d = new Date(ms);
      return d.getFullYear() + "-" + d.getMonth() + "-" + d.getDate();
    }
  }

  function buildEpgDom() {
    if (epgRoot) return epgRoot;
    ensureStyles();
    var root = document.createElement("div");
    root.id = "fp-epg-root";
    root.innerHTML = [
      "<div id='fp-epg-scrim'></div>",
      "<div id='fp-epg-hero'>",
      "  <div id='fp-epg-hero-info'>",
      "    <div>",
      "      <div id='fp-epg-top-bar'>",
      "        <div id='fp-epg-badges'></div>",
      "        <div id='fp-epg-clock'><span id='fp-epg-clock-time'></span></div>",
      "      </div>",
      "      <div id='fp-epg-title'>Loading TV Guide...</div>",
      "      <div id='fp-epg-time-row'>",
      "        <span id='fp-epg-timespan'></span>",
      "        <div id='fp-epg-prog-wrap'><div id='fp-epg-prog-fill'></div></div>",
      "        <span id='fp-epg-remaining'></span>",
      "      </div>",
      "      <div id='fp-epg-summary'>Loading today's UK broadcast schedule...</div>",
      "    </div>",
      "    <div id='fp-epg-hints'>",
      "      <span><span class='fp-key-cap'>OK</span> <span id='fp-epg-ok-hint'>Watch Live HD</span></span>",
      "      <span><span class='fp-key-cap'>D-PAD</span> Browse Channels &amp; Schedule</span>",
      "      <span><span class='fp-key-cap'>BACK</span> <span id='fp-epg-back-hint'>Menu</span></span>",
      "    </div>",
      "  </div>",
      "  <div id='fp-epg-art-wrap'><img id='fp-epg-art' alt='' /></div>",
      "</div>",
      "<div id='fp-epg-grid-area'>",
      "  <div id='fp-epg-header-row'>",
      "    <div id='fp-epg-corner'>TODAY</div>",
      "    <div id='fp-epg-ruler-viewport'><div id='fp-epg-ruler-track'></div></div>",
      "  </div>",
      "  <div id='fp-epg-rows-wrap'></div>",
      "</div>"
    ].join("");
    document.body.appendChild(root);
    epgRoot = root;
    return root;
  }

  function normalizeScheduleData(raw) {
    var now = Date.now();
    var floorHalfHour = Math.floor(now / (30 * 60 * 1000)) * (30 * 60 * 1000);
    epgWindowStartMs = floorHalfHour;
    epgWindowEndMs = floorHalfHour + 24 * 3600 * 1000;

    var chansObj = (raw && raw.channels) || {};
    epgSchedules = CHANNELS.map(function (ch) {
      var cData = chansObj[ch.id] || {};
      var list = (cData.programmes || [])
        .map(function (p) {
          var st = Date.parse(p.startDate);
          var en = Date.parse(p.endDate);
          var img = (p.image && p.image.url) ? p.image.url.replace("{&resize}", "&resize=640px:*") : "";
          return {
            channelId: ch.id,
            channelName: ch.name,
            startMs: st,
            endMs: en,
            title: p.brandTitle || p.title || "Programme",
            subTitle: (p.title && p.brandTitle && p.title !== p.brandTitle) ? p.title : "",
            brandSlug: p.brandWebSafeTitle || "",
            summary: p.summary || "",
            isHD: !!p.isHD,
            isSubtitled: !!p.isSubtitled,
            isAudioDescribed: !!p.isAudioDescribed,
            isMovie: !!p.isMovie,
            isOnCatchup: !!p.isOnCatchup,
            isOnSimulcast: p.isOnSimulcast !== false,
            imageUrl: img
          };
        })
        .filter(function (p) {
          return !isNaN(p.startMs) && !isNaN(p.endMs) && p.endMs > epgWindowStartMs;
        })
        .sort(function (a, b) {
          return a.startMs - b.startMs;
        });

      if (list.length && list[list.length - 1].endMs > epgWindowEndMs) {
        epgWindowEndMs = list[list.length - 1].endMs;
      }
      return list;
    });
  }

  function findIndexAtTime(list, targetMs) {
    if (!list || !list.length) return 0;
    for (var i = 0; i < list.length; i++) {
      if (targetMs >= list[i].startMs && targetMs < list[i].endMs) {
        return i;
      }
    }
    var best = 0;
    var bestDist = Infinity;
    for (var j = 0; j < list.length; j++) {
      var mid = (list[j].startMs + list[j].endMs) * 0.5;
      var d = Math.abs(mid - targetMs);
      if (d < bestDist) {
        bestDist = d;
        best = j;
      }
    }
    return best;
  }

  function renderEpgGrid() {
    buildEpgDom();
    if (!epgSchedules.length) return;

    var totalWidthPx = Math.ceil(((epgWindowEndMs - epgWindowStartMs) / 60000) * PX_PER_MIN);
    var rulerTrack = document.getElementById("fp-epg-ruler-track");
    rulerTrack.style.width = totalWidthPx + "px";
    var todayKey = getUkDayKey(Date.now());
    var ticksHtml = [];
    for (var t = epgWindowStartMs; t < epgWindowEndMs; t += 30 * 60 * 1000) {
      var leftPx = Math.round(((t - epgWindowStartMs) / 60000) * PX_PER_MIN);
      var tLabel = formatUkTime(t);
      var isMid = (tLabel === "00:00" && getUkDayKey(t) !== todayKey);
      ticksHtml.push(
        "<div class='fp-ruler-tick" + (isMid ? " fp-tick-midnight" : "") + "' style='left:" + leftPx + "px;width:" + (30 * PX_PER_MIN) + "px'>" +
          (isMid ? "Tomorrow 00:00" : tLabel) +
        "</div>"
      );
    }
    rulerTrack.innerHTML = ticksHtml.join("");

    var rowsWrap = document.getElementById("fp-epg-rows-wrap");
    var now = Date.now();
    var rowsHtml = [];

    for (var r = 0; r < CHANNELS.length; r++) {
      var ch = CHANNELS[r];
      var progs = epgSchedules[r] || [];
      var cells = [];
      for (var c = 0; c < progs.length; c++) {
        var p = progs[c];
        var clStart = Math.max(p.startMs, epgWindowStartMs);
        var clEnd = Math.max(clStart + 5 * 60000, p.endMs);
        var x = Math.round(((clStart - epgWindowStartMs) / 60000) * PX_PER_MIN);
        var w = Math.max(68, Math.round(((clEnd - clStart) / 60000) * PX_PER_MIN) - 3);
        var isNow = now >= p.startMs && now < p.endMs;
        var isPast = p.endMs <= now;
        var rem = getReminderFor(p);
        var remTag = rem ? (rem.mode === "autoswitch" ? " • ⚡ AUTO" : " • 🔔") : "";
        var cls = "fp-prog-cell" + (isNow ? " fp-is-now" : (isPast ? " fp-is-past" : ""));
        cells.push(
          "<div class='" + cls + "' data-r='" + r + "' data-c='" + c + "' style='left:" + x + "px;width:" + w + "px'>" +
            "<div class='fp-cell-title'>" + escapeHtml(p.title) + "</div>" +
            "<div class='fp-cell-meta'>" + formatUkTime(p.startMs) + " – " + formatUkTime(p.endMs) +
              (isNow ? " • LIVE" : remTag) + "</div>" +
          "</div>"
        );
      }
      rowsHtml.push(
        "<div class='fp-epg-row' data-row='" + r + "'>" +
          "<div class='fp-epg-ch-cell'>" +
            "<div class='fp-ch-logo'>" + channelLogoHtml(ch, 34) + "</div>" +
          "</div>" +
          "<div class='fp-epg-track-viewport'>" +
            "<div class='fp-epg-track' style='width:" + totalWidthPx + "px'>" +
              cells.join("") +
            "</div>" +
          "</div>" +
        "</div>"
      );
    }

    rowsHtml.push("<div id='fp-now-line'><div id='fp-now-dot'></div></div>");
    rowsWrap.innerHTML = rowsHtml.join("");
    epgGridRendered = true;

    for (var i = 0; i < CHANNELS.length; i++) {
      if (CHANNELS[i].id === currentLiveChannelId) {
        epgRow = i;
        break;
      }
    }
    jumpEpgToNow();
  }

  function jumpEpgToNow() {
    var now = Date.now();
    epgCursorTimeMs = now;
    epgScrollLeftPx = 0;
    epgCol = findIndexAtTime(epgSchedules[epgRow] || [], now);
    updateEpgSelectionAndScroll(false);
  }

  function updateEpgSelectionAndScroll(allowHorizontalPan) {
    if (!epgRoot || !epgSchedules.length) return;
    var now = Date.now();
    document.getElementById("fp-epg-clock-time").textContent = formatUkTime(now);

    var cornerEl = document.getElementById("fp-epg-corner");
    if (cornerEl) {
      cornerEl.textContent = (getUkDayKey(epgCursorTimeMs) === getUkDayKey(now)) ? "TODAY" : "TOMORROW";
    }

    var rows = epgRoot.querySelectorAll(".fp-epg-row");
    for (var r = 0; r < rows.length; r++) {
      if (r === epgRow) {
        rows[r].classList.add("fp-row-active");
      } else {
        rows[r].classList.remove("fp-row-active");
      }
    }

    var oldFocused = epgRoot.querySelectorAll(".fp-prog-cell.fp-focused");
    for (var k = 0; k < oldFocused.length; k++) {
      oldFocused[k].classList.remove("fp-focused");
    }

    var list = epgSchedules[epgRow] || [];
    if (epgCol >= list.length) epgCol = Math.max(0, list.length - 1);
    var activeProg = list[epgCol];

    var targetCell = epgRoot.querySelector(
      ".fp-prog-cell[data-r='" + epgRow + "'][data-c='" + epgCol + "']"
    );
    if (targetCell) {
      targetCell.classList.add("fp-focused");
    }

    var viewport = document.getElementById("fp-epg-ruler-viewport");
    var vw = (viewport && viewport.offsetWidth) || 1710;
    var totalWidthPx = Math.ceil(((epgWindowEndMs - epgWindowStartMs) / 60000) * PX_PER_MIN);
    var maxScroll = Math.max(0, totalWidthPx - vw);

    if (allowHorizontalPan && activeProg) {
      var clStart = Math.max(activeProg.startMs, epgWindowStartMs);
      var clEnd = Math.max(clStart + 5 * 60000, activeProg.endMs);
      var cellLeft = Math.round(((clStart - epgWindowStartMs) / 60000) * PX_PER_MIN);
      var cellRight = Math.round(((clEnd - epgWindowStartMs) / 60000) * PX_PER_MIN);

      if (cellLeft < epgScrollLeftPx + 30) {
        epgScrollLeftPx = Math.max(0, cellLeft - 30);
      } else if (Math.min(cellRight, cellLeft + Math.round(vw * 0.65)) > epgScrollLeftPx + vw - 60) {
        epgScrollLeftPx = Math.min(maxScroll, Math.max(0, cellLeft - Math.round(vw * 0.25)));
      }
    }

    var backHint = document.getElementById("fp-epg-back-hint");
    if (backHint) {
      backHint.textContent = epgScrollLeftPx > 40 ? "Jump to Now" : "Menu";
    }

    var rulerTrack = document.getElementById("fp-epg-ruler-track");
    if (rulerTrack) rulerTrack.style.transform = "translateX(" + (-epgScrollLeftPx) + "px)";
    var tracks = epgRoot.querySelectorAll(".fp-epg-track");
    for (var t = 0; t < tracks.length; t++) {
      tracks[t].style.transform = "translateX(" + (-epgScrollLeftPx) + "px)";
    }

    var nowLine = document.getElementById("fp-now-line");
    if (nowLine) {
      var nowX = 210 + Math.round(((now - epgWindowStartMs) / 60000) * PX_PER_MIN) - epgScrollLeftPx;
      if (nowX >= 210 && nowX <= 210 + vw) {
        nowLine.style.display = "block";
        nowLine.style.left = nowX + "px";
      } else {
        nowLine.style.display = "none";
      }
    }

    if (activeProg) {
      var isLiveNow = now >= activeProg.startMs && now < activeProg.endMs;
      var isPast = activeProg.endMs <= now;
      var badges = [];
      badges.push("<span class='fp-badge fp-badge-ch'>" + escapeHtml(activeProg.channelName) + "</span>");
      if (isLiveNow) {
        badges.push("<span class='fp-badge fp-badge-live'>LIVE NOW</span>");
      } else if (isPast && activeProg.isOnCatchup) {
        badges.push("<span class='fp-badge'>ON CATCH-UP</span>");
      } else if (!isPast) {
        badges.push("<span class='fp-badge'>UPCOMING</span>");
        var activeRem = getReminderFor(activeProg);
        if (activeRem) {
          badges.push(
            "<span class='fp-badge fp-badge-amber'>" +
              (activeRem.mode === "autoswitch" ? "⚡ AUTO-SWITCH" : "🔔 REMINDER SET") +
            "</span>"
          );
        }
      }
      if (activeProg.isHD) badges.push("<span class='fp-badge'>HD</span>");
      if (activeProg.isSubtitled) badges.push("<span class='fp-badge'>SUB</span>");
      if (activeProg.isAudioDescribed) badges.push("<span class='fp-badge'>AD</span>");
      if (activeProg.isMovie) badges.push("<span class='fp-badge'>FILM</span>");
      document.getElementById("fp-epg-badges").innerHTML = badges.join("");

      var fullTitle = activeProg.title + (activeProg.subTitle ? " — " + activeProg.subTitle : "");
      document.getElementById("fp-epg-title").textContent = fullTitle;
      document.getElementById("fp-epg-timespan").textContent =
        formatUkTime(activeProg.startMs) + " – " + formatUkTime(activeProg.endMs);

      var progWrap = document.getElementById("fp-epg-prog-wrap");
      var remEl = document.getElementById("fp-epg-remaining");
      if (isLiveNow) {
        var pct = Math.max(2, Math.min(100, Math.round(((now - activeProg.startMs) / Math.max(1, activeProg.endMs - activeProg.startMs)) * 100)));
        var minsLeft = Math.max(1, Math.ceil((activeProg.endMs - now) / 60000));
        progWrap.style.display = "block";
        document.getElementById("fp-epg-prog-fill").style.width = pct + "%";
        remEl.textContent = minsLeft + " min left";
      } else {
        progWrap.style.display = "none";
        remEl.textContent = Math.max(1, Math.round((activeProg.endMs - activeProg.startMs) / 60000)) + " mins";
      }

      document.getElementById("fp-epg-summary").textContent =
        activeProg.summary || "No synopsis available.";

      if (epgPipActive) {
        syncPipRect();
      }

      var okHint = document.getElementById("fp-epg-ok-hint");
      if (isLiveNow) {
        if (epgPipActive && activeProg.channelId === currentLiveChannelId) {
          okHint.textContent = "Return to " + activeProg.channelName + " Fullscreen";
        } else {
          okHint.textContent = "Watch " + activeProg.channelName + " Live HD";
        }
      } else if (!isPast) {
        okHint.textContent = "Remind / Auto-Switch (" + formatUkTime(activeProg.startMs) + ")";
      } else if (activeProg.isOnCatchup && activeProg.brandSlug) {
        okHint.textContent = "Watch on Catch-Up";
      } else {
        okHint.textContent = "Ended at " + formatUkTime(activeProg.endMs);
      }
    }
  }

  function loadEpgSchedule(forceRefresh) {
    if (epgLoading) return;
    if (epgData && !forceRefresh) {
      if (!epgGridRendered) {
        renderEpgGrid();
      } else {
        jumpEpgToNow();
      }
      return;
    }
    epgLoading = true;
    fetch("/__fourplay/epg.json")
      .then(function (r) { return r.json(); })
      .then(function (json) {
        epgLoading = false;
        if (json && json.channels) {
          epgData = json;
          epgGridRendered = false;
          normalizeScheduleData(json);
          renderEpgGrid();
        }
      })
      .catch(function (err) {
        epgLoading = false;
        logDiag("EPG fetch failed: " + err);
        console.error("[FourPlay] EPG fetch failed: " + err);
      });
  }

  function showEpg(asModal) {
    buildEpgDom();
    if (asModal) {
      epgForceModal = true;
      epgClassicMode = false;
      document.body.classList.remove("fp-epg-classic");
    }
    document.body.classList.add("fp-epg-active");
    epgRoot.classList.add("fp-visible");
    syncMenuScrimState();
    if (!epgData) {
      loadEpgSchedule(false);
    } else if (!epgGridRendered) {
      renderEpgGrid();
    } else {
      updateEpgSelectionAndScroll(false);
    }
  }

  function hideEpg() {
    epgForceModal = false;
    document.body.classList.remove("fp-epg-active");
    if (epgRoot) {
      epgRoot.classList.remove("fp-visible");
      epgRoot.classList.remove("fp-menu-open");
    }
  }

  function syncMenuScrimState() {
    if (!epgRoot) return;
    if (!epgForceModal && isMainMenuOpen()) {
      epgRoot.classList.add("fp-menu-open");
    } else {
      epgRoot.classList.remove("fp-menu-open");
    }
  }

  function launchLiveChannel(channelCode) {
    currentLiveChannelId = channelCode;
    try { localStorage.setItem("fp_last_channel", channelCode); } catch (e) {}
    function tryClickLiveTile(attempt) {
      var tiles = document.querySelectorAll("[data-test-id='component-live-tv-block-item']");
      for (var i = 0; i < tiles.length; i++) {
        var el = tiles[i];
        var keys = Object.keys(el);
        for (var j = 0; j < keys.length; j++) {
          var fk = keys[j];
          if (fk.indexOf("__reactFiber$") === 0 || fk.indexOf("__reactInternalInstance$") === 0) {
            var cur = el[fk];
            for (var d = 0; cur && d < 12; d++, cur = cur.return) {
              var p = cur.memoizedProps || cur.pendingProps;
              if (p && p.channel === channelCode && typeof p.onClick === "function") {
                var isNowTile = !p.getProgress || p.getProgress() > 0 || (i % 2 === 0);
                if (isNowTile && !p.isOffAir && !p.isUnavailable) {
                  hideEpg();
                  p.onClick();
                  return true;
                }
              }
            }
          }
        }
      }
      if (attempt < 20) {
        setTimeout(function () { tryClickLiveTile(attempt + 1); }, 120);
      } else {
        hideEpg();
        navigateRouter("/live-tv/live-player/" + channelCode);
      }
      return false;
    }

    if (!document.querySelector("[data-test-id='view-live-tv']")) {
      epgForceModal = false;
      navigateRouter("/live-tv");
      setTimeout(function () { tryClickLiveTile(0); }, 220);
    } else {
      tryClickLiveTile(0);
    }
  }

  // ---------------------------------------------------------------------------
  // 5b. Upcoming Programme Reminders & Auto-Switch Scheduler
  // ---------------------------------------------------------------------------
  var scheduledReminders = [];
  try {
    var savedRem = JSON.parse(localStorage.getItem("fp_reminders") || "[]");
    if (Array.isArray(savedRem)) {
      var cutoff = Date.now() - 120000;
      scheduledReminders = savedRem.filter(function (r) { return r && r.startMs > cutoff; });
    }
  } catch (e) {}

  var remModalEl = null;
  var remModalProg = null;
  var remModalItems = [];
  var remModalIdx = 0;
  var remToastEl = null;
  var activeAlertRem = null;
  var activeAlertTimer = null;
  var activeAlertCountdown = 0;

  function saveReminders() {
    try { localStorage.setItem("fp_reminders", JSON.stringify(scheduledReminders)); } catch (e) {}
  }

  function reminderKey(prog) {
    return prog.channelId + ":" + prog.startMs;
  }

  function getReminderFor(prog) {
    if (!prog) return null;
    var k = reminderKey(prog);
    for (var i = 0; i < scheduledReminders.length; i++) {
      if (scheduledReminders[i].id === k) return scheduledReminders[i];
    }
    return null;
  }

  function setReminderFor(prog, mode) {
    var k = reminderKey(prog);
    scheduledReminders = scheduledReminders.filter(function (r) { return r.id !== k; });
    if (mode) {
      scheduledReminders.push({
        id: k,
        channelId: prog.channelId,
        channelName: prog.channelName,
        title: prog.title,
        startMs: prog.startMs,
        mode: mode,
        fired: false
      });
      console.log("[FourPlay] Scheduled " + mode + " for " + prog.channelName + " - " + prog.title + " at " + formatUkTime(prog.startMs));
    }
    saveReminders();
    if (isEpgVisible()) {
      var savedRow = epgRow;
      var savedCol = epgCol;
      var savedScroll = epgScrollLeftPx;
      renderEpgGrid();
      epgRow = savedRow;
      epgCol = savedCol;
      epgScrollLeftPx = savedScroll;
      updateEpgSelectionAndScroll(false);
    }
  }

  function closeReminderModal() {
    remModalProg = null;
    remModalItems = [];
    if (remModalEl) remModalEl.classList.remove("fp-rem-visible");
  }

  function renderReminderModal() {
    if (!remModalProg || !remModalEl) return;
    document.getElementById("fp-rem-kicker").textContent =
      remModalProg.channelName + "  •  " + formatUkTime(remModalProg.startMs) + " – " + formatUkTime(remModalProg.endMs);
    document.getElementById("fp-rem-title").textContent = remModalProg.title;
    var existing = getReminderFor(remModalProg);
    document.getElementById("fp-rem-meta").textContent = existing
      ? (existing.mode === "autoswitch" ? "Scheduled: Auto-Switch at start" : "Scheduled: Reminder 1 min before")
      : "Choose what FourPlay should do when this programme starts:";

    var html = [];
    for (var i = 0; i < remModalItems.length; i++) {
      var cls = "fp-rem-row" + (i === remModalIdx ? " fp-rem-focused" : "");
      html.push(
        "<div class='" + cls + "'>" +
          "<span>" + escapeHtml(remModalItems[i].label) + "</span>" +
          "<span>" + escapeHtml(remModalItems[i].tag || "") + "</span>" +
        "</div>"
      );
    }
    document.getElementById("fp-rem-rows").innerHTML = html.join("");
  }

  function openReminderModal(prog) {
    ensureStyles();
    if (!remModalEl) {
      remModalEl = document.createElement("div");
      remModalEl.id = "fp-rem-modal";
      remModalEl.innerHTML = [
        "<div id='fp-rem-box'>",
        "  <div id='fp-rem-kicker'></div>",
        "  <div id='fp-rem-title'></div>",
        "  <div id='fp-rem-meta'></div>",
        "  <div id='fp-rem-rows'></div>",
        "</div>"
      ].join("");
      document.body.appendChild(remModalEl);
    }
    remModalProg = prog;
    var existing = getReminderFor(prog);
    remModalItems = [
      {
        label: existing && existing.mode === "remind" ? "Cancel Reminder" : "Set Reminder",
        tag: existing && existing.mode === "remind" ? "ON" : "🔔",
        run: function () {
          setReminderFor(prog, existing && existing.mode === "remind" ? null : "remind");
          closeReminderModal();
        }
      },
      {
        label: existing && existing.mode === "autoswitch" ? "Cancel Auto-Switch" : "Auto-Switch at Start",
        tag: existing && existing.mode === "autoswitch" ? "ON" : "⚡",
        run: function () {
          setReminderFor(prog, existing && existing.mode === "autoswitch" ? null : "autoswitch");
          closeReminderModal();
        }
      }
    ];
    if (prog.isOnCatchup && prog.brandSlug) {
      remModalItems.push({
        label: "Watch Series on Catch-Up",
        tag: "▶",
        run: function () {
          closeReminderModal();
          if (epgPipActive) {
            restorePipVideo();
            hideEpg();
            dispatchSingleEscape(90);
            setTimeout(function () { navigateRouter("/brand/" + prog.brandSlug); }, 220);
          } else {
            hideEpg();
            navigateRouter("/brand/" + prog.brandSlug);
          }
        }
      });
    }
    remModalIdx = 0;
    remModalEl.classList.add("fp-rem-visible");
    renderReminderModal();
  }

  function dismissActiveAlert() {
    activeAlertRem = null;
    if (activeAlertTimer) {
      clearInterval(activeAlertTimer);
      activeAlertTimer = null;
    }
    if (remToastEl) remToastEl.classList.remove("fp-rem-toast-visible");
  }

  function triggerScheduledAlert(rem) {
    ensureStyles();
    if (!remToastEl) {
      remToastEl = document.createElement("div");
      remToastEl.id = "fp-rem-toast";
      remToastEl.innerHTML =
        "<div id='fp-rem-toast-head'></div>" +
        "<div id='fp-rem-toast-title'></div>" +
        "<div id='fp-rem-toast-hint'></div>";
      document.body.appendChild(remToastEl);
    }
    dismissActiveAlert();
    activeAlertRem = rem;
    var chIdx = 0;
    for (var i = 0; i < CHANNELS.length; i++) {
      if (CHANNELS[i].id === rem.channelId) chIdx = i;
    }
    document.getElementById("fp-rem-toast-title").textContent = rem.title + " (" + rem.channelName + ")";
    remToastEl.classList.add("fp-rem-toast-visible");

    if (rem.mode === "autoswitch") {
      activeAlertCountdown = 5;
      var updateAuto = function () {
        document.getElementById("fp-rem-toast-head").textContent =
          "⚡ AUTO-SWITCHING IN " + activeAlertCountdown + "s";
        document.getElementById("fp-rem-toast-hint").textContent =
          "Press OK to switch now  •  Press BACK to cancel";
      };
      updateAuto();
      activeAlertTimer = setInterval(function () {
        activeAlertCountdown--;
        if (activeAlertCountdown <= 0) {
          dismissActiveAlert();
          tuneChannelByIndex(chIdx);
        } else {
          updateAuto();
        }
      }, 1000);
    } else {
      document.getElementById("fp-rem-toast-head").textContent = "🔔 STARTING SOON";
      document.getElementById("fp-rem-toast-hint").textContent =
        "Press OK to switch to " + rem.channelName + "  •  Press BACK to dismiss";
      activeAlertCountdown = 15;
      activeAlertTimer = setInterval(function () {
        activeAlertCountdown--;
        if (activeAlertCountdown <= 0) {
          dismissActiveAlert();
        }
      }, 1000);
    }
  }

  function checkScheduledReminders() {
    if (!scheduledReminders.length) return;
    var now = Date.now();
    var changed = false;
    for (var i = 0; i < scheduledReminders.length; i++) {
      var r = scheduledReminders[i];
      if (r.fired) continue;
      var leadMs = r.mode === "autoswitch" ? 5000 : 60000;
      if (now >= r.startMs - leadMs && now <= r.startMs + 120000) {
        r.fired = true;
        changed = true;
        console.log("[FourPlay] Firing " + r.mode + " alert for " + r.channelName + " - " + r.title);
        triggerScheduledAlert(r);
        break;
      }
    }
    if (changed) {
      scheduledReminders = scheduledReminders.filter(function (r) { return !r.fired; });
      saveReminders();
    }
  }

  function activateSelectedProgramme() {
    var list = epgSchedules[epgRow] || [];
    var prog = list[epgCol];
    if (!prog) {
      var fallbackCh = CHANNELS[epgRow];
      if (epgPipActive && fallbackCh.id === currentLiveChannelId) {
        exitEpgPipToFullscreen();
      } else {
        tuneChannelByIndex(epgRow);
      }
      return;
    }
    var now = Date.now();
    var isLiveNow = now >= prog.startMs && now < prog.endMs;
    var isUpcoming = now < prog.startMs;
    if (isLiveNow) {
      if (epgPipActive && prog.channelId === currentLiveChannelId) {
        exitEpgPipToFullscreen();
      } else {
        tuneChannelByIndex(epgRow);
      }
    } else if (isUpcoming) {
      openReminderModal(prog);
    } else if (prog.isOnCatchup && prog.brandSlug) {
      if (epgPipActive) {
        restorePipVideo();
        hideEpg();
        dispatchSingleEscape(90);
        setTimeout(function () { navigateRouter("/brand/" + prog.brandSlug); }, 220);
      } else {
        hideEpg();
        navigateRouter("/brand/" + prog.brandSlug);
      }
    }
  }

  window.__fourplayOpenEpg = function () {
    epgClassicMode = false;
    hideOsd();
    setFpSettingsMode("off");
    if (isLivePlayerActive() && getActiveVideo()) {
      enterEpgPip();
    } else if (isOnLiveTvRoute()) {
      showEpg(false);
    } else {
      showEpg(true);
    }
  };

  // ---------------------------------------------------------------------------
  // 6. Single-Shot Deterministic Back Router (Called by MainActivity on BACK)
  // ---------------------------------------------------------------------------
  window.__fourplayOnBack = function () {
    // 0. Update page, Diagnostics modal, Reminder modal, or active alert banner
    if (mainUpdateMode !== "off") {
      if (updateModalDownloading) return;
      if (mainUpdateMode === "panel") {
        setMainUpdateMode("nav");
      } else {
        setMainUpdateMode("off");
      }
      return;
    }
    if (diagModalOpen) {
      closeDiagModal();
      return;
    }
    if (remModalProg) {
      closeReminderModal();
      return;
    }
    if (activeAlertRem) {
      dismissActiveAlert();
      return;
    }

    // 1. Active Channel 4 Exit / Playback Confirmation Modal -> Cancel
    var confirmModal = getActiveConfirmModal();
    if (confirmModal) {
      var btns = getModalButtons(confirmModal);
      if (btns.length > 0) {
        var cancelBtn =
          confirmModal.querySelector("[data-test-id$='cancel-button']") ||
          confirmModal.querySelector("[class*='more-from-all4']") ||
          btns[btns.length - 1];
        invokeReactOnClick(cancelBtn);
        return;
      }
    }

    // 2. Native-Integrated App Information & FourPlay Options inside Settings
    if (fpSettingsMode === "modal") {
      setFpSettingsMode("off");
      return;
    }
    if (fpSettingsMode === "panel") {
      setFpSettingsMode("nav");
      return;
    }
    if (fpSettingsMode === "appinfo-panel") {
      setFpSettingsMode("appinfo-nav");
      return;
    }
    if (fpSettingsMode === "nav" || fpSettingsMode === "appinfo-nav") {
      setFpSettingsMode("off");
      dispatchSingleEscape(90);
      return;
    }

    // 3. Fullscreen Player OSD -> Hide OSD first
    var playerMode = getPlayerMode();
    if (playerMode && !isEpgVisible()) {
      if (osdVisible) {
        hideOsd();
        return;
      }
      // 4. Watching Live TV -> Exit straight back to EPG Grid (keep sidebar closed!)
      if (playerMode === "live") {
        exitLivePlayerToEpg();
        return;
      }
      // 5. Watching VOD -> Clean single Escape with 160ms hold for exit prompt
      dispatchSingleEscape(160);
      return;
    }

    // 6. EPG Grid -> Jump to Now if panned ahead, else close PiP or open sidebar
    if (isEpgCapturingKeys()) {
      if (epgScrollLeftPx > 40) {
        jumpEpgToNow();
        return;
      }
      if (epgPipActive) {
        exitEpgPipToSidebar();
        return;
      }
      if (epgForceModal) {
        hideEpg();
        return;
      }
      dispatchSingleEscape(90);
      return;
    }

    // 7. Standard Channel 4 views (Home, Settings, Categories, My4, Search, Help, Sidebar)
    // Send ONE clean Escape (zero Android WebView repeat storm!)
    dispatchSingleEscape(isMainMenuOpen() ? 160 : 90);
  };

  // ---------------------------------------------------------------------------
  // 7. Top-Level Window Capture Keyboard Router (D-Pad, OK, Media, CH+/CH-)
  // ---------------------------------------------------------------------------
  var swallowKeyUpUntilMs = 0;

  function swallowEvent(e) {
    e.preventDefault();
    e.stopPropagation();
    e.stopImmediatePropagation();
  }

  window.addEventListener(
    "keydown",
    function (e) {
      if (e.__fpSynthetic) return;
      var kc = e.keyCode || e.which;

      // Priority 0: Fullscreen Update Modal / Panel, Diagnostics Modal, Reminder Modal, or Alert Toast
      if (mainUpdateMode === "modal" || mainUpdateMode === "panel") {
        swallowEvent(e);
        if (updateModalDownloading) return;
        if (kc === 13) {
          swallowKeyUpUntilMs = Date.now() + 240;
          if (window.FourPlayBridge && window.FourPlayBridge.downloadAndInstallUpdate) {
            window.FourPlayBridge.downloadAndInstallUpdate();
          }
          return;
        }
        if (kc === 37 || kc === 27 || kc === 8) {
          swallowKeyUpUntilMs = Date.now() + 240;
          setMainUpdateMode(mainUpdateMode === "panel" ? "nav" : "off");
          return;
        }
        return;
      }
      if (diagModalOpen) {
        swallowEvent(e);
        if (kc === 27 || kc === 8 || kc === 13) closeDiagModal();
        return;
      }
      if (remModalProg) {
        if (kc === 38) {
          swallowEvent(e);
          remModalIdx = Math.max(0, remModalIdx - 1);
          renderReminderModal();
          return;
        }
        if (kc === 40) {
          swallowEvent(e);
          remModalIdx = Math.min(remModalItems.length - 1, remModalIdx + 1);
          renderReminderModal();
          return;
        }
        if (kc === 13) {
          swallowEvent(e);
          swallowKeyUpUntilMs = Date.now() + 240;
          if (remModalItems[remModalIdx]) remModalItems[remModalIdx].run();
          return;
        }
        if (kc === 27 || kc === 8 || kc === 37) {
          swallowEvent(e);
          closeReminderModal();
          return;
        }
        swallowEvent(e);
        return;
      }
      if (activeAlertRem) {
        if (kc === 13) {
          swallowEvent(e);
          swallowKeyUpUntilMs = Date.now() + 240;
          var targetId = activeAlertRem.channelId;
          dismissActiveAlert();
          for (var ci = 0; ci < CHANNELS.length; ci++) {
            if (CHANNELS[ci].id === targetId) { tuneChannelByIndex(ci); break; }
          }
          return;
        }
        if (kc === 27 || kc === 8) {
          swallowEvent(e);
          dismissActiveAlert();
          return;
        }
      }

      // Priority 1: Active Exit / Cancel Playback Confirmation Modal Focus Guard
      var confirmModal = getActiveConfirmModal();
      if (confirmModal) {
        var btns = getModalButtons(confirmModal);
        if (btns.length > 0) {
          syncModalFocusVisuals(confirmModal);
          if (kc === 37) {
            swallowEvent(e);
            modalSelectedIdx = Math.max(0, modalSelectedIdx - 1);
            syncModalFocusVisuals(confirmModal);
            return;
          }
          if (kc === 39) {
            swallowEvent(e);
            modalSelectedIdx = Math.min(btns.length - 1, modalSelectedIdx + 1);
            syncModalFocusVisuals(confirmModal);
            return;
          }
          if (kc === 13) {
            swallowEvent(e);
            swallowKeyUpUntilMs = Date.now() + 260;
            invokeReactOnClick(btns[modalSelectedIdx]);
            return;
          }
          if (kc === 27 || kc === 8) {
            swallowEvent(e);
            window.__fourplayOnBack();
            return;
          }
          if (kc === 38 || kc === 40) {
            swallowEvent(e);
            return;
          }
        }
      }

      // Priority 1b: Numeric Remote Channel Shortcuts (1-5) when not typing
      if ((kc >= 49 && kc <= 53) || (kc >= 97 && kc <= 101)) {
        var ae = document.activeElement;
        var tag = ae && ae.tagName ? ae.tagName.toUpperCase() : "";
        var isTyping = tag === "INPUT" || tag === "TEXTAREA" || (ae && ae.isContentEditable);
        if (!isTyping && fpSettingsMode === "off" && !getActiveConfirmModal()) {
          swallowEvent(e);
          var chIndex = kc >= 97 ? (kc - 97) : (kc - 49);
          tuneChannelByIndex(chIndex);
          return;
        }
      }

      // Priority 2: Native-Integrated "App Information" & "FourPlay Options" inside Settings
      if (fpSettingsMode !== "off") {
        if (fpSettingsMode === "appinfo-nav") {
          if (kc === 38) {
            swallowEvent(e);
            var fromBelow = (fpSettingsEnteredFrom === "below");
            setFpSettingsMode("off");
            if (fromBelow) dispatchSyntheticKey("ArrowUp", "ArrowUp", 38, 55);
            return;
          }
          if (kc === 40) {
            swallowEvent(e);
            var anchorsDown = getSettingsAnchorIndices();
            var isDirectlyAboveOptions =
              anchorsDown.sysIdx >= 0 && anchorsDown.signOutIdx === anchorsDown.sysIdx + 1;
            if (isDirectlyAboveOptions) {
              setFpSettingsMode("nav", "above");
            } else {
              var fromAbove = (fpSettingsEnteredFrom === "above");
              setFpSettingsMode("off");
              if (fromAbove) dispatchSyntheticKey("ArrowDown", "ArrowDown", 40, 55);
            }
            return;
          }
          if (kc === 39 || kc === 13) {
            swallowEvent(e);
            swallowKeyUpUntilMs = Date.now() + 240;
            setFpSettingsMode("appinfo-panel");
            return;
          }
          if (kc === 37 || kc === 27 || kc === 8) {
            swallowEvent(e);
            setFpSettingsMode("off");
            dispatchSingleEscape(90);
            return;
          }
        } else if (fpSettingsMode === "appinfo-panel") {
          var infoActs = getAppInfoActions();
          if (kc === 37) {
            swallowEvent(e);
            if (appInfoBtnIdx > 0) {
              appInfoBtnIdx--;
              renderSettingsPane();
            } else {
              setFpSettingsMode("appinfo-nav");
            }
            return;
          }
          if (kc === 39) {
            swallowEvent(e);
            if (appInfoBtnIdx < infoActs.length - 1) {
              appInfoBtnIdx++;
              renderSettingsPane();
            }
            return;
          }
          if (kc === 13) {
            swallowEvent(e);
            swallowKeyUpUntilMs = Date.now() + 240;
            if (infoActs[appInfoBtnIdx]) infoActs[appInfoBtnIdx].run();
            return;
          }
          if (kc === 27 || kc === 8) {
            swallowEvent(e);
            swallowKeyUpUntilMs = Date.now() + 240;
            setFpSettingsMode("appinfo-nav");
            return;
          }
          if (kc === 38 || kc === 40) {
            swallowEvent(e);
            return;
          }
        } else if (fpSettingsMode === "nav") {
          if (kc === 38) {
            swallowEvent(e);
            var anchorsUp = getSettingsAnchorIndices();
            var optBelowAppInfo =
              anchorsUp.sysIdx >= 0 && anchorsUp.signOutIdx === anchorsUp.sysIdx + 1;
            if (optBelowAppInfo) {
              setFpSettingsMode("appinfo-nav", fpSettingsEnteredFrom);
            } else {
              var optFromBelow = (fpSettingsEnteredFrom === "below");
              setFpSettingsMode("off");
              if (optFromBelow) dispatchSyntheticKey("ArrowUp", "ArrowUp", 38, 55);
            }
            return;
          }
          if (kc === 40) {
            swallowEvent(e);
            var optFromAbove = (fpSettingsEnteredFrom === "above");
            setFpSettingsMode("off");
            if (optFromAbove) dispatchSyntheticKey("ArrowDown", "ArrowDown", 40, 55);
            return;
          }
          if (kc === 39 || kc === 13) {
            swallowEvent(e);
            swallowKeyUpUntilMs = Date.now() + 240;
            setFpSettingsMode("panel");
            return;
          }
          if (kc === 37 || kc === 27 || kc === 8) {
            swallowEvent(e);
            setFpSettingsMode("off");
            dispatchSingleEscape(90);
            return;
          }
        } else {
          // "panel" or "modal"
          var sItems = getSettingsItems();
          if (kc === 38) {
            swallowEvent(e);
            settingsSelectedIdx = Math.max(0, settingsSelectedIdx - 1);
            renderSettingsPane();
            return;
          }
          if (kc === 40) {
            swallowEvent(e);
            settingsSelectedIdx = Math.min(sItems.length - 1, settingsSelectedIdx + 1);
            renderSettingsPane();
            return;
          }
          if (kc === 13) {
            swallowEvent(e);
            swallowKeyUpUntilMs = Date.now() + 240;
            if (sItems[settingsSelectedIdx]) sItems[settingsSelectedIdx].run();
            return;
          }
          if (kc === 37 || kc === 27 || kc === 8) {
            swallowEvent(e);
            swallowKeyUpUntilMs = Date.now() + 240;
            setFpSettingsMode(fpSettingsMode === "modal" ? "off" : "nav");
            return;
          }
          if (kc === 39) {
            swallowEvent(e);
            return;
          }
        }
      } else if (isOnChannel4SettingsPage() && !isMainMenuOpen() && (kc === 40 || kc === 38)) {
        var curFocus = String(window.focusChangedTo || "");
        var anchors = getSettingsAnchorIndices();
        if (anchors.count > 0) {
          // Down from System Information -> App Information
          if (kc === 40 && anchors.sysIdx >= 0 && curFocus === "SETTINGS_MENU_LIST_ITEM_" + anchors.sysIdx) {
            swallowEvent(e);
            setFpSettingsMode("appinfo-nav", "above");
            return;
          }
          // Up from item immediately below System Information -> App Information
          if (
            kc === 38 &&
            anchors.sysIdx >= 0 &&
            anchors.sysIdx + 1 < anchors.signOutIdx &&
            curFocus === "SETTINGS_MENU_LIST_ITEM_" + (anchors.sysIdx + 1)
          ) {
            swallowEvent(e);
            setFpSettingsMode("appinfo-nav", "below");
            return;
          }
          // Down from item immediately above Sign Out -> FourPlay Options
          if (kc === 40 && anchors.signOutIdx > 0 && curFocus === "SETTINGS_MENU_LIST_ITEM_" + (anchors.signOutIdx - 1)) {
            swallowEvent(e);
            setFpSettingsMode("nav", "above");
            return;
          }
          // Up from Sign Out -> FourPlay Options
          if (kc === 38 && anchors.signOutIdx >= 0 && curFocus === "SETTINGS_MENU_LIST_ITEM_" + anchors.signOutIdx) {
            swallowEvent(e);
            setFpSettingsMode("nav", "below");
            return;
          }
        }
      }

      // Priority 3: Main Left Sidebar Update Item & Centre/OK Selection Fix
      if (isMainMenuOpen() && !epgForceModal && !isLivePlayerActive()) {
        var stUpd = getNativeSettingsState();
        var hasMainUpdate = !!(stUpd.updateAvailable && stUpd.latestVersion);
        if (mainUpdateMode === "nav") {
          if (kc === 38) {
            swallowEvent(e);
            setMainUpdateMode("off");
            return;
          }
          if (kc === 13 || kc === 39) {
            swallowEvent(e);
            swallowKeyUpUntilMs = Date.now() + 240;
            setMainUpdateMode("panel");
            return;
          }
          if (kc === 27 || kc === 8 || kc === 37) {
            swallowEvent(e);
            setMainUpdateMode("off");
            return;
          }
          if (kc === 40) {
            swallowEvent(e);
            return;
          }
        } else if (hasMainUpdate && kc === 40) {
          var mEl = document.querySelector("[data-test-id='component-main-menu']");
          var fItem = mEl && mEl.querySelector("[class*='focused'], [class*='active'], [aria-current='page']");
          var fTxt = (fItem && fItem.textContent) ? fItem.textContent.toLowerCase() : "";
          if (fTxt.indexOf("help") !== -1 || fTxt.indexOf("exit") !== -1) {
            swallowEvent(e);
            setMainUpdateMode("nav");
            return;
          }
        }
        if (kc === 13) {
          var menuEl = document.querySelector("[data-test-id='component-main-menu']");
          var focusedItem = menuEl && menuEl.querySelector("[class*='focused'], [class*='active'], [aria-current='page']");
          var txt = (focusedItem && focusedItem.textContent) ? focusedItem.textContent.toLowerCase() : "";
          if (txt.indexOf("exit") === -1) {
            swallowEvent(e);
            swallowKeyUpUntilMs = Date.now() + 240;
            dispatchSyntheticArrowRight();
            return;
          }
        }
      }

      // Priority 4: Cinema-Grade Unified SVG Transport & Time Slider OSD
      var playerMode = getPlayerMode();
      if (playerMode && !isEpgVisible()) {
        if (kc === 179) {
          swallowEvent(e);
          var mv = getActiveVideo();
          if (mv) { if (mv.paused) mv.play(); else mv.pause(); }
          showOsd();
          return;
        }
        if (playerMode === "live" && (kc === 33 || kc === 34)) {
          swallowEvent(e);
          zapLiveChannel(kc === 33 ? -1 : 1);
          return;
        }

        if (osdVisible) {
          if (osdSliderFocused) {
            if (kc === 37) {
              swallowEvent(e);
              seekVideoBy(-15);
              renderOsd();
              resetOsdTimer();
              return;
            }
            if (kc === 39) {
              swallowEvent(e);
              seekVideoBy(15);
              renderOsd();
              resetOsdTimer();
              return;
            }
            if (kc === 40 || kc === 13) {
              swallowEvent(e);
              osdSliderFocused = false;
              renderOsd();
              resetOsdTimer();
              return;
            }
            if (kc === 38) {
              swallowEvent(e);
              resetOsdTimer();
              return;
            }
            if (kc === 27 || kc === 8) {
              swallowEvent(e);
              hideOsd();
              return;
            }
          } else {
            if (kc === 37) {
              swallowEvent(e);
              osdFocusIdx = Math.max(0, osdFocusIdx - 1);
              renderOsd();
              resetOsdTimer();
              return;
            }
            if (kc === 39) {
              swallowEvent(e);
              osdFocusIdx = Math.min(osdButtons.length - 1, osdFocusIdx + 1);
              renderOsd();
              resetOsdTimer();
              return;
            }
            if (kc === 38) {
              // Up focuses the interactive Time Slider for smooth Left/Right scrubbing
              swallowEvent(e);
              osdSliderFocused = true;
              renderOsd();
              resetOsdTimer();
              return;
            }
            if (kc === 13) {
              swallowEvent(e);
              swallowKeyUpUntilMs = Date.now() + 240;
              if (osdButtons[osdFocusIdx]) osdButtons[osdFocusIdx].run();
              return;
            }
            if (kc === 40 || kc === 27 || kc === 8) {
              swallowEvent(e);
              hideOsd();
              return;
            }
          }
        } else {
          if (kc === 13 || kc === 38 || kc === 40) {
            swallowEvent(e);
            showOsd();
            return;
          }
          if (kc === 37 || kc === 39) {
            swallowEvent(e);
            seekVideoBy(kc === 37 ? -10 : 10);
            showOsd();
            return;
          }
        }
      }

      // Priority 5: Rock-Steady 5-Channel EPG Grid Navigation
      if (isEpgCapturingKeys()) {
        var list = epgSchedules[epgRow] || [];
        var now = Date.now();
        var nowIdx = findIndexAtTime(list, now);

        if (kc === 38) {
          swallowEvent(e);
          if (epgRow > 0) {
            epgRow--;
            epgCol = findIndexAtTime(epgSchedules[epgRow], epgCursorTimeMs);
            updateEpgSelectionAndScroll(false);
          }
          return;
        }
        if (kc === 40) {
          swallowEvent(e);
          if (epgRow < CHANNELS.length - 1) {
            epgRow++;
            epgCol = findIndexAtTime(epgSchedules[epgRow], epgCursorTimeMs);
            updateEpgSelectionAndScroll(false);
          }
          return;
        }
        if (kc === 39) {
          swallowEvent(e);
          if (epgCol < list.length - 1) {
            epgCol++;
            epgCursorTimeMs = Math.max(list[epgCol].startMs + 60000, epgWindowStartMs);
            updateEpgSelectionAndScroll(true);
          }
          return;
        }
        if (kc === 37) {
          if (epgCol > nowIdx && epgCol > 0) {
            swallowEvent(e);
            epgCol--;
            epgCursorTimeMs = Math.max(list[epgCol].startMs + 60000, now);
            updateEpgSelectionAndScroll(true);
            return;
          }
          if (!epgForceModal) {
            swallowEvent(e);
            dispatchSingleEscape(90);
            return;
          }
          swallowEvent(e);
          return;
        }
        if (kc === 13) {
          swallowEvent(e);
          activateSelectedProgramme();
          return;
        }
        if (kc === 27 || kc === 8) {
          swallowEvent(e);
          window.__fourplayOnBack();
          return;
        }
      }
    },
    true
  );

  window.addEventListener(
    "keyup",
    function (e) {
      if (e.__fpSynthetic) return;
      var kc = e.keyCode || e.which;
      if (Date.now() < swallowKeyUpUntilMs && (kc === 13 || kc === 27 || kc === 8)) {
        swallowEvent(e);
        return;
      }
      if (getActiveConfirmModal() || mainUpdateMode !== "off" || fpSettingsMode !== "off" || isEpgCapturingKeys() || osdVisible) {
        if (kc === 13 || kc === 37 || kc === 38 || kc === 39 || kc === 40) {
          swallowEvent(e);
        }
      }
    },
    true
  );

  function escapeHtml(s) {
    return String(s || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  // ---------------------------------------------------------------------------
  // 8. Instant Route & Sidebar Hooks + Lightweight State Poller
  // ---------------------------------------------------------------------------
  var prevMenuOpen = null;
  var prevPlayerMode = null;
  var historyHooked = false;
  var observedMenuEl = null;
  var menuClassObserver = null;

  function ensureInstantHooks() {
    if (!historyHooked) {
      var hist = getReactRouterHistory();
      if (hist && typeof hist.listen === "function") {
        historyHooked = true;
        hist.listen(function (loc) {
          if (loc && loc.pathname) logDiag("Route -> " + loc.pathname);
          pollAppState();
          setTimeout(pollAppState, 16);
        });
      }
    }
    var m = document.querySelector("[data-test-id='component-main-menu']");
    if (m && m !== observedMenuEl) {
      observedMenuEl = m;
      if (menuClassObserver) menuClassObserver.disconnect();
      menuClassObserver = new MutationObserver(function () {
        syncMenuScrimState();
        if (!isMainMenuOpen() && (mainUpdateMode === "nav" || mainUpdateMode === "panel")) {
          setMainUpdateMode("off");
        }
      });
      menuClassObserver.observe(m, { attributes: true, attributeFilter: ["class"] });
    }
  }

  function pollAppState() {
    ensureInstantHooks();
    ensureMainMenuUpdateItem();

    var modal = getActiveConfirmModal();
    if (modal) {
      if (modal !== lastModalEl) {
        syncModalFocusVisuals(modal);
      }
    } else {
      lastModalEl = null;
    }

    var pMode = getPlayerMode();
    var activeVid = getActiveVideo();
    if (activeVid) {
      applySavedSubtitlePreference(activeVid);
      if (activeVid.readyState >= 2) {
        hideTuningVeil();
      }
    }
    if (epgPipActive) {
      if (!activeVid) {
        restorePipVideo();
      } else {
        syncPipRect();
      }
    }

    if (pMode !== prevPlayerMode) {
      prevPlayerMode = pMode;
      if (!pMode && osdVisible) {
        hideOsd();
      }
    } else if (pMode && osdVisible) {
      renderOsd();
    }

    // Keep "App Information" & "FourPlay Options" injected inside Channel 4's Settings menu
    if (isOnChannel4SettingsPage()) {
      ensureSettingsNavItemsInjected();
      if (isMainMenuOpen() && fpSettingsMode !== "off" && fpSettingsMode !== "modal") {
        setFpSettingsMode("off");
      }
    } else if (fpSettingsMode !== "off" && fpSettingsMode !== "modal") {
      setFpSettingsMode("off");
    }

    if (!epgForceModal) {
      var menuNow = isMainMenuOpen();
      var suppressed = Date.now() < suppressAutoEpgUntil && !menuNow;
      var wantEpg = !epgClassicMode && isOnLiveTvRoute() && !suppressed;
      var currentlyVisible = isEpgVisible();
      if (wantEpg && !currentlyVisible) {
        showEpg(false);
      } else if (!wantEpg && currentlyVisible) {
        hideEpg();
      } else if (wantEpg && currentlyVisible) {
        if (menuNow && Date.now() < justExitedLivePlayerUntil) {
          dispatchSyntheticArrowRight();
        } else if (menuNow !== prevMenuOpen) {
          prevMenuOpen = menuNow;
          syncMenuScrimState();
        }
      }
    }
  }

  var didAutoStartEpg = false;

  setTimeout(function () {
    if (!epgData && !epgLoading) {
      fetch("/__fourplay/epg.json")
        .then(function (r) { return r.json(); })
        .then(function (json) {
          if (json && json.channels) {
            epgData = json;
            normalizeScheduleData(json);
          }
        })
        .catch(function () {});
    }
    var st = getNativeSettingsState();
    if (!didAutoStartEpg && st.startOnEpg && !epgClassicMode && !isLivePlayerActive()) {
      didAutoStartEpg = true;
      window.__fourplayOpenEpg();
    }
  }, 1500);

  window.addEventListener("resize", syncPipRect);
  window.addEventListener("hashchange", pollAppState);
  setInterval(pollAppState, 220);
  setInterval(checkScheduledReminders, 1000);
  setInterval(function () {
    if (isEpgVisible()) {
      updateEpgSelectionAndScroll(false);
    }
  }, 30000);

  console.log("[FourPlay] v1.3.1 TV Runtime Suite initialized");
  pollAppState();
})();
