/**
 * Nari Kopi — Authentication Service
 * Manages login, logout, and session state.
 */
import { CONFIG } from '../config.js';
import { eventBus } from '../utils/helpers.js';

const SESSION_KEY = 'nariKopiSession';

/**
 * Login user via API
 * @param {string} username
 * @param {string} password
 * @returns {Promise<{username: string, role: string, nama: string}>}
 */
export async function login(username, password) {
  const url = new URL(CONFIG.API_URL);
  url.searchParams.set('action', 'login');
  url.searchParams.set('payload', JSON.stringify({ username, password }));

  const response = await fetch(url.toString(), {
    method: 'GET',
    redirect: 'follow',
  });

  if (!response.ok) {
    throw new Error(`Login gagal: HTTP ${response.status}`);
  }

  const result = await response.json();

  if (result.status === 'error') {
    throw new Error(result.message || 'Login gagal');
  }

  // Save session to localStorage
  const session = {
    username: result.data.username,
    role: result.data.role,
    nama: result.data.nama,
    loginAt: new Date().toISOString(),
  };

  localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  eventBus.emit('auth-change', session);

  return session;
}

/**
 * Logout — clear session and emit event
 */
export function logout() {
  localStorage.removeItem(SESSION_KEY);
  eventBus.emit('auth-change', null);
}

/**
 * Get current session from localStorage
 * @returns {{ username: string, role: string, nama: string, loginAt: string } | null}
 */
export function getSession() {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

/**
 * Check if user is logged in
 */
export function isLoggedIn() {
  return getSession() !== null;
}

/**
 * Get current user's role
 * @returns {'owner' | 'karyawan' | null}
 */
export function getRole() {
  const session = getSession();
  return session ? session.role : null;
}

/**
 * Check if current user is owner
 */
export function isOwner() {
  return getRole() === 'owner';
}

/**
 * Get display name of current user
 */
export function getUserName() {
  const session = getSession();
  return session ? session.nama : '';
}
