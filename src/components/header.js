/**
 * Nari Kopi — Header / Navbar Component
 */
import { CONFIG } from '../config.js';
import { isBluetoothSupported, connectPrinter, isPrinterConnected, disconnectPrinter } from '../services/printer.js';
import { eventBus } from '../utils/helpers.js';
import { updateQueueBadge } from '../services/sync.js';
import { getSession, isOwner, logout, getUserName } from '../services/auth.js';

/**
 * Render the navbar into #app
 * @param {string} activePage - 'pos' | 'admin' | 'dashboard'
 */
export function renderHeader(activePage = 'pos') {
  const header = document.createElement('nav');
  header.className = 'navbar';
  header.id = 'main-navbar';

  const session = getSession();
  const userIsOwner = isOwner();
  const displayName = getUserName() || (session ? session.username : '');
  const roleBadge = userIsOwner ? 'Owner' : 'Karyawan';
  const roleClass = userIsOwner ? 'role-owner' : 'role-karyawan';

  header.innerHTML = `
    <div class="navbar-brand">
      <img class="logo-icon" src="/logo-narikopi.jpg" alt="${CONFIG.STORE_NAME}">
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
      ${userIsOwner ? `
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
      ` : ''}
      
      <!-- Mobile-only menu items -->
      <li class="mobile-only-action border-top-divider"></li>
      
      <li class="mobile-only-action">
        <div id="mobile-status-indicator" class="mobile-nav-item">
          <span class="status-dot ${navigator.onLine ? 'online' : 'offline'}"></span>
          <span class="status-text">${navigator.onLine ? 'Online' : 'Offline'}</span>
        </div>
      </li>
      
      ${isBluetoothSupported() ? `
      <li class="mobile-only-action">
        <button class="mobile-nav-btn ${isPrinterConnected() ? 'connected' : ''}" id="mobile-btn-printer">
          <span>🖨️</span> ${isPrinterConnected() ? 'Printer Terhubung' : 'Hubungkan Printer'}
        </button>
      </li>
      ` : ''}
      
      <li class="mobile-only-action">
        <div class="mobile-user-info">
          <span class="user-avatar">${displayName.charAt(0).toUpperCase()}</span>
          <div class="mobile-user-details">
            <span class="mobile-user-name">${displayName}</span>
            <span class="user-role-badge ${roleClass}">${roleBadge}</span>
          </div>
        </div>
      </li>
      
      <li class="mobile-only-action">
        <button class="mobile-nav-btn btn-logout-mobile" id="mobile-btn-logout">
          <span>🚪</span> Keluar Akun
        </button>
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

      <div class="user-info" id="user-info">
        <span class="user-avatar">${displayName.charAt(0).toUpperCase()}</span>
        <div class="user-details">
          <span class="user-name">${displayName}</span>
          <span class="user-role-badge ${roleClass}">${roleBadge}</span>
        </div>
      </div>

      <button class="btn-logout" id="btn-logout" title="Keluar">
        <span>🚪</span>
        <span class="logout-label">Keluar</span>
      </button>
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

  // Printer button handler
  const handlePrinterConnect = async () => {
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
  };

  const printerBtn = document.getElementById('btn-printer');
  const mobilePrinterBtn = document.getElementById('mobile-btn-printer');
  if (printerBtn) printerBtn.addEventListener('click', handlePrinterConnect);
  if (mobilePrinterBtn) mobilePrinterBtn.addEventListener('click', handlePrinterConnect);

  // Sync button (force manual sync)
  const syncBtn = document.getElementById('btn-sync');
  if (syncBtn) {
    syncBtn.addEventListener('click', () => {
      eventBus.emit('sync-requested');
    });
  }

  // Logout button
  const logoutBtn = document.getElementById('btn-logout');
  const mobileLogoutBtn = document.getElementById('mobile-btn-logout');
  if (logoutBtn) {
    logoutBtn.addEventListener('click', () => {
      logout();
    });
  }
  if (mobileLogoutBtn) {
    mobileLogoutBtn.addEventListener('click', () => {
      logout();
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

