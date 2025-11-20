# Contributing to Ollama Wrangler

Thanks for taking the time to contribute.

## How to contribute

### Reporting bugs

Check [existing issues](https://github.com/sanchez314c/ollama-wrangler/issues) first. If yours isn't there, open one with:

- A clear title
- Steps to reproduce
- What you expected vs what happened
- Your OS, Node.js version, and Ollama version
- Screenshots if helpful

### Suggesting features

Open a GitHub Issue with the `enhancement` label. Describe:

- What you want to do that you can't do now
- Why it would be useful
- Any rough ideas for how it might work

### Pull requests

1. Fork the repo and create a branch from `main`
2. Make your changes
3. Run `npm run lint` and `npm run format` to clean up
4. Make sure the app still runs with `npm start`
5. Submit the PR

## Development setup

```bash
git clone https://github.com/sanchez314c/ollama-wrangler.git
cd ollama-wrangler
npm install
npm start
```

You need Ollama installed and running (`ollama serve`) before launching the app.

See [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md) for the full environment setup.

## Code style

- JavaScript: ES6+, 2-space indentation, single quotes, semicolons
- Line length: 100 characters max
- Public functions get JSDoc comments
- `const` over `let`, no `var`
- Async/await over callbacks

Run `npm run lint` and `npm run format` before committing.

## Commit messages

Use conventional commits:

```
feat: add HuggingFace token support
fix: model list not refreshing after delete
docs: update quantization table
chore: bump electron to 39.1.0
```

Types: `feat`, `fix`, `docs`, `style`, `refactor`, `perf`, `test`, `chore`

## Project structure

```
src/
  main.js            - Electron main process, all IPC handlers, Ollama CLI integration
  preload.js         - Exposes window.electronAPI to renderer via contextBridge
  renderer.js        - UI logic, model management, notifications, webview handling
  index.html         - Single-page app with embedded HuggingFace and Ollama webviews
  webview-preload.js - Injected into embedded webviews for styling and navigation

scripts/
  download_hf.py     - HuggingFace downloader, GGUF detection, llama.cpp conversion

docs/                - Full documentation
resources/icons/     - App icons for all platforms
```

## Adding a new IPC handler

1. Add the handler in `src/main.js` with `ipcMain.handle('channel-name', async () => {})`
2. Expose it in `src/preload.js` via `contextBridge.exposeInMainWorld`
3. Call it from `src/renderer.js` via `window.electronAPI.yourMethod()`
4. Document it in `docs/API.md`

## Release process

1. Update version in `package.json`
2. Update `CHANGELOG.md`
3. Commit: `git commit -am "chore: release v1.x.x"`
4. Tag: `git tag v1.x.x && git push --tags`
5. GitHub Actions builds and creates the release

## Questions

Open an issue or a GitHub Discussion.
