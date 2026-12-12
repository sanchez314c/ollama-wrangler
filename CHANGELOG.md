# Ollama Wrangler Changelog

## 2026-12-11 — Window fix (Hyprland compositor chrome vs app chrome)

Ported the meta-mover window behavior to this repo's plain-JS structure:

- `src/window-chrome.js` (new): `detectWindowChrome` — Hyprland (HYPRLAND_INSTANCE_SIGNATURE or XDG_CURRENT_DESKTOP) = 'compositor', everything else = 'app'; plus `usesAppDrawnResize` (Linux non-Hyprland + Windows) and `needsX11ForAppResize`.
- `src/hyprland-window-controls.js` (new): minimize/maximize via Hyprland commands addressed to this app's own window (matched by main-process pid): Omarchy `omarchy-hyprland-window-minimize` with special-workspace fallback; Lua `hl.dsp.window.fullscreen` toggle with classic dispatcher fallback. Injectable exec for tests.
- `src/window-resize.js` (new): pure resize math (`resizedBounds`) and IPC bounds validation (`sanitizeBounds`), min size 900×600.
- `src/main.js`: XWayland switch (`ozone-platform x11`) before ready on non-Hyprland Linux; `disable-gpu-compositing` now skipped when chrome is 'compositor' (on native Wayland a hidden window never composites a first frame, so `ready-to-show` never fires and the window never shows); `resizable: false` where the app draws its own resize; minWidth/minHeight 900×600; window-minimize/-maximize route through HyprlandWindowControls on Hyprland with Electron fallback; new `window-get-bounds` / `window-set-bounds` IPC with sanitize + clamp.
- `src/preload.js`: exposes `windowChrome`, `platform`, `windowGetBounds`, `windowSetBounds` (plain CommonJS preload, so process.env is a live read — no bundler static replacement).
- `src/index.html`: body padding 16→40px transparent shadow margin (app chrome), `body::before` layered shadow with radius = `--radius-xl` (20px), `html.compositor-chrome` overrides (padding 0, no shadow), `.resize-handle` CSS.
- `src/renderer.js`: adds `compositor-chrome` class on Hyprland; app-drawn resize grab strips (4 edges + 4 corners, correct cursors, rAF-throttled setBounds) on the visible panel edge in app-chrome Linux/Windows.
- `tests/window-fix.test.js` (new): plain-Node tests (repo has no test framework; none added) — 20 checks, all pass.

## 2026-03-27 — Final Quality Gate (codereview Step 10)

**Security:**
- `main.js`: Hardened `generateModelfile()` — added `ALLOWED_MODELFILE_PARAM_KEYS` allowlist restricting PARAMETER keys to the Ollama spec set; added type validation on parameter values; strip newline/CR characters from values; cap value length at 100 chars. Previously, arbitrary keys and values from IPC `options` were written verbatim into the Modelfile.
- `main.js`: Sanitized `template` and `system` options in `generateModelfile()` — any `"""` sequences are replaced with `'''` to prevent Modelfile triple-quote context escape.

**Cleanup:**
- Moved 5 `.backup.*` files left by sub-agents from `src/` to `/home/user/RAID/AI-Pre-Trash/ollama-wrangler/`

**Verified (no changes needed):**
- `contextIsolation: true`, `nodeIntegration: false` confirmed in `BrowserWindow` config
- No remote module usage found
- CSP meta tag present and correct in `index.html`
- All `escapeHtml()` calls verified on dynamic HTML in `renderer.js`
- All model name inputs validated with `isValidModelName()` before spawn calls
- All file operations guarded with `safeResolvePath()` path traversal checks
- No TODO/FIXME/PLACEHOLDER stubs found in any source file
- Path handling uses `path.join`/`path.resolve` throughout (no string concatenation)
- Platform guards present for Linux-specific Chromium flags and library paths

---

## 2026-03-27 19:15 UTC — Security Audit & Auto-Fix (repoaudit Step 5)

Full forensic security audit. All findings fixed.

**Security (CRITICAL):**
- `main.js`: Replaced all `exec()` calls using template literal string interpolation with `spawn()` using argument arrays, eliminating command injection in `getModelInfo`, `deleteOllamaModel`, and `stop-model` IPC handler
- `main.js`: Added `isValidModelName()` validator (alphanum + safe chars, 256 char limit) applied to all model name inputs in `get-model-info`, `delete-model`, `install-to-ollama`, `run-model`, `stop-model`, `pull-ollama-model`
- `main.js`: Added `safeResolvePath()` path traversal guard; all file operations in `delete-model`, `install-to-ollama`, `quantize-model` now confined to `CONFIG.modelsDir`
- `main.js`: Added `isValidQuantization()` validator applied to `download-huggingface`, `full-pipeline`, `quantize-model` handlers
- `main.js`: Added URL protocol allowlist (`https:`, `http:`) to `open-external` IPC handler
- `main.js`: Added HuggingFace hostname validation to `download-huggingface` and `full-pipeline` IPC handlers
- `main.js`: Added `ALLOWED_CONFIG_KEYS` allowlist to `update-config` IPC handler
- `renderer.js`: Added `escapeHtml()` helper; applied to all dynamic HTML rendering (model names, sizes, dependency messages)
- `renderer.js`: Replaced `showModelActions` innerHTML with onclick string interpolation with DOM API + `addEventListener` approach
- `renderer.js`: Replaced `confirmDeleteModel` innerHTML with DOM API construction
- `renderer.js`: Fixed `showNotification` innerHTML — replaced with DOM textContent assignment
- `index.html`: Added Content Security Policy meta tag

**Resource Management:**
- `main.js`: `run-model` process now tracked in `activeDownloadProcesses` and killed after load timeout, preventing process leaks
- `preload.js`: Added `removeAllListeners()` before each `ipcRenderer.on()` to prevent listener accumulation on repeated calls

**Code Quality:**
- `main.js`: Removed `execSync` from imports (was unused after exec-to-spawn migration)
- `main.js`: Added `ALLOWED_URL_PROTOCOLS` and `ALLOWED_CONFIG_KEYS` sets as named constants

---

## 2026-03-27 — Documentation Accuracy Pass

Ran /repodocs audit. Fixed pervasive "Llama Wrangler" naming in API.md, ARCHITECTURE.md, DEVELOPMENT.md, INSTALLATION.md, QUICK_START.md, FAQ.md, TROUBLESHOOTING.md, BUILD_COMPILE.md, WORKFLOW.md. Corrected all references to llama.cpp server port 7070 (this app uses Ollama, not its own server). Updated TECHSTACK.md to note React/Vite are in package.json but unused. Corrected repo URLs from "llamawrangler/llama-wrangler" to "sanchez314c/ollama-wrangler". Created TESTING.md, ROADMAP.md, GLOSSARY.md. Updated DOCUMENTATION_INDEX.md to cover all 27 standard files.

---

## 2026-03-14 — Documentation Standardization

Ran full /repo-docs pipeline. Standardized 27 documentation files across root and docs/. Merged duplicate changelogs. Moved governance files (CODE_OF_CONDUCT.md, CONTRIBUTING.md, SECURITY.md) to repository root. Updated LICENSE copyright year to 2026. Archived stale files: docs/AGENTS.md, DOCUMENTATION_INDEX.md, SECURITY_ASSESSMENT.md, SETUP.md. Created docs/README.md. Updated all docs to reference Ollama Wrangler instead of legacy Llama Wrangler.

---

## Version 1.0.7 - February 21, 2026 13:40 UTC

### Neo-Noir Glass Monitor Design System Compliance

**Added:**
- Title bar with app icon, app name ("Ollama Wrangler"), tagline, settings gear, about button, and circular minimize/maximize/close controls
- Rainbow gradient strip (2px) at top edge of app container
- About modal with app icon, name, version, description, MIT License credit, GitHub pill badge, email
- Status bar footer with ready/offline state and model count
- Card inner highlights via `::before` pseudo-element
- Dot grid overlay on welcome card via `::after`
- IPC window controls wired through Electron IPC (preload contextBridge to ipcMain)
- Escape key closes all open modals and dialogs
- `src/icon-titlebar.png` for app.asar packaging

**Changed:**
- App container border-radius from 16px to 20px (`--radius-xl`)
- All shadows updated to layered (2+ per element)
- Sidebar navigation uses left-border teal indicator with background fill instead of border
- Nav section labels: uppercase, 10px, 600 weight, 1.5px letter-spacing
- Stat items: removed dividing border-bottom lines
- Welcome button changed to primary teal gradient
- Utilization track height reduced from 4px to 3px
- Gauge track stroke changed from `--bg-surface` to `--border-subtle`
- Loading overlay and content updated to `--radius-xl` and `--shadow-xl`

**Removed:**
- Old drag handle div
- Lone absolute-positioned close button
- `experimentalFeatures: true` from BrowserWindow webPreferences
- Old breadcrumb top bar
- Backdrop-filter on model items
- Themes section from sidebar
- Help card from sidebar

**Files Modified:** `src/main.js`, `src/index.html`, `src/preload.js`, `src/renderer.js`

---

## Version 1.0.6 - February 7, 2026 01:00 UTC

### Repository Restructure & Compliance

**Repository Flattening:**
- Moved all source code from `v1.0.0/` to repository root
- Renamed `v1.0.0/` to `legacy/v1.0.0/` for archival
- Created VERSION_MAP.md to document version history
- Git repository initialized with proper version control

**Metadata Updates:**
- Updated author name: "Jasonn Michaels" → "Jason Michaels"
- Updated copyright: "Llama Wrangler Team" → "Jason Michaels"
- Updated copyright year: 2024 → 2025

**Standards Compliance:**
- Created archive/ folder with timestamped backup
- Created resources/icons/ at root with app icons
- Added run-source scripts at root (linux, mac, windows)
- Added legacy/ to .gitignore
- Removed duplicate changelog.md (kept CHANGELOG.md)

**Files Modified:**
- `package.json` - Author and copyright updated
- `LICENSE` - Copyright holder and year updated
- `CHANGELOG.md` - This entry added
- `VERSION_MAP.md` - Created new version tracking document
- `.gitignore` - Added /legacy/ exclusion

---

## Version 1.0.5 - February 7, 2026 00:05 UTC

### Logo, Branding & Window Sizing

**Logo Section Overhaul:**
- Replaced emoji 🦙 icon with custom llama.jpg image (32x32px, rounded corners)
- Changed sidebar title from "Wrangler" to "Ollama Wrangler"
- Removed "beta" badge entirely
- Font size reduced to 14px to accommodate longer title

**Window Aspect Ratio:**
- Changed default window from 1400x900 to 1100x1400 (8.5:11 letter aspect ratio)
- App now opens taller/portrait-oriented by default

**Scrollbar Fix:**
- Fixed `.nav-section:last-of-type` CSS selector that never matched (all sidebar children are divs, `:last-of-type` matched `warning-banner` instead)
- Replaced with explicit `.nav-section-models` class for reliable flex/overflow chain
- Model list scrollbar now functions correctly

**Files Modified:**
- `src/index.html` - Logo HTML/CSS, nav-section-models class
- `src/main.js` - Window dimensions 1100x1400
- `resources/icons/llama-logo.jpg` - New logo image added

---

## Version 1.0.4 - February 6, 2026 23:20 UTC

### Floating Futuristic UI + Model Cards + Top Bar Removal

**Transparent Floating Window:**
- BrowserWindow set to `transparent: true`, `frame: false`, `backgroundColor: '#00000000'`
- Added `experimentalFeatures: true` for backdrop-filter support
- Body/html backgrounds transparent, 16px padding creates floating gap
- App container has 16px border-radius, glass border, deep shadow — floats over desktop
- Sidebar gets matching left-side border-radius
- Loading overlay respects floating bounds with inset + border-radius
- Window draggable via app container, all interactive elements non-draggable

**Model List Cards:**
- Each model now rendered as individual glass cards with border, backdrop-filter
- Displays model name (truncated at 20 chars) + size metadata
- Running models get teal accent border + glow
- Hover state with elevated shadow
- List scrollable with max-height constraint and overflow-y: auto

**Top Bar Removed:**
- Removed breadcrumb bar (Ollama Wrangler / Home / Model Manager / avatar)
- Dashboard grid now fills the full main content area

**Files Modified:**
- `src/main.js` - BrowserWindow transparent + frameless config
- `src/index.html` - Floating container CSS, model card styles, top bar HTML removed
- `src/renderer.js` - Model list renders proper card markup with dot + name + size

---

## Version 1.0.3 - February 6, 2026 23:45 UTC

### Neo-Noir Glass Monitor Theme Restyle

**Complete UI restyling to match the Neo-Noir Glass Monitor design system.**

**Design Token System Overhaul:**
- Replaced all CSS custom properties with neo-noir-glass-monitor.css authoritative values
- Added 60+ new design tokens: gradients, glass effects, spacing scale, typography scale, transitions, scrollbar, z-index, status indicators
- Background palette shifted: #050505 → #0a0b0e (primary), #0a0a0c → #111214 (surface), #0e0e10 → #141518 (card)
- Accent teal refined: #00DFA2 → #14b8a6 (more muted, clinical noir aesthetic)
- Accent blue shifted to cyan: #3B82F6 → #06b6d4
- Text hierarchy refined: #ffffff → #e8e8ec (primary), added heading (#f4f4f7) and inverse (#0a0b0e) tokens
- Borders changed from rgba to solid hex values for consistency
- Card radius reduced 20px → 14px for more refined appearance

**Component Style Updates (index.html):**
- Cards: Gradient backgrounds (gradient-card) with glass borders, enhanced hover shadows
- Sidebar: Gradient background (gradient-sidebar) replacing flat color
- Buttons: var(--gradient-button) replacing hardcoded gradient values
- Inputs: New --bg-input, --border-input, --border-focus tokens
- Loading overlay: Uses --bg-modal with glass blur
- Scrollbar: Dedicated --scrollbar-thumb variables
- All transitions now use --transition-fast/normal/slow tokens

**Inline Style Cleanup (renderer.js):**
- Dependency dialog: All hardcoded colors replaced with var() CSS references
- Model actions dialog: Fully themed with var() tokens
- Confirm delete dialog: Fully themed with var() tokens
- Empty model list: Uses var(--text-muted) and var(--text-dim)
- Notifications: Info gradient updated to use cyan (#06b6d4) accent
- All dialog backgrounds use var(--gradient-card) instead of hardcoded linear-gradient
- All borders use var(--glass-border), var(--border-light) tokens
- All shadows use var(--shadow-xl), var(--shadow-glow) tokens

**Webview Styles (webview-preload.js):**
- Scrollbar colors updated to match theme: #2a2a32 thumb on transparent track
- Scrollbar width reduced to 6px for consistency with main app

**Files Modified:**
- `src/index.html` - CSS custom properties + component styles
- `src/renderer.js` - All inline dialog/notification styles
- `src/webview-preload.js` - Webview scrollbar theming

---

## Version 1.0.2 - February 4, 2026 06:15 UTC

### Auto-Detect Ollama Models Directory

**Dynamic RAID/Storage Detection**
- Added `getOllamaModelsDir()` function for automatic model path detection
- Priority order: `OLLAMA_MODELS` env var → symlink resolution → stored setting → default
- Automatically resolves `~/.ollama/models` symlink to actual storage location
- No hardcoding required - honors existing Ollama configuration

**Files Modified:**
- `src/main.js` - Added getOllamaModelsDir() function, updated CONFIG.modelsDir

---

### FP16/FP32 Quantization Support (Tesla K80 Compatibility)

**Quantization Options Enhancement**
- Added **F16 (FP16)** quantization option - now set as **DEFAULT**
- Added **F32 (FP32)** full precision option
- Reordered quantization dropdown to prioritize F16/F32 for older GPU compatibility
- Updated all default quantization references from Q4_K_M to F16

**Files Modified:**
- `src/index.html` - Updated quantization dropdown with F16/F32 options
- `src/main.js` - Changed CONFIG.defaultQuant to 'F16'
- `src/renderer.js` - Updated fallback quantization default to 'F16'
- `scripts/download_hf.py` - Added F16/F32 to PREFERRED_QUANTS list

**Rationale:**
Tesla K80 GPUs (Kepler architecture, compute capability 3.7) have limited support for newer quantization formats. FP16 provides optimal compatibility while maintaining reasonable model quality and file sizes.

---

## Version 1.0.1 - February 3, 2026 22:50 UTC

### Linux Run Script Enhancement

**run-source-linux.sh**
- Added clean-start functionality with port management
- Preset random high ports for debugging:
  - Electron Debug Port: 62459
  - Electron Inspect Port: 64197
  - Dev Server Port: 53962
- Automatic cleanup of orphaned Electron processes
- Port checking and killing before launch
- Ollama status verification with auto-restart
- Linux sandbox fix (unprivileged_userns_clone)
- Support for `--dev` flag for development mode with DevTools

---

## Version 1.0.0 - February 3, 2026

### Fork Creation - Ollama Wrangler

Forked from [Llama Wrangler](https://github.com/sanchez314c/llama-wrangler) to create a dedicated Ollama model management tool.

#### New Features

**Ollama Integration**
- Direct integration with Ollama CLI (`ollama list`, `ollama create`, `ollama run`, `ollama stop`, `ollama rm`)
- Automatic Modelfile generation with configurable parameters
- Model installation via `ollama create` command
- Running model detection via `ollama ps`
- Model run/stop controls in the UI

**Full Pipeline Mode**
- One-click workflow: Download → Quantize → Install
- Paste HuggingFace URL, select quantization, click "Download & Install"
- Automatic GGUF file detection and processing
- Progress tracking through all pipeline stages

**Model Management**
- Separate views for Ollama models vs pending GGUF files
- Ollama models section shows installed models with size and family info
- Pending section shows downloaded GGUF files awaiting installation
- Running model indicators with green status dots

**UI Enhancements**
- New Ollama orange branding (`--ollama-orange: #ff6b35`)
- Status banner showing Ollama connection status
- Quantization selector dropdown
- Redesigned model cards with Install/Run/Stop/Delete actions

#### Architecture Changes

**main.js**
- Replaced llama.cpp server management with Ollama CLI integration
- New `checkOllama()` function to verify Ollama installation and status
- New `generateModelfile()` function for creating Ollama Modelfiles
- New `createOllamaModel()` function wrapping `ollama create`
- New IPC handlers: `check-ollama`, `install-to-ollama`, `full-pipeline`, `run-model`, `stop-model`, `get-running-models`, `pull-ollama-model`
- CONFIG updated with Ollama-specific paths and settings

**preload.js**
- Exposed Ollama-specific APIs to renderer
- New methods: `checkOllama`, `installToOllama`, `runModel`, `stopModel`, `fullPipeline`, `getRunningModels`, `pullOllamaModel`

**renderer.js**
- Separate model arrays: `ollamaModels`, `pendingModels`, `runningModels`
- New display functions for Ollama vs pending models
- `checkOllamaStatus()` for connection monitoring
- `installToOllama()` for single-file installation
- `runFullPipeline()` for complete download-to-install workflow

**index.html**
- Updated branding to "Ollama Wrangler"
- Two-section model sidebar (Installed / Pending)
- Quantization level dropdown selector
- New button layouts for model actions
- Orange accent color scheme

#### Configuration

**Default Modelfile Parameters**
```
PARAMETER temperature 0.7
PARAMETER top_p 0.9
PARAMETER top_k 40
PARAMETER num_ctx 4096
```

**Directory Structure**
```
~/.ollama-wrangler/
├── models/     # Downloaded GGUF files (pending)
├── temp/       # Temporary processing files
└── config.json # Application settings
```

#### Technical Details

- Ollama model names are sanitized: lowercase, alphanumeric with hyphens only
- Modelfiles are created in temp directory and cleaned up after `ollama create`
- GGUF files remain accessible for quantization or re-installation
- Running models tracked via periodic `ollama ps` polling

---

## Pre-Fork History (from Llama Wrangler)

See [llama-wrangler CHANGELOG](https://github.com/sanchez314c/llama-wrangler/blob/main/CHANGELOG.md) for version history prior to this fork.
