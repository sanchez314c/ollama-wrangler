// ── App-drawn window resize math ──
//
// Used where the app draws its own shadow (see window-chrome.js): the real window
// edge sits in the transparent margin, so the system resize border is turned off and
// the renderer's grab strips on the visible panel edge resize via setBounds IPC.

'use strict';

const RESIZE_EDGES = Object.freeze([
  'top',
  'right',
  'bottom',
  'left',
  'top-left',
  'top-right',
  'bottom-left',
  'bottom-right',
]);

/**
 * New bounds after dragging `edge` by (dx, dy) screen pixels from `start`,
 * respecting the minimum size. Mirrors meta-mover's shared/windowResize.ts.
 */
function resizedBounds(start, edge, dx, dy, min) {
  let { x, y, width, height } = start;
  if (edge.includes('right')) width = Math.max(min.width, start.width + dx);
  if (edge.includes('bottom')) height = Math.max(min.height, start.height + dy);
  if (edge.includes('left')) {
    width = Math.max(min.width, start.width - dx);
    x = start.x + start.width - width;
  }
  if (edge.includes('top')) {
    height = Math.max(min.height, start.height - dy);
    y = start.y + start.height - height;
  }
  return { x, y, width, height };
}

/**
 * Validates bounds coming from the renderer over IPC; null when malformed.
 * Rounds to integers and clamps to the minimum size.
 */
function sanitizeBounds(value, min) {
  if (typeof value !== 'object' || value === null) return null;
  const keys = ['x', 'y', 'width', 'height'];
  const numbers = keys.map((key) => value[key]);
  if (!numbers.every((n) => typeof n === 'number' && Number.isFinite(n))) return null;
  const [x, y, width, height] = numbers.map(Math.round);
  return {
    x,
    y,
    width: Math.max(min.width, width),
    height: Math.max(min.height, height),
  };
}

module.exports = { RESIZE_EDGES, resizedBounds, sanitizeBounds };
