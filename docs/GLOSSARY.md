# Glossary

Key terms used throughout Ollama Wrangler documentation and codebase.

---

## Model Terms

**GGUF**
The native model format for llama.cpp and Ollama. Stands for "GGML Unified Format." Supersedes GGML and GGMF formats. A single `.gguf` file bundles model weights, metadata, and tokenizer information.

**Quantization**
The process of reducing model weight precision from higher-bit (e.g., FP32, FP16) to lower-bit representations (e.g., 4-bit, 2-bit) to reduce file size and memory requirements, at a small cost to output quality.

**Quantization Level**
A label describing the quantization type applied to a model. Common levels used by llama.cpp:

| Level | Bit depth | Notes |
|-------|-----------|-------|
| Q2_K | ~2-bit | Smallest, lowest quality |
| Q3_K_S / Q3_K_M / Q3_K_L | ~3-bit | Small, usable for testing |
| Q4_0 | 4-bit | Simple, fast |
| Q4_K_S / Q4_K_M | 4-bit | K-quant variants, recommended range |
| Q5_K_S / Q5_K_M | 5-bit | Higher quality |
| Q6_K | 6-bit | Near-lossless |
| Q8_0 | 8-bit | Near-original quality, large file |
| F16 | 16-bit float | Original half-precision, no quantization |

The suffix `_K` indicates a K-quant method (mixed precision with attention-layer tuning). `_M` (medium) and `_S` (small) refer to variant sizes within the same bit depth.

**K-Quant**
A quantization method from llama.cpp that applies different bit depths to different tensor types within the model. Generally outperforms simple quantization at the same file size.

**Modelfile**
An Ollama-specific configuration file (similar to a Dockerfile) that defines how a model is loaded. Contains `FROM`, `TEMPLATE`, `SYSTEM`, and `PARAMETER` directives. Ollama Wrangler auto-generates Modelfiles during the install step.

**Context Window / num_ctx**
The maximum number of tokens the model can process in a single prompt + response. Larger context = more memory. Modelfile default in Ollama Wrangler: `4096`.

**Temperature**
A sampling parameter controlling response randomness. Range 0.0–2.0. Default in Ollama Wrangler-generated Modelfiles: `0.7`.

**Top-P / Top-K**
Sampling parameters that limit which tokens are considered during generation. Top-P (nucleus sampling) considers the smallest set of tokens whose cumulative probability exceeds P. Top-K limits candidates to the K most likely tokens. Defaults: `top_p 0.9`, `top_k 40`.

---

## Application Terms

**Main Process**
The Node.js process that runs `src/main.js`. Manages the Electron app lifecycle, all IPC handlers, file system operations, and spawns child processes (Python, llama-quantize, Ollama CLI).

**Renderer Process**
The Chromium-based process that runs `src/renderer.js` and `src/index.html`. Handles the UI. Has no direct Node.js access — all system calls go through IPC.

**IPC (Inter-Process Communication)**
Electron's mechanism for communication between the main process and renderer. Ollama Wrangler uses `ipcMain.handle` (main) and `ipcRenderer.invoke` (renderer) via `window.electronAPI` (contextBridge).

**contextBridge**
Electron's security mechanism that exposes a limited API surface from the main process to the renderer. Defined in `src/preload.js`. Prevents the renderer from having unrestricted Node.js access.

**electron-store**
The persistent key-value storage library used by Ollama Wrangler for settings. Data is stored as a JSON file in the OS-appropriate app data directory.

**Pending GGUF**
A GGUF file that has been downloaded to `~/.ollama-wrangler/models/` but not yet installed to Ollama. Appears in the sidebar's "Pending Installation" section with an "Install" button.

**Full Pipeline**
The combined download + quantize + install operation triggered by "Download & Install." Runs all steps sequentially: `download_hf.py` → `llama-quantize` (optional) → `ollama create`.

**activeDownloadProcesses**
The `Set` in `src/main.js` that tracks all currently running child processes (downloads, quantization, installs). All processes in this set are sent SIGTERM when the app window closes.

---

## External Tools

**Ollama**
A local LLM runtime that manages model storage, serving, and inference. Ollama Wrangler calls its CLI (`ollama list`, `ollama create`, `ollama run`, etc.) via `child_process.exec/spawn`.

**llama.cpp**
A C++ inference engine for GGUF models by Georgi Gerganov. Provides the `llama-quantize` binary used by Ollama Wrangler for model quantization. Must be compiled separately and its path configured in settings.

**llama-quantize**
The specific binary from a llama.cpp build used to re-quantize GGUF models. Takes `<input.gguf> <output.gguf> <quantization-type>` as arguments.

**HuggingFace Hub**
The model hosting platform at `https://huggingface.co`. Ollama Wrangler uses `scripts/download_hf.py` (which uses the `huggingface-hub` Python package) to download models from it.

**huggingface-hub**
Python package (`pip install huggingface-hub`) that provides authenticated, resumable downloads from HuggingFace. Required for the download feature to work.

---

_Last updated: 2026-03-27_
