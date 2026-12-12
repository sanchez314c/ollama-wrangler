const { contextBridge, ipcRenderer } = require('electron');
const { detectWindowChrome } = require('./window-chrome');

// Expose protected methods for Ollama Wrangler
contextBridge.exposeInMainWorld('electronAPI', {
  // Window chrome: 'compositor' (Hyprland draws the edge) or 'app' (renderer draws
  // the shadow). Computed here because this preload is plain CommonJS, not bundled,
  // so process.env is a live read.
  windowChrome: detectWindowChrome(process.platform, process.env),
  platform: process.platform,
  // Ollama status
  checkOllama: () => ipcRenderer.invoke('check-ollama'),

  // Model management
  getModels: () => ipcRenderer.invoke('get-models'),
  getModelInfo: modelName => ipcRenderer.invoke('get-model-info', modelName),
  deleteModel: (modelName, source) => ipcRenderer.invoke('delete-model', modelName, source),
  getRunningModels: () => ipcRenderer.invoke('get-running-models'),

  // Ollama operations
  installToOllama: (ggufPath, modelName, options) =>
    ipcRenderer.invoke('install-to-ollama', ggufPath, modelName, options),
  runModel: modelName => ipcRenderer.invoke('run-model', modelName),
  stopModel: modelName => ipcRenderer.invoke('stop-model', modelName),
  pullOllamaModel: modelName => ipcRenderer.invoke('pull-ollama-model', modelName),

  // Downloads
  downloadHuggingFace: (url, quantization) =>
    ipcRenderer.invoke('download-huggingface', url, quantization),
  fullPipeline: (url, modelName, quantization, options) =>
    ipcRenderer.invoke('full-pipeline', url, modelName, quantization, options),

  // Quantization
  quantizeModel: (modelPath, quantization) =>
    ipcRenderer.invoke('quantize-model', modelPath, quantization),

  // System
  checkDependencies: () => ipcRenderer.invoke('check-dependencies'),
  selectLlamaCppPath: () => ipcRenderer.invoke('select-llamacpp-path'),
  openExternal: url => ipcRenderer.invoke('open-external', url),

  // Config
  getConfig: () => ipcRenderer.invoke('get-config'),
  updateConfig: (key, value) => ipcRenderer.invoke('update-config', key, value),

  // Window controls
  windowMinimize: () => ipcRenderer.invoke('window-minimize'),
  windowMaximize: () => ipcRenderer.invoke('window-maximize'),
  windowClose: () => ipcRenderer.invoke('window-close'),

  // Bounds for the app-drawn resize grab strips
  windowGetBounds: () => ipcRenderer.invoke('window-get-bounds'),
  windowSetBounds: bounds => ipcRenderer.invoke('window-set-bounds', bounds),

  // Event listeners — use removeAllListeners before re-registering to prevent
  // duplicate handler accumulation (listeners are registered once at startup).
  onDownloadProgress: callback => {
    ipcRenderer.removeAllListeners('download-progress');
    ipcRenderer.on('download-progress', (_event, data) => callback(data));
  },

  onDownloadPercentage: callback => {
    ipcRenderer.removeAllListeners('download-percentage');
    ipcRenderer.on('download-percentage', (_event, percentage) => callback(percentage));
  },

  onDownloadError: callback => {
    ipcRenderer.removeAllListeners('download-error');
    ipcRenderer.on('download-error', (_event, error) => callback(error));
  },

  onInstallProgress: callback => {
    ipcRenderer.removeAllListeners('install-progress');
    ipcRenderer.on('install-progress', (_event, data) => callback(data));
  },

  onPipelineStatus: callback => {
    ipcRenderer.removeAllListeners('pipeline-status');
    ipcRenderer.on('pipeline-status', (_event, status) => callback(status));
  },

  onQuantizeProgress: callback => {
    ipcRenderer.removeAllListeners('quantize-progress');
    ipcRenderer.on('quantize-progress', (_event, data) => callback(data));
  },

  onAppError: callback => {
    ipcRenderer.removeAllListeners('app-error');
    ipcRenderer.on('app-error', (_event, error) => callback(error));
  },

  // Version info for About modal
  getVersions: () => ({
    electron: process.versions.electron,
    node: process.versions.node,
    chrome: process.versions.chrome,
  }),
});
