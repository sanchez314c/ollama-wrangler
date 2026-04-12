# Quick Start Guide

## Get Up and Running in 5 Minutes

This guide will help you install Ollama Wrangler and download your first AI model.

---

## Step 1: Install Ollama Wrangler

### Option A: Download Pre-built App (Easiest)

1. **Go to the [Releases page](https://github.com/sanchez314c/ollama-wrangler/releases)**
2. **Download for your platform**:
   - macOS: `Llama-Wrangler-*.dmg`
   - Windows: `Llama-Wrangler-Setup-*.exe`
   - Linux: `Llama-Wrangler-*.AppImage`

3. **Install**:
   - macOS: Open DMG, drag to Applications
   - Windows: Run installer as Administrator
   - Linux: Make AppImage executable, run it

### Option B: Build from Source

```bash
git clone https://github.com/sanchez314c/ollama-wrangler.git
cd ollama-wrangler
npm install
npm run build
npm run start
```

---

## Step 2: Launch the Application

Before launching Ollama Wrangler, ensure Ollama is running:

```bash
ollama serve
```

Then open Ollama Wrangler from your applications menu. The main window shows:

- **Ollama Status** header indicator (green = connected)
- **Model Sidebar** with installed and pending models
- **Embedded Browser** for browsing HuggingFace and Ollama Library
- **Download/Install controls**

---

## Step 3: Download Your First Model

### Option A: From HuggingFace (full pipeline)

1. Paste a HuggingFace URL in the download field:
   ```
   https://huggingface.co/bartowski/Llama-3.2-1B-Instruct-GGUF
   ```
2. Select quantization (default Q4_K_M is a good starting point)
3. Click **"Download & Install"**
4. The app downloads the GGUF, generates a Modelfile, and runs `ollama create`

### Option B: Pull from Ollama Registry

1. In the Ollama pull section, enter a model name:
   ```
   tinyllama
   ```
2. Click **"Pull from Ollama"**
3. Ollama downloads and registers it directly

---

## Step 4: Use the Model

Once installed, the model appears in the sidebar under **"Installed Models (Ollama)"**.

- Click **"Run"** to load it into Ollama memory
- Use `ollama run <model-name>` from your terminal to chat
- Or use any OpenAI-compatible client pointed at `http://localhost:11434`

---

## Step 5: Try a Larger Model (Optional)

Once you've confirmed everything works:

### Llama 2 7B Chat

1. **Download URL**:
   ```
   https://huggingface.co/TheBloke/Llama-2-7B-Chat-GGUF
   ```
2. **Select file**: `llama-2-7b-chat.Q4_K_M.gguf`
3. **Download** (about 4GB)

### Mistral 7B

1. **Download URL**:
   ```
   https://huggingface.co/TheBloke/Mistral-7B-Instruct-v0.2-GGUF
   ```
2. **Select file**: `mistral-7b-instruct-v0.2.Q4_K_M.gguf`
3. **Download** (about 4.1GB)

---

## What Happens Behind the Scenes?

When you use "Download & Install":

1. **Download**: `scripts/download_hf.py` pulls the GGUF to `~/.ollama-wrangler/models/`
2. **Quantization** (optional): `llama-quantize` converts to your chosen level
3. **Modelfile creation**: A temp Modelfile is generated with default parameters
4. **Installation**: `ollama create <name> -f Modelfile` registers the model
5. **Cleanup**: Temp Modelfile deleted; GGUF deleted if "Delete After Install" is enabled

---

## Basic Usage Tips

### Switching Between Models

1. **Go to "Model Library"**
2. **Click on any downloaded model**
3. **Click "Load Model"**
4. **Server restarts** automatically (takes ~10 seconds)

### Monitoring Resources

- **CPU Usage**: Shown in server status
- **Memory Usage**: Displayed for each model
- **GPU Acceleration**: Automatically enabled if available

### Managing Storage

1. **Right-click any model** → "Delete" to remove
2. **Check storage usage** in settings
3. **Models are stored** in `~/.ollama-wrangler/models/`

---

## Common First-Time Questions

### Why does the first download take so long?

The app needs to:

- Download llama.cpp server (first time only)
- Download the model
- Convert/quantize if needed

Subsequent downloads are faster.

### Can I use the models offline?

Yes! Once downloaded, models work completely offline.

### What's the difference between model sources?

- **HuggingFace**: Largest collection, more options
- **Ollama**: Curated, easier names, automatic conversion

### How do I know which model to choose?

- **< 1B**: Testing, minimal resources
- **7B**: Good balance of quality/speed
- **13B+**: High quality, needs more RAM

---

## Next Steps

### Explore More Features

1. **Try different models** from HuggingFace
2. **Adjust server settings** (GPU layers, context size)
3. **Use the API** for your own applications
4. **Check out the documentation** for advanced features

### Recommended Reading

- [User Guide](./USER_GUIDE.md) - Complete feature overview
- [Model Guide](./MODEL_GUIDE.md) - Understanding different models
- [API Documentation](./API.md) - Integration guide
- [FAQ](./FAQ.md) - Common questions

### Join the Community

- **Discord**: Real-time chat with other users
- **GitHub**: Report issues, request features
- **Discussions**: Share tips and models

---

## Troubleshooting

### Ollama Not Detected

1. **Start Ollama**:
   ```bash
   ollama serve
   ```
2. **Verify it responds**:
   ```bash
   ollama list
   ```

### Download Fails

1. **Check internet connection**
2. **Verify the URL** is correct
3. **Try a different model**

### Model Loads Slowly

1. GPU acceleration is managed by Ollama — verify `ollama ps` shows GPU usage
2. Try a smaller quantization (Q4_K_M instead of Q8_0)
3. Ensure models are on an SSD, not HDD

---

## Quick Reference

### Essential Commands

| Action         | How to Do It                |
| -------------- | --------------------------- |
| Start server   | Click "Start Server" button |
| Download model | Paste URL, click "Download" |
| Switch models  | Click model → "Load Model"  |
| Delete model   | Right-click → "Delete"      |
| Open chat      | Click "Open Chat Interface" |

### Default Locations

| Platform | GGUF Work Dir | electron-store Config |
| -------- | ------------- | --------------------- |
| macOS | `~/.ollama-wrangler/models/` | `~/Library/Application Support/ollama-wrangler/` |
| Windows | `%USERPROFILE%\.ollama-wrangler\models\` | `%APPDATA%\ollama-wrangler\` |
| Linux | `~/.ollama-wrangler/models/` | `~/.config/ollama-wrangler/` |

### Keyboard Shortcuts

| Shortcut       | Action             |
| -------------- | ------------------ |
| `Cmd/Ctrl + N` | New download       |
| `Cmd/Ctrl + ,` | Settings           |
| `Cmd/Ctrl + R` | Restart server     |
| `F5`           | Refresh model list |

---

## You're All Set! 🎉

You now have:

- ✅ Ollama Wrangler installed
- ✅ A working AI model
- ✅ Knowledge of basic operations
- ✅ Resources for learning more

Enjoy exploring the world of local AI models!

---

_Need help? Check our [FAQ](./FAQ.md) or [open an issue](https://github.com/sanchez314c/ollama-wrangler/issues)_

_Last updated: 2026-03-27_
