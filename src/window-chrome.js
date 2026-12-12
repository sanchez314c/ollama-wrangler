// ── Window chrome detection ──
//
// Who draws the frameless window's edge and shadow.
//
// - 'app': the renderer draws a rounded shadow inside a transparent margin. Works on
//   every desktop, but the system resize border sits on the true window edge, out in
//   the margin, so the app draws its own resize grab strips on the visible panel edge.
// - 'compositor': the window is exactly the panel; the compositor rounds it and draws
//   the shadow (Hyprland with a window rule). No margin, no CSS shadow.
//
// Computed in BOTH main and preload (this file is plain CommonJS, not bundled, so
// process.env reads in the preload are live values, not statically replaced).

'use strict';

/**
 * 'compositor' on Hyprland; 'app' everywhere else.
 * @param {string} platform process.platform
 * @param {Record<string, string|undefined>} env
 * @returns {'compositor'|'app'}
 */
function detectWindowChrome(platform, env) {
  if (platform !== 'linux') return 'app';
  if (env.HYPRLAND_INSTANCE_SIGNATURE) return 'compositor';
  if (/\bhyprland\b/i.test(env.XDG_CURRENT_DESKTOP || '')) return 'compositor';
  return 'app';
}

/**
 * True when the app must draw its own resize grab on the visible panel edge:
 * it draws its own shadow (system border sits in the margin) and the OS lets apps
 * move/resize their windows. macOS keeps native resize.
 */
function usesAppDrawnResize(platform, chrome) {
  return chrome === 'app' && (platform === 'linux' || platform === 'win32');
}

/**
 * Native Wayland does not let apps move their own window, so left/top resize cannot
 * work. Linux desktops needing app-drawn resize run through XWayland (X11) instead.
 */
function needsX11ForAppResize(platform, env) {
  return platform === 'linux' && detectWindowChrome(platform, env) === 'app';
}

module.exports = { detectWindowChrome, usesAppDrawnResize, needsX11ForAppResize };
