# FAQ

## Table of Contents

1. [General Questions](#general-questions)
2. [Installation & Setup](#installation--setup)
3. [Model Management](#model-management)
4. [Technical Issues](#technical-issues)
5. [Development](#development)

---

## General Questions

### What is Ollama Wrangler?

Ollama Wrangler is a desktop application that bridges HuggingFace and Ollama. It provides a GUI for downloading GGUF models from HuggingFace, optionally quantizing them with llama.cpp, and installing them directly into Ollama via automatic Modelfile generation and `ollama create`.

### What platforms are supported?

- **macOS** (Intel x64, Apple Silicon arm64, Universal)
- **Windows** (x64, ia32, arm64)
- **Linux** (x64, arm64, armv7l)

### What model formats are supported?

- **Downloads**: Pre-quantized GGUF files from HuggingFace
- **Quantization input**: Any GGUF (re-quantize to a different level via llama.cpp)
- **Output**: GGUF files registered to Ollama via `ollama create`

### Is Ollama Wrangler free?

Yes. It's open-source and licensed under the MIT License.

### Does Ollama Wrangler include a model server?

No. Ollama Wrangler is a management GUI. All model serving is handled by Ollama. The app calls the Ollama CLI (`ollama list`, `ollama create`, `ollama run`, etc.) — it does not run its own inference server.

---

## Installation & Setup

### How do I install Ollama Wrangler?

#### Option 1: Download Release

1. Go to the [Releases page](https://github.com/sanchez314c/ollama-wrangler/releases)
2. Download the appropriate version for your platform
3. Run the installer

#### Option 2: Build from Source

```bash
git clone https://github.com/sanchez314c/ollama-wrangler.git
cd ollama-wrangler
npm install
npm start
```

### What are the system requirements?

**Required:**
- Ollama installed and running (`ollama serve`)
- Python 3.8+ with `pip install huggingface-hub requests tqdm` for HF downloads
- Node.js 18+ (if building from source)

**Optional:**
- llama.cpp (compiled with `llama-quantize` binary) for local quantization

**Hardware:**
- Minimum 8 GB RAM; 16+ GB recommended for 7B models
- SSD strongly recommended for model storage
- GPU (Metal/CUDA/ROCm) for Ollama inference acceleration — managed by Ollama, not by this app

### Why does Ollama need to be running?

Ollama Wrangler calls the Ollama CLI for model operations. Without Ollama running, model listing, installation, and management features don't work. Only the HuggingFace browser and download features work without Ollama.

---

## Model Management

### Where are models stored?

**GGUF files** (pending Ollama installation) are stored in:
- All platforms: `~/.ollama-wrangler/models/`

Once installed to Ollama via `ollama create`, models are managed by Ollama's own storage (typically `~/.ollama/models/`).

### How do I download a model from HuggingFace?

1. Paste a HuggingFace URL into the download field (e.g., `https://huggingface.co/bartowski/Llama-3.2-1B-Instruct-GGUF`)
2. Select your desired quantization level
3. Click **"Download & Install"** for a full pipeline, or **"Download Only"** to get the GGUF first

### Can I use existing GGUF files I already have?

Yes. Copy them to `~/.ollama-wrangler/models/` and they will appear in the **"Pending Installation"** section of the sidebar. Click **"Install"** to register them with Ollama.

### How do I delete a model?

- **Ollama models**: Use the Delete button in the sidebar next to any installed model. This runs `ollama rm`.
- **Pending GGUFs**: Use the Delete button to remove the file from `~/.ollama-wrangler/models/`.

### What quantization level should I use?

See the quantization table in [README.md](../README.md#quantization-levels). For most use cases:
- **Q4_K_M** is the recommended starting point (good quality/size trade-off)
- **Q8_0** if you want near-original quality and have the VRAM
- **Q2_K** only if you're severely RAM-constrained

---

## Technical Issues

### Ollama is not detected. What should I do?

```bash
# Verify Ollama is installed
which ollama

# Start the Ollama server
ollama serve

# Verify it's responding
ollama list
```

The status indicator in the app header turns green when Ollama is reachable.

### Download fails with "Python dependencies missing"

Install the required Python packages:

```bash
pip3 install huggingface-hub requests tqdm
```

### Quantization fails. How to fix?

Quantization requires llama.cpp's `llama-quantize` binary.

1. Build llama.cpp:
   ```bash
   git clone https://github.com/ggerganov/llama.cpp ~/.ollama-wrangler/llama.cpp
   cd ~/.ollama-wrangler/llama.cpp
   make -j$(nproc)
   ```
2. In Ollama Wrangler settings, point the llama.cpp path to the directory you built

### The app crashes on Linux with "Permission denied"

Run this fix (required when `kernel.unprivileged_userns_clone=0`):

```bash
sudo sysctl -w kernel.unprivileged_userns_clone=1
```

Or run the app with the `--no-sandbox` flag (already set in `npm start`).

### How do I check the error log?

```bash
cat ~/.ollama-wrangler/error.log
```

### GPU acceleration isn't working

GPU acceleration for inference is handled entirely by Ollama. Verify via:

```bash
ollama ps   # shows processor column (CPU or GPU %)
```

If Ollama isn't using your GPU, check your CUDA/ROCm/Metal setup independently of Ollama Wrangler.

---

## Development

### How do I set up a development environment?

```bash
git clone https://github.com/sanchez314c/ollama-wrangler.git
cd ollama-wrangler
npm install
npm run dev          # Run with --dev flag
npm run devtools     # Run with DevTools auto-inspection
```

### How do I debug the main process?

DevTools can be opened manually with `Ctrl+Shift+I` (Linux/Win) or `Cmd+Option+I` (macOS). The app intentionally does not auto-open DevTools even in dev mode.

### How do I add a new download source?

1. Create a new Python script in `scripts/`
2. Add an `ipcMain.handle` in `src/main.js` that spawns your script
3. Expose the handler via `contextBridge` in `src/preload.js`
4. Wire it to the UI in `src/renderer.js`

### Are there tests?

Not yet. The `tests/` directory contains only a placeholder. See [TESTING.md](TESTING.md) for the planned test strategy.

### Where can I get help?

- **GitHub Issues**: [https://github.com/sanchez314c/ollama-wrangler/issues](https://github.com/sanchez314c/ollama-wrangler/issues)
- **Documentation**: [docs/](./DOCUMENTATION_INDEX.md)

---

_Last updated: 2026-03-27_
