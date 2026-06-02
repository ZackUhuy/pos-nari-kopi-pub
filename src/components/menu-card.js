/**
 * Nari Kopi — Menu Card Component
 */
import { formatCurrency } from '../utils/formatter.js';

/**
 * Create a menu card HTML string
 * @param {Object} item - Menu item data
 * @param {Function} onAdd - Callback when add button clicked
 * @returns {HTMLElement}
 */
export function createMenuCard(item) {
  const card = document.createElement('div');
  card.className = 'menu-card';
  card.dataset.id = item.id;

  const isOutOfStock = item.stok !== undefined && item.stok !== null && item.stok !== '' && Number(item.stok) <= 0;

  const imageContent = item.foto
    ? `<img src="${item.foto}" alt="${item.nama}" loading="lazy" onerror="this.parentElement.innerHTML='☕'">`
    : '☕';

  card.innerHTML = `
    <div class="card-image">${imageContent}</div>
    <div class="card-info">
      <div class="card-category">${item.kategori || ''}</div>
      <div class="card-name" title="${item.nama}">${item.nama}</div>
    </div>
    <div class="card-bottom">
      <span class="card-price">${formatCurrency(item.hargaJual)}</span>
      <button class="card-add-btn" aria-label="Tambah ${item.nama}" ${isOutOfStock ? 'disabled' : ''}>+</button>
    </div>
    ${isOutOfStock ? '<div class="out-of-stock">Habis</div>' : ''}
  `;

  return card;
}
