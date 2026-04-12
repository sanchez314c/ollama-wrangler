# Testing Guide

## Current State

No test suite exists yet. The `tests/` directory contains only a `.gitkeep` placeholder. Running `npm test` outputs a no-op message and exits 0.

This document describes the planned testing strategy and setup steps for when tests are implemented.

---

## Planned Test Strategy

### Unit Tests

Target: `src/main.js` IPC handler logic extracted into testable functions.

Key areas to cover:

| Function | Test Cases |
|----------|-----------|
| `getOllamaModelsDir()` | env var override, symlink resolution, stored setting, default path |
| `generateModelfile()` | default params, custom template/system, custom parameters |
| `getOllamaModels()` | parses `ollama list` output, handles empty list, handles error |
| `checkOllama()` | binary found/not found, running/not running |

### Integration Tests

Target: IPC channel behavior end-to-end.

Recommended tool: [Spectron](https://github.com/electron-userland/spectron) or [Playwright](https://playwright.dev/) with Electron mode.

Key scenarios:
- App launches, main window appears
- `check-dependencies` returns correct structure
- `get-config` returns all expected keys
- `update-config` persists to electron-store
- `get-models` returns array (with mocked Ollama)

### Manual Testing Checklist

Until automated tests exist, use this checklist before any release:

- [ ] App launches on Linux (`npm start`)
- [ ] App launches on macOS (`npm start`)
- [ ] App launches on Windows (`npm start`)
- [ ] Ollama status indicator shows correct state
- [ ] HuggingFace browser loads `https://huggingface.co/models`
- [ ] Ollama library browser loads
- [ ] Model list refreshes after download
- [ ] Download from HuggingFace completes with progress
- [ ] Install to Ollama creates model visible in `ollama list`
- [ ] Delete model removes it from `ollama list`
- [ ] Quantize model produces output GGUF
- [ ] Settings persist after app restart
- [ ] Window controls (minimize/maximize/close) function
- [ ] App cleans up on window close (no orphan processes)

---

## Setting Up Tests

### Recommended Stack

```bash
npm install --save-dev vitest @vitest/coverage-v8
npm install --save-dev playwright @playwright/test
```

### Suggested Directory Structure

```
tests/
├── unit/
│   ├── main.test.js        # IPC handler logic (mocked child_process)
│   ├── modelfile.test.js   # generateModelfile() function
│   └── config.test.js      # Config resolution logic
├── integration/
│   └── ipc.test.js         # Full IPC channel tests via Playwright/Electron
└── fixtures/
    └── ollama-list.txt     # Sample `ollama list` output for parsing tests
```

### Running Tests (once implemented)

```bash
# Unit tests
npx vitest

# Unit tests with coverage
npx vitest --coverage

# E2E / integration
npx playwright test
```

---

## Test Coverage Goals

When tests are implemented, minimum targets:

| Category | Target |
|----------|--------|
| Unit (IPC logic) | 80% line coverage |
| Integration (IPC channels) | All 19 channels tested |
| Manual (cross-platform) | All 3 platforms before each release |

---

## Known Testability Issues

1. **`src/main.js` mixes IPC registration with implementation** — extracting business logic functions into a separate module will make unit testing far easier without mocking the entire Electron context.

2. **Child process spawning** — `download-huggingface`, `quantize-model`, and `full-pipeline` all spawn processes. Unit tests will need to mock `child_process.spawn`.

3. **electron-store** — mocking the store allows config tests without side effects on the real user config.

---

_Last updated: 2026-03-27_
