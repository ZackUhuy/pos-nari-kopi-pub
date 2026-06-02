/**
 * Nari Kopi — POS (Kasir) Page
 */
import { fetchMenu } from '../services/api.js';
import { getCachedMenu, setCachedMenu } from '../services/db.js';
import { createMenuCard } from '../components/menu-card.js';
import { renderCartPanel, addToCart } from '../components/cart.js';
import { eventBus, debounce } from '../utils/helpers.js';

let menuData = [];
let activeFilter = 'Semua';

/**
 * Render the POS page
 */
export async function renderPOS(container) {
  container.innerHTML = `
    <div class="pos-layout">
      <div class="menu-panel">
        <div class="menu-panel-header">
          <h2>Menu</h2>
          <div class="search-box">
            <span class="search-icon">🔍</span>
            <input type="text" id="menu-search" placeholder="Cari menu..." autocomplete="off">
          </div>
        </div>
        <div class="filter-bar" id="filter-bar">
          <!-- Category pills rendered dynamically -->
        </div>
        <div class="menu-grid" id="menu-grid">
          <!-- Loading skeleton -->
          ${renderSkeletons(8)}
        </div>
      </div>
      <div id="cart-panel-container"></div>
    </div>

    <!-- Mobile Cart Toggle -->
    <button class="mobile-cart-toggle" id="mobile-cart-toggle" aria-label="Buka Keranjang">
      🛒
      <span class="mobile-cart-badge" id="mobile-cart-badge" style="display:none;">0</span>
    </button>
  `;

  // Render cart panel
  const cartContainer = document.getElementById('cart-panel-container');
  const cartPanel = renderCartPanel();
  cartContainer.replaceWith(cartPanel);

  // Mobile cart toggle
  const mobileToggle = document.getElementById('mobile-cart-toggle');
  if (mobileToggle) {
    mobileToggle.addEventListener('click', () => {
      const panel = document.getElementById('cart-panel');
      panel?.classList.toggle('open');
    });
  }

  // Search
  const searchInput = document.getElementById('menu-search');
  if (searchInput) {
    searchInput.addEventListener('input', debounce((e) => {
      renderMenuGrid(e.target.value.trim());
    }, 250));
  }

  // Load menu data
  await loadMenuData();
}

/**
 * Load menu data (API with fallback to cache)
 */
async function loadMenuData() {
  try {
    // Try API first
    const result = await fetchMenu();
    if (result && result.data) {
      menuData = result.data;
      await setCachedMenu(menuData);
    }
  } catch (err) {
    console.warn('[POS] API fetch failed, using cache', err);
    // Fallback to cached data
    menuData = await getCachedMenu();

    if (menuData.length === 0) {
      // Use demo data if no cache
      menuData = getDemoMenu();
    }

    eventBus.emit('toast', {
      type: 'info',
      message: 'Mode offline — Menggunakan data cache.',
    });
  }

  renderFilterBar();
  renderMenuGrid();
}

/**
 * Render category filter pills
 */
function renderFilterBar() {
  const filterBar = document.getElementById('filter-bar');
  if (!filterBar) return;

  const categories = ['Semua', ...new Set(menuData.map(i => i.kategori).filter(Boolean))];

  filterBar.innerHTML = categories.map(cat => `
    <button class="filter-pill ${cat === activeFilter ? 'active' : ''}" data-category="${cat}">
      ${cat}
    </button>
  `).join('');

  filterBar.querySelectorAll('.filter-pill').forEach(pill => {
    pill.addEventListener('click', () => {
      activeFilter = pill.dataset.category;
      filterBar.querySelectorAll('.filter-pill').forEach(p => p.classList.remove('active'));
      pill.classList.add('active');
      renderMenuGrid(document.getElementById('menu-search')?.value?.trim());
    });
  });
}

/**
 * Render menu grid with optional search filter
 */
function renderMenuGrid(searchTerm = '') {
  const grid = document.getElementById('menu-grid');
  if (!grid) return;

  let filtered = menuData;

  // Category filter
  if (activeFilter !== 'Semua') {
    filtered = filtered.filter(i => i.kategori === activeFilter);
  }

  // Search filter
  if (searchTerm) {
    const term = searchTerm.toLowerCase();
    filtered = filtered.filter(i =>
      i.nama.toLowerCase().includes(term) ||
      (i.kategori && i.kategori.toLowerCase().includes(term))
    );
  }

  if (filtered.length === 0) {
    grid.innerHTML = `
      <div class="empty-state" style="grid-column: 1 / -1;">
        <div class="empty-icon">🔍</div>
        <p>Menu tidak ditemukan.</p>
      </div>
    `;
    return;
  }

  grid.innerHTML = '';
  filtered.forEach(item => {
    const card = createMenuCard(item);
    const addBtn = card.querySelector('.card-add-btn');
    if (addBtn && !addBtn.disabled) {
      addBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        addToCart(item);

        // Visual feedback
        addBtn.style.transform = 'scale(1.3)';
        setTimeout(() => { addBtn.style.transform = ''; }, 200);
      });
    }
    // Also allow clicking the card itself
    card.addEventListener('click', () => {
      if (!card.querySelector('.out-of-stock')) {
        addToCart(item);
      }
    });
    grid.appendChild(card);
  });
}

/**
 * Render skeleton loading cards
 */
function renderSkeletons(count) {
  return Array(count).fill(`
    <div class="menu-card">
      <div class="skeleton" style="height:140px;"></div>
      <div style="padding: 0.75rem;">
        <div class="skeleton" style="height:12px; width:50%; margin-bottom:8px;"></div>
        <div class="skeleton" style="height:16px; width:80%; margin-bottom:8px;"></div>
        <div class="skeleton" style="height:14px; width:40%;"></div>
      </div>
    </div>
  `).join('');
}

/**
 * Demo menu for offline/first-run
 */
function getDemoMenu() {
  return [
    { id: 'MNU-001', kategori: 'Kopi', nama: 'Espresso', foto: '', hargaJual: 18000, hpp: 5000, stok: 99 },
    { id: 'MNU-002', kategori: 'Kopi', nama: 'Americano', foto: '', hargaJual: 22000, hpp: 6000, stok: 99 },
    { id: 'MNU-003', kategori: 'Kopi', nama: 'Cappuccino', foto: '', hargaJual: 28000, hpp: 8000, stok: 99 },
    { id: 'MNU-004', kategori: 'Kopi', nama: 'Caffe Latte', foto: '', hargaJual: 28000, hpp: 8000, stok: 99 },
    { id: 'MNU-005', kategori: 'Kopi', nama: 'Mocha Latte', foto: '', hargaJual: 32000, hpp: 10000, stok: 99 },
    { id: 'MNU-006', kategori: 'Kopi', nama: 'Affogato', foto: '', hargaJual: 35000, hpp: 12000, stok: 99 },
    { id: 'MNU-007', kategori: 'Non-Kopi', nama: 'Matcha Latte', foto: '', hargaJual: 30000, hpp: 10000, stok: 99 },
    { id: 'MNU-008', kategori: 'Non-Kopi', nama: 'Cokelat Panas', foto: '', hargaJual: 25000, hpp: 8000, stok: 99 },
    { id: 'MNU-009', kategori: 'Non-Kopi', nama: 'Teh Tarik', foto: '', hargaJual: 20000, hpp: 5000, stok: 99 },
    { id: 'MNU-010', kategori: 'Makanan', nama: 'Croissant', foto: '', hargaJual: 25000, hpp: 10000, stok: 99 },
    { id: 'MNU-011', kategori: 'Makanan', nama: 'Roti Bakar', foto: '', hargaJual: 22000, hpp: 8000, stok: 99 },
    { id: 'MNU-012', kategori: 'Makanan', nama: 'Pisang Goreng', foto: '', hargaJual: 18000, hpp: 6000, stok: 99 },
  ];
}
