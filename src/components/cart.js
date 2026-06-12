/**
 * Nari Kopi — Cart Component
 * Manages cart state, rendering, and checkout flow.
 */
import { CONFIG } from '../config.js';
import { formatCurrency } from '../utils/formatter.js';
import { generateTransactionId, eventBus } from '../utils/helpers.js';
import { saveTransaction } from '../services/db.js';
import { saveTransactionToSheet } from '../services/api.js';
import { queueTransaction, getOnlineStatus } from '../services/sync.js';
import { printReceipt, isPrinterConnected } from '../services/printer.js';
import { showModal, closeModal } from './modal.js';

// Cart state
let cartItems = []; // [{ id, nama, hargaJual, hpp, qty, foto, kategori }]
let cartPanelEl = null;

/**
 * Get current cart items
 */
export function getCartItems() {
  return [...cartItems];
}

/**
 * Add item to cart
 */
export function addToCart(menuItem) {
  const existing = cartItems.find(i => i.id === menuItem.id);
  if (existing) {
    existing.qty += 1;
  } else {
    cartItems.push({
      id: menuItem.id,
      nama: menuItem.nama,
      hargaJual: Number(menuItem.hargaJual),
      hpp: Number(menuItem.hpp) || 0,
      qty: 1,
      foto: menuItem.foto,
      kategori: menuItem.kategori,
    });
  }
  renderCartItems();
  updateCartBadge();
  eventBus.emit('cart-updated', cartItems);
}

/**
 * Remove item from cart
 */
export function removeFromCart(itemId) {
  cartItems = cartItems.filter(i => i.id !== itemId);
  renderCartItems();
  updateCartBadge();
  eventBus.emit('cart-updated', cartItems);
}

/**
 * Update item quantity
 */
export function updateQty(itemId, delta) {
  const item = cartItems.find(i => i.id === itemId);
  if (!item) return;

  item.qty += delta;
  if (item.qty <= 0) {
    removeFromCart(itemId);
    return;
  }

  renderCartItems();
  eventBus.emit('cart-updated', cartItems);
}

/**
 * Clear cart
 */
export function clearCart() {
  cartItems = [];
  renderCartItems();
  updateCartBadge();
  eventBus.emit('cart-updated', cartItems);
}

/**
 * Calculate cart totals
 */
export function calculateTotals() {
  const subtotal = cartItems.reduce((sum, i) => sum + (i.hargaJual * i.qty), 0);
  const pajak = Math.round(subtotal * CONFIG.TAX_RATE);
  const totalHarga = subtotal + pajak;
  const totalHPP = cartItems.reduce((sum, i) => sum + (i.hpp * i.qty), 0);
  const profit = totalHarga - totalHPP - pajak;
  const totalItems = cartItems.reduce((sum, i) => sum + i.qty, 0);

  return { subtotal, pajak, totalHarga, totalHPP, profit, totalItems };
}

/**
 * Render the full cart panel
 */
export function renderCartPanel() {
  cartPanelEl = document.createElement('div');
  cartPanelEl.className = 'cart-panel';
  cartPanelEl.id = 'cart-panel';

  cartPanelEl.innerHTML = `
    <div class="cart-header">
      <h3>🛒 Keranjang <span class="cart-count" id="cart-count">0</span></h3>
      <button class="cart-clear-btn" id="cart-clear-btn">Kosongkan</button>
    </div>
    <div class="cart-items" id="cart-items-list">
      <div class="empty-state">
        <div class="empty-icon">🛒</div>
        <p>Belum ada item di keranjang.<br>Tap menu untuk menambahkan.</p>
      </div>
    </div>
    <div class="cart-summary" id="cart-summary">
      <div class="summary-row">
        <span class="label">Subtotal</span>
        <span class="value" id="summary-subtotal">Rp 0</span>
      </div>
      <div class="summary-row">
        <span class="label">${CONFIG.TAX_LABEL}</span>
        <span class="value" id="summary-tax">Rp 0</span>
      </div>
      <div class="summary-row profit">
        <span class="label">💰 Profit</span>
        <span class="value" id="summary-profit">Rp 0</span>
      </div>
      <div class="summary-row total">
        <span class="label">Total</span>
        <span class="value" id="summary-total">Rp 0</span>
      </div>
      <button class="cart-checkout-btn" id="cart-checkout-btn" disabled>
        💳 Selesaikan Pembayaran
      </button>
    </div>
  `;

  // Event listeners
  setTimeout(() => {
    document.getElementById('cart-clear-btn')?.addEventListener('click', () => {
      if (cartItems.length > 0) clearCart();
    });

    document.getElementById('cart-checkout-btn')?.addEventListener('click', showCheckoutModal);
  }, 0);

  return cartPanelEl;
}

/**
 * Render cart items list
 */
function renderCartItems() {
  const listEl = document.getElementById('cart-items-list');
  if (!listEl) return;

  if (cartItems.length === 0) {
    listEl.innerHTML = `
      <div class="empty-state">
        <div class="empty-icon">🛒</div>
        <p>Belum ada item di keranjang.<br>Tap menu untuk menambahkan.</p>
      </div>
    `;
  } else {
    listEl.innerHTML = cartItems.map(item => `
      <div class="cart-item" data-id="${item.id}">
        <div class="cart-item-info">
          <div class="cart-item-name">${item.nama}</div>
          <div class="cart-item-price">${formatCurrency(item.hargaJual)}</div>
        </div>
        <div class="qty-stepper">
          <button class="qty-minus" data-id="${item.id}">−</button>
          <span class="qty-value">${item.qty}</span>
          <button class="qty-plus" data-id="${item.id}">+</button>
        </div>
        <div class="cart-item-total">${formatCurrency(item.hargaJual * item.qty)}</div>
        <button class="remove-btn" data-id="${item.id}" title="Hapus">✕</button>
      </div>
    `).join('');

    // Stepper events
    listEl.querySelectorAll('.qty-minus').forEach(btn => {
      btn.addEventListener('click', () => updateQty(btn.dataset.id, -1));
    });
    listEl.querySelectorAll('.qty-plus').forEach(btn => {
      btn.addEventListener('click', () => updateQty(btn.dataset.id, 1));
    });
    listEl.querySelectorAll('.remove-btn').forEach(btn => {
      btn.addEventListener('click', () => removeFromCart(btn.dataset.id));
    });
  }

  // Update summary
  updateSummary();
}

/**
 * Update summary totals
 */
function updateSummary() {
  const totals = calculateTotals();

  const setVal = (id, val) => {
    const el = document.getElementById(id);
    if (el) el.textContent = val;
  };

  setVal('summary-subtotal', formatCurrency(totals.subtotal));
  setVal('summary-tax', formatCurrency(totals.pajak));
  setVal('summary-total', formatCurrency(totals.totalHarga));
  setVal('summary-profit', formatCurrency(totals.profit));
  setVal('cart-count', totals.totalItems);

  const checkoutBtn = document.getElementById('cart-checkout-btn');
  if (checkoutBtn) {
    checkoutBtn.disabled = cartItems.length === 0;
  }
}

/**
 * Update mobile cart badge
 */
function updateCartBadge() {
  const badge = document.getElementById('mobile-cart-badge');
  const totalItems = cartItems.reduce((sum, i) => sum + i.qty, 0);
  if (badge) {
    badge.textContent = totalItems;
    badge.style.display = totalItems > 0 ? 'flex' : 'none';
  }
}

/**
 * Show checkout modal
 */
function showCheckoutModal() {
  const totals = calculateTotals();

  showModal({
    title: '💳 Pembayaran',
    body: `
      <div class="checkout-summary mb-lg">
        <div class="summary-row">
          <span class="label">Subtotal (${totals.totalItems} item)</span>
          <span class="value fw-600">${formatCurrency(totals.subtotal)}</span>
        </div>
        <div class="summary-row">
          <span class="label">${CONFIG.TAX_LABEL}</span>
          <span class="value">${formatCurrency(totals.pajak)}</span>
        </div>
        <div class="summary-row total" style="font-size:var(--text-xl); margin-top:var(--space-sm); padding-top:var(--space-sm); border-top:2px solid var(--color-latte);">
          <span class="label">Total Bayar</span>
          <span class="value" style="color:var(--color-espresso);">${formatCurrency(totals.totalHarga)}</span>
        </div>
      </div>

      <div class="form-group">
        <label>Metode Pembayaran</label>
        <div class="payment-methods" id="payment-methods">
          <div class="payment-method selected" data-method="Cash">
            <span class="method-icon">💵</span>
            Cash
          </div>
          <div class="payment-method" data-method="QRIS">
            <span class="method-icon">📱</span>
            QRIS
          </div>
          <div class="payment-method" data-method="Transfer">
            <span class="method-icon">🏦</span>
            Transfer
          </div>
        </div>
      </div>

      <div class="form-group" id="cash-input-group">
        <label>Uang Diterima</label>
        <input type="number" id="cash-received" placeholder="Masukkan nominal..." min="0" step="1000">
      </div>

      <div class="change-display" id="change-display" style="display:none;">
        <div class="change-label">Kembalian</div>
        <div class="change-value" id="change-value">Rp 0</div>
      </div>
    `,
    footer: `
      <button class="btn btn-ghost" id="checkout-cancel">Batal</button>
      <button class="btn btn-primary btn-lg" id="checkout-confirm">
        ✅ Bayar ${formatCurrency(totals.totalHarga)}
      </button>
    `,
    onMount: (container) => {
      let selectedMethod = 'Cash';
      const cashGroup = container.querySelector('#cash-input-group');
      const cashInput = container.querySelector('#cash-received');
      const changeDisplay = container.querySelector('#change-display');
      const changeValue = container.querySelector('#change-value');

      // Payment method selection
      container.querySelectorAll('.payment-method').forEach(el => {
        el.addEventListener('click', () => {
          container.querySelectorAll('.payment-method').forEach(m => m.classList.remove('selected'));
          el.classList.add('selected');
          selectedMethod = el.dataset.method;

          if (selectedMethod === 'Cash') {
            cashGroup.style.display = 'block';
          } else {
            cashGroup.style.display = 'none';
            changeDisplay.style.display = 'none';
          }
        });
      });

      // Cash input → calculate change
      cashInput?.addEventListener('input', () => {
        const received = Number(cashInput.value) || 0;
        const change = received - totals.totalHarga;
        if (received > 0) {
          changeDisplay.style.display = 'block';
          changeValue.textContent = formatCurrency(Math.max(0, change));
          changeValue.style.color = change >= 0 ? 'var(--color-sage)' : 'var(--color-danger)';
        } else {
          changeDisplay.style.display = 'none';
        }
      });

      // Cancel
      container.querySelector('#checkout-cancel').addEventListener('click', closeModal);

      // Confirm
      container.querySelector('#checkout-confirm').addEventListener('click', async () => {
        const cashReceived = Number(cashInput?.value) || 0;

        // Validate cash
        if (selectedMethod === 'Cash' && cashReceived < totals.totalHarga) {
          eventBus.emit('toast', { type: 'error', message: 'Uang yang diterima kurang!' });
          return;
        }

        // Show loading state
        const confirmBtn = container.querySelector('#checkout-confirm');
        const cancelBtn = container.querySelector('#checkout-cancel');
        const closeBtn = container.querySelector('#modal-close-btn');
        const modalBody = container.querySelector('#modal-body');
        const modalFooter = container.querySelector('#modal-footer');

        // Disable buttons
        confirmBtn.disabled = true;
        cancelBtn.disabled = true;
        if (closeBtn) closeBtn.style.display = 'none';

        // Show loading overlay in modal body
        modalBody.innerHTML = `
          <div class="checkout-loading-overlay">
            <div class="checkout-spinner"></div>
            <p class="checkout-loading-text">Memproses pembayaran...</p>
            <p class="checkout-loading-subtext">Mohon tunggu sebentar</p>
          </div>
        `;

        // Hide footer during processing
        if (modalFooter) modalFooter.style.display = 'none';

        try {
          await processCheckout(selectedMethod, cashReceived);

          // Show success animation before closing
          modalBody.innerHTML = `
            <div class="checkout-loading-overlay">
              <div class="checkout-success-icon">
                <svg viewBox="0 0 52 52" class="checkout-checkmark">
                  <circle class="checkout-checkmark-circle" cx="26" cy="26" r="24" fill="none"/>
                  <path class="checkout-checkmark-check" fill="none" d="M14 27l7 7 16-16"/>
                </svg>
              </div>
              <p class="checkout-loading-text checkout-success-text">Pembayaran Berhasil!</p>
              <p class="checkout-loading-subtext">${formatCurrency(totals.totalHarga)}</p>
            </div>
          `;

          // Wait for success animation then close
          await new Promise(resolve => setTimeout(resolve, 1600));
          closeModal();
        } catch (err) {
          // Restore modal on error
          eventBus.emit('toast', { type: 'error', message: 'Gagal memproses pembayaran!' });
          closeModal();
        }
      });
    },
    size: 'md',
  });
}

/**
 * Process checkout transaction
 */
async function processCheckout(metodePembayaran, uangDiterima) {
  const totals = calculateTotals();
  const kembalian = metodePembayaran === 'Cash' ? (uangDiterima - totals.totalHarga) : 0;

  // Build items summary string
  const itemTerjual = cartItems.map(i => `${i.nama} x${i.qty}`).join(', ');

  const transaction = {
    idTransaksi: generateTransactionId(),
    waktu: new Date().toISOString(),
    itemTerjual,
    items: cartItems.map(i => ({ id: i.id, nama: i.nama, qty: i.qty, hargaJual: i.hargaJual, hpp: i.hpp })),
    subtotal: totals.subtotal,
    totalHarga: totals.totalHarga,
    totalHPP: totals.totalHPP,
    profitBersih: totals.profit,
    pajak: totals.pajak,
    metodePembayaran,
    uangDiterima: metodePembayaran === 'Cash' ? uangDiterima : totals.totalHarga,
    kembalian,
  };

  // 1. Always save to IndexedDB
  await saveTransaction(transaction);

  // 2. Try to send to Google Sheets
  if (getOnlineStatus()) {
    try {
      await saveTransactionToSheet(transaction);
      eventBus.emit('toast', { type: 'success', message: `Transaksi ${transaction.idTransaksi} berhasil!` });
    } catch (err) {
      console.warn('[Checkout] API save failed, queuing...', err);
      await queueTransaction(transaction);
      eventBus.emit('toast', { type: 'info', message: 'Transaksi disimpan offline, akan disinkronkan nanti.' });
    }
  } else {
    await queueTransaction(transaction);
    eventBus.emit('toast', { type: 'info', message: 'Mode offline — Transaksi disimpan lokal.' });
  }

  // 3. Print receipt
  if (isPrinterConnected()) {
    try {
      await printReceipt(transaction, cartItems);
    } catch (err) {
      console.error('[Checkout] Print error:', err);
    }
  }

  // 4. Clear cart (modal closing is handled by the caller now)
  clearCart();

  // Close mobile cart panel if open
  const cartPanel = document.getElementById('cart-panel');
  if (cartPanel) cartPanel.classList.remove('open');
}
