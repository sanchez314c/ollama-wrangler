// ── Security: HTML escape helper (prevents XSS in dynamic content) ──
function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#x27;');
}

let ollamaModels = [];
let runningModels = [];
let isShuttingDown = false;
let ollamaRunning = false;

// ── Window chrome mode ──
// Hyprland ('compositor'): the window IS the panel — drop the transparent margin
// and CSS shadow so the compositor-drawn edge is the visible edge.
if (window.electronAPI && window.electronAPI.windowChrome === 'compositor') {
  document.documentElement.classList.add('compositor-chrome');
}

// ── App-drawn resize grab strips ──
// In 'app' chrome mode the real window edge sits out in the transparent shadow
// margin, so these strips on the visible panel edge do the resizing (IPC below).
(() => {
  // Must match the body padding (shadow margin) in index.html.
  const PANEL_INSET = 40;
  const EDGE = 8;
  const CORNER = 18;
  const MIN_SIZE = { width: 900, height: 600 };
  const api = window.electronAPI;
  if (!api) return;
  // Only where the app draws its own resize (Linux non-Hyprland, Windows);
  // macOS and Hyprland keep native resize.
  const appDrawnResize =
    api.windowChrome === 'app' && (api.platform === 'linux' || api.platform === 'win32');
  if (!appDrawnResize) return;

  const edges = [
    'top',
    'right',
    'bottom',
    'left',
    'top-left',
    'top-right',
    'bottom-left',
    'bottom-right',
  ];

  function placement(edge) {
    const near = PANEL_INSET - EDGE / 2;
    const cornerNear = PANEL_INSET - CORNER / 2;
    switch (edge) {
      case 'top':
        return { top: near, left: PANEL_INSET + CORNER / 2, right: PANEL_INSET + CORNER / 2, height: EDGE };
      case 'bottom':
        return { bottom: near, left: PANEL_INSET + CORNER / 2, right: PANEL_INSET + CORNER / 2, height: EDGE };
      case 'left':
        return { left: near, top: PANEL_INSET + CORNER / 2, bottom: PANEL_INSET + CORNER / 2, width: EDGE };
      case 'right':
        return { right: near, top: PANEL_INSET + CORNER / 2, bottom: PANEL_INSET + CORNER / 2, width: EDGE };
      case 'top-left':
        return { top: cornerNear, left: cornerNear, width: CORNER, height: CORNER };
      case 'top-right':
        return { top: cornerNear, right: cornerNear, width: CORNER, height: CORNER };
      case 'bottom-left':
        return { bottom: cornerNear, left: cornerNear, width: CORNER, height: CORNER };
      case 'bottom-right':
        return { bottom: cornerNear, right: cornerNear, width: CORNER, height: CORNER };
    }
  }

  // New bounds after dragging `edge` by (dx, dy) from `start`, min size respected.
  // Mirrors src/window-resize.js (renderer has no require, so local copy).
  function resizedBounds(start, edge, dx, dy) {
    let { x, y, width, height } = start;
    if (edge.includes('right')) width = Math.max(MIN_SIZE.width, start.width + dx);
    if (edge.includes('bottom')) height = Math.max(MIN_SIZE.height, start.height + dy);
    if (edge.includes('left')) {
      width = Math.max(MIN_SIZE.width, start.width - dx);
      x = start.x + start.width - width;
    }
    if (edge.includes('top')) {
      height = Math.max(MIN_SIZE.height, start.height - dy);
      y = start.y + start.height - height;
    }
    return { x, y, width, height };
  }

  let drag = null;

  for (const edge of edges) {
    const handle = document.createElement('div');
    handle.className = 'resize-handle';
    handle.dataset.edge = edge;
    Object.assign(handle.style, placement(edge));
    handle.addEventListener('pointerdown', event => {
      if (event.button !== 0) return;
      event.preventDefault();
      handle.setPointerCapture(event.pointerId);
      const state = {
        edge,
        startX: event.screenX,
        startY: event.screenY,
        start: null,
        frame: null,
        lastX: event.screenX,
        lastY: event.screenY,
      };
      drag = state;
      api.windowGetBounds().then(bounds => {
        if (drag === state) state.start = bounds;
      });
    });
    handle.addEventListener('pointermove', event => {
      if (!drag) return;
      drag.lastX = event.screenX;
      drag.lastY = event.screenY;
      if (drag.frame !== null || !drag.start) return;
      drag.frame = requestAnimationFrame(() => {
        drag.frame = null;
        if (!drag || !drag.start) return;
        const next = resizedBounds(
          drag.start,
          drag.edge,
          drag.lastX - drag.startX,
          drag.lastY - drag.startY
        );
        api.windowSetBounds(next);
      });
    });
    const endDrag = event => {
      if (drag && drag.frame !== null) cancelAnimationFrame(drag.frame);
      drag = null;
      if (handle.hasPointerCapture(event.pointerId)) {
        handle.releasePointerCapture(event.pointerId);
      }
    };
    handle.addEventListener('pointerup', endDrag);
    handle.addEventListener('pointercancel', endDrag);
    document.body.appendChild(handle);
  }
})();

// Initialize
document.addEventListener('DOMContentLoaded', async () => {
  try {
    await checkOllamaStatus();
    await refreshModels();
    setupWebviewListeners();
    setupEventListeners();
    updateStats();
  } catch (error) {
    console.error('Initialization error:', error);
  }
});

// Handle window unload
window.addEventListener('beforeunload', () => {
  isShuttingDown = true;
});

// Setup event listeners
function setupEventListeners() {
  // Listen for download progress
  window.electronAPI.onDownloadProgress(message => {
    if (!isShuttingDown) {
      updateLoadingText(message);
    }
  });

  window.electronAPI.onDownloadPercentage(percentage => {
    if (!isShuttingDown) {
      updateProgress(percentage);
    }
  });

  window.electronAPI.onDownloadError(error => {
    if (!isShuttingDown) {
      hideLoading();
      showError('Download failed: ' + error);
    }
  });

  window.electronAPI.onInstallProgress(message => {
    if (!isShuttingDown) {
      updateLoadingText(message);
    }
  });

  window.electronAPI.onPipelineStatus(status => {
    if (!isShuttingDown) {
      updateLoadingText(status);
    }
  });

  window.electronAPI.onQuantizeProgress(message => {
    if (!isShuttingDown) {
      updateLoadingText(message);
    }
  });

  window.electronAPI.onAppError(error => {
    if (!isShuttingDown) {
      showError('Application error: ' + error);
    }
  });
}

// Update stats display (gauges and utilization bars)
function updateStats() {
  const modelCount = ollamaModels.length;
  const runningCount = runningModels.length;

  // Update model count gauge
  const modelCountEl = document.getElementById('modelCount');
  const modelCountGaugeEl = document.getElementById('modelCountGauge');
  const modelGauge = document.getElementById('modelGauge');
  if (modelCountEl) modelCountEl.textContent = modelCount + ' installed';
  if (modelCountGaugeEl) modelCountGaugeEl.textContent = modelCount;
  if (modelGauge) {
    const maxModels = Math.max(20, modelCount);
    const percentage = (modelCount / maxModels) * 100;
    const circumference = 2 * Math.PI * 36;
    const offset = circumference - (percentage / 100) * circumference;
    modelGauge.style.strokeDasharray = circumference;
    modelGauge.style.strokeDashoffset = offset;
  }

  // Update running count gauge
  const runningCountEl = document.getElementById('runningCount');
  const runningCountGaugeEl = document.getElementById('runningCountGauge');
  const runningGauge = document.getElementById('runningGauge');
  const runningBar = document.getElementById('runningBar');
  const runningProcessorText = document.getElementById('runningProcessorText');
  if (runningCountEl) runningCountEl.textContent = runningCount + ' active';
  if (runningCountGaugeEl) runningCountGaugeEl.textContent = runningCount;
  if (runningGauge) {
    const maxRunning = Math.max(5, runningCount);
    const percentage = (runningCount / maxRunning) * 100;
    const circumference = 2 * Math.PI * 36;
    const offset = circumference - (percentage / 100) * circumference;
    runningGauge.style.strokeDasharray = circumference;
    runningGauge.style.strokeDashoffset = offset;
  }
  if (runningBar) {
    const barPercent = Math.min((runningCount / Math.max(5, runningCount)) * 100, 100);
    runningBar.style.width = (runningCount > 0 ? Math.max(barPercent, 8) : 0) + '%';
  }
  if (runningProcessorText && runningModels.length > 0) {
    const processors = runningModels.map(m => m.processor).filter(Boolean);
    runningProcessorText.textContent = processors.length > 0 ? processors[0] : 'GPU/CPU';
  }

  // Calculate total storage used by models
  let totalGB = 0;
  for (const model of ollamaModels) {
    if (model.size) {
      const match = model.size.match(/([\d.]+)\s*(GB|MB|KB)/i);
      if (match) {
        const val = parseFloat(match[1]);
        const unit = match[2].toUpperCase();
        if (unit === 'GB') totalGB += val;
        else if (unit === 'MB') totalGB += val / 1024;
        else if (unit === 'KB') totalGB += val / (1024 * 1024);
      }
    }
  }

  const storageTotalText = document.getElementById('storageTotalText');
  const storageUsageText = document.getElementById('storageUsageText');
  const storageBar = document.getElementById('storageBar');
  const storageIndicator = document.getElementById('storageIndicator');

  if (storageTotalText) {
    if (totalGB >= 1) {
      storageTotalText.textContent = totalGB.toFixed(1) + ' GB used';
    } else if (totalGB > 0) {
      storageTotalText.textContent = (totalGB * 1024).toFixed(0) + ' MB used';
    } else {
      storageTotalText.textContent = 'Empty';
    }
  }

  if (storageUsageText) {
    storageUsageText.textContent =
      totalGB >= 1
        ? totalGB.toFixed(1) + ' GB'
        : totalGB > 0
          ? (totalGB * 1024).toFixed(0) + ' MB'
          : '0 GB';
  }

  // Estimate bar fill (assume 500GB as reasonable max for visual)
  const storagePercent = Math.min((totalGB / 500) * 100, 100);
  if (storageBar) storageBar.style.width = Math.max(storagePercent, totalGB > 0 ? 3 : 0) + '%';
  if (storageIndicator) {
    if (totalGB > 400) storageIndicator.classList.add('warning');
    else storageIndicator.classList.remove('warning');
  }

  // Update status bar
  updateStatusBar();
}

// Check Ollama status
async function checkOllamaStatus() {
  try {
    const result = await window.electronAPI.checkOllama();
    if (result.success) {
      ollamaRunning = result.running;
      updateStatus(result.running, result.running ? 'Ollama Running' : 'Ollama Not Running');

      const warningBanner = document.getElementById('warningBanner');
      if (warningBanner) {
        warningBanner.classList.toggle('visible', !result.running);
      }
    }
  } catch (error) {
    console.error('Ollama status check error:', error);
    updateStatus(false, 'Ollama Check Failed');
  }
}

// Check dependencies
async function checkDependencies() {
  showLoading('Checking dependencies...', 'Verifying Ollama and llama.cpp');

  try {
    const result = await window.electronAPI.checkDependencies();
    hideLoading();

    if (result.success) {
      const { checks } = result;
      const messages = [];

      if (checks.ollama) {
        messages.push({ status: 'success', text: 'Ollama installed' });
      } else {
        messages.push({
          status: 'error',
          text: 'Ollama not found - please install from ollama.com',
        });
      }

      if (checks.ollamaRunning) {
        messages.push({ status: 'success', text: 'Ollama service running' });
      } else {
        messages.push({
          status: 'warning',
          text: 'Ollama not running - start with "ollama serve"',
        });
      }

      if (checks.llamaCpp) {
        messages.push({ status: 'success', text: 'llama.cpp found at: ' + checks.llamaCppPath });
      } else {
        messages.push({ status: 'warning', text: 'llama.cpp not found (needed for quantization)' });
      }

      if (checks.python) {
        messages.push({ status: 'success', text: 'Python3 available' });
      } else {
        messages.push({ status: 'error', text: 'Python3 not found' });
      }

      showDependencyDialog(messages, checks);
    }
  } catch (error) {
    hideLoading();
    showError('Failed to check dependencies: ' + error.message);
  }
}

// Show dependency dialog (Neo-Noir styled)
function showDependencyDialog(messages, checks) {
  const existingDialog = document.getElementById('dependency-dialog');
  if (existingDialog) {
    existingDialog.remove();
  }

  const backdrop = document.createElement('div');
  backdrop.id = 'dependency-backdrop';
  backdrop.style.cssText = `
    position: fixed;
    top: 0;
    left: 0;
    right: 0;
    bottom: 0;
    background: var(--bg-modal);
    backdrop-filter: blur(var(--blur-glass));
    z-index: 999;
  `;
  backdrop.onclick = closeDependencyDialog;

  const dialog = document.createElement('div');
  dialog.id = 'dependency-dialog';
  dialog.style.cssText = `
    position: fixed;
    top: 50%;
    left: 50%;
    transform: translate(-50%, -50%);
    background: var(--gradient-card);
    border: 1px solid var(--glass-border);
    border-radius: var(--radius-card);
    padding: 32px;
    z-index: 1000;
    min-width: 450px;
    max-width: 550px;
    box-shadow: var(--shadow-xl), 0 0 0 1px var(--accent-teal-dim);
  `;

  const statusIcons = {
    success: '<span style="color: var(--success);">●</span>',
    warning: '<span style="color: var(--warning);">●</span>',
    error: '<span style="color: var(--error);">●</span>',
  };

  dialog.innerHTML = `
    <h2 style="margin: 0 0 24px 0; color: var(--text-heading); font-size: 20px; font-weight: 600;">
      <span style="color: var(--accent-teal);">◆</span> Dependency Status
    </h2>
    <div style="margin-bottom: 24px;">
      ${messages
        .map(
          m => `
        <div style="
          color: var(--text-secondary);
          padding: 14px 16px;
          background: var(--glass-bg);
          border-radius: var(--radius-md);
          margin-bottom: 8px;
          border: 1px solid var(--glass-border);
          display: flex;
          align-items: center;
          gap: 12px;
        ">
          ${statusIcons[m.status]}
          <span style="color: ${m.status === 'success' ? 'var(--text-primary)' : m.status === 'warning' ? 'var(--warning)' : 'var(--error)'};">
            ${escapeHtml(m.text)}
          </span>
        </div>
      `
        )
        .join('')}
    </div>
    <div style="display: flex; gap: 12px;">
      ${
        !checks.llamaCpp
          ? `
        <button onclick="selectLlamaCppPath()" style="
          flex: 1;
          background: var(--gradient-button);
          color: var(--text-inverse);
          border: none;
          padding: 14px 20px;
          border-radius: var(--radius-md);
          cursor: pointer;
          font-size: 14px;
          font-weight: 600;
          transition: all var(--transition-fast);
        " onmouseover="this.style.transform='translateY(-2px)';this.style.boxShadow='var(--shadow-glow)'"
           onmouseout="this.style.transform='translateY(0)';this.style.boxShadow='none'">
          Select llama.cpp Directory
        </button>
      `
          : ''
      }
      <button onclick="closeDependencyDialog()" style="
        ${!checks.llamaCpp ? '' : 'flex: 1;'}
        background: var(--glass-highlight);
        color: var(--text-secondary);
        border: 1px solid var(--border-light);
        padding: 14px 24px;
        border-radius: var(--radius-md);
        cursor: pointer;
        font-size: 14px;
        font-weight: 500;
        transition: all var(--transition-fast);
      " onmouseover="this.style.background='var(--bg-card-hover)';this.style.color='var(--text-primary)'"
         onmouseout="this.style.background='var(--glass-highlight)';this.style.color='var(--text-secondary)'">
        Close
      </button>
    </div>
  `;

  document.body.appendChild(backdrop);
  document.body.appendChild(dialog);
}

// Close dependency dialog
function closeDependencyDialog() {
  const dialog = document.getElementById('dependency-dialog');
  const backdrop = document.getElementById('dependency-backdrop');
  if (dialog) dialog.remove();
  if (backdrop) backdrop.remove();
}

// Select llama.cpp path
async function selectLlamaCppPath() {
  try {
    const result = await window.electronAPI.selectLlamaCppPath();
    if (result.success) {
      closeDependencyDialog();
      showSuccess('llama.cpp path updated successfully!');
    } else if (result.error && result.error !== 'No directory selected') {
      showError(result.error);
    }
  } catch (error) {
    console.error('Select path error:', error);
  }
}

// Refresh model list
async function refreshModels() {
  try {
    await checkOllamaStatus();

    const result = await window.electronAPI.getModels();
    if (result.success) {
      const allModels = result.models || [];

      // Get only Ollama models (pending models are auto-installed now)
      ollamaModels = allModels.filter(m => m.source === 'ollama');

      // Get running models
      try {
        const runningResult = await window.electronAPI.getRunningModels();
        if (runningResult.success) {
          runningModels = runningResult.models || [];
        }
      } catch (e) {
        runningModels = [];
      }

      displayOllamaModels();
      updateStats();
    }
  } catch (error) {
    console.error('Refresh models error:', error);
    ollamaModels = [];
    displayOllamaModels();
    updateStats();
  }
}

// Display Ollama models (Neo-Noir compact sidebar style)
function displayOllamaModels() {
  const modelList = document.getElementById('ollamaModelList');
  if (!modelList) return;

  if (ollamaModels.length === 0) {
    modelList.innerHTML = `
      <div style="
        text-align: center;
        padding: 24px 16px;
        color: var(--text-muted);
      ">
        <div style="font-size: 28px; margin-bottom: 12px; opacity: 0.5;">🦙</div>
        <p style="margin: 0; font-size: 13px;">No models installed</p>
        <p style="margin: 6px 0 0 0; font-size: 11px; color: var(--text-dim);">Download from HuggingFace</p>
      </div>
    `;
    return;
  }

  modelList.innerHTML = '';
  ollamaModels.forEach(model => {
    const isRunning = runningModels.some(r => r.name === model.name);
    const shortName = model.name.length > 20 ? model.name.substring(0, 18) + '…' : model.name;
    const item = document.createElement('div');
    item.className = 'model-item' + (isRunning ? ' running' : '');
    item.innerHTML = `
      <div class="model-dot"></div>
      <div style="flex:1;min-width:0;">
        <div class="model-name-sidebar">${escapeHtml(shortName)}</div>
        <div class="model-meta-sidebar">${escapeHtml(model.size || '')}</div>
      </div>
    `;
    // Use event listener instead of inline onclick to avoid XSS via model name
    item.addEventListener('click', () => showModelActions(model.name, isRunning));
    modelList.appendChild(item);
  });
}

// Show model actions dialog
function showModelActions(modelName, isRunning) {
  const existingDialog = document.getElementById('model-actions-dialog');
  if (existingDialog) existingDialog.remove();

  const existingBackdrop = document.getElementById('model-actions-backdrop');
  if (existingBackdrop) existingBackdrop.remove();

  const backdrop = document.createElement('div');
  backdrop.id = 'model-actions-backdrop';
  backdrop.style.cssText = `
    position: fixed;
    top: 0;
    left: 0;
    right: 0;
    bottom: 0;
    background: var(--bg-modal);
    backdrop-filter: blur(var(--blur-glass));
    z-index: 999;
  `;
  backdrop.onclick = closeModelActions;

  const dialog = document.createElement('div');
  dialog.id = 'model-actions-dialog';
  dialog.style.cssText = `
    position: fixed;
    top: 50%;
    left: 50%;
    transform: translate(-50%, -50%);
    background: var(--gradient-card);
    border: 1px solid var(--glass-border);
    border-radius: var(--radius-card);
    padding: 28px;
    z-index: 1000;
    min-width: 320px;
    box-shadow: var(--shadow-xl);
  `;

  // Build buttons using DOM API to avoid XSS via model name in onclick attributes
  const title = document.createElement('h3');
  title.style.cssText =
    'margin: 0 0 8px 0; color: var(--text-heading); font-size: 18px; font-weight: 600;';
  title.textContent = modelName;

  const statusP = document.createElement('p');
  statusP.style.cssText = 'margin: 0 0 20px 0; color: var(--text-muted); font-size: 13px;';
  if (isRunning) {
    const span = document.createElement('span');
    span.style.color = 'var(--success)';
    span.textContent = '● Running';
    statusP.appendChild(span);
  } else {
    statusP.textContent = 'Not running';
  }

  const btnContainer = document.createElement('div');
  btnContainer.style.cssText = 'display: flex; flex-direction: column; gap: 10px;';

  if (!isRunning) {
    const runBtn = document.createElement('button');
    runBtn.textContent = '▶ Run Model';
    runBtn.style.cssText = `
      background: var(--gradient-button);
      color: var(--text-inverse);
      border: none;
      padding: 14px 20px;
      border-radius: var(--radius-md);
      cursor: pointer;
      font-size: 14px;
      font-weight: 600;
      transition: all var(--transition-fast);
    `;
    runBtn.addEventListener('mouseover', () => {
      runBtn.style.transform = 'translateY(-2px)';
    });
    runBtn.addEventListener('mouseout', () => {
      runBtn.style.transform = 'translateY(0)';
    });
    runBtn.addEventListener('click', () => {
      closeModelActions();
      runModel(modelName);
    });
    btnContainer.appendChild(runBtn);
  } else {
    const stopBtn = document.createElement('button');
    stopBtn.textContent = '■ Stop Model';
    stopBtn.style.cssText = `
      background: var(--glass-highlight);
      color: var(--text-primary);
      border: 1px solid var(--border-light);
      padding: 14px 20px;
      border-radius: var(--radius-md);
      cursor: pointer;
      font-size: 14px;
      font-weight: 500;
      transition: all var(--transition-fast);
    `;
    stopBtn.addEventListener('mouseover', () => {
      stopBtn.style.background = 'var(--bg-card-hover)';
    });
    stopBtn.addEventListener('mouseout', () => {
      stopBtn.style.background = 'var(--glass-highlight)';
    });
    stopBtn.addEventListener('click', () => {
      closeModelActions();
      stopModel(modelName);
    });
    btnContainer.appendChild(stopBtn);
  }

  const deleteBtn = document.createElement('button');
  deleteBtn.textContent = '🗑 Delete Model';
  deleteBtn.style.cssText = `
    background: rgba(239, 68, 68, 0.1);
    color: var(--error);
    border: 1px solid rgba(239, 68, 68, 0.2);
    padding: 14px 20px;
    border-radius: var(--radius-md);
    cursor: pointer;
    font-size: 14px;
    font-weight: 500;
    transition: all var(--transition-fast);
  `;
  deleteBtn.addEventListener('mouseover', () => {
    deleteBtn.style.background = 'rgba(239, 68, 68, 0.25)';
    deleteBtn.style.borderColor = 'rgba(239, 68, 68, 0.4)';
  });
  deleteBtn.addEventListener('mouseout', () => {
    deleteBtn.style.background = 'rgba(239, 68, 68, 0.1)';
    deleteBtn.style.borderColor = 'rgba(239, 68, 68, 0.2)';
  });
  deleteBtn.addEventListener('click', () => {
    closeModelActions();
    confirmDeleteModel(modelName);
  });
  btnContainer.appendChild(deleteBtn);

  const cancelBtn = document.createElement('button');
  cancelBtn.textContent = 'Cancel';
  cancelBtn.style.cssText = `
    background: transparent;
    color: var(--text-muted);
    border: none;
    padding: 10px 20px;
    cursor: pointer;
    font-size: 13px;
    margin-top: 4px;
  `;
  cancelBtn.addEventListener('click', closeModelActions);
  btnContainer.appendChild(cancelBtn);

  dialog.appendChild(title);
  dialog.appendChild(statusP);
  dialog.appendChild(btnContainer);

  document.body.appendChild(backdrop);
  document.body.appendChild(dialog);
}

// Close model actions dialog
function closeModelActions() {
  const dialog = document.getElementById('model-actions-dialog');
  const backdrop = document.getElementById('model-actions-backdrop');
  if (dialog) dialog.remove();
  if (backdrop) backdrop.remove();
}

// Confirm delete model
function confirmDeleteModel(modelName) {
  const existingDialog = document.getElementById('confirm-delete-dialog');
  if (existingDialog) existingDialog.remove();

  const existingBackdrop = document.getElementById('confirm-delete-backdrop');
  if (existingBackdrop) existingBackdrop.remove();

  const backdrop = document.createElement('div');
  backdrop.id = 'confirm-delete-backdrop';
  backdrop.style.cssText = `
    position: fixed;
    top: 0;
    left: 0;
    right: 0;
    bottom: 0;
    background: var(--bg-modal);
    backdrop-filter: blur(var(--blur-glass));
    z-index: 999;
  `;

  const dialog = document.createElement('div');
  dialog.id = 'confirm-delete-dialog';
  dialog.style.cssText = `
    position: fixed;
    top: 50%;
    left: 50%;
    transform: translate(-50%, -50%);
    background: var(--gradient-card);
    border: 1px solid rgba(239, 68, 68, 0.2);
    border-radius: var(--radius-card);
    padding: 28px;
    z-index: 1000;
    min-width: 360px;
    box-shadow: var(--shadow-xl);
  `;

  // Build using DOM API — no model name injected into innerHTML
  const title = document.createElement('h3');
  title.style.cssText =
    'margin: 0 0 12px 0; color: var(--error); font-size: 18px; font-weight: 600;';
  title.textContent = '⚠ Delete Model';

  const msgP = document.createElement('p');
  msgP.style.cssText = 'margin: 0 0 8px 0; color: var(--text-primary); font-size: 14px;';
  const strong = document.createElement('strong');
  strong.textContent = modelName;
  msgP.append('Are you sure you want to delete ', strong, '?');

  const warnP = document.createElement('p');
  warnP.style.cssText = 'margin: 0 0 24px 0; color: var(--text-muted); font-size: 13px;';
  warnP.textContent = 'This action cannot be undone.';

  const btnRow = document.createElement('div');
  btnRow.style.cssText = 'display: flex; gap: 12px;';

  const deleteBtn = document.createElement('button');
  deleteBtn.textContent = 'Delete';
  deleteBtn.style.cssText = `
    flex: 1;
    background: var(--error);
    color: var(--text-primary);
    border: none;
    padding: 14px 20px;
    border-radius: var(--radius-md);
    cursor: pointer;
    font-size: 14px;
    font-weight: 600;
    transition: all var(--transition-fast);
  `;
  deleteBtn.addEventListener('mouseover', () => {
    deleteBtn.style.opacity = '0.85';
    deleteBtn.style.transform = 'translateY(-1px)';
  });
  deleteBtn.addEventListener('mouseout', () => {
    deleteBtn.style.opacity = '1';
    deleteBtn.style.transform = 'translateY(0)';
  });
  deleteBtn.addEventListener('click', () => {
    closeConfirmDelete();
    deleteOllamaModel(modelName);
  });

  const cancelBtn = document.createElement('button');
  cancelBtn.textContent = 'Cancel';
  cancelBtn.style.cssText = `
    flex: 1;
    background: var(--glass-highlight);
    color: var(--text-secondary);
    border: 1px solid var(--border-light);
    padding: 14px 20px;
    border-radius: var(--radius-md);
    cursor: pointer;
    font-size: 14px;
    font-weight: 500;
    transition: all var(--transition-fast);
  `;
  cancelBtn.addEventListener('mouseover', () => {
    cancelBtn.style.background = 'var(--bg-card-hover)';
  });
  cancelBtn.addEventListener('mouseout', () => {
    cancelBtn.style.background = 'var(--glass-highlight)';
  });
  cancelBtn.addEventListener('click', closeConfirmDelete);

  btnRow.appendChild(deleteBtn);
  btnRow.appendChild(cancelBtn);
  dialog.appendChild(title);
  dialog.appendChild(msgP);
  dialog.appendChild(warnP);
  dialog.appendChild(btnRow);

  document.body.appendChild(backdrop);
  document.body.appendChild(dialog);
}

// Close confirm delete dialog
function closeConfirmDelete() {
  const dialog = document.getElementById('confirm-delete-dialog');
  const backdrop = document.getElementById('confirm-delete-backdrop');
  if (dialog) dialog.remove();
  if (backdrop) backdrop.remove();
}

// Run a model in Ollama
async function runModel(modelName) {
  showLoading(`Loading ${modelName}...`, 'Starting model');

  try {
    const result = await window.electronAPI.runModel(modelName);
    hideLoading();

    if (result.success) {
      showSuccess(`Model ${modelName} is now running!`);
      await refreshModels();
    } else {
      showError('Failed to run model: ' + result.error);
    }
  } catch (error) {
    hideLoading();
    showError('Run model error: ' + error.message);
  }
}

// Stop a model
async function stopModel(modelName) {
  try {
    const result = await window.electronAPI.stopModel(modelName);
    if (result.success) {
      showSuccess(`Model ${modelName} stopped`);
      await refreshModels();
    }
  } catch (error) {
    showError('Stop model error: ' + error.message);
  }
}

// Delete Ollama model
async function deleteOllamaModel(modelName) {
  try {
    const result = await window.electronAPI.deleteModel(modelName, 'ollama');
    if (result.success) {
      showSuccess('Model deleted from Ollama!');
      await refreshModels();
    } else {
      showError('Failed to delete model: ' + result.error);
    }
  } catch (error) {
    showError('Delete error: ' + error.message);
  }
}

// Download and install model (full pipeline)
async function downloadModel() {
  const urlInput = document.getElementById('modelUrl');
  const quantSelect = document.getElementById('quantSelect');
  if (!urlInput) return;

  const url = urlInput.value.trim();
  const quant = quantSelect ? quantSelect.value : 'F16';

  if (!url) {
    showInfo('Please paste a HuggingFace model URL first');
    return;
  }

  if (!url.includes('huggingface.co')) {
    showError('Please enter a valid HuggingFace URL');
    return;
  }

  // Check if Ollama is running before starting
  if (!ollamaRunning) {
    showError('Ollama is not running. Please start Ollama first with "ollama serve"');
    return;
  }

  showLoading('Downloading & Installing...', `Downloading model (${quant})...`);

  try {
    // Use full pipeline: download → install to Ollama
    const result = await window.electronAPI.fullPipeline(url, null, quant, {});
    hideLoading();

    if (result.success) {
      showSuccess(`Model installed as "${result.modelName}"!`);
      await refreshModels();
      urlInput.value = '';
    } else {
      showError('Installation failed: ' + result.error);
    }
  } catch (error) {
    hideLoading();
    showError('Installation error: ' + error.message);
  }
}

// Tab switching (Neo-Noir nav style)
function switchTab(tab, event) {
  // Update nav items in sidebar
  document.querySelectorAll('.nav-item').forEach(item => {
    item.classList.remove('active');
    if (
      (tab === 'huggingface' && item.textContent.includes('HuggingFace')) ||
      (tab === 'ollama' && item.textContent.includes('Ollama')) ||
      (tab === 'models' && item.textContent.includes('Models'))
    ) {
      item.classList.add('active');
    }
  });

  // Update browser tabs
  document.querySelectorAll('.browser-tab').forEach(t => t.classList.remove('active'));
  if (event && event.target && event.target.classList.contains('browser-tab')) {
    event.target.classList.add('active');
  } else {
    document.querySelectorAll('.browser-tab').forEach(t => {
      if (
        (tab === 'huggingface' && t.textContent.includes('HuggingFace')) ||
        (tab === 'ollama' && t.textContent.includes('Ollama'))
      ) {
        t.classList.add('active');
      }
    });
  }

  // Update content visibility
  document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
  const tabContent = document.getElementById(tab);
  if (tabContent) {
    tabContent.classList.add('active');
  }
}

// Setup webview listeners
function setupWebviewListeners() {
  const hfWebview = document.getElementById('hfWebview');
  const ollamaWebview = document.getElementById('ollamaWebview');

  if (hfWebview) {
    hfWebview.addEventListener('crashed', () => {
      if (!isShuttingDown && hfWebview) {
        hfWebview.reload();
      }
    });

    hfWebview.addEventListener('new-window', e => {
      e.preventDefault();
      if (!isShuttingDown && hfWebview) {
        hfWebview.src = e.url;
      }
    });

    // Update URL input when navigating
    hfWebview.addEventListener('did-navigate', e => {
      if (!isShuttingDown && e.url.includes('huggingface.co/')) {
        const urlInput = document.getElementById('modelUrl');
        if (
          urlInput &&
          (e.url.includes('/models/') || e.url.match(/huggingface\.co\/[^/]+\/[^/]+/))
        ) {
          urlInput.value = e.url;
        }
      }
    });

    hfWebview.addEventListener('did-navigate-in-page', e => {
      if (!isShuttingDown && e.url.includes('huggingface.co/')) {
        const urlInput = document.getElementById('modelUrl');
        if (
          urlInput &&
          (e.url.includes('/models/') || e.url.match(/huggingface\.co\/[^/]+\/[^/]+/))
        ) {
          urlInput.value = e.url;
        }
      }
    });
  }

  if (ollamaWebview) {
    ollamaWebview.addEventListener('crashed', () => {
      if (!isShuttingDown && ollamaWebview) {
        ollamaWebview.reload();
      }
    });

    ollamaWebview.addEventListener('new-window', e => {
      e.preventDefault();
      if (!isShuttingDown && ollamaWebview) {
        ollamaWebview.src = e.url;
      }
    });
  }
}

// UI Helper functions
function updateStatus(active, text) {
  const indicator = document.getElementById('statusIndicator');
  const statusText = document.getElementById('statusText');

  if (indicator) {
    indicator.classList.toggle('active', active);
  }
  if (statusText) {
    statusText.textContent = text;
  }
}

function showLoading(text, subtext = '') {
  const overlay = document.getElementById('loadingOverlay');
  const loadingText = document.getElementById('loadingText');
  const loadingSubtext = document.getElementById('loadingSubtext');
  const progressBar = document.getElementById('progressBar');

  if (loadingText) loadingText.textContent = text;
  if (loadingSubtext) loadingSubtext.textContent = subtext;
  if (progressBar) progressBar.style.width = '0%';
  if (overlay) overlay.classList.add('active');
}

function hideLoading() {
  const overlay = document.getElementById('loadingOverlay');
  if (overlay) overlay.classList.remove('active');
}

function updateLoadingText(text) {
  const loadingSubtext = document.getElementById('loadingSubtext');
  if (loadingSubtext) loadingSubtext.textContent = text;
}

function updateProgress(percentage) {
  const progressBar = document.getElementById('progressBar');
  if (progressBar) progressBar.style.width = percentage + '%';
}

// Notification system (Neo-Noir styled)
function showNotification(message, type = 'info') {
  const existing = document.querySelector('.notification');
  if (existing) existing.remove();

  const notification = document.createElement('div');
  notification.className = 'notification';
  notification.style.cssText = `
    position: fixed;
    top: 24px;
    right: 24px;
    padding: 16px 24px;
    border-radius: var(--radius-card);
    color: var(--text-primary);
    font-size: 14px;
    font-weight: 500;
    box-shadow: var(--shadow-xl);
    z-index: 10000;
    opacity: 0;
    transform: translateX(20px);
    transition: all var(--transition-slow);
    max-width: 400px;
    backdrop-filter: blur(var(--blur-glass-heavy));
    display: flex;
    align-items: center;
    gap: 12px;
  `;

  const styles = {
    success: {
      bg: 'linear-gradient(135deg, rgba(16, 185, 129, 0.9) 0%, rgba(20, 184, 166, 0.9) 100%)',
      border: '1px solid rgba(16, 185, 129, 0.5)',
      icon: '✓',
    },
    error: {
      bg: 'linear-gradient(135deg, rgba(239, 68, 68, 0.9) 0%, rgba(220, 38, 38, 0.9) 100%)',
      border: '1px solid rgba(239, 68, 68, 0.5)',
      icon: '✕',
    },
    info: {
      bg: 'linear-gradient(135deg, rgba(6, 182, 212, 0.9) 0%, rgba(20, 184, 166, 0.9) 100%)',
      border: '1px solid rgba(6, 182, 212, 0.5)',
      icon: 'ℹ',
    },
    warning: {
      bg: 'linear-gradient(135deg, rgba(245, 158, 11, 0.9) 0%, rgba(217, 119, 6, 0.9) 100%)',
      border: '1px solid rgba(245, 158, 11, 0.5)',
      icon: '⚠',
    },
  };

  const style = styles[type] || styles.info;
  notification.style.background = style.bg;
  notification.style.border = style.border;

  // Build notification using DOM API to prevent XSS from message content
  const iconSpan = document.createElement('span');
  iconSpan.style.cssText = `
    width: 24px;
    height: 24px;
    border-radius: 50%;
    background: rgba(255,255,255,0.2);
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 12px;
    flex-shrink: 0;
  `;
  iconSpan.textContent = style.icon;

  const msgSpan = document.createElement('span');
  msgSpan.textContent = message;

  notification.appendChild(iconSpan);
  notification.appendChild(msgSpan);

  document.body.appendChild(notification);

  requestAnimationFrame(() => {
    notification.style.opacity = '1';
    notification.style.transform = 'translateX(0)';
  });

  setTimeout(() => {
    notification.style.opacity = '0';
    notification.style.transform = 'translateX(20px)';
    setTimeout(() => notification.remove(), 300);
  }, 4000);
}

function showSuccess(message) {
  showNotification(message, 'success');
}

function showError(message) {
  showNotification(message, 'error');
}

function showInfo(message) {
  showNotification(message, 'info');
}

function showWarning(message) {
  showNotification(message, 'warning');
}

// ============================================
// ABOUT MODAL (Design System Section 12)
// ============================================

function openAboutModal() {
  try {
    const versions = window.electronAPI.getVersions();
    const electronEl = document.getElementById('aboutElectronVersion');
    const nodeEl = document.getElementById('aboutNodeVersion');
    const chromeEl = document.getElementById('aboutChromeVersion');
    if (electronEl) electronEl.textContent = versions.electron || '';
    if (nodeEl) nodeEl.textContent = versions.node || '';
    if (chromeEl) chromeEl.textContent = versions.chrome || '';
  } catch (err) {
    console.error('Failed to load version info:', err);
  }
  const overlay = document.getElementById('aboutOverlay');
  if (overlay) overlay.classList.add('active');
}

function closeAboutModal(event) {
  // If called from overlay click, only close if clicking the overlay itself
  if (event && event.target && event.target.id !== 'aboutOverlay') return;
  const overlay = document.getElementById('aboutOverlay');
  if (overlay) overlay.classList.remove('active');
}

// Close modals on Escape key
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    closeAboutModal();
    closeSettings();
    closeDependencyDialog();
    closeModelActions();
    closeConfirmDelete();
  }
});

// Version info is populated lazily inside openAboutModal()

// ============================================
// SETTINGS MODAL
// ============================================

async function openSettings() {
  // Load current config into form
  try {
    const result = await window.electronAPI.getConfig();
    if (result.success) {
      const c = result.config;
      const hostEl = document.getElementById('settingsOllamaHost');
      const modelsEl = document.getElementById('settingsModelsDir');
      const llamaEl = document.getElementById('settingsLlamaCppPath');
      const quantEl = document.getElementById('settingsDefaultQuant');
      const deleteEl = document.getElementById('settingsDeleteAfterInstall');

      if (hostEl) hostEl.value = c.ollamaHost || 'http://localhost:11434';
      if (modelsEl) modelsEl.value = c.modelsDir || '';
      if (llamaEl) llamaEl.value = c.llamaCppDir || 'Not configured';
      if (quantEl) quantEl.value = c.defaultQuant || 'F16';
      if (deleteEl) deleteEl.checked = c.deleteAfterInstall || false;
    }
  } catch (_e) {
    // no-op
  }

  const overlay = document.getElementById('settingsOverlay');
  if (overlay) overlay.classList.add('active');
}

function closeSettings(event) {
  if (event && event.target && event.target.id !== 'settingsOverlay') return;
  const overlay = document.getElementById('settingsOverlay');
  if (overlay) overlay.classList.remove('active');
}

async function saveSettings() {
  try {
    const hostEl = document.getElementById('settingsOllamaHost');
    const quantEl = document.getElementById('settingsDefaultQuant');
    const deleteEl = document.getElementById('settingsDeleteAfterInstall');

    if (hostEl && hostEl.value) {
      await window.electronAPI.updateConfig('ollamaHost', hostEl.value);
    }
    if (quantEl) {
      await window.electronAPI.updateConfig('defaultQuant', quantEl.value);
    }
    if (deleteEl) {
      await window.electronAPI.updateConfig('deleteAfterInstall', deleteEl.checked);
    }

    closeSettings();
    showSuccess('Settings saved');
  } catch (_e) {
    showError('Failed to save settings');
  }
}

async function settingsBrowseLlamaCpp() {
  try {
    const result = await window.electronAPI.selectLlamaCppPath();
    if (result.success) {
      const llamaEl = document.getElementById('settingsLlamaCppPath');
      if (llamaEl) llamaEl.value = result.path;
      showSuccess('llama.cpp path updated');
    } else if (result.error && result.error !== 'No directory selected') {
      showError(result.error);
    }
  } catch (_e) {
    // no-op
  }
}

// ============================================
// STATUS BAR UPDATES
// ============================================

function updateStatusBar() {
  const statusBarIndicator = document.getElementById('statusBarIndicator');
  const statusBarText = document.getElementById('statusBarText');
  const statusBarModels = document.getElementById('statusBarModels');

  if (statusBarIndicator) {
    statusBarIndicator.classList.toggle('offline', !ollamaRunning);
  }
  if (statusBarText) {
    statusBarText.textContent = ollamaRunning ? 'Status: Ready' : 'Status: Ollama Offline';
  }
  if (statusBarModels) {
    statusBarModels.textContent =
      ollamaModels.length + ' model' + (ollamaModels.length !== 1 ? 's' : '');
  }
}

// Expose functions to window for onclick handlers
window.refreshModels = refreshModels;
window.checkDependencies = checkDependencies;
window.downloadModel = downloadModel;
window.runModel = runModel;
window.stopModel = stopModel;
window.deleteOllamaModel = deleteOllamaModel;
window.switchTab = switchTab;
window.selectLlamaCppPath = selectLlamaCppPath;
window.closeDependencyDialog = closeDependencyDialog;
window.showModelActions = showModelActions;
window.closeModelActions = closeModelActions;
window.confirmDeleteModel = confirmDeleteModel;
window.closeConfirmDelete = closeConfirmDelete;
window.openAboutModal = openAboutModal;
window.closeAboutModal = closeAboutModal;
window.openSettings = openSettings;
window.closeSettings = closeSettings;
window.saveSettings = saveSettings;
window.settingsBrowseLlamaCpp = settingsBrowseLlamaCpp;
window.showWarning = showWarning;
