const { app, BrowserWindow, ipcMain, shell, dialog, Menu } = require('electron');
const path = require('path');
const { spawn, exec } = require('child_process');
const fs = require('fs').promises;
const fsSync = require('fs');
const os = require('os');
const Store = require('electron-store').default || require('electron-store');

// ── Input sanitization helpers ──

/**
 * Validate an Ollama model name.
 * Ollama model names are: <namespace>/<name>:<tag> or <name>:<tag>
 * Only alphanumeric, hyphens, underscores, dots, colons, and forward-slash allowed.
 */
function isValidModelName(name) {
  if (!name || typeof name !== 'string') return false;
  if (name.length > 256) return false;
  return /^[a-zA-Z0-9._:/@-]+$/.test(name);
}

/**
 * Validate a quantization string.
 * Examples: Q4_K_M, F16, F32, Q8_0
 */
function isValidQuantization(q) {
  if (!q || typeof q !== 'string') return false;
  return /^[A-Z0-9_]+$/.test(q) && q.length <= 20;
}


/**
 * Resolve and validate a file path is inside the allowed base directory.
 * Prevents path traversal attacks.
 */
function safeResolvePath(basePath, userPath) {
  const resolved = path.resolve(userPath);
  const base = path.resolve(basePath);
  if (!resolved.startsWith(base + path.sep) && resolved !== base) {
    return null;
  }
  return resolved;
}

/**
 * Allowed config keys that the renderer may update.
 */
const ALLOWED_CONFIG_KEYS = new Set([
  'modelsDir',
  'llamaCppPath',
  'defaultQuant',
  'ollamaHost',
  'deleteAfterInstall',
]);

/**
 * Allowed URL protocols for open-external.
 */
const ALLOWED_URL_PROTOCOLS = new Set(['https:', 'http:']);

const store = new Store();

// ── Window chrome detection (Hyprland vs everything else) ──
const { detectWindowChrome, usesAppDrawnResize, needsX11ForAppResize } = require('./window-chrome');
const { HyprlandWindowControls, execFilePort } = require('./hyprland-window-controls');
const { sanitizeBounds } = require('./window-resize');

// Matches the MIN_SIZE clamp in the renderer's resize grab strips.
const MIN_WINDOW_SIZE = { width: 900, height: 600 };

const windowChrome = detectWindowChrome(process.platform, process.env);

// Native Wayland cannot move a window, so left/top app-drawn resize would fail.
// Linux desktops that need app-drawn resize (GNOME, KDE...) run through XWayland.
// Must run before app ready.
if (needsX11ForAppResize(process.platform, process.env)) {
  app.commandLine.appendSwitch('ozone-platform', 'x11');
}

// ── Platform-specific Chromium flags ──
// Must be set BEFORE app.ready — works in source AND packaged builds.
if (process.platform === 'linux') {
  // Required for transparent BrowserWindow on Linux compositors (X11/Wayland)
  app.commandLine.appendSwitch('enable-transparent-visuals');
  // Prevents transparency artifacts on some Linux DEs without disabling full GPU —
  // but on native Wayland (Hyprland) a hidden window with this switch never composites
  // a first frame, so `ready-to-show` never fires and the window never appears.
  // Skip it when the compositor draws the chrome; keep it everywhere else.
  if (windowChrome !== 'compositor') {
    app.commandLine.appendSwitch('disable-gpu-compositing');
  }
  // Electron sandbox fix — prevents "credentials.cc: Permission denied" crash on Linux
  // when kernel.unprivileged_userns_clone=0 (common on Ubuntu, Debian, Fedora)
  app.commandLine.appendSwitch('no-sandbox');
  // With GPU compositing on (Hyprland) the renderer needs POSIX shared memory; where
  // /dev/shm is restricted the renderer dies at startup and the window stays blank.
  app.commandLine.appendSwitch('disable-dev-shm-usage');
}

let mainWindow;
// Hyprland: Electron minimize/maximize are no-ops there; use the desktop's own commands.
const compositorWindowControls =
  windowChrome === 'compositor' ? new HyprlandWindowControls(execFilePort, process.pid) : null;
const activeDownloadProcesses = new Set();

// Detect Ollama models directory (env var > symlink > stored > default)
function getOllamaModelsDir() {
  // 1. Check OLLAMA_MODELS environment variable
  if (process.env.OLLAMA_MODELS) {
    return process.env.OLLAMA_MODELS;
  }

  // 2. Check if ~/.ollama/models is a symlink and resolve it
  const ollamaModelsPath = path.join(os.homedir(), '.ollama', 'models');
  try {
    const stats = fsSync.lstatSync(ollamaModelsPath);
    if (stats.isSymbolicLink()) {
      return fsSync.realpathSync(ollamaModelsPath);
    }
  } catch (e) {
    // Path doesn't exist or can't be read
  }

  // 3. Fall back to stored setting or default
  return store.get('modelsDir', path.join(os.homedir(), '.ollama-wrangler', 'models'));
}

// Configuration for Ollama Wrangler
const CONFIG = {
  workDir: path.join(os.homedir(), '.ollama-wrangler'),
  modelsDir: getOllamaModelsDir(),
  tempDir: path.join(os.homedir(), '.ollama-wrangler', 'temp'),
  llamaCppDir: store.get('llamaCppPath', path.join(os.homedir(), '.ollama-wrangler', 'llama.cpp')),
  defaultQuant: store.get('defaultQuant', 'F16'),
  ollamaHost: store.get('ollamaHost', 'http://localhost:11434'),
};

// Ensure directories exist
async function ensureDirectories() {
  await fs.mkdir(CONFIG.workDir, { recursive: true });
  await fs.mkdir(CONFIG.modelsDir, { recursive: true });
  await fs.mkdir(CONFIG.tempDir, { recursive: true });
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1300,
    height: 1250,
    minWidth: MIN_WINDOW_SIZE.width,
    minHeight: MIN_WINDOW_SIZE.height,
    show: false,
    frame: false,
    transparent: true,
    titleBarStyle: 'hiddenInset',
    // App-drawn chrome (Linux non-Hyprland, Windows): the system resize border sits
    // out in the transparent shadow margin, so the renderer's own grab strips on the
    // visible panel edge do the resizing instead. macOS and Hyprland keep system resize.
    resizable: !usesAppDrawnResize(process.platform, windowChrome),
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      // Sandboxed preloads cannot require local modules (window-chrome.js), and the
      // sandboxed renderer cannot create the shared memory the GPU path needs.
      sandbox: false,
      preload: path.join(__dirname, 'preload.js'),
      webviewTag: true,
    },
    backgroundColor: '#00000000',
    hasShadow: false,
    icon: path.join(__dirname, '..', 'resources', 'icons', 'icon.png'),
  });

  mainWindow.loadFile(path.join(__dirname, 'index.html'));

  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
  });

  mainWindow.on('closed', () => {
    cleanupAllProcesses();
    mainWindow = null;
  });

  mainWindow.webContents.on('crashed', (event, killed) => {
    if (!killed && mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.reload();
    }
  });

  mainWindow.webContents.on('unresponsive', () => {
    logError(new Error('Main window became unresponsive'));
  });

  // DevTools: open manually with Ctrl+Shift+I (Linux/Win) or Cmd+Option+I (macOS)
  // Do NOT auto-open — even in dev mode. Use keyboard shortcut when needed.
}

function cleanupAllProcesses() {
  for (const proc of activeDownloadProcesses) {
    try {
      if (!proc.killed) {
        proc.kill('SIGTERM');
      }
    } catch (e) {
      logError(e);
    }
  }
  activeDownloadProcesses.clear();
}

app.whenReady().then(async () => {
  // Hide the application menu bar
  Menu.setApplicationMenu(null);
  await ensureDirectories();
  createWindow();
});

function logError(error) {
  try {
    const errorLog = path.join(CONFIG.workDir, 'error.log');
    const timestamp = new Date().toISOString();
    const errorMessage = `[${timestamp}] ${error.stack || error.toString()}\n`;
    fsSync.appendFileSync(errorLog, errorMessage);
  } catch (e) {
    // Logging failed, ignore
  }
}

process.on('uncaughtException', error => {
  logError(error);
  if (mainWindow && !mainWindow.isDestroyed()) {
    try {
      mainWindow.webContents.send('app-error', error.message);
    } catch (_e) {
      // no-op: fire-and-forget, error is non-critical
    }
  }
  if (error.message.includes('FATAL')) {
    app.quit();
  }
});

process.on('unhandledRejection', (reason, _promise) => {
  logError(new Error(`Unhandled rejection: ${reason}`));
  if (mainWindow && !mainWindow.isDestroyed()) {
    try {
      mainWindow.webContents.send('app-error', reason.toString());
    } catch (_e) {
      // no-op: fire-and-forget, error is non-critical
    }
  }
});

app.on('window-all-closed', () => {
  cleanupAllProcesses();
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('before-quit', () => {
  cleanupAllProcesses();
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    createWindow();
  }
});

// ============================================
// OLLAMA INTEGRATION FUNCTIONS
// ============================================

// Check if Ollama is installed and running
async function checkOllama() {
  return new Promise(resolve => {
    exec('which ollama', (error, stdout) => {
      if (error) {
        resolve({ installed: false, running: false });
        return;
      }

      exec('ollama list', (error2, _stdout2) => {
        resolve({
          installed: true,
          running: !error2,
          path: stdout.trim(),
        });
      });
    });
  });
}

// Get list of models from Ollama
async function getOllamaModels() {
  return new Promise((resolve, reject) => {
    exec('ollama list', (error, stdout, _stderr) => {
      if (error) {
        reject(new Error('Failed to get Ollama models. Is Ollama running?'));
        return;
      }

      const lines = stdout.trim().split('\n');
      const models = [];

      // Skip header line
      for (let i = 1; i < lines.length; i++) {
        const line = lines[i].trim();
        if (!line) continue;

        const parts = line.split(/\s+/);
        if (parts.length >= 4) {
          const name = parts[0];
          const id = parts[1];
          const size = parts[2] + ' ' + parts[3];
          const modified = parts.slice(4).join(' ');

          models.push({
            name: name,
            id: id,
            size: size,
            modified: modified,
            source: 'ollama',
          });
        }
      }

      resolve(models);
    });
  });
}

// Get detailed info about a model
async function getModelInfo(modelName) {
  if (!isValidModelName(modelName)) {
    throw new Error('Invalid model name');
  }
  return new Promise((resolve, reject) => {
    const proc = spawn('ollama', ['show', modelName]);
    let stdout = '';
    let stderrOutput = '';
    proc.stdout.on('data', d => {
      stdout += d.toString();
    });
    proc.stderr.on('data', d => {
      stderrOutput += d.toString();
    });
    proc.on('close', code => {
      if (code !== 0) {
        reject(
          new Error(
            `Failed to get info for model: ${modelName}${stderrOutput ? ': ' + stderrOutput.trim() : ''}`
          )
        );
      } else {
        resolve(stdout);
      }
    });
    proc.on('error', err => reject(err));
  });
}

// Delete a model from Ollama
async function deleteOllamaModel(modelName) {
  if (!isValidModelName(modelName)) {
    throw new Error('Invalid model name');
  }
  return new Promise((resolve, reject) => {
    const proc = spawn('ollama', ['rm', modelName]);
    let stderrOutput = '';
    proc.stderr.on('data', d => {
      stderrOutput += d.toString();
    });
    proc.on('close', code => {
      if (code !== 0) {
        reject(
          new Error(
            `Failed to delete model: ${modelName}${stderrOutput ? ': ' + stderrOutput.trim() : ''}`
          )
        );
      } else {
        resolve({ success: true });
      }
    });
    proc.on('error', err => reject(err));
  });
}

// Allowed Modelfile PARAMETER keys (Ollama spec)
const ALLOWED_MODELFILE_PARAM_KEYS = new Set([
  'temperature',
  'top_p',
  'top_k',
  'num_ctx',
  'repeat_penalty',
  'repeat_last_n',
  'seed',
  'stop',
  'tfs_z',
  'num_predict',
  'mirostat',
  'mirostat_eta',
  'mirostat_tau',
  'num_thread',
]);

// Create Modelfile content
function generateModelfile(ggufPath, options = {}) {
  const { template = '', system = '', parameters = {} } = options;

  let modelfile = `FROM ${ggufPath}\n`;

  // Sanitize template/system: strip any triple-quote sequences to prevent
  // Modelfile context escape. These fields come from IPC — treat as untrusted.
  if (template && typeof template === 'string') {
    const safeTemplate = template.replace(/"""/g, '\'\'\'');
    modelfile += `\nTEMPLATE """${safeTemplate}"""\n`;
  }

  if (system && typeof system === 'string') {
    const safeSystem = system.replace(/"""/g, '\'\'\'');
    modelfile += `\nSYSTEM """${safeSystem}"""\n`;
  }

  // Add parameters — only allow known keys with numeric/string scalar values
  const defaultParams = {
    temperature: 0.7,
    top_p: 0.9,
    top_k: 40,
    num_ctx: 4096,
  };

  const userParams =
    parameters && typeof parameters === 'object' && !Array.isArray(parameters) ? parameters : {};

  const finalParams = { ...defaultParams, ...userParams };

  for (const [key, value] of Object.entries(finalParams)) {
    // Only write explicitly allowed parameter keys
    if (!ALLOWED_MODELFILE_PARAM_KEYS.has(key)) continue;
    // Only write scalar numeric or short string values (no injection vectors)
    if (typeof value !== 'number' && typeof value !== 'string') continue;
    const safeValue = String(value).replace(/[\n\r]/g, '').slice(0, 100);
    modelfile += `PARAMETER ${key} ${safeValue}\n`;
  }

  return modelfile;
}

// Create model in Ollama from GGUF
async function createOllamaModel(modelName, ggufPath, options = {}) {
  const modelfileContent = generateModelfile(ggufPath, options);
  const modelfilePath = path.join(CONFIG.tempDir, `Modelfile_${Date.now()}`);

  await fs.writeFile(modelfilePath, modelfileContent);

  return new Promise((resolve, reject) => {
    const createProcess = spawn('ollama', ['create', modelName, '-f', modelfilePath]);

    activeDownloadProcesses.add(createProcess);

    let output = '';
    let errorOutput = '';

    createProcess.stdout.on('data', data => {
      output += data.toString();
      if (mainWindow && !mainWindow.isDestroyed()) {
        try {
          mainWindow.webContents.send('install-progress', data.toString());
        } catch (_e) {
          // no-op: fire-and-forget, error is non-critical
        }
      }
    });

    createProcess.stderr.on('data', data => {
      errorOutput += data.toString();
      if (mainWindow && !mainWindow.isDestroyed()) {
        try {
          mainWindow.webContents.send('install-progress', data.toString());
        } catch (_e) {
          // no-op: fire-and-forget, error is non-critical
        }
      }
    });

    createProcess.on('close', async code => {
      activeDownloadProcesses.delete(createProcess);

      // Clean up Modelfile
      try {
        await fs.unlink(modelfilePath);
      } catch (_e) {
        // no-op: fire-and-forget, error is non-critical
      }

      if (code === 0) {
        resolve({ success: true, output });
      } else {
        reject(new Error(`Failed to create model: ${errorOutput || output}`));
      }
    });

    createProcess.on('error', error => {
      activeDownloadProcesses.delete(createProcess);
      reject(error);
    });
  });
}

// ============================================
// IPC HANDLERS
// ============================================

// Check Ollama status
ipcMain.handle('check-ollama', async () => {
  try {
    const status = await checkOllama();
    return { success: true, ...status };
  } catch (error) {
    logError(error);
    return { success: false, error: error.message };
  }
});

// Get all models (from Ollama + pending in work directory)
ipcMain.handle('get-models', async () => {
  try {
    const models = [];

    // Get Ollama models
    try {
      const ollamaModels = await getOllamaModels();
      models.push(...ollamaModels);
    } catch (e) {
      // Ollama might not be running
    }

    // Get pending GGUF files in work directory (not yet installed to Ollama)
    try {
      const files = await fs.readdir(CONFIG.modelsDir);
      for (const file of files) {
        if (file.endsWith('.gguf')) {
          const fullPath = path.join(CONFIG.modelsDir, file);
          const stats = await fs.stat(fullPath);
          const size = (stats.size / (1024 * 1024 * 1024)).toFixed(2);

          const quantMatch = file.match(/[QF]\d+_[A-Z0-9_]+/);
          const quantType = quantMatch ? quantMatch[0] : 'GGUF';

          models.push({
            name: file,
            path: fullPath,
            size: `${size} GB`,
            type: quantType,
            source: 'pending',
            canInstall: true,
          });
        }
      }
    } catch (_e) {
      // no-op: fire-and-forget, error is non-critical
    }

    // Sort models alphabetically by name (case-insensitive)
    models.sort((a, b) => a.name.toLowerCase().localeCompare(b.name.toLowerCase()));

    return { success: true, models };
  } catch (error) {
    logError(error);
    return { success: true, models: [] };
  }
});

// Get model info
ipcMain.handle('get-model-info', async (event, modelName) => {
  try {
    const info = await getModelInfo(modelName);
    return { success: true, info };
  } catch (error) {
    logError(error);
    return { success: false, error: error.message };
  }
});

// Delete model from Ollama or pending directory
ipcMain.handle('delete-model', async (event, modelName, source) => {
  try {
    if (source === 'ollama') {
      if (!isValidModelName(modelName)) {
        return { success: false, error: 'Invalid model name' };
      }
      await deleteOllamaModel(modelName);
    } else if (source === 'pending') {
      // Validate path is within the allowed models directory to prevent traversal
      const safePath = safeResolvePath(CONFIG.modelsDir, modelName);
      if (!safePath) {
        return { success: false, error: 'Invalid file path: outside models directory' };
      }
      // Must end in .gguf
      if (!safePath.endsWith('.gguf')) {
        return { success: false, error: 'Invalid file type' };
      }
      await fs.unlink(safePath);
    }
    return { success: true };
  } catch (error) {
    logError(error);
    return { success: false, error: error.message };
  }
});

// Install GGUF to Ollama
ipcMain.handle('install-to-ollama', async (event, ggufPath, modelName, options = {}) => {
  try {
    // Validate and confine the GGUF path to the models directory
    const safePath = safeResolvePath(CONFIG.modelsDir, ggufPath);
    if (!safePath) {
      return { success: false, error: 'Invalid GGUF path: outside models directory' };
    }
    if (!safePath.endsWith('.gguf')) {
      return { success: false, error: 'Invalid file type: must be a .gguf file' };
    }

    // Derive model name from filename if not provided
    if (!modelName) {
      const basename = path.basename(safePath, '.gguf');
      modelName = basename
        .toLowerCase()
        .replace(/[^a-z0-9-]/g, '-')
        .replace(/-+/g, '-');
    } else {
      // Sanitize provided model name
      modelName = modelName
        .toLowerCase()
        .replace(/[^a-z0-9-:./@_]/g, '-')
        .replace(/-+/g, '-');
    }

    if (!isValidModelName(modelName)) {
      return { success: false, error: 'Invalid model name after sanitization' };
    }

    await createOllamaModel(modelName, safePath, options);

    // Optionally delete the GGUF after successful install
    const deleteAfterInstall = store.get('deleteAfterInstall', false);
    if (deleteAfterInstall) {
      try {
        await fs.unlink(safePath);
      } catch (e) {
        logError(e);
      }
    }

    return { success: true, modelName };
  } catch (error) {
    logError(error);
    return { success: false, error: error.message };
  }
});

// Download from HuggingFace
ipcMain.handle('download-huggingface', async (event, url, quantization) => {
  try {
    // Validate URL
    if (!url || typeof url !== 'string') {
      return { success: false, error: 'Invalid URL' };
    }
    let parsedUrl;
    try {
      parsedUrl = new URL(url);
    } catch {
      return { success: false, error: 'Malformed URL' };
    }
    if (parsedUrl.hostname !== 'huggingface.co') {
      return { success: false, error: 'URL must be from huggingface.co' };
    }

    // Validate quantization
    const quant =
      quantization && isValidQuantization(quantization) ? quantization : CONFIG.defaultQuant;

    const cleanUrl = url.split('?')[0];
    const modelId = cleanUrl.replace('https://huggingface.co/', '');

    return new Promise((resolve, _reject) => {
      const scriptPath = app.isPackaged
        ? path.join(process.resourcesPath, 'scripts', 'download_hf.py')
        : path.join(__dirname, '..', 'scripts', 'download_hf.py');

      const downloadProcess = spawn('python3', [scriptPath, modelId, CONFIG.modelsDir, quant]);

      activeDownloadProcesses.add(downloadProcess);

      let errorBuffer = '';

      downloadProcess.stdout.on('data', data => {
        const message = data.toString();
        if (mainWindow && !mainWindow.isDestroyed()) {
          try {
            mainWindow.webContents.send('download-progress', message);
          } catch (_e) {
            // no-op: fire-and-forget, error is non-critical
          }
        }

        if (message.includes('Error:')) {
          errorBuffer += message;
        }

        const progressMatch = message.match(/(\d+)%/);
        if (progressMatch && mainWindow && !mainWindow.isDestroyed()) {
          try {
            mainWindow.webContents.send('download-percentage', parseInt(progressMatch[1]));
          } catch (_e) {
            // no-op: fire-and-forget, error is non-critical
          }
        }
      });

      downloadProcess.stderr.on('data', data => {
        const errorMsg = data.toString();
        errorBuffer += errorMsg;

        if (
          errorMsg.includes('Error:') ||
          errorMsg.includes('Exception:') ||
          errorMsg.includes('Failed:')
        ) {
          const cleanError = errorMsg
            .replace(/.*Error:\s*/g, '')
            .replace(/.*Exception:\s*/g, '')
            .replace(/.*Failed:\s*/g, '')
            .split('\n')[0]
            .trim();

          if (cleanError && mainWindow && !mainWindow.isDestroyed()) {
            try {
              mainWindow.webContents.send('download-error', cleanError);
            } catch (_e) {
              // no-op: fire-and-forget, error is non-critical
            }
          }
        }
      });

      downloadProcess.on('close', async code => {
        activeDownloadProcesses.delete(downloadProcess);

        if (code === 0) {
          resolve({ success: true });
        } else {
          let errorMessage = `Download failed (exit code ${code})`;

          if (errorBuffer.includes('llama.cpp not found')) {
            errorMessage =
              'llama.cpp installation not found. Please install llama.cpp for model conversion.';
          } else if (errorBuffer.includes('No compatible GGUF files')) {
            errorMessage = 'No compatible pre-quantized GGUF files found. Will attempt to convert.';
          } else if (errorBuffer.includes('pip install')) {
            errorMessage =
              'Python dependencies are missing. Please install: pip install huggingface-hub tqdm';
          } else if (errorBuffer) {
            errorMessage = `Download failed: ${errorBuffer.slice(0, 200)}`;
          }

          resolve({ success: false, error: errorMessage });
        }
      });

      downloadProcess.on('error', error => {
        activeDownloadProcesses.delete(downloadProcess);
        resolve({ success: false, error: `Failed to start download: ${error.message}` });
      });
    });
  } catch (error) {
    logError(error);
    return { success: false, error: error.message };
  }
});

// Full pipeline: Download from HF → Install to Ollama
ipcMain.handle('full-pipeline', async (event, url, modelName, quantization, options = {}) => {
  try {
    // Validate URL
    if (!url || typeof url !== 'string') {
      return { success: false, error: 'Invalid URL' };
    }
    let parsedUrl;
    try {
      parsedUrl = new URL(url);
    } catch {
      return { success: false, error: 'Malformed URL' };
    }
    if (parsedUrl.hostname !== 'huggingface.co') {
      return { success: false, error: 'URL must be from huggingface.co' };
    }

    // Validate and sanitize model name if provided
    if (modelName) {
      modelName = modelName
        .toLowerCase()
        .replace(/[^a-z0-9-:./@_]/g, '-')
        .replace(/-+/g, '-');
      if (!isValidModelName(modelName)) {
        return { success: false, error: 'Invalid model name' };
      }
    }

    // Validate quantization
    const quant =
      quantization && isValidQuantization(quantization) ? quantization : CONFIG.defaultQuant;

    // Step 1: Download and quantize
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('pipeline-status', 'Downloading and converting model...');
    }

    const cleanUrl = url.split('?')[0];
    const modelId = cleanUrl.replace('https://huggingface.co/', '');

    // Download
    const downloadResult = await new Promise((resolve, _reject) => {
      const scriptPath = app.isPackaged
        ? path.join(process.resourcesPath, 'scripts', 'download_hf.py')
        : path.join(__dirname, '..', 'scripts', 'download_hf.py');

      const downloadProcess = spawn('python3', [scriptPath, modelId, CONFIG.modelsDir, quant]);
      activeDownloadProcesses.add(downloadProcess);

      let errorBuffer = '';

      downloadProcess.stdout.on('data', data => {
        const message = data.toString();
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send('download-progress', message);
        }
      });

      downloadProcess.stderr.on('data', data => {
        errorBuffer += data.toString();
      });

      downloadProcess.on('close', code => {
        activeDownloadProcesses.delete(downloadProcess);
        if (code === 0) {
          resolve({ success: true });
        } else {
          resolve({ success: false, error: errorBuffer });
        }
      });

      downloadProcess.on('error', error => {
        activeDownloadProcesses.delete(downloadProcess);
        resolve({ success: false, error: error.message });
      });
    });

    if (!downloadResult.success) {
      throw new Error(downloadResult.error || 'Download failed');
    }

    // Step 2: Find the downloaded GGUF
    const files = await fs.readdir(CONFIG.modelsDir);
    const ggufFiles = files
      .filter(f => f.endsWith('.gguf'))
      .sort((a, b) => {
        const statA = fsSync.statSync(path.join(CONFIG.modelsDir, a));
        const statB = fsSync.statSync(path.join(CONFIG.modelsDir, b));
        return statB.mtime - statA.mtime;
      });

    if (ggufFiles.length === 0) {
      throw new Error('No GGUF file found after download');
    }

    const ggufPath = path.join(CONFIG.modelsDir, ggufFiles[0]);

    // Step 3: Install to Ollama
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('pipeline-status', 'Installing to Ollama...');
    }

    // Derive model name if not provided
    if (!modelName) {
      const basename = path.basename(ggufPath, '.gguf');
      modelName = basename
        .toLowerCase()
        .replace(/[^a-z0-9-]/g, '-')
        .replace(/-+/g, '-');
    }

    await createOllamaModel(modelName, ggufPath, options);

    // Step 4: Cleanup — default false to match install-to-ollama and get-config behavior
    const deleteAfterInstall = store.get('deleteAfterInstall', false);
    if (deleteAfterInstall) {
      try {
        await fs.unlink(ggufPath);
      } catch (_e) {
        // no-op: fire-and-forget, error is non-critical
      }
    }

    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('pipeline-status', 'Complete!');
    }

    return { success: true, modelName };
  } catch (error) {
    logError(error);
    return { success: false, error: error.message };
  }
});

// Check dependencies
ipcMain.handle('check-dependencies', async () => {
  try {
    const checks = {
      ollama: false,
      ollamaRunning: false,
      llamaCpp: false,
      llamaCppPath: CONFIG.llamaCppDir,
      python: false,
    };

    // Check Ollama
    const ollamaStatus = await checkOllama();
    checks.ollama = ollamaStatus.installed;
    checks.ollamaRunning = ollamaStatus.running;

    // Check llama.cpp (needed for quantization)
    const llamaCppPaths = [
      CONFIG.llamaCppDir,
      path.join(os.homedir(), 'llama.cpp'),
      path.join(os.homedir(), '.METALlama.cpp'),
      '/usr/local/llama.cpp',
    ];

    for (const checkPath of llamaCppPaths) {
      try {
        await fs.access(path.join(checkPath, 'build', 'bin', 'llama-quantize'));
        checks.llamaCpp = true;
        checks.llamaCppPath = checkPath;
        break;
      } catch (_e) {
        // no-op: path or file does not exist
      }
    }

    // Check Python
    await new Promise(resolve => {
      exec('which python3', error => {
        checks.python = !error;
        resolve();
      });
    });

    return { success: true, checks };
  } catch (error) {
    logError(error);
    return { success: false, error: error.message };
  }
});

// Select llama.cpp path
ipcMain.handle('select-llamacpp-path', async () => {
  try {
    const result = await dialog.showOpenDialog(mainWindow, {
      properties: ['openDirectory'],
      title: 'Select llama.cpp Directory',
      message: 'Select the directory containing llama.cpp (needed for quantization)',
      buttonLabel: 'Select Directory',
    });

    if (!result.canceled && result.filePaths.length > 0) {
      const selectedPath = result.filePaths[0];

      const possibleQuantizePaths = [
        path.join(selectedPath, 'build', 'bin', 'llama-quantize'),
        path.join(selectedPath, 'llama-quantize'),
        path.join(selectedPath, 'quantize'),
      ];

      let foundQuantize = false;
      for (const quantizePath of possibleQuantizePaths) {
        try {
          await fs.access(quantizePath);
          foundQuantize = true;
          break;
        } catch (_e) {
          // no-op: path or file does not exist
        }
      }

      if (foundQuantize) {
        store.set('llamaCppPath', selectedPath);
        CONFIG.llamaCppDir = selectedPath;
        return { success: true, path: selectedPath };
      } else {
        return {
          success: false,
          error:
            'Selected directory does not contain llama-quantize. Please build llama.cpp first.',
        };
      }
    }

    return { success: false, error: 'No directory selected' };
  } catch (error) {
    logError(error);
    return { success: false, error: error.message };
  }
});

// Open external URL
ipcMain.handle('open-external', async (event, url) => {
  try {
    let parsedUrl;
    try {
      parsedUrl = new URL(url);
    } catch {
      return;
    }
    if (!ALLOWED_URL_PROTOCOLS.has(parsedUrl.protocol)) {
      return;
    }
    shell.openExternal(url);
  } catch (error) {
    logError(error);
  }
});

// Get config
ipcMain.handle('get-config', async () => {
  return {
    success: true,
    config: {
      workDir: CONFIG.workDir,
      modelsDir: CONFIG.modelsDir,
      llamaCppDir: CONFIG.llamaCppDir,
      defaultQuant: CONFIG.defaultQuant,
      ollamaHost: CONFIG.ollamaHost,
      deleteAfterInstall: store.get('deleteAfterInstall', false),
    },
  };
});

// Update config
ipcMain.handle('update-config', async (event, key, value) => {
  try {
    if (!ALLOWED_CONFIG_KEYS.has(key)) {
      return { success: false, error: 'Invalid config key' };
    }
    store.set(key, value);
    if (CONFIG[key] !== undefined) {
      CONFIG[key] = value;
    }
    return { success: true };
  } catch (error) {
    logError(error);
    return { success: false, error: error.message };
  }
});

// Quantize existing model
ipcMain.handle('quantize-model', async (event, modelPath, quantization) => {
  try {
    // Validate inputs before touching the filesystem
    if (!isValidQuantization(quantization)) {
      return { success: false, error: 'Invalid quantization type' };
    }
    const safeModelPath = safeResolvePath(CONFIG.modelsDir, modelPath);
    if (!safeModelPath) {
      return { success: false, error: 'Invalid model path: outside models directory' };
    }
    if (!safeModelPath.endsWith('.gguf')) {
      return { success: false, error: 'Invalid file type: must be a .gguf file' };
    }

    const possiblePaths = [
      path.join(CONFIG.llamaCppDir, 'build', 'bin', 'llama-quantize'),
      path.join(CONFIG.llamaCppDir, 'llama-quantize'),
      path.join(CONFIG.llamaCppDir, 'quantize'),
    ];

    let quantizePath = null;
    for (const p of possiblePaths) {
      try {
        await fs.access(p);
        quantizePath = p;
        break;
      } catch (_e) {
        // no-op: path or file does not exist
      }
    }

    if (!quantizePath) {
      return {
        success: false,
        error: 'llama-quantize not found. Please ensure llama.cpp is properly installed.',
      };
    }

    const modelDir = path.dirname(safeModelPath);
    const modelName = path.basename(safeModelPath, '.gguf');
    const cleanName = modelName.replace(/-[QF]\d+_[A-Z0-9_]+$/, '');
    const outputPath = path.join(modelDir, `${cleanName}-${quantization}.gguf`);

    try {
      await fs.access(outputPath);
      return { success: false, error: `Model with ${quantization} quantization already exists` };
    } catch (_e) {
      // no-op: file does not exist, proceed with quantization
    }

    return new Promise(resolve => {
      const args = [safeModelPath, outputPath, quantization];

      const env = Object.assign({}, process.env);
      if (process.platform === 'darwin') {
        env.DYLD_LIBRARY_PATH = path.join(path.dirname(quantizePath), '..');
      } else if (process.platform === 'linux') {
        env.LD_LIBRARY_PATH = path.join(path.dirname(quantizePath), '..');
      }

      const quantizeProcess = spawn(quantizePath, args, { env });

      activeDownloadProcesses.add(quantizeProcess);

      let output = '';
      let errorOutput = '';

      quantizeProcess.stdout.on('data', data => {
        output += data.toString();
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send('quantize-progress', data.toString());
        }
      });

      quantizeProcess.stderr.on('data', data => {
        errorOutput += data.toString();
      });

      quantizeProcess.on('close', async code => {
        activeDownloadProcesses.delete(quantizeProcess);

        if (code === 0) {
          try {
            await fs.access(outputPath);
            resolve({ success: true, outputPath });
          } catch (error) {
            resolve({ success: false, error: 'Quantization completed but output file not found' });
          }
        } else {
          const errorMsg = errorOutput || output || 'Unknown error';
          resolve({ success: false, error: `Quantization failed: ${errorMsg}` });
        }
      });

      quantizeProcess.on('error', error => {
        activeDownloadProcesses.delete(quantizeProcess);
        resolve({ success: false, error: `Failed to start quantization: ${error.message}` });
      });
    });
  } catch (error) {
    logError(error);
    return { success: false, error: error.message };
  }
});

// Run model in Ollama (load it)
ipcMain.handle('run-model', async (event, modelName) => {
  try {
    if (!isValidModelName(modelName)) {
      return { success: false, error: 'Invalid model name' };
    }
    return new Promise(resolve => {
      // Use ollama run in a way that just loads the model
      const runProcess = spawn('ollama', ['run', modelName], {
        stdio: ['pipe', 'pipe', 'pipe'],
      });

      // Track the process for cleanup
      activeDownloadProcesses.add(runProcess);

      // Send empty input to just load the model
      runProcess.stdin.write('\n');
      runProcess.stdin.end();

      runProcess.on('close', () => {
        activeDownloadProcesses.delete(runProcess);
      });

      runProcess.on('error', err => {
        activeDownloadProcesses.delete(runProcess);
        logError(err);
      });

      // Terminate the interactive run session after load window; model stays loaded in daemon
      setTimeout(() => {
        activeDownloadProcesses.delete(runProcess);
        if (!runProcess.killed) {
          try {
            runProcess.kill('SIGTERM');
          } catch (_e) {
            // no-op: process may have already exited
          }
        }
        resolve({ success: true });
      }, 2000);
    });
  } catch (error) {
    logError(error);
    return { success: false, error: error.message };
  }
});

// Stop model
ipcMain.handle('stop-model', async (event, modelName) => {
  try {
    if (!isValidModelName(modelName)) {
      return { success: false, error: 'Invalid model name' };
    }
    return new Promise(resolve => {
      const proc = spawn('ollama', ['stop', modelName]);
      proc.on('close', code => resolve({ success: code === 0 }));
      proc.on('error', err => {
        logError(err);
        resolve({ success: false, error: err.message });
      });
    });
  } catch (error) {
    logError(error);
    return { success: false, error: error.message };
  }
});

// Pull model directly from Ollama registry
ipcMain.handle('pull-ollama-model', async (event, modelName) => {
  try {
    if (!isValidModelName(modelName)) {
      return { success: false, error: 'Invalid model name' };
    }
    return new Promise((resolve, _reject) => {
      const pullProcess = spawn('ollama', ['pull', modelName]);

      activeDownloadProcesses.add(pullProcess);

      pullProcess.stdout.on('data', data => {
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send('download-progress', data.toString());
        }
      });

      pullProcess.stderr.on('data', data => {
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send('download-progress', data.toString());
        }
      });

      pullProcess.on('close', code => {
        activeDownloadProcesses.delete(pullProcess);
        if (code === 0) {
          resolve({ success: true });
        } else {
          resolve({ success: false, error: 'Failed to pull model from Ollama' });
        }
      });

      pullProcess.on('error', error => {
        activeDownloadProcesses.delete(pullProcess);
        resolve({ success: false, error: error.message });
      });
    });
  } catch (error) {
    logError(error);
    return { success: false, error: error.message };
  }
});

// Window controls (IPC — wired to title bar buttons)
ipcMain.handle('window-minimize', async () => {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  // Hyprland: Electron minimize() is a no-op; ask the desktop instead, matching
  // this app's own window by pid. Fall back to Electron on failure.
  if (compositorWindowControls && (await compositorWindowControls.minimize().catch(() => false))) {
    return;
  }
  mainWindow.minimize();
});

ipcMain.handle('window-maximize', async () => {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  // Hyprland: app maximize requests are suppressed (e.g. Omarchy); use the desktop's
  // own fullscreen/maximize toggle instead. Fall back to Electron on failure.
  if (
    compositorWindowControls &&
    (await compositorWindowControls.toggleMaximize().catch(() => false))
  ) {
    return;
  }
  if (mainWindow.isMaximized()) {
    mainWindow.unmaximize();
  } else {
    mainWindow.maximize();
  }
});

ipcMain.handle('window-close', () => {
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.close();
});

// Bounds for the renderer's app-drawn resize grab strips (see window-resize.js).
ipcMain.handle('window-get-bounds', () => {
  if (!mainWindow || mainWindow.isDestroyed()) return null;
  return mainWindow.getBounds();
});

ipcMain.handle('window-set-bounds', (_event, bounds) => {
  if (!mainWindow || mainWindow.isDestroyed()) return { success: false };
  // Bounds come from the renderer — validate and clamp before applying.
  const safe = sanitizeBounds(bounds, MIN_WINDOW_SIZE);
  if (!safe) return { success: false, error: 'invalid bounds' };
  mainWindow.setBounds(safe);
  return { success: true };
});

// Get running models
ipcMain.handle('get-running-models', async () => {
  try {
    return new Promise(resolve => {
      exec('ollama ps', (error, stdout, _stderr) => {
        if (error) {
          resolve({ success: true, models: [] });
          return;
        }

        const lines = stdout.trim().split('\n');
        const models = [];

        for (let i = 1; i < lines.length; i++) {
          const line = lines[i].trim();
          if (!line) continue;

          const parts = line.split(/\s+/);
          if (parts.length >= 1) {
            models.push({
              name: parts[0],
              size: parts[1] || '',
              processor: parts[2] || '',
              until: parts.slice(3).join(' '),
            });
          }
        }

        resolve({ success: true, models });
      });
    });
  } catch (error) {
    logError(error);
    return { success: false, error: error.message, models: [] };
  }
});
