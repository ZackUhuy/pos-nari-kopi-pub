/**
 * Nari Kopi — Header / Navbar Component
 */
import { CONFIG } from '../config.js';
import { isBluetoothSupported, connectPrinter, isPrinterConnected, disconnectPrinter } from '../services/printer.js';
import { eventBus } from '../utils/helpers.js';
import { updateQueueBadge } from '../services/sync.js';

/**
 * Render the navbar into #app
 * @param {string} activePage - 'pos' | 'admin' | 'dashboard'
 */
export function renderHeader(activePage = 'pos') {
  const header = document.createElement('nav');
  header.className = 'navbar';
  header.id = 'main-navbar';

  header.innerHTML = `
    <div class="navbar-brand">
      <span class="logo-icon">☕</span>
      <span class="brand-text">${CONFIG.STORE_NAME}</span>
    </div>

    <button class="navbar-toggle" id="navbar-toggle" aria-label="Toggle navigation">
      <span></span>
      <span></span>
      <span></span>
    </button>

    <ul class="navbar-nav" id="navbar-nav">
      <li>
        <a href="#/" class="nav-link ${activePage === 'pos' ? 'active' : ''}" data-page="pos">
          <span>🛒</span> Kasir
        </a>
      </li>
      <li>
        <a href="#/admin" class="nav-link ${activePage === 'admin' ? 'active' : ''}" data-page="admin">
          <span>📋</span> Admin
        </a>
      </li>
      <li>
        <a href="#/dashboard" class="nav-link ${activePage === 'dashboard' ? 'active' : ''}" data-page="dashboard">
          <span>📊</span> Dashboard
        </a>
      </li>
    </ul>

    <div class="navbar-actions">
      <button class="btn-sync" id="btn-sync" title="Sinkronisasi Data Luring" style="display:none;">
        <span class="sync-icon">🔄</span>
        <span class="sync-badge" id="sync-badge">0</span>
      </button>

      <div id="status-indicator">
        <span class="status-dot ${navigator.onLine ? 'online' : 'offline'}"></span>
        <span class="status-text">${navigator.onLine ? 'Online' : 'Offline'}</span>
      </div>

      ${isBluetoothSupported() ? `
        <button class="btn-printer ${isPrinterConnected() ? 'connected' : ''}" id="btn-printer" title="Hubungkan Printer">
          <span class="printer-icon">🖨️</span>
          <span class="printer-label">Printer</span>
        </button>
      ` : ''}
    </div>
  `;

  return header;
}

/**
 * Initialize header event listeners
 */
export function initHeaderEvents() {
  // Mobile hamburger toggle
  const toggle = document.getElementById('navbar-toggle');
  const nav = document.getElementById('navbar-nav');
  if (toggle && nav) {
    toggle.addEventListener('click', () => {
      nav.classList.toggle('open');
      // Animate hamburger
      toggle.classList.toggle('active');
    });

    // Close nav when clicking a link (mobile)
    nav.querySelectorAll('.nav-link').forEach(link => {
      link.addEventListener('click', () => {
        nav.classList.remove('open');
        toggle.classList.remove('active');
      });
    });
  }

  // Printer button
  const printerBtn = document.getElementById('btn-printer');
  if (printerBtn) {
    printerBtn.addEventListener('click', async () => {
      try {
        if (isPrinterConnected()) {
          disconnectPrinter();
          eventBus.emit('toast', { type: 'info', message: 'Printer diputuskan' });
        } else {
          await connectPrinter();
          eventBus.emit('toast', { type: 'success', message: 'Printer terhubung!' });
        }
      } catch (err) {
        if (err.name !== 'NotFoundError') { // User cancelled picker
          eventBus.emit('toast', { type: 'error', message: 'Gagal menghubungkan printer' });
        }
      }
    });
  }

  // Sync button (force manual sync)
  const syncBtn = document.getElementById('btn-sync');
  if (syncBtn) {
    syncBtn.addEventListener('click', () => {
      eventBus.emit('sync-requested');
    });
  }

  // Listen to sync active state to trigger spinning animation
  eventBus.on('sync-active', (active) => {
    const icon = syncBtn?.querySelector('.sync-icon');
    if (icon) {
      if (active) {
        icon.classList.add('spinning');
      } else {
        icon.classList.remove('spinning');
      }
    }
  });

  // Update badge immediately upon rendering/routing
  updateQueueBadge();
}
