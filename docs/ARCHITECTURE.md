# Ollama Wrangler Architecture

## Overview

Ollama Wrangler is a multi-process Electron desktop application that bridges HuggingFace and Ollama. It downloads GGUF models, optionally quantizes them via llama.cpp, generates Ollama Modelfiles, and installs them into Ollama using `ollama create`.

## System Architecture

```
┌────────────────────────────────────────────────────────┐
│                     Electron App                        │
├────────────────────────────────────────────────────────┤
│                  Renderer Process                        │
│  ┌──────────────────┐  ┌────────────────────────────┐  │
│  │    Main UI        │  │     Embedded WebViews      │  │
│  │  - Model sidebar  │  │  - HuggingFace browser     │  │
│  │  - Download form  │  │  - Ollama library browser  │  │
│  │  - Status bar     │  │  - Tab navigation          │  │
│  │  - Settings panel │  │                            │  │
│  └──────────────────┘  └────────────────────────────┘  │
│                                                          │
│  window.electronAPI (contextBridge)                      │
├────────────────────────────────────────────────────────┤
│                  Main Process (src/main.js)               │
│  ┌──────────────────┐  ┌────────────────────────────┐  │
│  │   IPC Handlers   │  │    Child Process Manager    │  │
│  │  - check-ollama  │  │  - python3 spawn            │  │
│  │  - get-models    │  │  - llama-quantize spawn     │  │
│  │  - full-pipeline │  │  - ollama CLI exec/spawn    │  │
│  │  - install-to-   │  │  - activeDownloadProcesses  │  │
│  │    ollama        │  │    Set for cleanup          │  │
│  └──────────────────┘  └────────────────────────────┘  │
└────────────────────────────────────────────────────────┘
              │                        │
   ┌──────────▼──────┐      ┌─────────▼──────────┐
   │  Python Scripts  │      │    Ollama CLI       │
   │  ─────────────  │      │  ─────────────────  │
   │  download_hf.py  │      │  ollama list/ps     │
   │  download_       │      │  ollama create      │
   │    ollama.py     │      │  ollama run/stop/rm │
   └──────────────────┘      └────────────────────┘
                                        │
                              ┌─────────▼──────────┐
                              │   llama-quantize    │
                              │  (optional, from    │
                              │   llama.cpp build)  │
                              └────────────────────┘
```

## Process Communication

### IPC Channels (ipcMain.handle → ipcRenderer.invoke)

| Channel | Direction | Purpose |
|---------|-----------|---------|
| `check-ollama` | invoke | Verify Ollama installation and running state |
| `get-models` | invoke | List Ollama models + pending GGUFs in work dir |
| `get-model-info` | invoke | Get `ollama show` output for a model |
| `delete-model` | invoke | Delete from Ollama or remove pending GGUF |
| `install-to-ollama` | invoke | Generate Modelfile and run `ollama create` |
| `download-huggingface` | invoke | Spawn download_hf.py to pull GGUF from HF |
| `full-pipeline` | invoke | Download + quantize + install in one operation |
| `check-dependencies` | invoke | Check Ollama, llama.cpp, Python availability |
| `select-llamacpp-path` | invoke | Open directory picker for llama.cpp path |
| `quantize-model` | invoke | Spawn llama-quantize on an existing GGUF |
| `run-model` | invoke | Load a model via `ollama run` |
| `stop-model` | invoke | Unload a model via `ollama stop` |
| `pull-ollama-model` | invoke | Pull a model from Ollama registry |
| `get-running-models` | invoke | Get `ollama ps` output |
| `get-config` | invoke | Retrieve current CONFIG object |
| `update-config` | invoke | Persist a setting via electron-store |
| `open-external` | invoke | Open a URL in the system browser |
| `window-minimize` | invoke | Minimize the frameless window |
| `window-maximize` | invoke | Toggle maximize/restore |
| `window-close` | invoke | Close the window |

### Push Events (main → renderer via webContents.send)

| Event | Description |
|-------|-------------|
| `download-progress` | Text progress messages from Python script stdout |
| `download-percentage` | Numeric percentage parsed from stdout |
| `download-error` | Error string from Python script |
| `install-progress` | Output lines from `ollama create` |
| `quantize-progress` | Output lines from llama-quantize |
| `pipeline-status` | Stage label during full-pipeline operation |
| `app-error` | Uncaught exceptions forwarded to renderer |

### Security Model

- `contextIsolation: true` on BrowserWindow — no Node.js in renderer
- `nodeIntegration: false` enforced
- `webviewTag: true` enabled for HuggingFace/Ollama embedded browsing
- `webview-preload.js` provides limited API surface for webviews
- No direct FS access in renderer — all file operations go through IPC

## Data Flow

### Full Pipeline (Download + Install)

```
1. User pastes HuggingFace URL and clicks "Download & Install"
2. Renderer invokes `full-pipeline` via window.electronAPI
3. Main spawns python3 download_hf.py with modelId, modelsDir, quant
4. Python downloads GGUF → stdout progress → `download-progress` events
5. After download: main finds newest .gguf in modelsDir
6. Main calls createOllamaModel() → generates Modelfile in temp/
7. Main spawns `ollama create <name> -f <Modelfile>`
8. Install progress → `install-progress` events → renderer status
9. Temp Modelfile deleted; GGUF optionally deleted (deleteAfterInstall setting)
10. UI refreshes model list
```

### Quantization Flow

```
1. User selects existing GGUF and a target quantization level
2. Renderer invokes `quantize-model` with modelPath and quantization
3. Main resolves llama-quantize binary from CONFIG.llamaCppDir
4. Spawns: llama-quantize <input.gguf> <output-Q4_K_M.gguf> Q4_K_M
5. Output → `quantize-progress` events
6. New GGUF appears in models directory
```

## File System Layout

### App Working Directory

```
~/.ollama-wrangler/
├── models/          # Downloaded GGUF files pending Ollama installation
├── temp/            # Temporary Modelfiles created during ollama create
└── error.log        # Uncaught exception log (appendFileSync)
```

### Configuration Resolution

The app resolves the models directory in priority order:

1. `OLLAMA_MODELS` environment variable
2. `~/.ollama/models` if it exists and is a symlink (resolved)
3. electron-store `modelsDir` setting
4. Default: `~/.ollama-wrangler/models`

### electron-store Persisted Settings

| Key | Default | Description |
|-----|---------|-------------|
| `modelsDir` | `~/.ollama-wrangler/models` | GGUF storage path |
| `llamaCppPath` | `~/.ollama-wrangler/llama.cpp` | llama.cpp installation directory |
| `defaultQuant` | `F16` | Default quantization level |
| `ollamaHost` | `http://localhost:11434` | Ollama API endpoint |
| `deleteAfterInstall` | `false` | Delete GGUF after successful install |

## Source File Roles

| File | Role |
|------|------|
| `src/main.js` | Electron main process — all IPC handlers, Ollama CLI calls, child process management |
| `src/preload.js` | contextBridge — exposes `window.electronAPI` to renderer |
| `src/renderer.js` | Renderer process — UI logic, tab switching, model list, notifications |
| `src/index.html` | Single-page app with embedded CSS (Neo-Noir Glass Monitor design system) |
| `src/webview-preload.js` | Injected into webviews — captures HF/Ollama URLs |
| `scripts/download_hf.py` | HuggingFace model downloader called by main process |
| `scripts/download_ollama.py` | Ollama model downloader (alternative path) |

## Error Handling

- All IPC handlers wrapped in try/catch returning `{ success, error }` objects
- `process.on('uncaughtException')` logs to `~/.ollama-wrangler/error.log`
- `process.on('unhandledRejection')` same handling
- WebContents crash → auto-reload (non-fatal crashes only)
- Child processes tracked in `activeDownloadProcesses` Set — all cleaned up on window close or app quit
- SIGTERM sent to active processes on shutdown (not SIGKILL)