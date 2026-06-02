/**
 * Nari Kopi — Formatters
 */

/**
 * Format number as Indonesian Rupiah
 * @param {number} amount
 * @returns {string} e.g. "Rp 25.000"
 */
export function formatCurrency(amount) {
  if (amount == null || isNaN(amount)) return 'Rp 0';
  return 'Rp ' + Math.round(amount).toLocaleString('id-ID');
}

/**
 * Format date to Indonesian locale string
 * @param {Date|string} date
 * @returns {string} e.g. "28 Mei 2026, 14:30"
 */
export function formatDateTime(date) {
  const d = typeof date === 'string' ? new Date(date) : date;
  return d.toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/**
 * Format date to short format
 * @param {Date|string} date
 * @returns {string} e.g. "28/05/2026"
 */
export function formatDateShort(date) {
  const d = typeof date === 'string' ? new Date(date) : date;
  return d.toLocaleDateString('id-ID', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

/**
 * Format time only
 * @param {Date|string} date 
 * @returns {string} e.g. "14:30"
 */
export function formatTime(date) {
  const d = typeof date === 'string' ? new Date(date) : date;
  return d.toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

/**
 * Format number with thousand separators
 * @param {number} num
 * @returns {string}
 */
export function formatNumber(num) {
  if (num == null || isNaN(num)) return '0';
  return Math.round(num).toLocaleString('id-ID');
}
