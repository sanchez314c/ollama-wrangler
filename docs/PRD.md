# Product Requirements Document - Ollama Wrangler

## Overview

### Vision
Ollama Wrangler is a cross-platform Electron desktop application that provides a complete pipeline from HuggingFace model discovery to local Ollama deployment. It lets users browse, download, quantize, and install GGUF models directly into Ollama with automatic Modelfile generation.

### Current State (v1.0.0)
The application is fully functional with:
- Embedded HuggingFace and Ollama Library browsers for model discovery
- GGUF model downloads from HuggingFace with progress tracking
- llama.cpp-based quantization (Q2_K through Q8_0)
- Automatic Modelfile generation with configurable parameters
- One-click `ollama create` installation
- Full pipeline mode (download + quantize + install)
- Model lifecycle management (run, stop, delete)
- Running model monitoring
- Neo-Noir Glass Monitor design system UI
- Cross-platform builds (macOS, Windows, Linux)

### Target Users
- **AI Developers**: Need to quickly pull and test different model quantizations locally
- **Self-Hosters**: Run local LLMs via Ollama and want a GUI for model management
- **ML Engineers**: Test and compare model variants before deployment
- **Hobbyists**: Explore different open-source LLMs without CLI friction

## Architecture

### Stack
- **Runtime**: Electron 39.x (Chromium-based desktop runtime)
- **Main Process**: Node.js (src/main.js) - Ollama CLI integration, file system, child processes
- **Renderer**: Vanilla JavaScript (src/renderer.js) - UI logic, model display, webview management
- **UI**: Single-page HTML (src/index.html) with Neo-Noir Glass Monitor CSS design system
- **IPC Bridge**: Context-isolated preload (src/preload.js) exposing `window.electronAPI`
- **Python**: HuggingFace download scripts (scripts/download_hf.py)
- **Build**: electron-builder for multi-platform packaging
- **Config**: electron-store for persistent JSON settings

### Process Architecture
```
Electron Main Process (src/main.js)
    |
    +-- Ollama CLI (spawn/exec)
    |     +-- ollama list / ps / show / rm / stop / run / create / pull
    |
    +-- Python3 (spawn)
    |     +-- scripts/download_hf.py (HuggingFace downloads)
    |
    +-- llama-quantize (spawn)
    |     +-- llama.cpp quantization binary
    |
    +-- electron-store
          +-- Persistent config (modelsDir, llamaCppPath, defaultQuant, ollamaHost)

Electron Renderer (src/renderer.js + src/index.html)
    |
    +-- Model Management UI (sidebar model list, gauges, storage stats)
    +-- Embedded Webviews (HuggingFace browser, Ollama Library browser)
    +-- Download/Install Pipeline UI (progress, status, notifications)
    +-- Settings/Dependencies dialogs
```

### IPC Channels
| Channel | Direction | Purpose |
|---------|-----------|---------|
| `check-ollama` | renderer -> main | Verify Ollama installation and running state |
| `get-models` | renderer -> main | List Ollama models + pending GGUF files |
| `get-model-info` | renderer -> main | Get `ollama show` output for a model |
| `delete-model` | renderer -> main | Remove model from Ollama or pending directory |
| `install-to-ollama` | renderer -> main | Generate Modelfile and run `ollama create` |
| `download-huggingface` | renderer -> main | Download GGUF from HuggingFace URL |
| `full-pipeline` | renderer -> main | Download + quantize + install in one shot |
| `quantize-model` | renderer -> main | Run llama-quantize on a GGUF file |
| `run-model` / `stop-model` | renderer -> main | Load/unload models in Ollama |
| `pull-ollama-model` | renderer -> main | Pull model from Ollama registry |
| `get-running-models` | renderer -> main | Get `ollama ps` output |
| `check-dependencies` | renderer -> main | Check Ollama, llama.cpp, Python availability |
| `window-minimize/maximize/close` | renderer -> main | Frameless window controls |
| `get-config` / `update-config` | renderer -> main | Read/write persistent settings |
| `download-progress` | main -> renderer | Real-time download status messages |
| `download-percentage` | main -> renderer | Numeric download progress (0-100) |
| `install-progress` | main -> renderer | `ollama create` output streaming |
| `pipeline-status` | main -> renderer | Combined pipeline step messages |
| `quantize-progress` | main -> renderer | llama-quantize output streaming |

### File System Layout
```
~/.ollama-wrangler/
    +-- models/          # Downloaded GGUF files (pending Ollama installation)
    +-- temp/            # Temporary Modelfiles during `ollama create`
    +-- error.log        # Application error log
    +-- config.json      # electron-store persistent settings
```

## Core Features

### 1. Model Discovery (Embedded Browsers)
- HuggingFace browser tab (webview with custom preload styling)
- Ollama Library browser tab (webview with forced white background)
- URL capture from webview navigation for download field population
- Custom scrollbar styling and signup wall hiding

### 2. Download Pipeline
- Paste HuggingFace URL -> parse model ID -> run download_hf.py
- Progress tracking via stdout parsing (percentage regex)
- Error classification (llama.cpp missing, no GGUF files, missing Python deps)
- Support for pre-quantized GGUF files (skips conversion when available)

### 3. Quantization
- llama.cpp quantize binary integration
- Supported levels: Q2_K, Q3_K_S, Q3_K_M, Q4_0, Q4_K_S, Q4_K_M, Q5_0, Q5_K_S, Q5_K_M, Q6_K, Q8_0, F16
- Output naming convention: `{model}-{quantization}.gguf`
- Platform-specific library path configuration (DYLD_LIBRARY_PATH / LD_LIBRARY_PATH)

### 4. Ollama Installation
- Automatic Modelfile generation with FROM, TEMPLATE, SYSTEM, and PARAMETER directives
- Default parameters: temperature 0.7, top_p 0.9, top_k 40, num_ctx 4096
- Optional GGUF deletion after successful install
- Model name derivation from filename (lowercase, alphanumeric + hyphens)

### 5. Model Management
- Sidebar model list with running state indicators (green dot + glow)
- SVG gauge visualizations for model count and running count
- Storage usage calculation and bar visualization
- Model actions: run, stop, delete, view info
- Running model monitoring via `ollama ps` polling

### 6. Full Pipeline Mode
- Single-operation: Download -> find GGUF -> install to Ollama -> cleanup
- Status messages streamed to UI at each stage
- Configurable auto-delete of GGUF after installation

## External Dependencies
- **Ollama** (required): Must be installed and serving (`ollama serve`)
- **Python 3.8+** (required for downloads): `pip install huggingface-hub tqdm requests`
- **llama.cpp** (optional): Only needed for quantization of non-pre-quantized models

## Configuration
| Setting | Default | Purpose |
|---------|---------|---------|
| `modelsDir` | `~/.ollama-wrangler/models` | GGUF download location |
| `llamaCppPath` | `~/.ollama-wrangler/llama.cpp` | llama.cpp installation path |
| `defaultQuant` | `F16` | Default quantization level |
| `ollamaHost` | `http://localhost:11434` | Ollama API endpoint |
| `deleteAfterInstall` | `false` | Auto-delete GGUF after Ollama install |

## Platform Support
| Platform | Build Targets |
|----------|---------------|
| macOS | DMG, ZIP, PKG (x64, arm64, universal) |
| Windows | NSIS, MSI, ZIP, Portable, APPX (x64, ia32, arm64) |
| Linux | AppImage, DEB, RPM, Snap, tar.xz, tar.gz (x64, arm64, armv7l) |

## Known Limitations
- No built-in model search/filter (relies on embedded browser navigation)
- Quantization requires manual llama.cpp installation and path configuration
- No model comparison or benchmarking features
- Single download at a time (no queue system)
- `ollama list` output parsing is whitespace-based (fragile with unusual model names)

## Success Metrics
- Clean build on all 3 platforms
- All IPC channels functional
- Model lifecycle (download -> install -> run -> stop -> delete) works end-to-end
- UI renders correctly with Neo-Noir Glass Monitor design system
- No security vulnerabilities in Electron configuration (context isolation, no nodeIntegration)

## Future Considerations
- Model search and filtering within the app (not just embedded browser)
- Download queue with parallel downloads
- Model benchmarking and comparison
- Automatic llama.cpp installation
- Model tagging and organization
- Remote Ollama instance management
- Model export/share functionality
