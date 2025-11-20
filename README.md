# Ollama Wrangler

> HuggingFace to Ollama Model Manager - Download, Quantize, and Install GGUF Models Directly to Ollama

![Version](https://img.shields.io/badge/version-1.0.0-blue.svg)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![Electron](https://img.shields.io/badge/Electron-39.0.0-47848F?logo=electron)](https://www.electronjs.org/)
[![Node.js](https://img.shields.io/badge/Node.js-18%2B-339933?logo=node.js)](https://nodejs.org/)
[![Platform](https://img.shields.io/badge/Platform-macOS%20|%20Windows%20|%20Linux-lightgrey)](https://github.com/sanchez314c/ollama-wrangler/releases)

## Overview

Ollama Wrangler is a powerful desktop application that bridges HuggingFace and Ollama. Browse HuggingFace models, download GGUF files, quantize them to your preferred format, and install them directly into Ollama with automatic Modelfile generation.

### Pipeline

```
HuggingFace Browse → Download GGUF → Quantize → Create Modelfile → ollama create → Ready
```

## Features

- **Direct Ollama Integration** - Install models directly to Ollama with one click
- **HuggingFace Browser** - Browse and download GGUF models from HuggingFace
- **Quantization Support** - Convert models to any quantization level (Q2_K through Q8_0)
- **Automatic Modelfile Generation** - Creates optimized Modelfiles with configurable parameters
- **Full Pipeline Mode** - Download, quantize, and install in a single operation
- **Model Management** - View, run, stop, and delete Ollama models
- **Running Model Tracking** - See which models are currently loaded in Ollama
- **Cross-Platform** - Works on macOS, Windows, and Linux
- **Beautiful Dark UI** - Modern interface with orange Ollama branding

## Quick Start

### Prerequisites

- **Ollama** - Must be installed and running (`ollama serve`)
- **Node.js** 16+ and npm
- **Python** 3.8+ (for HuggingFace downloads)
- **llama.cpp** (optional, for quantization)

### Installation

```bash
# Clone the repository
git clone https://github.com/sanchez314c/ollama-wrangler.git
cd ollama-wrangler

# Install dependencies
npm install

# Start the application
npm start
```

### Building

```bash
# Build for current platform
npm run dist:current

# Build for specific platforms
npm run dist:mac
npm run dist:win
npm run dist:linux

# Build for all platforms
npm run dist:all
```

## Usage

### 1. Check Ollama Status

The app displays Ollama status in the header. Ensure Ollama is running before proceeding:

```bash
ollama serve
```

### 2. Browse HuggingFace

Use the built-in browser tabs to find GGUF models on HuggingFace. Navigate to a model page and the URL will populate in the download field.

### 3. Download & Install Pipeline

The simplest workflow:

1. Paste a HuggingFace URL containing GGUF files
2. Select your preferred quantization level (default: Q4_K_M)
3. Click "Download & Install"
4. The app will:
   - Download the GGUF file
   - Quantize if needed
   - Generate a Modelfile
   - Run `ollama create` to install

### 4. Manual Installation

For GGUF files already on your system:

1. Files appear in the "Pending Installation" section
2. Click "Install" on any GGUF file
3. Enter a model name (or accept the default)
4. The model is installed to Ollama

### 5. Model Management

**Installed Models (Ollama)**
- View all models registered with Ollama
- See model sizes and families
- Run/Stop models
- Delete models

**Running Models**
- Green indicator shows loaded models
- One-click stop button

## Configuration

### Directory Structure

```
~/.ollama-wrangler/
├── models/          # Downloaded GGUF files (pending installation)
├── temp/            # Temporary files during processing
└── config.json      # App configuration
```

### Modelfile Parameters

When installing to Ollama, the app generates Modelfiles with sensible defaults:

```
FROM /path/to/model.gguf

PARAMETER temperature 0.7
PARAMETER top_p 0.9
PARAMETER top_k 40
PARAMETER num_ctx 4096
```

### Settings

Access settings via the gear icon:

- **llama.cpp Path** - Required for quantization features
- **Default Quantization** - Set your preferred quantization level
- **Ollama Host** - Configure if using a remote Ollama instance

## Quantization Levels

| Level | Size | Quality | Speed | Use Case |
|-------|------|---------|-------|----------|
| Q2_K | Smallest | Lowest | Fastest | Testing only |
| Q3_K_S | Very Small | Low | Very Fast | Mobile devices |
| Q3_K_M | Small | Below Average | Fast | Constrained systems |
| Q4_0 | Medium-Small | Average | Fast | General use |
| Q4_K_S | Medium | Good | Moderate | Balanced |
| **Q4_K_M** | Medium | **Good** | **Moderate** | **Recommended** |
| Q5_0 | Medium-Large | Very Good | Moderate | Quality focus |
| Q5_K_S | Large | Very Good | Slower | Quality focus |
| Q5_K_M | Large | Excellent | Slower | High quality |
| Q6_K | Very Large | Excellent | Slow | Maximum quality |
| Q8_0 | Largest | Near-Original | Slowest | Research/comparison |

## Troubleshooting

### Ollama Not Detected

```bash
# Ensure Ollama is installed
which ollama

# Start Ollama server
ollama serve

# Verify it's running
ollama list
```

### Quantization Not Available

Quantization requires llama.cpp. Install it:

```bash
git clone https://github.com/ggerganov/llama.cpp ~/.ollama-wrangler/llama.cpp
cd ~/.ollama-wrangler/llama.cpp
make -j
```

Then set the path in Ollama Wrangler settings.

### Download Fails

- Ensure Python 3 is installed
- Install required packages: `pip3 install huggingface-hub requests`
- Check the HuggingFace URL points to a valid GGUF file

### Model Installation Fails

- Verify Ollama is running (`ollama list`)
- Check the GGUF file exists and is not corrupted
- Ensure sufficient disk space

## Project Structure

```
ollama-wrangler/
├── package.json          # Node.js configuration
├── src/
│   ├── main.js          # Electron main process - Ollama integration
│   ├── preload.js       # IPC bridge for renderer
│   ├── renderer.js      # UI logic and model management
│   └── index.html       # Application interface
├── scripts/
│   └── download_hf.py   # HuggingFace download script
├── resources/
│   └── icons/           # Application icons
└── dist/                # Build outputs
```

## API Reference

### IPC Channels

| Channel | Description |
|---------|-------------|
| `check-ollama` | Check if Ollama is installed and running |
| `get-models` | Get list of Ollama models and pending GGUF files |
| `install-to-ollama` | Install a GGUF file to Ollama |
| `full-pipeline` | Download, quantize, and install in one operation |
| `run-model` | Load a model into Ollama |
| `stop-model` | Unload a model from Ollama |
| `delete-model` | Remove a model from Ollama or pending files |
| `get-running-models` | Get list of currently loaded models |

## Contributing

Contributions are welcome! Please feel free to submit pull requests or create issues.

```bash
# Development mode
npm run dev

# Lint code
npm run lint

# Format code
npm run format
```

## License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

## Acknowledgments

- [Ollama](https://ollama.ai) - The amazing local LLM runtime
- [llama.cpp](https://github.com/ggerganov/llama.cpp) - GGUF format and quantization tools
- [HuggingFace](https://huggingface.co) - Model hosting and community
- [Llama Wrangler](https://github.com/sanchez314c/llama-wrangler) - The original project this was forked from

## Links

- [Report Issues](https://github.com/sanchez314c/ollama-wrangler/issues)
- [Request Features](https://github.com/sanchez314c/ollama-wrangler/issues/new?labels=enhancement)
- [Ollama Documentation](https://github.com/ollama/ollama/blob/main/docs/modelfile.md)

---

**Ollama Wrangler v1.0** - HuggingFace to Ollama Model Manager
