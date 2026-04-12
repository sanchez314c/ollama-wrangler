# Ollama Wrangler - Documentation

Ollama Wrangler is a cross-platform Electron desktop app that bridges HuggingFace and Ollama. Browse HuggingFace models, download GGUF files, quantize them, and install them directly into Ollama with automatic Modelfile generation.

**Author:** J. Michaels ([@sanchez314c](https://github.com/sanchez314c))
**License:** MIT
**Repo:** [github.com/sanchez314c/ollama-wrangler](https://github.com/sanchez314c/ollama-wrangler)

---

## Getting Started

If you're new here, start with these three docs in order:

1. [Quick Start](QUICK_START.md) - Get up and running in 5 minutes
2. [Installation](INSTALLATION.md) - Full install guide for all platforms
3. [FAQ](FAQ.md) - Common questions answered

---

## Documentation Index

### User Docs

| Doc | What it covers |
|-----|----------------|
| [QUICK_START.md](QUICK_START.md) | Download your first model, launch the app, basic usage |
| [INSTALLATION.md](INSTALLATION.md) | System requirements, install methods, post-install config |
| [FAQ.md](FAQ.md) | General questions, model management, troubleshooting Q&A |
| [TROUBLESHOOTING.md](TROUBLESHOOTING.md) | Detailed fixes for server issues, downloads, GPU, and platform-specific errors |

### Technical Reference

| Doc | What it covers |
|-----|----------------|
| [API.md](API.md) | IPC channels, renderer APIs, Python script interfaces, llama.cpp REST endpoints |
| [ARCHITECTURE.md](ARCHITECTURE.md) | System design, process communication, data flow, file layout |
| [TECHSTACK.md](TECHSTACK.md) | Full dependency table, build targets, IPC channel list, config storage |

### Development

| Doc | What it covers |
|-----|----------------|
| [DEVELOPMENT.md](DEVELOPMENT.md) | Dev environment setup, scripts, testing, debugging, security |
| [WORKFLOW.md](WORKFLOW.md) | Git workflow, code organization, PR process, release steps, CI/CD |
| [BUILD_COMPILE.md](BUILD_COMPILE.md) | Platform builds (macOS/Windows/Linux), code signing, CI config |
| [DEPLOYMENT.md](DEPLOYMENT.md) | Standalone, portable, enterprise, and container deployment |

### Project

| Doc | What it covers |
|-----|----------------|
| [PRD.md](PRD.md) | Product vision, functional requirements, user stories, future roadmap |
| [TODO.md](TODO.md) | Current priorities, known bugs, backlog, v2.0 ideas |
| [LEARNINGS.md](LEARNINGS.md) | Build notes, challenges, architectural decisions, what we'd do differently |

---

## Root-Level Docs

These live in the repo root, not in `docs/`:

| Doc | What it covers |
|-----|----------------|
| [README.md](../README.md) | Project overview, features, pipeline diagram, usage walkthrough |
| [CHANGELOG.md](../CHANGELOG.md) | Version history and release notes |
| [CONTRIBUTING.md](../CONTRIBUTING.md) | How to report bugs, suggest features, and submit PRs |
| [SECURITY.md](../SECURITY.md) | Supported versions and vulnerability reporting |
| [CODE_OF_CONDUCT.md](../CODE_OF_CONDUCT.md) | Community standards |
| [LICENSE](../LICENSE) | MIT License |

---

## Pipeline Overview

```
HuggingFace Browse -> Download GGUF -> Quantize -> Create Modelfile -> ollama create -> Ready
```

The app handles every step. You browse inside the app, pick a model, choose a quantization level (Q4_K_M is the default and usually the right call), and click Download & Install. The rest is automatic.

---

## External Dependencies

Ollama Wrangler requires a few things installed on your system:

- **Ollama** (required) - must be running via `ollama serve`
- **Python 3.8+** (required) - used for HuggingFace downloads
- **llama.cpp** (optional) - only needed if you want to quantize models yourself

See [INSTALLATION.md](INSTALLATION.md) for setup details.

---

## Quick Links

- [Report a bug](https://github.com/sanchez314c/ollama-wrangler/issues)
- [Request a feature](https://github.com/sanchez314c/ollama-wrangler/issues/new?labels=enhancement)
- [Ollama docs](https://github.com/ollama/ollama/blob/main/docs/modelfile.md)
- [llama.cpp repo](https://github.com/ggerganov/llama.cpp)
- [HuggingFace GGUF models](https://huggingface.co/models?library=gguf)
