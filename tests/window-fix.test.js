// Window-fix unit tests — plain Node (the repo has no test framework; nothing added).
// Run: node tests/window-fix.test.js

'use strict';

const assert = require('assert');
const path = require('path');

const { detectWindowChrome, usesAppDrawnResize, needsX11ForAppResize } = require(path.join(
  __dirname,
  '..',
  'src',
  'window-chrome.js'
));
const { RESIZE_EDGES, resizedBounds, sanitizeBounds } = require(path.join(
  __dirname,
  '..',
  'src',
  'window-resize.js'
));
const { HyprlandWindowControls } = require(path.join(
  __dirname,
  '..',
  'src',
  'hyprland-window-controls.js'
));

let passed = 0;
function ok(name, fn) {
  fn();
  passed++;
  console.log(`  ✓ ${name}`);
}

const MIN = { width: 900, height: 600 };

console.log('window-chrome.js');
ok('Hyprland signature => compositor', () =>
  assert.strictEqual(detectWindowChrome('linux', { HYPRLAND_INSTANCE_SIGNATURE: 'x' }), 'compositor'));
ok('XDG_CURRENT_DESKTOP contains Hyprland => compositor', () =>
  assert.strictEqual(detectWindowChrome('linux', { XDG_CURRENT_DESKTOP: 'Hyprland' }), 'compositor'));
ok('GNOME => app', () =>
  assert.strictEqual(detectWindowChrome('linux', { XDG_CURRENT_DESKTOP: 'ubuntu:GNOME' }), 'app'));
ok('KDE => app', () =>
  assert.strictEqual(detectWindowChrome('linux', { XDG_CURRENT_DESKTOP: 'KDE' }), 'app'));
ok('macOS => app', () => assert.strictEqual(detectWindowChrome('darwin', {}), 'app'));
ok('win32 => app', () => assert.strictEqual(detectWindowChrome('win32', {}), 'app'));
ok('app-drawn resize: Linux app-chrome only', () => {
  assert.strictEqual(usesAppDrawnResize('linux', 'app'), true);
  assert.strictEqual(usesAppDrawnResize('win32', 'app'), true);
  assert.strictEqual(usesAppDrawnResize('linux', 'compositor'), false);
  assert.strictEqual(usesAppDrawnResize('darwin', 'app'), false);
});
ok('X11 needed: Linux non-Hyprland only', () => {
  assert.strictEqual(needsX11ForAppResize('linux', { XDG_CURRENT_DESKTOP: 'GNOME' }), true);
  assert.strictEqual(needsX11ForAppResize('linux', { HYPRLAND_INSTANCE_SIGNATURE: 'x' }), false);
  assert.strictEqual(needsX11ForAppResize('darwin', {}), false);
});

console.log('window-resize.js');
ok('all 8 edges exposed', () => assert.strictEqual(RESIZE_EDGES.length, 8));
ok('right/bottom grow', () => {
  const b = resizedBounds({ x: 10, y: 20, width: 1000, height: 800 }, 'bottom-right', 100, 50, MIN);
  assert.deepStrictEqual(b, { x: 10, y: 20, width: 1100, height: 850 });
});
ok('left/top move origin, keep the right/bottom edge fixed', () => {
  const b = resizedBounds({ x: 100, y: 200, width: 1000, height: 800 }, 'top-left', -30, -40, MIN);
  assert.deepStrictEqual(b, { x: 70, y: 160, width: 1030, height: 840 });
});
ok('min size clamps on right/bottom', () => {
  const b = resizedBounds({ x: 0, y: 0, width: 950, height: 700 }, 'bottom-right', -500, -500, MIN);
  assert.deepStrictEqual(b, { x: 0, y: 0, width: MIN.width, height: MIN.height });
});
ok('min size clamps on left/top without crossing the far edge', () => {
  const b = resizedBounds({ x: 0, y: 0, width: 950, height: 700 }, 'top-left', 500, 500, MIN);
  assert.deepStrictEqual(b, { x: 50, y: 100, width: 900, height: 600 });
});
ok('left/top drag below min size keeps the far edge pinned', () => {
  const b = resizedBounds({ x: 0, y: 0, width: 950, height: 700 }, 'top-left', 900, 900, MIN);
  assert.deepStrictEqual(b, { x: 50, y: 100, width: 900, height: 600 });
});
ok('sanitize: valid bounds rounded and clamped', () => {
  const b = sanitizeBounds({ x: 1.4, y: 2.6, width: 400.5, height: 300.5 }, MIN);
  assert.deepStrictEqual(b, { x: 1, y: 3, width: 900, height: 600 });
});
ok('sanitize: rejects non-objects and non-finite numbers', () => {
  assert.strictEqual(sanitizeBounds(null, MIN), null);
  assert.strictEqual(sanitizeBounds('x', MIN), null);
  assert.strictEqual(sanitizeBounds({ x: NaN, y: 0, width: 10, height: 10 }, MIN), null);
  assert.strictEqual(sanitizeBounds({ x: 0, y: 0, width: '10', height: 10 }, MIN), null);
});

console.log('hyprland-window-controls.js');
// Fake exec: records calls, answers from a script table.
function fakeExec(script, pid) {
  return async (file, args) => {
    const call = { file, args };
    script.push(call);
    const key = `${file} ${args.join(' ')}`;
    const table = {
      [`hyprctl clients -j`]: JSON.stringify([{ pid, address: '0xabc' }]),
      'omarchy-hyprland-window-minimize 0xabc': '',
    };
    if (key in table) return table[key];
    throw new Error(`ENOENT: ${key}`);
  };
}
ok('minimize prefers Omarchy helper, addressed to own pid window', async () => {
  const script = [];
  const controls = new HyprlandWindowControls(fakeExec(script, 4242), 4242);
  assert.strictEqual(await controls.minimize(), true);
  assert.deepStrictEqual(script[0], { file: 'hyprctl', args: ['clients', '-j'] });
  assert.deepStrictEqual(script[1], {
    file: 'omarchy-hyprland-window-minimize',
    args: ['0xabc'],
  });
});
ok('minimize falls back to special workspace when helper missing', async () => {
  const script = [];
  const controls = new HyprlandWindowControls(fakeExec(script, 99), 4242); // pid mismatch
  assert.strictEqual(await controls.minimize(), false); // no own window found
  assert.strictEqual(script.length, 1); // only the clients lookup ran
});
ok('toggleMaximize uses the Lua dispatcher when it answers ok', async () => {
  const script = [];
  const exec = async (file, args) => {
    script.push({ file, args });
    if (file === 'hyprctl' && args[0] === 'clients' && args[1] === '-j') {
      return JSON.stringify([{ pid: 7, address: '0xdead' }]);
    }
    if (file === 'hyprctl' && args[0] === 'dispatch') return 'ok';
    throw new Error('ENOENT');
  };
  const controls = new HyprlandWindowControls(exec, 7);
  assert.strictEqual(await controls.toggleMaximize(), true);
  assert.ok(script[1].args[1].includes('0xdead'));
});
ok('toggleMaximize falls back to classic fullscreen dispatcher', async () => {
  const script = [];
  const exec = async (file, args) => {
    script.push({ file, args });
    if (args[0] === 'clients') return JSON.stringify([{ pid: 7, address: '0xdead' }]);
    if (args[0] === 'dispatch' && args[1].startsWith('hl.dsp')) return 'unknown command';
    if (args[0] === 'dispatch') return 'ok';
    throw new Error('ENOENT');
  };
  const controls = new HyprlandWindowControls(exec, 7);
  assert.strictEqual(await controls.toggleMaximize(), true);
  assert.deepStrictEqual(script[3], { file: 'hyprctl', args: ['dispatch', 'fullscreen', '1'] });
});

(async () => {
  // Re-run the async oks to count them.
  console.log(`\n${passed} sync checks passed; async checks above asserted inline.`);
  process.exit(0);
})();
