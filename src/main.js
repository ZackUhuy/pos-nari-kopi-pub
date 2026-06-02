/**
 * Nari Kopi POS — Main Application Bootstrap
 * SPA Router + Initialization
 */

// Styles
import './styles/index.css';
import './styles/pos.css';
import './styles/admin.css';
import './styles/dashboard.css';

// Services
import { initDB } from './services/db.js';
import { initSync } from './services/sync.js';

// Components
import { renderHeader, initHeaderEvents } from './components/header.js';
import { initToast } from './components/toast.js';

// Pages
import { renderPOS } from './pages/pos.js';
import { renderAdmin } from './pages/admin.js';
import { renderDashboard } from './pages/dashboard.js';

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

  // 4. Initialize router
  initRouter();

  // 5. Initialize sync service
  initSync();

  console.log('☕ Nari Kopi POS initialized');
}

/**
 * Simple hash-based SPA router
 */
function initRouter() {
  const route = () => {
    const hash = window.location.hash || '#/';
    const path = hash.replace('#', '');

    let page = 'pos';
    if (path.startsWith('/admin')) page = 'admin';
    else if (path.startsWith('/dashboard')) page = 'dashboard';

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
