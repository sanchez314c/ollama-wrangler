# Troubleshooting Guide

## Table of Contents

1. [Installation Issues](#installation-issues)
2. [Server Problems](#server-problems)
3. [Model Download Issues](#model-download-issues)
4. [Performance Problems](#performance-problems)
5. [GPU Acceleration](#gpu-acceleration)
6. [Platform-Specific Issues](#platform-specific-issues)
7. [Getting Help](#getting-help)

---

## Installation Issues

### Application Won't Start

#### macOS

**Error**: "Ollama Wrangler" can't be opened because Apple cannot check it for malicious software.

**Solution**:

```bash
# Allow the app to run
sudo xattr -rd com.apple.quarantine "/Applications/Ollama Wrangler.app"
```

**Error**: The application is damaged and can't be opened.

**Solution**:

1. Delete the app
2. Re-download from the official releases page
3. Verify the checksum if provided

#### Windows

**Error**: "Windows protected your PC"

**Solution**:

1. Click "More info"
2. Click "Run anyway"
3. Or add exception in Windows Security

**Error**: Missing DLL files

**Solution**:

1. Install Microsoft Visual C++ Redistributable
2. Install the latest Windows updates
3. Run Windows System File Checker:
   ```powershell
   sfc /scannow
   ```

#### Linux

**Error**: Permission denied

**Solution**:

```bash
# Make AppImage executable
chmod +x Llama-Wrangler-*.AppImage

# Or install with sudo
sudo dpkg -i ollama-wrangler-*.deb
```

**Error**: Missing dependencies

**Solution**:

```bash
# Ubuntu/Debian
sudo apt-get install -f

# Fedora
sudo dnf install $(rpm -qpR ollama-wrangler-*.rpm)

# Arch
sudo pacman -Syu
```

---

## Ollama Problems

### Ollama Not Detected

**Symptoms**: Header shows "Ollama Offline", model list empty

**Solutions**:

1. **Start Ollama**:
   ```bash
   ollama serve
   ```

2. **Verify it's running**:
   ```bash
   ollama list
   ```

3. **Check Ollama host setting** in the app settings (default: `http://localhost:11434`)

### Ollama Commands Fail

**Check logs**:

```bash
# macOS/Linux
cat ~/.ollama-wrangler/error.log
```

**Common causes**:

1. **Ollama stopped unexpectedly**:
   - Restart Ollama: `ollama serve`
   - Check system resources: `free -h` (Linux) / `vm_stat` (macOS)

2. **Insufficient permissions**:
   - Ensure app has write access to `~/.ollama-wrangler/`

3. **Disk space**:
   ```bash
   df -h ~/.ollama-wrangler/
   ```

---

## Model Download Issues

### Download Fails to Start

**Check**:

1. **Internet connection**:

   ```bash
   ping huggingface.co
   ping ollama.ai
   ```

2. **URL format**:
   - HuggingFace: Must be full URL
   - Ollama: Just model name

3. **Disk space**:
   ```bash
   df -h ~/.ollama-wrangler/models/
   ```

### Download Stops Midway

**Symptoms**:

- Progress bar stops
- Network timeout errors

**Solutions**:

1. **Retry the download** — click Download again

2. **Check network stability**:
   - Use a wired connection
   - Avoid VPNs that may throttle large downloads

3. **Download manually**:
   ```bash
   # Download directly
   wget https://huggingface.co/bartowski/Llama-3.2-1B-Instruct-GGUF/resolve/main/Llama-3.2-1B-Instruct-Q4_K_M.gguf

   # Move to the work directory
   mv *.gguf ~/.ollama-wrangler/models/
   ```
   The file will appear in the "Pending Installation" sidebar.

### Model Conversion Fails

**Error**: "Failed to convert model to GGUF"

**Causes and solutions**:

1. **Unsupported model format**:
   - Check if model is already GGUF
   - Some models cannot be converted

2. **Insufficient RAM**:
   - Close other applications
   - Try with a smaller model

3. **Python dependencies missing**:
   ```bash
   pip install -r requirements.txt
   ```

---

## Performance Problems

Ollama Wrangler itself is a lightweight management GUI. Performance issues during model inference are Ollama concerns, not Ollama Wrangler concerns.

### Slow Model Downloads

1. **Check internet speed**
2. **Avoid VPNs** that throttle large files
3. HuggingFace rate limits unauthenticated requests — set `HF_TOKEN`:
   ```bash
   export HF_TOKEN=hf_your_token_here
   ```

### Quantization Takes Too Long

Quantization is CPU-bound via llama.cpp. A 7B model can take 10-30 minutes on slower hardware. Progress streams to the UI in real time — the app is not frozen.

### Ollama Model Loading / Inference Performance

Configure through Ollama directly:
- Context size: `ollama run modelname --context-size 2048`
- GPU layers: Set `OLLAMA_NUM_GPU_LAYERS` env var before starting Ollama
- Memory mapping: Ollama handles this automatically

---

## GPU Acceleration

GPU acceleration in inference is managed entirely by Ollama — not Ollama Wrangler. If GPU usage is not working, debug via Ollama directly.

### Verify GPU Usage via Ollama

```bash
# Load a model and check if GPU is used
ollama run tinyllama ""
ollama ps   # check the "Processor" column
```

### Common GPU Issues

1. **"CUDA out of memory"** — Use a smaller quantization (Q4_K_M instead of Q8_0)
2. **"Metal buffer failed" (macOS)** — Update macOS; ensure Metal is supported
3. **"ROCm not found" (AMD Linux)**:
   ```bash
   sudo apt install rocm-dkms
   echo 'export PATH=$PATH:/opt/rocm/bin' >> ~/.bashrc
   ```

---

## Platform-Specific Issues

### macOS

#### Gatekeeper Blocks App

```bash
# Allow app from unidentified developer
sudo xattr -rd com.apple.quarantine "/Applications/Ollama Wrangler.app"
```

#### App Notarization Issues

- Download from official releases only
- Verify checksum if provided

#### Memory Pressure

- Use Activity Monitor to monitor memory
- Close other memory-intensive apps
- Consider using smaller models

### Windows

#### Firewall Blocks Downloads

1. Open Windows Security
2. Go to "Firewall & network protection"
3. Add "Ollama Wrangler" to allowed apps

#### Antivirus False Positives

1. Add Ollama Wrangler to exclusion list
2. Report false positive to antivirus vendor

#### Path Length Issues

- Enable long path support:
  ```powershell
  Enable-WindowsOptionalFeature -Online -FeatureName LongPathsEnabled
  ```

### Linux

#### Permission Denied Errors

```bash
# Fix permissions
sudo chown -R $USER:$USER ~/.ollama-wrangler/
chmod -R 755 ~/.ollama-wrangler/
```

#### Missing System Libraries

```bash
# Ubuntu/Debian
sudo apt install build-essential cmake git

# Fedora
sudo dnf groupinstall "Development Tools"
sudo dnf install cmake git

# Arch
sudo pacman -S base-devel cmake git
```

#### Wayland Compatibility

- Use XWayland if issues persist
- Report Wayland-specific bugs

---

## Getting Help

### Before Asking for Help

1. **Check the error log**:

   ```bash
   cat ~/.ollama-wrangler/error.log
   ```

2. **Gather system information**:

   ```bash
   # Create system report
   uname -a
   python3 --version
   node --version
   ```

3. **Try these steps**:
   - Restart the application
   - Try with a small model (TinyLlama)
   - Check for updates

### Creating a Bug Report

Include this information:

1. **System Details**:
   - OS and version
   - Hardware specs (RAM, GPU)
   - Ollama Wrangler version

2. **Problem Description**:
   - What you were trying to do
   - What happened instead
   - Error messages (full text)

3. **Steps to Reproduce**:
   - Detailed steps
   - Model being used
   - Settings configuration

4. **Logs**:
   - `~/.ollama-wrangler/error.log`
   - DevTools console output (`Ctrl+Shift+I`)

### Community Resources

- **GitHub Issues**: [Create an issue](https://github.com/sanchez314c/ollama-wrangler/issues)
- **Discussions**: [GitHub Discussions](https://github.com/sanchez314c/ollama-wrangler/discussions)

### Emergency Recovery

If the app won't start:

1. **Backup your models**:
   ```bash
   cp -r ~/.ollama-wrangler/models/ ~/ollama-wrangler-backup/
   ```

2. **Reset electron-store configuration**:
   - macOS: Delete `~/Library/Application Support/ollama-wrangler/`
   - Linux: Delete `~/.config/ollama-wrangler/`
   - Windows: Delete `%APPDATA%\ollama-wrangler\`

3. **Clear the error log**:
   ```bash
   > ~/.ollama-wrangler/error.log
   ```

4. **Reinstall the app**, then move models back to `~/.ollama-wrangler/models/`

---

## Quick Fixes Checklist

### Ollama Issues

- [ ] `ollama serve` is running
- [ ] `ollama list` responds successfully
- [ ] Ollama host in settings matches your Ollama instance

### Download Issues

- [ ] Verify internet connection
- [ ] Check URL format
- [ ] Ensure sufficient disk space
- [ ] Try downloading manually

### Performance Issues

- [ ] Enable GPU acceleration
- [ ] Reduce model size
- [ ] Lower context size
- [ ] Close other applications

### Platform Issues

- [ ] macOS: Remove quarantine attribute
- [ ] Windows: Add firewall exception
- [ ] Linux: Fix permissions

---

_Last updated: 2026-03-27_
