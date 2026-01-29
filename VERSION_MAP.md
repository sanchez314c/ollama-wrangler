# Version Map

This document tracks the version history and folder structure of the Ollama Wrangler project.

## Active Version

| Version | Folder | Status | Description |
|---------|--------|--------|-------------|
| **1.0.0** | **(root)** | **ACTIVE** | HuggingFace to Ollama Model Manager - Download, Quantize, and Install Models to Ollama |

## Legacy Versions

| Version | Folder | Status | Description |
|---------|--------|--------|-------------|
| pre-1.0.0 | `legacy/` | ARCHIVED | Original version folder structure (pre-flattening) |

## Archive Backups

| File | Date | Notes |
|------|------|-------|
| `archive/20260314_174414.tar.gz` | 2026-03-14 | repo-prep compliance audit backup |
| `archive/20260221_132326.zip` | 2026-02-21 | Pre-design-system backup |
| `archive/ollama-wrangler_20260207_005752.zip` | 2026-02-07 | Initial flattening backup |

## Migration Notes

**2026-03-14**: repo-prep compliance audit (fix mode)
- Injected Linux Chromium flags into src/main.js (transparency, no-sandbox)
- Removed DevTools auto-open (manual Ctrl+Shift+I instead)
- Added --no-sandbox to package.json start/dev scripts
- Replaced run-source-mac.sh and run-source-windows.bat with full port-managed templates
- Synced AGENTS.md with CLAUDE.md
- Updated .nvmrc to Node 24 LTS
- Added tests/ directory with .gitkeep
- Removed .DS_Store and ._* macOS junk files
- Added ._* pattern to .gitignore
- Created docs/DOCUMENTATION_INDEX.md

**2026-02-07**: Repository structure flattened
- Moved `v1.0.0/*` contents to repository root
- Original `v1.0.0/` folder preserved in `legacy/`
- Git initialized with proper version control

## Version Control Philosophy

This repository uses git for version control. Historical versions are maintained through:
- **Git commits**: Complete history of all changes
- **Git tags**: Marked releases for easy reference
- **legacy/ folder**: Local backup of old folder structures (gitignored)

The active version always lives at the repository root for:
- Easy development and testing
- Simple build processes
- Clear deployment paths
- Unambiguous source location
