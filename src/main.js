/**
 * Nari Kopi POS — Main Application Bootstrap
 * SPA Router + Initialization + Auth Guard
 */

// Styles
import './styles/index.css';
import './styles/pos.css';
import './styles/admin.css';
import './styles/dashboard.css';
import './styles/login.css';

// Services
import { initDB } from './services/db.js';
import { initSync } from './services/sync.js';
import { isLoggedIn, getRole, logout } from './services/auth.js';

// Components
import { renderHeader, initHeaderEvents } from './components/header.js';
import { initToast } from './components/toast.js';

// Pages
import { renderPOS } from './pages/pos.js';
import { renderAdmin } from './pages/admin.js';
import { renderDashboard } from './pages/dashboard.js';
import { renderLogin } from './pages/login.js';

import { eventBus } from './utils/helpers.js';

/**
 * Initialize the application
 */
async function init() {
  // 1. Initialize IndexedDB
  await initDB();

  // 2. Initialize Toast system
  initToast();

  // 3. Register Service Worker
  registerServiceWorker();

  // 4. Initialize router (with auth guard)
  initRouter();

  // 5. Initialize sync service
  initSync();

  // 6. Listen to auth changes (login/logout)
  eventBus.on('auth-change', (session) => {
    if (!session) {
      // Logged out — show login
      renderLoginPage();
    } else {
      // Logged in — go to appropriate page
      const role = session.role;
      if (role === 'karyawan') {
        window.location.hash = '#/';
      }
      route();
    }
  });

  console.log('☕ Nari Kopi POS initialized');
}

/**
 * Render login page (full screen, no header)
 */
function renderLoginPage() {
  const app = document.getElementById('app');
  renderLogin(app, (session) => {
    // After successful login, route to the appropriate page
    route();
  });
}

/**
 * Simple hash-based SPA router with auth guard
 */
let route; // Exposed for auth-change handler

function initRouter() {
  route = () => {
    // Auth guard: if not logged in, show login
    if (!isLoggedIn()) {
      renderLoginPage();
      return;
    }

    const hash = window.location.hash || '#/';
    const path = hash.replace('#', '');
    const role = getRole();

    let page = 'pos';
    if (path.startsWith('/admin')) page = 'admin';
    else if (path.startsWith('/dashboard')) page = 'dashboard';

    // Role guard: karyawan can only access POS
    if (role === 'karyawan' && (page === 'admin' || page === 'dashboard')) {
      window.location.hash = '#/';
      eventBus.emit('toast', {
        type: 'error',
        message: 'Akses ditolak. Halaman ini hanya untuk Owner.',
      });
      return;
    }

    renderPage(page);
  };

  window.addEventListener('hashchange', route);
  route(); // Initial route
}

/**
 * Render a page by name
 */
async function renderPage(page) {
  const app = document.getElementById('app');
  app.innerHTML = '';

  // Render header
  const header = renderHeader(page);
  app.appendChild(header);

  // Create page container
  const content = document.createElement('main');
  content.className = 'page-content';
  content.id = 'page-content';
  app.appendChild(content);

  // Initialize header events
  initHeaderEvents();

  // Render page content
  switch (page) {
    case 'pos':
      await renderPOS(content);
      break;
    case 'admin':
      await renderAdmin(content);
      break;
    case 'dashboard':
      await renderDashboard(content);
      break;
    default:
      await renderPOS(content);
  }
}

/**
 * Register Service Worker for offline caching
 */
function registerServiceWorker() {
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('/sw.js')
        .then(reg => console.log('[SW] Registered:', reg.scope))
        .catch(err => console.warn('[SW] Registration failed:', err));
    });
  }
}

// Boot!
init();

