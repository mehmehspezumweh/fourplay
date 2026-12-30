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
  // 0. Lightweight In-Memory Diagnostics Ring Buffer (Zero Personal Data)
  // ---------------------------------------------------------------------------
  var diagEvents = [];
  function logDiag(msg) {
    var d = new Date();
    var ts =
      String(d.getHours()).padStart(2, "0") + ":" +
      String(d.getMinutes()).padStart(2, "0") + ":" +
      String(d.getSeconds()).padStart(2, "0");
    diagEvents.push("[" + ts + "] " + msg);
    if (diagEvents.length > 40) diagEvents.shift();
  }
  logDiag("FourPlay v1.2.0 init");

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

    /* Prevent Channel 4's underlying Live TV Now/Next cards from ever bleeding through */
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

    /* ==================== NATIVE-INTEGRATED FOURPLAYER SETTINGS ==================== */
    "#fp-settings-nav-item {",
    "  height: 69px; box-sizing: border-box; display: flex; align-items: center;",
    "  padding: 0 18px; font-family: sans-serif; font-size: 27px; font-weight: 400;",
    "  color: #E2E8F0; background: transparent; cursor: none; white-space: nowrap;",
    "}",
    "#fp-settings-nav-item.fp-nav-active {",
    "  background: #000000; color: #FFFFFF; font-weight: 700;",
    "}",
    "#fp-settings-nav-item.fp-nav-focused {",
    "  background: #98F470 !important; color: #070B14 !important; font-weight: 700 !important;",
    "}",

    /* When FourPlayer Options tab is selected inside Settings, cleanly suppress native active highlight & header */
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
    "  background: #1D1D1D; color: #F1F5F9; font-family: sans-serif;",
    "  display: none; flex-direction: column; gap: 18px;",
    "}",
    "#fp-settings-pane.fp-pane-visible { display: flex; }",
    "#fp-settings-pane.fp-pane-modal {",
    "  left: 0; background: rgba(7, 11, 20, 0.94); align-items: center; justify-content: center; padding: 48px;",
    "}",
    "#fp-settings-breadcrumb {",
    "  position: fixed; top: 118px; left: 120px; z-index: 2147482600;",
    "  padding: 6px 24px 6px 0; background: #1D1D1D;",
    "  font-size: 44px; font-weight: 800; font-style: italic; color: #FFFFFF;",
    "  letter-spacing: -0.5px; pointer-events: none;",
    "}",
    "#fp-settings-pane.fp-pane-modal #fp-settings-breadcrumb { display: none; }",
    "#fp-settings-breadcrumb span { color: #94A3B8; font-weight: 700; }",
    "#fp-settings-box {",
    "  width: 100%; max-width: 820px; margin-top: 170px; display: flex; flex-direction: column; gap: 14px;",
    "}",
    "#fp-settings-pane.fp-pane-modal #fp-settings-box {",
    "  margin-top: 0; background: #0E1525; border: 1px solid rgba(255,255,255,0.14);",
    "  border-radius: 16px; padding: 34px 38px; box-shadow: 0 24px 64px rgba(0,0,0,0.8);",
    "}",
    "#fp-settings-subtitle {",
    "  font-size: 19px; color: #94A3B8; margin-bottom: 6px; display: flex;",
    "  align-items: center; justify-content: space-between;",
    "}",
    "#fp-settings-ver-pill {",
    "  font-size: 14px; font-weight: 800; color: #98F470; background: rgba(152,244,112,0.12);",
    "  border: 1px solid rgba(152,244,112,0.3); padding: 4px 12px; border-radius: 6px;",
    "}",
    ".fp-set-row {",
    "  display: flex; align-items: center; justify-content: space-between;",
    "  padding: 20px 26px; border-radius: 10px; background: #1A1F28;",
    "  border: 2px solid rgba(255,255,255,0.08); font-size: 23px; font-weight: 600; color: #E2E8F0;",
    "  transition: transform 0.12s ease, background 0.12s ease;",
    "}",
    ".fp-set-val { font-size: 20px; font-weight: 800; color: #98F470; }",
    ".fp-set-row.fp-set-focused {",
    "  background: #98F470 !important; color: #070B14 !important;",
    "  border-color: #FFFFFF !important; font-weight: 800;",
    "  transform: scale(1.015); box-shadow: 0 8px 24px rgba(152,244,112,0.28);",
    "}",
    ".fp-set-row.fp-set-focused .fp-set-val { color: #070B14 !important; }",

    /* ==================== 100% SOLID 5-CHANNEL EPG GRID ==================== */
    "#fp-epg-root {",
    "  position: fixed; top: 0; left: 0; right: 0; bottom: 0;",
    "  background: #070B14; color: #F1F5F9;",
    "  font-family: sans-serif; z-index: 2147482000;",
    "  display: none; flex-direction: column; overflow: hidden;",
    "  user-select: none; opacity: 1 !important;",
    "}",
    "#fp-epg-root.fp-visible { display: flex; }",
    "#fp-epg-root.fp-menu-open { left: 360px !important; }",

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

    /* ==================== LIVE EPG PIP BADGE & TUNING VEIL ==================== */
    "#fp-pip-badge {",
    "  position: fixed; z-index: 2147483250; pointer-events: none; display: none;",
    "  align-items: center; justify-content: space-between; gap: 10px;",
    "  padding: 7px 14px; border-radius: 0 0 10px 10px;",
    "  background: linear-gradient(180deg, rgba(7,11,20,0) 0%, rgba(7,11,20,0.88) 100%);",
    "  color: #FFFFFF; font-family: sans-serif; font-size: 14px; font-weight: 700;",
    "  box-sizing: border-box; transform: translateZ(0); will-change: transform;",
    "}",
    "#fp-pip-badge.fp-pip-visible { display: flex; }",
    "#fp-pip-dot { display: inline-block; width: 8px; height: 8px; border-radius: 50%; background: #98F470; margin-right: 6px; }",
    "#fp-pip-action { color: #98F470; font-size: 13px; font-weight: 800; }",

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
  // Crisp inline SVG channel icons (Channel 4 official 9-polygon mark + sister channel marks)
  var SVG_CH_C4 =
    "<svg viewBox='0 0 180 240' height='36' fill='#98F470' aria-label='Channel 4'>" +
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
    "<svg viewBox='0 0 96 44' height='34' aria-label='E4'>" +
    "<rect x='2' y='2' width='92' height='40' rx='8' fill='#7C3AED'/>" +
    "<text x='48' y='31' text-anchor='middle' font-family='sans-serif' font-size='27' font-weight='900' fill='#FFFFFF' letter-spacing='1'>E4</text></svg>";
  var SVG_CH_F4 =
    "<svg viewBox='0 0 124 44' height='34' aria-label='Film4'>" +
    "<rect x='2' y='2' width='120' height='40' rx='8' fill='#DC2626'/>" +
    "<text x='62' y='30' text-anchor='middle' font-family='sans-serif' font-size='24' font-weight='900' fill='#FFFFFF' letter-spacing='1.2'>FILM4</text></svg>";
  var SVG_CH_M4 =
    "<svg viewBox='0 0 132 44' height='34' aria-label='More4'>" +
    "<rect x='2' y='2' width='128' height='40' rx='8' fill='#0891B2'/>" +
    "<text x='66' y='30' text-anchor='middle' font-family='sans-serif' font-size='23' font-weight='900' fill='#FFFFFF' letter-spacing='0.8'>MORE4</text></svg>";
  var SVG_CH_4S =
    "<svg viewBox='0 0 132 44' height='34' aria-label='4seven'>" +
    "<rect x='2' y='2' width='128' height='40' rx='8' fill='#2563EB'/>" +
    "<text x='66' y='30' text-anchor='middle' font-family='sans-serif' font-size='22' font-weight='900' fill='#FFFFFF' letter-spacing='0.5'>4seven</text></svg>";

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
  var pipBadgeEl = null;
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

    if (!pipBadgeEl) {
      pipBadgeEl = document.createElement("div");
      pipBadgeEl.id = "fp-pip-badge";
      pipBadgeEl.innerHTML =
        "<span><span id='fp-pip-dot'></span><span id='fp-pip-label'></span></span>" +
        "<span id='fp-pip-action'></span>";
      document.body.appendChild(pipBadgeEl);
    }
    pipBadgeEl.style.left = Math.round(r.left) + "px";
    pipBadgeEl.style.top = Math.round(r.bottom - 38) + "px";
    pipBadgeEl.style.width = Math.round(r.width) + "px";
    var curCh = getChannelObjById(currentLiveChannelId);
    document.getElementById("fp-pip-label").innerHTML =
      "LIVE <span class='fp-pip-logo'>" + channelLogoHtml(curCh, 20) + "</span>";
    var selCh = CHANNELS[epgRow];
    document.getElementById("fp-pip-action").textContent =
      (selCh && selCh.id === currentLiveChannelId) ? "OK: Fullscreen" : "OK: Switch";
    pipBadgeEl.classList.add("fp-pip-visible");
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
    if (pipBadgeEl) {
      pipBadgeEl.classList.remove("fp-pip-visible");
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
  // 4. Native-Integrated "FourPlayer Options" inside Channel 4's Settings Menu
  // ---------------------------------------------------------------------------
  var settingsPaneEl = null;
  var fpSettingsMode = "off"; // "off" | "nav" | "panel" | "modal"
  var settingsSelectedIdx = 0;
  var epgClassicMode = false;
  try {
    epgClassicMode = localStorage.getItem("fp_epg_classic") === "1";
  } catch (e) {}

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
    // ScrollableList renders an inner div (with translateY) holding the menu item children
    return menu.firstElementChild || menu;
  }

  function getNativeSettingsItemCount() {
    var container = getSettingsMenuListContainer();
    if (!container) return 0;
    var count = 0;
    for (var i = 0; i < container.children.length; i++) {
      if (container.children[i].id !== "fp-settings-nav-item") count++;
    }
    return count;
  }

  function ensureSettingsNavItemInjected() {
    if (!isOnChannel4SettingsPage()) return null;
    var container = getSettingsMenuListContainer();
    if (!container) return null;
    var existing = document.getElementById("fp-settings-nav-item");
    if (existing && existing.parentNode === container) {
      // Keep it at the end below Sign Out
      if (existing !== container.lastElementChild) {
        container.appendChild(existing);
      }
      return existing;
    }
    if (existing && existing.parentNode) {
      existing.parentNode.removeChild(existing);
    }
    var item = document.createElement("div");
    item.id = "fp-settings-nav-item";
    item.textContent = "FourPlay Options";
    container.appendChild(item);
    return item;
  }

  function getNativeSettingsState() {
    var def = {
      useFallbackEndpoint: false,
      startOnEpg: false,
      preferSubtitles: false,
      version: "1.0.0",
      latestVersion: "",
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
        value: "Download & Install",
        run: function () {
          if (window.FourPlayBridge && window.FourPlayBridge.downloadAndInstallUpdate) {
            window.FourPlayBridge.downloadAndInstallUpdate();
          }
        }
      });
    }
    items.push(
      {
        label: "Live TV Guide Style",
        value: epgClassicMode ? "Classic Cards" : "EPG Grid",
        run: function () {
          epgClassicMode = !epgClassicMode;
          try { localStorage.setItem("fp_epg_classic", epgClassicMode ? "1" : "0"); } catch (e) {}
          renderSettingsPane();
        }
      },
      {
        label: "Startup Screen",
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
        value: st.useFallbackEndpoint ? "YouView" : "Google TV",
        run: function () {
          if (window.FourPlayBridge && window.FourPlayBridge.toggleEndpoint) {
            window.FourPlayBridge.toggleEndpoint();
          }
        }
      },
      {
        label: "Reload Channel 4",
        value: "↻",
        run: function () {
          if (window.FourPlayBridge && window.FourPlayBridge.reloadApp) {
            window.FourPlayBridge.reloadApp();
          } else {
            window.location.reload();
          }
        }
      },
      {
        label: "Diagnostics / Report Issue",
        value: "Log",
        run: function () {
          openDiagModal();
        }
      },
      {
        label: "Clear Cache & Sign Out",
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

  var diagModalEl = null;
  var diagModalOpen = false;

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
        "  <div id='fp-diag-foot'><span>Scan QR with your phone to submit logs to GitHub</span><span>Press BACK to close</span></div>",
        "</div>"
      ].join("");
      document.body.appendChild(diagModalEl);
    }
    var dev = { manufacturer: "", model: "Android TV", android: "?", sdk: "?", version: "1.2.0" };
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
    var recentLog = diagEvents.slice(-10).join("\n") || "(no events recorded yet)";
    document.getElementById("fp-diag-meta").textContent =
      "App: FourPlay v" + (dev.version || "1.2.0") +
      "  |  Device: " + deviceLabel +
      "  |  Android " + dev.android + " (API " + dev.sdk + ")\n" +
      "WebView Chrome/" + wvVer +
      "  |  Viewport: " + window.innerWidth + "x" + window.innerHeight +
      "  |  Route: " + route;
    document.getElementById("fp-diag-log").textContent = recentLog;

    var issueTitle = "Bug report (" + deviceLabel + ", v" + (dev.version || "1.2.0") + ")";
    var issueBody =
      "### What happened?\n(Describe the issue here)\n\n" +
      "### Diagnostics\n" +
      "- App: FourPlay v" + (dev.version || "1.2.0") + "\n" +
      "- Device: " + deviceLabel + " (Android " + dev.android + ", API " + dev.sdk + ")\n" +
      "- WebView: Chrome/" + wvVer + " (" + window.innerWidth + "x" + window.innerHeight + ")\n" +
      "- Route: `" + route + "`\n\n" +
      "```text\n" + recentLog + "\n```";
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
      "<div id='fp-settings-breadcrumb'><span>Settings | </span>FourPlay Options</div>",
      "<div id='fp-settings-box'>",
      "  <div id='fp-settings-subtitle'>",
      "    <span id='fp-settings-hint'></span>",
      "    <span id='fp-settings-ver-pill'>FourPlay v1.0.0</span>",
      "  </div>",
      "  <div id='fp-settings-rows'></div>",
      "</div>"
    ].join("");
    document.body.appendChild(el);
    settingsPaneEl = el;
    return el;
  }

  function renderSettingsPane() {
    var navItem = ensureSettingsNavItemInjected();
    if (navItem) {
      navItem.classList.remove("fp-nav-focused", "fp-nav-active");
      if (fpSettingsMode === "nav") {
        navItem.classList.add("fp-nav-focused");
      } else if (fpSettingsMode === "panel") {
        navItem.classList.add("fp-nav-active");
      }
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

    var st = getNativeSettingsState();
    var verPill = document.getElementById("fp-settings-ver-pill");
    if (st.updateAvailable && st.latestVersion) {
      verPill.textContent = "Update v" + st.latestVersion + " available on GitHub";
      verPill.style.background = "#98F470";
      verPill.style.color = "#070B14";
    } else {
      verPill.textContent = "FourPlay v" + (st.version || "1.0.0");
      verPill.style.background = "";
      verPill.style.color = "";
    }
    var hintEl = document.getElementById("fp-settings-hint");
    if (fpSettingsMode === "nav") {
      hintEl.textContent = "Press OK or RIGHT to edit FourPlay options";
    } else if (fpSettingsMode === "panel") {
      hintEl.textContent = "Press OK to toggle  •  LEFT or BACK to return";
    } else {
      hintEl.textContent = "FourPlay Options  •  Press BACK to close";
    }

    var items = getSettingsItems();
    if (settingsSelectedIdx >= items.length) settingsSelectedIdx = 0;
    var rowsFocused = (fpSettingsMode === "panel" || fpSettingsMode === "modal");
    var html = [];
    for (var i = 0; i < items.length; i++) {
      var cls = "fp-set-row" + (rowsFocused && i === settingsSelectedIdx ? " fp-set-focused" : "");
      html.push(
        "<div class='" + cls + "'>" +
          "<span>" + escapeHtml(items[i].label) + "</span>" +
          "<span class='fp-set-val'>" + escapeHtml(items[i].value) + "</span>" +
        "</div>"
      );
    }
    document.getElementById("fp-settings-rows").innerHTML = html.join("");
  }

  function setFpSettingsMode(mode) {
    fpSettingsMode = mode;
    if (mode === "panel" || mode === "modal") {
      settingsSelectedIdx = 0;
    }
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
      renderEpgGrid();
      return;
    }
    epgLoading = true;
    fetch("/__fourplay/epg.json")
      .then(function (r) { return r.json(); })
      .then(function (json) {
        epgLoading = false;
        if (json && json.channels) {
          epgData = json;
          normalizeScheduleData(json);
          renderEpgGrid();
        }
      })
      .catch(function (err) {
        epgLoading = false;
        console.error("[FourPlay] EPG fetch failed: " + err);
      });
  }

  function showEpg(asModal) {
    buildEpgDom();
    if (asModal) {
      epgForceModal = true;
      epgClassicMode = false;
    }
    document.body.classList.add("fp-epg-active");
    epgRoot.classList.add("fp-visible");
    syncMenuScrimState();
    loadEpgSchedule(false);
    updateEpgSelectionAndScroll(false);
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
    // 0. Diagnostics modal, Reminder modal, or active alert banner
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

    // 2. Native-Integrated FourPlayer Options inside Settings
    if (fpSettingsMode === "modal") {
      setFpSettingsMode("off");
      return;
    }
    if (fpSettingsMode === "panel") {
      setFpSettingsMode("nav");
      return;
    }
    if (fpSettingsMode === "nav") {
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

      // Priority 0: Diagnostics Modal, Reminder / Auto-Switch Modal, or Active Alert Toast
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

      // Priority 2: Native-Integrated "FourPlay Options" inside Settings
      if (fpSettingsMode !== "off") {
        var sItems = getSettingsItems();
        if (fpSettingsMode === "nav") {
          if (kc === 38) {
            // Up returns cleanly to Sign Out in Channel 4's Settings menu
            swallowEvent(e);
            setFpSettingsMode("off");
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
          if (kc === 40) {
            swallowEvent(e);
            return;
          }
        } else {
          // "panel" or "modal"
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
      } else if (isOnChannel4SettingsPage() && !isMainMenuOpen() && kc === 40) {
        // Detect pressing Down past the last native item (Sign Out) in Settings menu
        var curFocus = String(window.focusChangedTo || "");
        var nativeCount = getNativeSettingsItemCount();
        if (nativeCount > 0 && curFocus === "SETTINGS_MENU_LIST_ITEM_" + (nativeCount - 1)) {
          swallowEvent(e);
          setFpSettingsMode("nav");
          return;
        }
      }

      // Priority 3: Sidebar Menu Centre/OK Selection Fix
      if (isMainMenuOpen() && !epgForceModal && !isLivePlayerActive()) {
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
      if (getActiveConfirmModal() || fpSettingsMode !== "off" || isEpgCapturingKeys() || osdVisible) {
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
  // 8. Lightweight Non-Blocking State Poller (Zero MutationObserver Loops)
  // ---------------------------------------------------------------------------
  var prevMenuOpen = null;
  var prevPlayerMode = null;

  function pollAppState() {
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

    // Keep "FourPlay Options" injected cleanly inside Channel 4's Settings menu
    if (isOnChannel4SettingsPage()) {
      ensureSettingsNavItemInjected();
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

  console.log("[FourPlay] v1.2.0 TV Runtime Suite initialized");
  pollAppState();
})();
