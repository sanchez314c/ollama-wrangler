# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Ollama Wrangler is an Electron desktop application that bridges HuggingFace and Ollama. It downloads GGUF models from HuggingFace, optionally quantizes them, generates Modelfiles, and installs them directly into Ollama.

**Pipeline**: HuggingFace Browse → Download GGUF → Quantize → Create Modelfile → `ollama create` → Ready

## Commands

### Development
```bash
npm install              # Install dependencies
npm start                # Run Electron app from source
npm run dev              # Run in development mode
./scripts/run-linux-source.sh  # Linux development launcher
```

### Building
```bash
npm run dist:current     # Build for current platform
npm run dist:linux       # Build Linux packages (AppImage, deb, rpm, snap, tar.xz)
npm run dist:mac         # Build macOS packages (dmg, zip, pkg)
npm run dist:win         # Build Windows packages (nsis, msi, zip, portable)
npm run dist:all         # Build for all platforms
```

### Code Quality
```bash
npm run lint             # Run ESLint with auto-fix
npm run lint:check       # ESLint without auto-fix
npm run format           # Format code with Prettier
npm run format:check     # Check formatting without changes
npm run type-check       # TypeScript type checking (noEmit)
npm run security-check   # npm audit at moderate level
```

### Utilities
```bash
npm run clean            # Remove dist, build, out, and node_modules/.cache
npm run rebuild          # clean + npm install + build
npm run bloat-check      # Check for bloat in build artifacts
npm run temp-clean       # Clean temporary files
```

## Architecture

### Electron IPC Architecture
The app uses a classic Electron main/renderer split with context isolation:

- **`src/main.js`** (Main Process): Handles all Ollama CLI operations, file system access, HuggingFace downloads, and spawns Python scripts for model conversion. Key exports via IPC:
  - `check-ollama`: Verify Ollama installation and running state
  - `get-models`: List Ollama models + pending GGUF files in work directory
  - `install-to-ollama`: Create Modelfile and run `ollama create`
  - `full-pipeline`: Download → quantize → install in one operation
  - `quantize-model`: Run llama.cpp quantization
  - `run-model` / `stop-model`: Load/unload models in Ollama

- **`src/preload.js`**: Exposes `window.electronAPI` with IPC invoke methods and event listeners for renderer

- **`src/renderer.js`**: UI logic for model management, tab switching, notifications, and webview handling

- **`src/index.html`**: Single-page app with embedded webviews for HuggingFace and Ollama Library browsing

### Python Integration
- **`scripts/download_hf.py`**: HuggingFace downloader with progress tracking. Checks for pre-quantized GGUF files first, falls back to downloading base model and converting via llama.cpp

### Configuration Storage
Uses `electron-store` for persistent settings:
- `modelsDir`: GGUF storage location (default: `~/.ollama-wrangler/models`)
- `llamaCppPath`: Path to llama.cpp installation (needed for quantization)
- `defaultQuant`: Default quantization level (F16 default for Tesla K80 compatibility)
- `ollamaHost`: Ollama API endpoint (default: `http://localhost:11434`)

### Directory Structure
```
~/.ollama-wrangler/
├── models/          # Downloaded GGUF files pending installation
├── temp/            # Temporary Modelfiles during installation
└── error.log        # Application error log
```

## Key Dependencies

- **Electron 39.x**: Desktop runtime with webview support
- **electron-builder**: Multi-platform packaging (dmg, deb, rpm, snap, appimage, nsis, msi, appx)
- **electron-store**: Persistent JSON configuration
- **huggingface-hub** (Python): Model downloads from HuggingFace

## External Requirements

- **Ollama**: Must be installed and running (`ollama serve`)
- **Python 3.8+**: For HuggingFace downloads (`pip install huggingface-hub tqdm requests`)
- **llama.cpp** (optional): Required only for quantization of models that don't have pre-quantized GGUF files

## IPC Event Channels

The renderer subscribes to these progress events from main:
- `download-progress`: Raw download status messages
- `download-percentage`: Numeric progress (0-100)
- `download-error`: Error messages during download
- `install-progress`: `ollama create` output
- `pipeline-status`: Combined pipeline step messages
- `quantize-progress`: llama.cpp quantization output
- `app-error`: Global application errors
