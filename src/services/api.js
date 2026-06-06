/**
 * Nari Kopi — API Service
 * Fetch wrapper for Google Apps Script Web App endpoints.
 *
 * KEAMANAN:
 * - Semua request menyertakan API_SECRET (shared key)
 * - Write operations menyertakan authToken dari session
 */
import { CONFIG } from '../config.js';
import { getSession, logout } from './auth.js';

/**
 * Make a request to the GAS API
 * Automatically includes API secret and auth token.
 *
 * @param {string} action - Action parameter
 * @param {Object} data - Payload data (will be JSON encoded in URL)
 * @returns {Promise<Object>}
 */
async function apiRequest(action, data = {}) {
  const url = new URL(CONFIG.API_URL);
  url.searchParams.set('action', action);

  // Always include API secret
  url.searchParams.set('secret', CONFIG.API_SECRET);

  // Include auth token from session
  const session = getSession();
  if (session && session.authToken) {
    data.authToken = session.authToken;
  }

  // Encode payload data as URL parameter
  if (Object.keys(data).length > 0) {
    url.searchParams.set('payload', JSON.stringify(data));
  }

  try {
    const response = await fetch(url.toString(), {
      method: 'GET',
      redirect: 'follow',
    });

    if (!response.ok) {
      throw new Error(`API error: ${response.status}`);
    }

    const result = await response.json();

    // Check for GAS-level errors
    if (result && result.status === 'error') {
      // If auth expired, trigger re-login
      if (result.code === 'AUTH_EXPIRED') {
        logout();
      }
      throw new Error(result.message || 'Unknown API error');
    }

    return result;
  } catch (error) {
    console.error(`[API] ${action} failed:`, error);
    throw error;
  }
}

// ==========================================
// Menu API
// ==========================================

export async function fetchMenu() {
  return apiRequest('getMenu');
}

export async function addMenuItem(item) {
  return apiRequest('addMenu', { item });
}

export async function updateMenuItem(item) {
  return apiRequest('updateMenu', { item });
}

export async function deleteMenuItem(id) {
  return apiRequest('deleteMenu', { id });
}

// ==========================================
// Transaction API
// ==========================================

export async function saveTransactionToSheet(transaction) {
  return apiRequest('saveTransaction', { transaction });
}

export async function syncBatchTransactions(transactions) {
  // For large batches, send one at a time to avoid URL length limits
  if (transactions.length > 5) {
    let saved = 0;
    let skipped = 0;
    for (const tx of transactions) {
      try {
        const result = await apiRequest('saveTransaction', { transaction: tx });
        if (result && result.status === 'success') saved++;
      } catch (e) {
        skipped++;
      }
    }
    return { status: 'success', saved, skipped };
  }

  return apiRequest('syncBatch', { transactions });
}

// ==========================================
// Dashboard API
// ==========================================

export async function fetchDashboardData(date) {
  return apiRequest('getDashboard', { date });
}

export async function fetchTransactions(date) {
  return apiRequest('getTransactions', { date });
}
