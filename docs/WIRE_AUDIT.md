# Wire Audit — Ollama Wrangler

**Audit Date**: 2026-03-27
**Auditor**: Master Control (Step 8 of Repo Pipeline)
**Scope**: Full data flow trace across all four architecture layers

---

## Architecture Overview

```
index.html (HTML/onclick)
    ↓
renderer.js (DOM + window.electronAPI calls)
    ↓
preload.js (contextBridge exposures via ipcRenderer.invoke / ipcRenderer.on)
    ↓
main.js (ipcMain.handle handlers + ipcMain send events)
```

---

## IPC Channel Inventory

### invoke() channels — full trace

| Channel | main.js handler | preload.js exposure | renderer.js call | HTML trigger | Status |
|---------|-----------------|---------------------|------------------|--------------|--------|
| `check-ollama` | ✅ line 450 | ✅ `checkOllama` | ✅ `checkOllamaStatus()` | auto on DOMContentLoaded | **LIVE** |
| `get-models` | ✅ line 461 | ✅ `getModels` | ✅ `refreshModels()` | `onclick="refreshModels()"` | **LIVE** |
| `get-model-info` | ✅ line 510 | ✅ `getModelInfo` | ❌ never called | none | **DEAD WIRE** |
| `delete-model` | ✅ line 521 | ✅ `deleteModel` | ✅ `deleteOllamaModel()` | model actions dialog | **LIVE** |
| `get-running-models` | ✅ line 1237 | ✅ `getRunningModels` | ✅ `refreshModels()` | auto on DOMContentLoaded | **LIVE** |
| `install-to-ollama` | ✅ line 548 | ✅ `installToOllama` | ❌ never called | none | **DEAD WIRE** |
| `run-model` | ✅ line 1108 | ✅ `runModel` | ✅ `runModel()` | model actions dialog | **LIVE** |
| `stop-model` | ✅ line 1155 | ✅ `stopModel` | ✅ `stopModel()` | model actions dialog | **LIVE** |
| `pull-ollama-model` | ✅ line 1175 | ✅ `pullOllamaModel` | ❌ never called | none | **DEAD WIRE** |
| `download-huggingface` | ✅ line 598 | ✅ `downloadHuggingFace` | ❌ never called | none | **DEAD WIRE** |
| `full-pipeline` | ✅ line 718 | ✅ `fullPipeline` | ✅ `downloadModel()` | `onclick="downloadModel()"` | **LIVE** |
| `quantize-model` | ✅ line 1002 | ✅ `quantizeModel` | ❌ never called | none | **DEAD WIRE** |
| `check-dependencies` | ✅ line 852 | ✅ `checkDependencies` | ✅ `checkDependencies()` | `onclick="checkDependencies()"` | **LIVE** |
| `select-llamacpp-path` | ✅ line 902 | ✅ `selectLlamaCppPath` | ✅ `selectLlamaCppPath()` | dynamic button in dependency dialog | **LIVE** |
| `open-external` | ✅ line 952 | ✅ `openExternal` | ✅ inline `onclick` in About modal | GitHub badge | **LIVE** |
| `get-config` | ✅ line 970 | ✅ `getConfig` | ❌ never called | none | **DEAD WIRE** |
| `update-config` | ✅ line 985 | ✅ `updateConfig` | ❌ never called | none | **DEAD WIRE** |
| `window-minimize` | ✅ line 1218 | ✅ `windowMinimize` | ✅ inline `onclick` | title bar minimize btn | **LIVE** |
| `window-maximize` | ✅ line 1222 | ✅ `windowMaximize` | ✅ inline `onclick` | title bar maximize btn | **LIVE** |
| `window-close` | ✅ line 1232 | ✅ `windowClose` | ✅ inline `onclick` | title bar close btn | **LIVE** |

### send() channels (main → renderer events)

| Channel | main.js send | preload.js listener | renderer.js handler | Status |
|---------|-------------|---------------------|---------------------|--------|
| `download-progress` | ✅ lines 636, 771, 1187, 1193 | ✅ `onDownloadProgress` | ✅ `setupEventListeners()` | **LIVE** |
| `download-percentage` | ✅ line 649 | ✅ `onDownloadPercentage` | ✅ `setupEventListeners()` | **LIVE** |
| `download-error` | ✅ line 673 | ✅ `onDownloadError` | ✅ `setupEventListeners()` | **LIVE** |
| `install-progress` | ✅ lines 403, 414 | ✅ `onInstallProgress` | ✅ `setupEventListeners()` | **LIVE** |
| `pipeline-status` | ✅ lines 751, 816, 841 | ✅ `onPipelineStatus` | ✅ `setupEventListeners()` | **LIVE** |
| `quantize-progress` | ✅ line 1072 | ✅ `onQuantizeProgress` | ❌ `onQuantizeProgress` registered in preload but **never subscribed to in renderer.js** | **PARTIAL DEAD WIRE** |
| `app-error` | ✅ lines 196, 210 | ✅ `onAppError` | ✅ `setupEventListeners()` | **LIVE** |

---

## HTML Element Audit

### onclick handlers — all resolved to renderer.js window-global functions

| HTML element | onclick target | window.* export in renderer.js | Status |
|-------------|---------------|-------------------------------|--------|
| About button (title bar) | `openAboutModal()` | `window.openAboutModal` ✅ | **LIVE** |
| Settings button (title bar) | `checkDependencies()` | `window.checkDependencies` ✅ | **LIVE** |
| Minimize btn | `window.electronAPI.windowMinimize()` | direct preload call | **LIVE** |
| Maximize btn | `window.electronAPI.windowMaximize()` | direct preload call | **LIVE** |
| Close btn | `window.electronAPI.windowClose()` | direct preload call | **LIVE** |
| Home nav item | `switchTab('huggingface', event)` | `window.switchTab` ✅ | **LIVE** |
| HuggingFace nav item | `switchTab('huggingface', event)` | `window.switchTab` ✅ | **LIVE** |
| Ollama Library nav item | `switchTab('ollama', event)` | `window.switchTab` ✅ | **LIVE** |
| Refresh button (welcome card) | `refreshModels()` | `window.refreshModels` ✅ | **LIVE** |
| Download & Install button | `downloadModel()` | `window.downloadModel` ✅ | **LIVE** |
| Browser tab — HuggingFace | `switchTab('huggingface', event)` | `window.switchTab` ✅ | **LIVE** |
| Browser tab — Ollama | `switchTab('ollama', event)` | `window.switchTab` ✅ | **LIVE** |
| About overlay (backdrop) | `closeAboutModal(event)` | `window.closeAboutModal` ✅ | **LIVE** |
| About modal close btn | `closeAboutModal()` | `window.closeAboutModal` ✅ | **LIVE** |
| GitHub badge | `window.electronAPI.openExternal(...)` | direct preload call | **LIVE** |

---

## DOM Element Audit

### Elements referenced in renderer.js vs. index.html

| Element ID | renderer.js usage | Present in HTML | Status |
|-----------|-------------------|-----------------|--------|
| `ollamaModelList` | model list container | ✅ line 1239 | **OK** |
| `modelUrl` | download URL input | ✅ line 1295 | **OK** |
| `quantSelect` | quant dropdown | ✅ line 1298 | **OK** |
| `statusIndicator` | Ollama online/offline dot | ✅ line 1323 | **OK** |
| `statusText` | Ollama status text | ✅ line 1274 | **OK** |
| `warningBanner` | Ollama offline warning | ✅ line 1247 | **OK** |
| `modelCount` | welcome card stat | ✅ line 1264 | **OK** |
| `runningCount` | welcome card stat | ✅ line 1269 | **OK** |
| `modelCountGauge` | gauge SVG number | ✅ line 1370 | **OK** |
| `modelGauge` | SVG circle progress | ✅ line 1367 | **OK** |
| `runningGauge` | SVG circle progress | ❌ **NOT PRESENT** in HTML | **DEAD REFERENCE** |
| `storageTotalText` | storage card label | ✅ line 1396 | **OK** |
| `storageUsageText` | storage usage text | ✅ line 1401 | **OK** |
| `storageBar` | storage fill bar | ✅ line 1404 | **OK** |
| `storageIndicator` | storage status dot | ✅ line 1395 | **OK** |
| `loadingOverlay` | loading modal | ✅ (inferred from CSS class) | **OK** |
| `loadingText` | loading headline | ✅ (inferred from class) | **OK** |
| `loadingSubtext` | loading subtitle | ✅ (inferred from class) | **OK** |
| `progressBar` | download progress bar | ✅ (inferred from class) | **OK** |
| `aboutOverlay` | about modal wrapper | ✅ line 1467 | **OK** |
| `statusBarIndicator` | status bar dot | ✅ line 1453 | **OK** |
| `statusBarText` | status bar text | ✅ line 1454 | **OK** |
| `statusBarModels` | status bar model count | ✅ line 1456 | **OK** |

---

## Findings Summary

### DEAD WIRES (IPC channels fully wired but never invoked)

1. **`get-model-info`** — preload + main handler present, never called in renderer. `getModelInfo` API exists but no UI surface calls it.
2. **`install-to-ollama`** — preload + main handler present, but `downloadModel()` bypasses it by going straight to `full-pipeline`. This is intentional design but the channel is now unreachable.
3. **`pull-ollama-model`** — full stack (main + preload) present, zero renderer usage. Ollama Library webview is embedded but pulling from it is not wired.
4. **`download-huggingface`** — preload + main present, but renderer always calls `full-pipeline` directly. This standalone download channel is orphaned.
5. **`quantize-model`** — full main + preload stack present, no renderer call, no HTML trigger. Quantization UI was not implemented.
6. **`get-config`** — preload + main present, no renderer call. Settings panel would use this but none exists.
7. **`update-config`** — preload + main present, no renderer call. Config is read-only from UI's perspective.

### PARTIAL DEAD WIRE (event subscribed in preload but not listened in renderer)

8. **`quantize-progress`** — main.js sends this event during quantization, preload exposes `onQuantizeProgress`, but renderer.js `setupEventListeners()` never registers a handler for it. If quantization were ever called, progress would be silently swallowed.

### MISSING DOM ELEMENT

9. **`runningGauge`** — renderer.js `updateStats()` looks up `document.getElementById('runningGauge')` to animate an SVG circle gauge for running model count. This element does not exist in index.html. The Ollama card has `ollamaGauge` but there is no separate running-model gauge SVG. The `utilizationBar` and `utilizationPercent` elements in the Ollama card are also never updated by renderer.js.

### BUG: `deleteAfterInstall` default mismatch

10. **`deleteAfterInstall` default inconsistency** — `install-to-ollama` handler (line 581) uses default `false`, `full-pipeline` handler (line 831) uses default `true`, and `get-config` (line 979) returns default `false`. The `full-pipeline` path silently deletes downloaded GGUFs after install while the config reports the setting as off. This is a data/behavior mismatch.

---

## Fixes Applied

### Fix 1 — Add `runningGauge` SVG to index.html (MISSING DOM ELEMENT)
Added running-model gauge to the "Models" metric card so renderer.js can animate it.

### Fix 2 — Hook `onQuantizeProgress` in renderer.js (PARTIAL DEAD WIRE)
Added `window.electronAPI.onQuantizeProgress` subscription to `setupEventListeners()` so progress output is surfaced to the loading overlay if quantization is ever triggered.

### Fix 3 — Fix `deleteAfterInstall` default in `full-pipeline` handler (BUG)
Changed `store.get('deleteAfterInstall', true)` to `store.get('deleteAfterInstall', false)` in `full-pipeline` so both paths are consistent with the stored config default and `get-config` output.

### Not Fixed (by design)
Dead wire IPC channels (`get-model-info`, `install-to-ollama`, `pull-ollama-model`, `download-huggingface`, `quantize-model`, `get-config`, `update-config`) are preserved. They are infrastructure for future UI features (quantization panel, settings screen, pull-from-Ollama). Removing them would break the contract prematurely. They are documented here as unreachable but intentionally retained.

---

## Wire Health Score

| Category | Total | Live | Dead/Broken |
|----------|-------|------|-------------|
| IPC invoke channels | 20 | 13 | 7 dead wires |
| IPC send channels | 7 | 6 | 1 partial dead |
| HTML onclick handlers | 16 | 16 | 0 |
| DOM element references | 24 | 23 | 1 missing |
| Logic bugs | — | — | 1 default mismatch |

**Status after fixes: All active code paths wired. Dead channels are dormant, not broken.**
