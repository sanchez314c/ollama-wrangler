# Technical Stack Documentation

**Ollama Wrangler - HuggingFace to Ollama Model Manager**

This document outlines the complete technical stack, architecture, and technologies used in the Ollama Wrangler desktop application.

---

## Overview

Ollama Wrangler is a cross-platform desktop application that bridges HuggingFace and Ollama. It downloads GGUF models from HuggingFace, optionally quantizes them, generates Modelfiles, and installs them directly into Ollama.

**Pipeline**: HuggingFace Browse → Download GGUF → Quantize → Create Modelfile → `ollama create` → Ready

---

## Core Architecture

### Desktop Framework
| Technology | Version | Purpose |
|------------|---------|---------|
| Electron | ^39.0.0 | Cross-platform desktop app framework |
| Node.js | 22.21.0 | JavaScript runtime |

### Frontend
| Technology | Version | Purpose |
|------------|---------|---------|
| Vanilla JavaScript | — | Renderer logic (src/renderer.js) — no framework |
| HTML/CSS | — | Single-page UI (src/index.html) with Neo-Noir Glass Monitor design system |

> Note: React, React DOM, and Vite are listed in package.json dependencies but are **not used** in the current codebase. The renderer is vanilla JS. These deps are candidates for removal.

### Build & Distribution
| Technology | Version | Purpose |
|------------|---------|---------|
| electron-builder | ^26.0.12 | Multi-platform packaging |

---

## Dependencies

### Production Dependencies
| Package | Version | Purpose | Used |
|---------|---------|---------|------|
| electron-context-menu | ^4.1.1 | Right-click context menus | Yes |
| electron-store | ^11.0.2 | Persistent JSON configuration | Yes |
| react | ^19.2.0 | UI framework | No (unused) |
| react-dom | ^19.2.0 | React DOM bindings | No (unused) |
| vite | ^7.1.12 | Build tooling | No (unused) |

### Development Dependencies
| Package | Version | Purpose |
|---------|---------|---------|
| electron | ^39.0.0 | Desktop runtime |
| electron-builder | ^26.0.12 | Application packaging |
| typescript | ^5.9.3 | Type checking |
| eslint | ^8.57.1 | Code linting |
| prettier | ^3.6.2 | Code formatting |
| @typescript-eslint/parser | ^8.46.2 | TypeScript ESLint integration |

---

## Project Type

- [x] Desktop Application (Electron)
- [ ] CLI Application
- [ ] Web Application
- [ ] API / Backend Service
- [ ] Library / Package

---

## Architecture Patterns

### Electron IPC Architecture
The app uses a classic Electron main/renderer split with context isolation:

- **Main Process** (`src/main.js`): Handles Ollama CLI operations, file system access, HuggingFace downloads, spawns Python scripts
- **Preload** (`src/preload.js`): Exposes `window.electronAPI` with IPC methods
- **Renderer** (`src/renderer.js`): UI logic, tab switching, notifications, webview handling
- **HTML** (`src/index.html`): Single-page app with embedded webviews

### IPC Channels
| Channel | Direction | Purpose |
|---------|-----------|---------|
| check-ollama | invoke | Verify Ollama installation |
| get-models | invoke | List models and pending GGUFs |
| install-to-ollama | invoke | Create Modelfile and run `ollama create` |
| full-pipeline | invoke | Download → quantize → install |
| quantize-model | invoke | Run llama.cpp quantization |
| run-model / stop-model | invoke | Load/unload models |

---

## External Requirements

| Dependency | Required | Purpose |
|------------|----------|---------|
| Ollama | Yes | Must be installed and running (`ollama serve`) |
| Python 3.8+ | Yes | HuggingFace downloads via `huggingface-hub` |
| llama.cpp | Optional | Quantization of non-pre-quantized models |

---

## Configuration Storage

Uses `electron-store` for persistent settings:

| Setting | Default | Purpose |
|---------|---------|---------|
| modelsDir | ~/.ollama-wrangler/models | GGUF storage location |
| llamaCppPath | - | Path to llama.cpp installation |
| defaultQuant | F16 | Default quantization level |
| ollamaHost | http://localhost:11434 | Ollama API endpoint |

---

## Directory Structure

```
~/.ollama-wrangler/
├── models/          # Downloaded GGUF files pending installation
├── temp/            # Temporary Modelfiles during installation
└── error.log        # Application error log
```

---

## Build Targets

### macOS
- DMG (x64, arm64, universal)
- ZIP (x64, arm64, universal)
- PKG (x64, arm64, universal)
- MAS (Mac App Store)

### Windows
- NSIS Installer (x64, ia32, arm64)
- MSI (x64, ia32, arm64)
- Portable (x64, ia32, arm64)
- APPX (Windows Store)
- ZIP

### Linux
- AppImage (x64, arm64, armv7l)
- DEB (x64, arm64, armv7l)
- RPM (x64, arm64, armv7l)
- Snap (x64, arm64, armv7l)
- tar.xz / tar.gz

---

## Scripts

| Command | Description |
|---------|-------------|
| `npm start` | Run Electron app |
| `npm run dev` | Development mode with --dev flag |
| `npm run dist:current` | Build for current platform |
| `npm run dist:linux` | Build Linux packages |
| `npm run dist:mac` | Build macOS packages |
| `npm run dist:win` | Build Windows packages |
| `npm run lint` | ESLint with auto-fix |
| `npm run format` | Prettier formatting |
| `npm run type-check` | TypeScript checking |
| `npm run clean` | Remove build artifacts |

---

*Last updated: 2026-03-27*
