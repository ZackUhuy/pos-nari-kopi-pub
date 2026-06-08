/**
 * Nari Kopi — Login Page
 * Full-screen login with earth-tone premium design.
 */
import { login } from '../services/auth.js';
import { CONFIG } from '../config.js';

/**
 * Render the login page
 * @param {HTMLElement} container - The #app element
 * @param {Function} onLoginSuccess - Callback after successful login
 */
export function renderLogin(container, onLoginSuccess) {
  container.innerHTML = `
    <div class="login-page" id="login-page">
      <div class="login-bg-pattern"></div>

      <div class="login-card" id="login-card">
        <div class="login-brand">
          <div class="login-logo-circle">
            <img src="/logo-narikopi.jpg" alt="Nari Kopi Logo" class="login-logo-img">
          </div>
          <h1 class="login-title">${CONFIG.STORE_NAME}</h1>
          <p class="login-tagline">${CONFIG.STORE_TAGLINE}</p>
        </div>

        <form class="login-form" id="login-form" autocomplete="off">
          <div class="login-field">
            <label for="login-username">Username</label>
            <div class="login-input-wrapper">
              <span class="login-input-icon">👤</span>
              <input
                type="text"
                id="login-username"
                placeholder="Masukkan username"
                autocomplete="username"
                required
              >
            </div>
          </div>

          <div class="login-field">
            <label for="login-password">Password</label>
            <div class="login-input-wrapper">
              <span class="login-input-icon">🔒</span>
              <input
                type="password"
                id="login-password"
                placeholder="Masukkan password"
                autocomplete="current-password"
                required
              >
              <button type="button" class="login-toggle-pw" id="toggle-password" title="Tampilkan password">
                👁️
              </button>
            </div>
          </div>

          <div class="login-error" id="login-error"></div>

          <button type="submit" class="login-submit" id="login-submit">
            <span class="login-submit-text">Masuk</span>
            <span class="login-submit-loader" id="login-loader"></span>
          </button>
        </form>

        <div class="login-footer">
          <span>Sistem Kasir POS</span>
        </div>
      </div>
    </div>
  `;

  // Elements
  const form = document.getElementById('login-form');
  const usernameInput = document.getElementById('login-username');
  const passwordInput = document.getElementById('login-password');
  const errorDiv = document.getElementById('login-error');
  const submitBtn = document.getElementById('login-submit');
  const loader = document.getElementById('login-loader');
  const togglePw = document.getElementById('toggle-password');
  const card = document.getElementById('login-card');

  // Entrance animation
  requestAnimationFrame(() => {
    card.classList.add('visible');
  });

  // Toggle password visibility
  togglePw.addEventListener('click', () => {
    const isPassword = passwordInput.type === 'password';
    passwordInput.type = isPassword ? 'text' : 'password';
    togglePw.textContent = isPassword ? '🙈' : '👁️';
  });

  // Handle form submit
  form.addEventListener('submit', async (e) => {
    e.preventDefault();

    const username = usernameInput.value.trim();
    const password = passwordInput.value;

    if (!username || !password) {
      showError('Username dan password wajib diisi');
      return;
    }

    // UI: loading state
    submitBtn.disabled = true;
    submitBtn.classList.add('loading');
    loader.style.display = 'inline-block';
    errorDiv.classList.remove('show');

    try {
      const session = await login(username, password);

      // Success animation
      card.classList.add('success');
      
      setTimeout(() => {
        onLoginSuccess(session);
      }, 600);

    } catch (err) {
      showError(err.message || 'Login gagal. Periksa username & password.');
      submitBtn.disabled = false;
      submitBtn.classList.remove('loading');
      loader.style.display = 'none';

      // Shake animation
      card.classList.add('shake');
      setTimeout(() => card.classList.remove('shake'), 500);
    }
  });

  function showError(msg) {
    errorDiv.textContent = msg;
    errorDiv.classList.add('show');
  }

  // Auto-focus username
  setTimeout(() => usernameInput.focus(), 300);
}
