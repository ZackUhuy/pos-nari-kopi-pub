/**
 * Nari Kopi — Utility Helpers
 */

/**
 * Generate unique transaction ID: TRX-YYYYMMDD-XXXX
 */
export function generateTransactionId() {
  const now = new Date();
  const date = now.getFullYear().toString() +
    String(now.getMonth() + 1).padStart(2, '0') +
    String(now.getDate()).padStart(2, '0');
  const rand = Math.random().toString(36).substring(2, 6).toUpperCase();
  return `TRX-${date}-${rand}`;
}

/**
 * Generate unique menu ID: MNU-XXXX
 */
export function generateMenuId() {
  const rand = Math.random().toString(36).substring(2, 8).toUpperCase();
  return `MNU-${rand}`;
}

/**
 * Simple debounce
 */
export function debounce(fn, delay = 300) {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), delay);
  };
}

/**
 * Get today's date string YYYY-MM-DD
 */
export function getTodayString() {
  const now = new Date();
  return now.getFullYear() + '-' +
    String(now.getMonth() + 1).padStart(2, '0') + '-' +
    String(now.getDate()).padStart(2, '0');
}

/**
 * Simple event bus for cross-component communication
 */
class EventBus {
  constructor() {
    this.listeners = {};
  }

  on(event, callback) {
    if (!this.listeners[event]) this.listeners[event] = [];
    this.listeners[event].push(callback);
  }

  off(event, callback) {
    if (!this.listeners[event]) return;
    this.listeners[event] = this.listeners[event].filter(cb => cb !== callback);
  }

  emit(event, data) {
    if (!this.listeners[event]) return;
    this.listeners[event].forEach(cb => cb(data));
  }
}

export const eventBus = new EventBus();
