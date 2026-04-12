# Roadmap

## Current Version: 1.0.0

Ollama Wrangler v1.0.0 is feature-complete for the core HuggingFace → Ollama pipeline. The app is stable and cross-platform.

---

## Near-Term (v1.1)

**Quality and reliability improvements:**

- [ ] Download queue with pause/resume support — currently a download can't be paused mid-flight
- [ ] Better retry logic for slow/unstable connections
- [ ] Disk space check before starting a download
- [ ] Model validation after download (file size sanity check before attempting install)
- [ ] Windows code signing to prevent antivirus false positives on Python scripts
- [ ] Background quantization — currently the UI locks while llama-quantize runs; move it to a worker

---

## Mid-Term (v1.2)

**UX improvements:**

- [ ] Search and filter the model list
- [ ] Model tagging / favorites
- [ ] Keyboard shortcuts for common actions (refresh list, open download form, etc.)
- [ ] Drag-and-drop GGUF files directly into the app window for install
- [ ] Batch operations — select multiple pending GGUFs and install all

**Technical debt:**

- [ ] Extract IPC handler logic from `src/main.js` into testable modules
- [ ] Add unit test suite (see [TESTING.md](TESTING.md))
- [ ] Remove unused React/Vite/react-dom dependencies
- [ ] TypeScript type definitions for IPC payloads

---

## Long-Term (v2.0)

**Advanced features:**

- [ ] Model benchmarking — run a standard prompt set and compare response quality / tokens/sec across quantizations
- [ ] Custom Modelfile editor in the UI (edit TEMPLATE, SYSTEM, PARAMETER before install)
- [ ] Model comparison view (side-by-side info for multiple models)
- [ ] REST API mode — expose an HTTP API so external tools can trigger downloads and installs
- [ ] CLI interface (`ollama-wrangler download <url>`) for scripted automation
- [ ] HuggingFace token support for gated models

**Ecosystem:**

- [ ] Auto-update via Electron's built-in updater (electron-builder publish config is already wired)
- [ ] Plugin/script system for custom download sources

---

## Known Issues

| Issue | Severity | Status |
|-------|----------|--------|
| Large models (>50 GB) can freeze UI during processing | Medium | Open |
| GPU detection on some Linux distros reports false negatives | Low | Open |
| Windows antivirus flags Python download scripts | Medium | Open |
| No test suite | Medium | Planned v1.2 |

---

_Last updated: 2026-03-27_
