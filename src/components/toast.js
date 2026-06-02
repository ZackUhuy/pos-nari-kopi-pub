/**
 * Nari Kopi — Toast Notification Component
 */
import { eventBus } from '../utils/helpers.js';

let toastContainer = null;

/**
 * Initialize toast system
 */
export function initToast() {
  toastContainer = document.getElementById('toast-container');
  if (!toastContainer) {
    toastContainer = document.createElement('div');
    toastContainer.className = 'toast-container';
    toastContainer.id = 'toast-container';
    document.body.appendChild(toastContainer);
  }

  // Listen for toast events
  eventBus.on('toast', showToast);
}

/**
 * Show a toast notification
 * @param {Object} options
 * @param {string} options.type - 'success' | 'error' | 'info'
 * @param {string} options.message - Toast message
 * @param {number} [options.duration=3000] - Duration in ms
 */
export function showToast({ type = 'info', message, duration = 3500 }) {
  if (!toastContainer) initToast();

  const icons = {
    success: '✅',
    error: '❌',
    info: 'ℹ️',
  };

  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.innerHTML = `
    <span class="toast-icon">${icons[type] || icons.info}</span>
    <span class="toast-message">${message}</span>
  `;

  toastContainer.appendChild(toast);

  // Auto-dismiss
  setTimeout(() => {
    toast.classList.add('hiding');
    setTimeout(() => {
      toast.remove();
    }, 300);
  }, duration);
}
