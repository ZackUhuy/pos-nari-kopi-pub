/**
 * Nari Kopi — Admin Page (CRUD Menu)
 */
import { CONFIG } from '../config.js';
import { fetchMenu, addMenuItem, updateMenuItem, deleteMenuItem } from '../services/api.js';
import { formatCurrency } from '../utils/formatter.js';
import { generateMenuId, eventBus } from '../utils/helpers.js';
import { showModal, closeModal, showConfirm } from '../components/modal.js';
import { getCachedMenu, setCachedMenu } from '../services/db.js';
import { queueMenuAction, getOnlineStatus } from '../services/sync.js';

let menuData = [];
let isAuthenticated = false;

/**
 * Render the Admin page
 */
export async function renderAdmin(container) {
  if (!isAuthenticated) {
    renderPinGate(container);
    return;
  }

  container.innerHTML = `
    <div class="admin-page">
      <div class="admin-header">
        <div>
          <h2>📋 Manajemen Menu</h2>
          <span class="subtitle">Kelola data master menu Nari Kopi</span>
        </div>
        <button class="btn btn-primary" id="btn-add-menu">
          ➕ Tambah Menu
        </button>
      </div>

      <div class="menu-table-wrapper" id="menu-table-wrapper">
        <table class="menu-table" id="menu-table">
          <thead>
            <tr>
              <th class="col-foto">Foto</th>
              <th>Nama</th>
              <th>Kategori</th>
              <th>Harga Jual</th>
              <th>HPP</th>
              <th>Margin</th>
              <th>Stok</th>
              <th class="col-actions">Aksi</th>
            </tr>
          </thead>
          <tbody id="menu-tbody">
            <tr><td colspan="8" class="text-center" style="padding:2rem;">Memuat data...</td></tr>
          </tbody>
        </table>
      </div>

      <div class="admin-cards-view" id="admin-cards-view">
        <!-- Mobile card view -->
      </div>
    </div>
  `;

  // Add menu button
  document.getElementById('btn-add-menu')?.addEventListener('click', () => showMenuForm());

  // Listen for background sync completions to refresh UI
  const handleSyncRefreshed = () => {
    // Self-cleaning check: if admin table element is no longer in DOM, remove listener
    if (!document.getElementById('menu-tbody')) {
      eventBus.off('sync-data-refreshed', handleSyncRefreshed);
      return;
    }
    loadAdminMenu();
  };
  eventBus.on('sync-data-refreshed', handleSyncRefreshed);

  // Load data
  await loadAdminMenu();
}

/**
 * Render PIN gate
 */
function renderPinGate(container) {
  container.innerHTML = `
    <div class="pin-gate">
      <div class="pin-card">
        <div class="pin-icon">🔐</div>
        <h3>Area Admin</h3>
        <p>Masukkan PIN untuk mengakses<br>manajemen menu.</p>
        <input type="password" id="pin-input" maxlength="6" placeholder="••••" autocomplete="off">
        <button class="btn btn-primary btn-block" id="pin-submit">Masuk</button>
        <div class="pin-error" id="pin-error">PIN salah! Coba lagi.</div>
      </div>
    </div>
  `;

  const pinInput = document.getElementById('pin-input');
  const pinSubmit = document.getElementById('pin-submit');
  const pinError = document.getElementById('pin-error');

  const verifyPin = () => {
    if (pinInput.value === CONFIG.ADMIN_PIN) {
      isAuthenticated = true;
      renderAdmin(container);
    } else {
      pinError.classList.add('show');
      pinInput.value = '';
      pinInput.focus();
      setTimeout(() => pinError.classList.remove('show'), 2000);
    }
  };

  pinSubmit.addEventListener('click', verifyPin);
  pinInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') verifyPin();
  });

  setTimeout(() => pinInput.focus(), 100);
}

/**
 * Load menu data (API with fallback to cache)
 */
async function loadAdminMenu() {
  try {
    if (getOnlineStatus()) {
      const result = await fetchMenu();
      if (result && result.data) {
        menuData = result.data;
        await setCachedMenu(menuData); // Update cache locally
      }
    } else {
      throw new Error('Device is offline');
    }
  } catch (err) {
    console.warn('[Admin] Failed to load menu from API, falling back to cache:', err);
    menuData = await getCachedMenu();

    eventBus.emit('toast', { 
      type: 'info', 
      message: 'Mode luring — Menampilkan menu dari cache lokal.' 
    });
  }

  renderMenuTable();
  renderMenuCards();
}

/**
 * Render desktop table
 */
function renderMenuTable() {
  const tbody = document.getElementById('menu-tbody');
  if (!tbody) return;

  if (menuData.length === 0) {
    tbody.innerHTML = `<tr><td colspan="8" class="text-center" style="padding:2rem; color:var(--color-stone);">
      Belum ada data menu. Klik "Tambah Menu" untuk memulai.
    </td></tr>`;
    return;
  }

  tbody.innerHTML = menuData.map(item => {
    const margin = item.hargaJual - (item.hpp || 0);
    const marginPct = item.hargaJual > 0 ? Math.round((margin / item.hargaJual) * 100) : 0;
    const stok = item.stok !== undefined && item.stok !== null && item.stok !== '' ? Number(item.stok) : null;
    let stockClass = 'in-stock';
    if (stok !== null) {
      if (stok <= 0) stockClass = 'out-of-stock';
      else if (stok <= 5) stockClass = 'low-stock';
    }

    return `
      <tr>
        <td class="col-foto">
          ${item.foto
            ? `<img src="${item.foto}" alt="${item.nama}" onerror="this.parentElement.innerHTML='<div class=\\'no-photo\\'>☕</div>'">`
            : '<div class="no-photo">☕</div>'
          }
        </td>
        <td><strong>${item.nama}</strong></td>
        <td><span class="category-badge">${item.kategori || '-'}</span></td>
        <td>${formatCurrency(item.hargaJual)}</td>
        <td>${formatCurrency(item.hpp || 0)}</td>
        <td class="text-success fw-600">${formatCurrency(margin)} (${marginPct}%)</td>
        <td>
          ${stok !== null
            ? `<span class="stock-badge ${stockClass}">${stok}</span>`
            : '-'
          }
        </td>
        <td class="col-actions">
          <button class="btn-edit" data-id="${item.id}">✏️ Edit</button>
          <button class="btn-delete" data-id="${item.id}">🗑️</button>
        </td>
      </tr>
    `;
  }).join('');

  // Edit buttons
  tbody.querySelectorAll('.btn-edit').forEach(btn => {
    btn.addEventListener('click', () => {
      const item = menuData.find(m => m.id === btn.dataset.id);
      if (item) showMenuForm(item);
    });
  });

  // Delete buttons
  tbody.querySelectorAll('.btn-delete').forEach(btn => {
    btn.addEventListener('click', () => {
      const item = menuData.find(m => m.id === btn.dataset.id);
      if (item) {
        showConfirm(`Hapus menu "${item.nama}"?`, () => handleDeleteMenu(item));
      }
    });
  });
}

/**
 * Render mobile cards view
 */
function renderMenuCards() {
  const cardsView = document.getElementById('admin-cards-view');
  if (!cardsView) return;

  if (menuData.length === 0) {
    cardsView.innerHTML = `<div class="empty-state"><p>Belum ada data menu.</p></div>`;
    return;
  }

  cardsView.innerHTML = menuData.map(item => `
    <div class="admin-menu-card">
      <div class="amc-top">
        ${item.foto
          ? `<img class="amc-img" src="${item.foto}" alt="${item.nama}" onerror="this.className='amc-no-img'; this.innerHTML='☕';">`
          : '<div class="amc-no-img">☕</div>'
        }
        <div>
          <div class="amc-name">${item.nama}</div>
          <span class="category-badge">${item.kategori || '-'}</span>
        </div>
      </div>
      <div class="amc-details">
        <span class="detail-label">Harga Jual:</span>
        <span class="fw-600">${formatCurrency(item.hargaJual)}</span>
        <span class="detail-label">HPP:</span>
        <span>${formatCurrency(item.hpp || 0)}</span>
        <span class="detail-label">Stok:</span>
        <span>${item.stok ?? '-'}</span>
      </div>
      <div class="amc-actions">
        <button class="btn btn-outline btn-sm btn-edit-card" data-id="${item.id}">✏️ Edit</button>
        <button class="btn btn-danger btn-sm btn-delete-card" data-id="${item.id}">🗑️ Hapus</button>
      </div>
    </div>
  `).join('');

  cardsView.querySelectorAll('.btn-edit-card').forEach(btn => {
    btn.addEventListener('click', () => {
      const item = menuData.find(m => m.id === btn.dataset.id);
      if (item) showMenuForm(item);
    });
  });

  cardsView.querySelectorAll('.btn-delete-card').forEach(btn => {
    btn.addEventListener('click', () => {
      const item = menuData.find(m => m.id === btn.dataset.id);
      if (item) {
        showConfirm(`Hapus menu "${item.nama}"?`, () => handleDeleteMenu(item));
      }
    });
  });
}

/**
 * Handle delete menu item (online API or offline queue fallback)
 */
async function handleDeleteMenu(item) {
  const isOnline = getOnlineStatus();
  let deletedOnline = false;

  if (isOnline) {
    try {
      await deleteMenuItem(item.id);
      deletedOnline = true;
      eventBus.emit('toast', { type: 'success', message: `"${item.nama}" berhasil dihapus dari server.` });
    } catch (apiErr) {
      console.warn('[Admin] API delete failed, queuing action:', apiErr);
    }
  }

  try {
    // 1. Remove from local cache instantly
    const currentCache = await getCachedMenu();
    const updatedCache = currentCache.filter(m => m.id !== item.id);
    await setCachedMenu(updatedCache);

    // 2. Queue action if API failed
    if (!deletedOnline) {
      await queueMenuAction('delete', item.id);
      eventBus.emit('toast', { 
        type: 'info', 
        message: `"${item.nama}" dihapus secara lokal. Perubahan akan disinkronkan saat online.` 
      });
    }

    // Refresh UI
    await loadAdminMenu();
  } catch (err) {
    console.error('[Admin] Failed to delete menu locally:', err);
    eventBus.emit('toast', { type: 'error', message: 'Gagal menghapus menu secara lokal.' });
  }
}

/**
 * Show add/edit menu form
 */
function showMenuForm(existingItem = null) {
  const isEdit = !!existingItem;

  showModal({
    title: isEdit ? '✏️ Edit Menu' : '➕ Tambah Menu Baru',
    body: `
      <div class="form-group">
        <label>Nama Menu *</label>
        <input type="text" id="form-nama" value="${isEdit ? existingItem.nama : ''}" placeholder="Contoh: Espresso" required>
      </div>
      <div class="form-group">
        <label>Kategori *</label>
        <input type="text" id="form-kategori" value="${isEdit ? existingItem.kategori : ''}" placeholder="Contoh: Kopi, Non-Kopi, Makanan" list="category-list">
        <datalist id="category-list">
          ${[...new Set(menuData.map(m => m.kategori).filter(Boolean))].map(c => `<option value="${c}">`).join('')}
        </datalist>
      </div>
      <div class="form-row">
        <div class="form-group">
          <label>Harga Jual (Rp) *</label>
          <input type="number" id="form-harga" value="${isEdit ? existingItem.hargaJual : ''}" placeholder="25000" min="0" step="500">
        </div>
        <div class="form-group">
          <label>HPP (Rp) *</label>
          <input type="number" id="form-hpp" value="${isEdit ? existingItem.hpp || '' : ''}" placeholder="10000" min="0" step="500">
        </div>
      </div>
      <div class="form-row">
        <div class="form-group">
          <label>Stok</label>
          <input type="number" id="form-stok" value="${isEdit ? existingItem.stok ?? '' : ''}" placeholder="99" min="0">
        </div>
        <div class="form-group">
          <label>URL Foto</label>
          <input type="url" id="form-foto" value="${isEdit ? existingItem.foto || '' : ''}" placeholder="https://...">
        </div>
      </div>
    `,
    footer: `
      <button class="btn btn-ghost" id="form-cancel">Batal</button>
      <button class="btn btn-primary" id="form-save">${isEdit ? '💾 Simpan Perubahan' : '➕ Tambah'}</button>
    `,
    onMount: (container) => {
      container.querySelector('#form-cancel').addEventListener('click', closeModal);

      container.querySelector('#form-save').addEventListener('click', async () => {
        const nama = container.querySelector('#form-nama').value.trim();
        const kategori = container.querySelector('#form-kategori').value.trim();
        const hargaJual = Number(container.querySelector('#form-harga').value);
        const hpp = Number(container.querySelector('#form-hpp').value) || 0;
        const stok = container.querySelector('#form-stok').value;
        const foto = container.querySelector('#form-foto').value.trim();

        // Validate
        if (!nama || !kategori || !hargaJual) {
          eventBus.emit('toast', { type: 'error', message: 'Nama, Kategori, dan Harga Jual wajib diisi!' });
          return;
        }

        const item = {
          id: isEdit ? existingItem.id : generateMenuId(),
          nama,
          kategori,
          hargaJual,
          hpp,
          stok: stok !== '' ? Number(stok) : '',
          foto,
        };

        const isOnline = getOnlineStatus();
        let savedOnline = false;

        // Try online saving if online
        if (isOnline) {
          try {
            if (isEdit) {
              await updateMenuItem(item);
            } else {
              await addMenuItem(item);
            }
            savedOnline = true;
            eventBus.emit('toast', { type: 'success', message: `"${nama}" berhasil disimpan ke server.` });
          } catch (apiErr) {
            console.warn('[Admin] API write failed, falling back to local queue:', apiErr);
          }
        }

        try {
          // 1. Update local cache
          const currentCache = await getCachedMenu();
          if (isEdit) {
            const index = currentCache.findIndex(m => m.id === item.id);
            if (index !== -1) {
              currentCache[index] = item;
            }
          } else {
            currentCache.push(item);
          }
          await setCachedMenu(currentCache);

          // 2. Queue actions if API failed
          if (!savedOnline) {
            await queueMenuAction(isEdit ? 'update' : 'add', item);
            eventBus.emit('toast', { 
              type: 'info', 
              message: `"${nama}" disimpan lokal. Perubahan akan disinkronkan saat online.` 
            });
          }

          closeModal();
          // Reload view
          await loadAdminMenu();
        } catch (localErr) {
          console.error('[Admin] Local cache write failed:', localErr);
          eventBus.emit('toast', { type: 'error', message: 'Gagal memperbarui menu lokal.' });
        }
      });

      // Focus first input
      setTimeout(() => container.querySelector('#form-nama')?.focus(), 100);
    },
  });
}
