# API Reference

## Overview

Ollama Wrangler uses Electron IPC for all communication between the renderer (UI) and the main process (Node.js). The renderer calls `window.electronAPI.invoke(channel, ...args)` and listens for push events via `window.electronAPI.on(event, handler)`.

There is no HTTP server exposed by the app itself. Ollama's REST API (default `http://localhost:11434`) is used internally by the app but not proxied or re-exposed.

---

## IPC Invoke Channels

All channels use `ipcMain.handle` / `ipcRenderer.invoke`. Every response object includes `{ success: boolean }` and optionally `{ error: string }` on failure.

---

### Ollama Status

#### `check-ollama`

Check whether Ollama is installed and running.

**Parameters:** none

**Returns:**

```javascript
{
  success: true,
  installed: true,       // ollama binary found via `which ollama`
  running: true,         // `ollama list` succeeded
  path: '/usr/local/bin/ollama'
}
```

---

### Model Management

#### `get-models`

List all Ollama-installed models plus any pending GGUF files in the work directory.

**Parameters:** none

**Returns:**

```javascript
{
  success: true,
  models: [
    // Ollama-installed models (source: 'ollama')
    {
      name: 'llama3.2:latest',
      id: 'abc123def456',
      size: '2.0 GB',
      modified: '2 weeks ago',
      source: 'ollama'
    },
    // Pending GGUFs not yet installed (source: 'pending')
    {
      name: 'mistral-7b-Q4_K_M.gguf',
      path: '/home/user/.ollama-wrangler/models/mistral-7b-Q4_K_M.gguf',
      size: '4.37 GB',
      type: 'Q4_K_M',
      source: 'pending',
      canInstall: true
    }
  ]
}
```

Models are sorted alphabetically (case-insensitive) by name.

---

#### `get-model-info`

Get detailed information about an Ollama model.

**Parameters:**

| Param | Type | Description |
|-------|------|-------------|
| `modelName` | string | Ollama model name (e.g. `llama3.2:latest`) |

**Returns:**

```javascript
{ success: true, info: '<ollama show output string>' }
```

---

#### `delete-model`

Delete a model from Ollama or remove a pending GGUF file.

**Parameters:**

| Param | Type | Description |
|-------|------|-------------|
| `modelName` | string | Model name or full GGUF path |
| `source` | string | `'ollama'` or `'pending'` |

**Returns:** `{ success: true }`

---

#### `run-model`

Load a model into Ollama memory (sends empty stdin to `ollama run`).

**Parameters:**

| Param | Type | Description |
|-------|------|-------------|
| `modelName` | string | Ollama model name |

**Returns:** `{ success: true }`

---

#### `stop-model`

Unload a model from Ollama (`ollama stop`).

**Parameters:**

| Param | Type | Description |
|-------|------|-------------|
| `modelName` | string | Ollama model name |

**Returns:** `{ success: true }`

---

#### `get-running-models`

Get models currently loaded in Ollama (`ollama ps`).

**Parameters:** none

**Returns:**

```javascript
{
  success: true,
  models: [
    {
      name: 'llama3.2:latest',
      size: '2.0 GB',
      processor: '100% GPU',
      until: '4 minutes from now'
    }
  ]
}
```

---

#### `pull-ollama-model`

Pull a model directly from the Ollama registry (`ollama pull`). Progress is pushed via `download-progress` events.

**Parameters:**

| Param | Type | Description |
|-------|------|-------------|
| `modelName` | string | Ollama model name (e.g. `llama3.2`) |

**Returns:** `{ success: true }`

---

### Download & Installation

#### `download-huggingface`

Download a GGUF model from HuggingFace via `scripts/download_hf.py`. Progress is pushed via `download-progress` and `download-percentage` events.

**Parameters:**

| Param | Type | Description |
|-------|------|-------------|
| `url` | string | HuggingFace model URL (query params stripped) |
| `quantization` | string | Target quantization (Q2_K – Q8_0, or F16) |

**Returns:** `{ success: true }` or `{ success: false, error: string }`

---

#### `install-to-ollama`

Install a GGUF file into Ollama by generating a Modelfile and running `ollama create`. Progress pushed via `install-progress` events.

**Parameters:**

| Param | Type | Description |
|-------|------|-------------|
| `ggufPath` | string | Full path to the GGUF file |
| `modelName` | string | Desired Ollama model name (derived from filename if empty) |
| `options` | object | Optional Modelfile overrides (see below) |

**Options object:**

```javascript
{
  template: '',         // TEMPLATE directive content
  system: '',           // SYSTEM directive content
  parameters: {         // Override default PARAMETER values
    temperature: 0.7,
    top_p: 0.9,
    top_k: 40,
    num_ctx: 4096
  }
}
```

**Returns:** `{ success: true, modelName: string }`

---

#### `full-pipeline`

Download from HuggingFace + install to Ollama in one operation. Pushes `pipeline-status`, `download-progress`, and `install-progress` events during execution.

**Parameters:**

| Param | Type | Description |
|-------|------|-------------|
| `url` | string | HuggingFace model URL |
| `modelName` | string | Target Ollama model name (optional) |
| `quantization` | string | Target quantization level |
| `options` | object | Modelfile options (see `install-to-ollama`) |

**Returns:** `{ success: true, modelName: string }`

---

### Quantization

#### `quantize-model`

Quantize an existing GGUF file using `llama-quantize`. Progress pushed via `quantize-progress` events.

**Parameters:**

| Param | Type | Description |
|-------|------|-------------|
| `modelPath` | string | Full path to source GGUF |
| `quantization` | string | Target level (Q2_K, Q3_K_S, Q4_K_M, Q5_K_M, Q6_K, Q8_0) |

**Returns:** `{ success: true, outputPath: string }`

Output file is written to the same directory as the source GGUF, named `<basename>-<quantization>.gguf`.

---

### Dependencies

#### `check-dependencies`

Check availability of all external dependencies.

**Parameters:** none

**Returns:**

```javascript
{
  success: true,
  checks: {
    ollama: true,          // ollama binary found
    ollamaRunning: true,   // ollama responding
    llamaCpp: false,       // llama-quantize binary found
    llamaCppPath: '/home/user/.ollama-wrangler/llama.cpp',
    python: true           // python3 found
  }
}
```

---

#### `select-llamacpp-path`

Open a native directory picker and save the selected llama.cpp path to electron-store. Validates that `llama-quantize` exists in the selected directory.

**Parameters:** none

**Returns:** `{ success: true, path: string }` or `{ success: false, error: string }`

---

### Configuration

#### `get-config`

Get the current application configuration.

**Parameters:** none

**Returns:**

```javascript
{
  success: true,
  config: {
    workDir: '/home/user/.ollama-wrangler',
    modelsDir: '/home/user/.ollama-wrangler/models',
    llamaCppDir: '/home/user/.ollama-wrangler/llama.cpp',
    defaultQuant: 'F16',
    ollamaHost: 'http://localhost:11434',
    deleteAfterInstall: false
  }
}
```

---

#### `update-config`

Persist a configuration value via electron-store.

**Parameters:**

| Param | Type | Description |
|-------|------|-------------|
| `key` | string | Config key to update |
| `value` | any | New value |

**Returns:** `{ success: true }`

---

### Window Controls

These channels control the frameless BrowserWindow.

| Channel | Description |
|---------|-------------|
| `window-minimize` | Minimize the window |
| `window-maximize` | Toggle maximize / restore |
| `window-close` | Close the window |

---

### Utilities

#### `open-external`

Open a URL in the system default browser.

**Parameters:**

| Param | Type | Description |
|-------|------|-------------|
| `url` | string | URL to open |

**Returns:** none

---

## Push Events (main → renderer)

These events are emitted by the main process and received in the renderer via `window.electronAPI.on(event, handler)`.

| Event | Payload | Description |
|-------|---------|-------------|
| `download-progress` | `string` | Raw progress text from Python script stdout |
| `download-percentage` | `number` | Integer 0–100 parsed from stdout |
| `download-error` | `string` | Error message from Python script |
| `install-progress` | `string` | Output line from `ollama create` |
| `quantize-progress` | `string` | Output line from `llama-quantize` |
| `pipeline-status` | `string` | Stage label during full-pipeline (`'Downloading and converting model...'`, `'Installing to Ollama...'`, `'Complete!'`) |
| `app-error` | `string` | Uncaught exception message from main process |

---

## Python Script CLI

### `scripts/download_hf.py`

Downloads GGUF models from HuggingFace.

```bash
python3 scripts/download_hf.py <model_id> <output_dir> [quantization]
```

| Argument | Description |
|----------|-------------|
| `model_id` | HuggingFace model ID (e.g. `mistralai/Mistral-7B-Instruct-v0.3`) |
| `output_dir` | Directory to save the downloaded GGUF |
| `quantization` | Preferred quantization (e.g. `Q4_K_M`, `F16`) |

Stdout is parsed by the main process for progress percentages (`\d+%` pattern) and error keywords.

**Python dependencies:**

```bash
pip3 install huggingface-hub requests tqdm
```

### `scripts/download_ollama.py`

Downloads a model via Ollama's pull mechanism.

```bash
python3 scripts/download_ollama.py <model_name> <output_dir>
```

---

## Preload API (`window.electronAPI`)

Exposed by `src/preload.js` via `contextBridge.exposeInMainWorld`.

```javascript
window.electronAPI = {
  invoke: (channel, ...args) => ipcRenderer.invoke(channel, ...args),
  on: (channel, handler) => ipcRenderer.on(channel, handler),
  // Additional convenience wrappers may be present — see preload.js
}
```

---

## Error Response Format

All failed IPC responses follow:

```javascript
{
  success: false,
  error: 'Human-readable error message'
}
```

Errors are never thrown across IPC — the main process catches all exceptions and returns `{ success: false, error }`. The renderer always checks `result.success` before proceeding.
