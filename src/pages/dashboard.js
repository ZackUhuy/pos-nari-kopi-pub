/**
 * Nari Kopi — Dashboard Page
 */
import { fetchDashboardData, fetchTransactions } from '../services/api.js';
import { getTransactions, getCachedMenu } from '../services/db.js';
import { formatCurrency, formatTime } from '../utils/formatter.js';
import { getTodayString, eventBus } from '../utils/helpers.js';
import { exportTransactionsCSV } from '../services/csv-export.js';

let dashboardData = null;
let transactionsList = [];
let menuList = [];

/**
 * Render Dashboard page
 */
export async function renderDashboard(container) {
  const today = getTodayString();

  container.innerHTML = `
    <div class="dashboard-page">
      <div class="dashboard-header">
        <div>
          <h2>📊 Dashboard</h2>
          <span class="subtitle" style="font-size:var(--text-sm); color:var(--color-stone);">Analisis performa penjualan</span>
        </div>
        <div class="dashboard-header-actions">
          <div class="dashboard-filters">
            <button class="filter-btn active" data-filter="today">Hari Ini</button>
            <button class="filter-btn" data-filter="week">Minggu Ini</button>
            <button class="filter-btn" data-filter="month">Bulan Ini</button>
          </div>
          <div class="date-picker-wrapper">
            <input type="date" id="dashboard-date" value="${today}" title="Pilih tanggal spesifik">
          </div>
          <button class="btn btn-outline btn-sm" id="btn-refresh" title="Refresh">🔄 Refresh</button>
          <button class="btn btn-success btn-sm" id="btn-export-csv">📥 Ekspor CSV</button>
        </div>
      </div>

      <!-- Metric Cards -->
      <div class="metrics-grid" id="metrics-grid">
        <div class="metric-card revenue">
          <div class="metric-icon">💰</div>
          <div class="metric-label">Pendapatan</div>
          <div class="metric-value" id="metric-revenue">-</div>
        </div>
        <div class="metric-card transactions">
          <div class="metric-icon">📋</div>
          <div class="metric-label">Total Transaksi</div>
          <div class="metric-value" id="metric-transactions">-</div>
        </div>
        <div class="metric-card profit">
          <div class="metric-icon">📈</div>
          <div class="metric-label">Profit Bersih</div>
          <div class="metric-value" id="metric-profit">-</div>
        </div>
      </div>

      <!-- Charts Section -->
      <div class="dashboard-charts">
        <div class="chart-card line-chart-card">
          <div class="chart-card-header">
            <h3>📈 Tren Penjualan</h3>
            <div class="chart-legend">
              <span class="legend-item"><span class="legend-dot" style="background:var(--color-mocha);"></span> Pendapatan</span>
              <span class="legend-item"><span class="legend-dot" style="background:var(--color-sage);"></span> Profit</span>
            </div>
          </div>
          <div class="chart-wrapper" id="line-chart-wrapper">
            <div class="dashboard-loading"><div class="spinner"></div><p>Memuat grafik...</p></div>
          </div>
        </div>

        <div class="chart-card donut-chart-card">
          <div class="chart-card-header">
            <h3>💳 Metode Pembayaran</h3>
          </div>
          <div class="chart-wrapper" id="donut-chart-wrapper">
            <div class="dashboard-loading"><div class="spinner"></div><p>Memuat grafik...</p></div>
          </div>
        </div>
      </div>

      <!-- Top Performers Section -->
      <div class="dashboard-charts top-performers" style="margin-bottom:var(--space-xl);">
        <div class="chart-card leaderboard-card">
          <div class="chart-card-header">
            <h3>🏆 Menu Terlaris</h3>
          </div>
          <div class="leaderboard-wrapper" id="top-menus-wrapper">
            <div class="dashboard-loading"><div class="spinner"></div><p>Memuat data...</p></div>
          </div>
        </div>

        <div class="chart-card leaderboard-card">
          <div class="chart-card-header">
            <h3>💰 Kategori Paling Profit</h3>
          </div>
          <div class="leaderboard-wrapper" id="top-categories-wrapper">
            <div class="dashboard-loading"><div class="spinner"></div><p>Memuat data...</p></div>
          </div>
        </div>
      </div>

      <!-- Transactions Table -->
      <div class="transactions-section">
        <div class="transactions-header">
          <h3>Riwayat Transaksi</h3>
          <span class="text-muted" id="tx-count" style="font-size:var(--text-sm);">0 transaksi</span>
        </div>
        <div class="transactions-table-wrapper">
          <table class="transactions-table">
            <thead>
              <tr>
                <th>ID</th>
                <th>Waktu</th>
                <th>Item</th>
                <th>Total</th>
                <th>Profit</th>
                <th>Pajak</th>
                <th>Bayar</th>
              </tr>
            </thead>
            <tbody id="tx-tbody">
              <tr><td colspan="7" class="text-center" style="padding:2rem;">
                <div class="dashboard-loading">
                  <div class="spinner"></div>
                  <p>Memuat data...</p>
                </div>
              </td></tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `;

  let currentFilter = 'today';
  let currentDate = today;

  const filterBtns = container.querySelectorAll('.filter-btn');
  const datePicker = document.getElementById('dashboard-date');

  function updateActiveFilter(filterVal) {
    filterBtns.forEach(btn => btn.classList.remove('active'));
    if (['today', 'week', 'month'].includes(filterVal)) {
      const btn = container.querySelector(`.filter-btn[data-filter="${filterVal}"]`);
      if (btn) btn.classList.add('active');
    }
  }

  // Event listeners
  filterBtns.forEach(btn => {
    btn.addEventListener('click', (e) => {
      const filter = e.target.dataset.filter;
      currentFilter = filter;
      currentDate = ''; // clear specific date if using preset
      if (filter === 'today') datePicker.value = today;
      else datePicker.value = '';
      updateActiveFilter(filter);
      loadDashboard(filter);
    });
  });

  datePicker?.addEventListener('change', (e) => {
    if (e.target.value) {
      currentDate = e.target.value;
      currentFilter = currentDate === today ? 'today' : currentDate;
      updateActiveFilter(currentFilter);
      loadDashboard(currentFilter);
    }
  });

  document.getElementById('btn-refresh')?.addEventListener('click', () => {
    loadDashboard(currentFilter);
  });

  document.getElementById('btn-export-csv')?.addEventListener('click', () => {
    if (transactionsList.length === 0) {
      eventBus.emit('toast', { type: 'info', message: 'Tidak ada data untuk diekspor.' });
      return;
    }
    exportTransactionsCSV(transactionsList, currentFilter);
    eventBus.emit('toast', { type: 'success', message: 'File CSV berhasil diunduh!' });
  });

  // Listen to background sync refreshes to update data
  const handleSyncRefreshed = () => {
    if (!document.getElementById('tx-tbody')) {
      eventBus.off('sync-data-refreshed', handleSyncRefreshed);
      return;
    }
    loadDashboard(currentFilter);
  };
  eventBus.on('sync-data-refreshed', handleSyncRefreshed);

  // Load data
  await loadDashboard(currentFilter);
}

function filterTransactionsByDate(transactions, filter) {
  const now = new Date();
  
  return transactions.filter(tx => {
    const txDate = new Date(tx.waktu);
    
    if (filter === 'today' || filter.match(/^\d{4}-\d{2}-\d{2}$/)) {
      const targetDate = filter === 'today' ? getTodayString() : filter;
      const tDateStr = new Date(txDate.getTime() - (txDate.getTimezoneOffset() * 60000)).toISOString().split('T')[0];
      return tDateStr === targetDate;
    }
    
    if (filter === 'week') {
      const startOfWeek = new Date(now);
      const day = startOfWeek.getDay() || 7; 
      startOfWeek.setHours(0,0,0,0);
      startOfWeek.setDate(startOfWeek.getDate() - day + 1); // Monday
      return txDate >= startOfWeek;
    }
    
    if (filter === 'month') {
      return txDate.getMonth() === now.getMonth() && txDate.getFullYear() === now.getFullYear();
    }
    
    return true; // fallback for 'all' or unknown
  });
}

/**
 * Load dashboard data
 */
async function loadDashboard(dateFilter) {
  try {
    let apiDate = dateFilter;
    if (['week', 'month', 'all'].includes(dateFilter)) {
      apiDate = ''; // Get all from API to filter locally
    }

    // Load menus for aggregation
    menuList = await getCachedMenu();

    const txResult = await fetchTransactions(apiDate);

    if (txResult && txResult.data) {
      transactionsList = filterTransactionsByDate(txResult.data, dateFilter);
      dashboardData = {
        pendapatan: transactionsList.reduce((sum, tx) => sum + (tx.totalHarga || 0), 0),
        totalTransaksi: transactionsList.length,
        profit: transactionsList.reduce((sum, tx) => sum + (tx.profitBersih || 0), 0),
      };
    } else {
      await loadLocalData(dateFilter);
    }
  } catch (err) {
    console.warn('[Dashboard] API failed, using local database data:', err);
    await loadLocalData(dateFilter);
  }

  renderMetrics();
  renderCharts();
  renderLeaderboards();
  renderTransactionsTable();
}

/**
 * Render Leaderboards (Top Menus & Categories)
 */
function renderLeaderboards() {
  const menusWrapper = document.getElementById('top-menus-wrapper');
  const catWrapper = document.getElementById('top-categories-wrapper');

  if (!menusWrapper || !catWrapper) return;

  if (transactionsList.length === 0) {
    const emptyState = `<div class="empty-chart-state"><p>Belum ada transaksi.</p></div>`;
    menusWrapper.innerHTML = emptyState;
    catWrapper.innerHTML = emptyState;
    return;
  }

  const stats = aggregateMenuStats(transactionsList, menuList);
  
  // Top Menus (limit 5)
  const topMenus = stats.topMenus.slice(0, 5);
  if (topMenus.length === 0) {
    menusWrapper.innerHTML = `<div class="empty-chart-state"><p>Tidak ada data detail menu.</p></div>`;
  } else {
    const maxQty = topMenus[0].qty;
    menusWrapper.innerHTML = `<div class="leaderboard-list">` + topMenus.map((m, i) => `
      <div class="leaderboard-item">
        <div class="lb-rank">#${i+1}</div>
        <div class="lb-info">
          <div class="lb-name">${m.nama}</div>
          <div class="lb-bar-container">
            <div class="lb-bar" style="width:${(m.qty / maxQty) * 100}%; background:var(--color-mocha);"></div>
          </div>
        </div>
        <div class="lb-value">${m.qty} <span style="font-size:10px;color:var(--color-stone);">terjual</span></div>
      </div>
    `).join('') + `</div>`;
  }

  // Top Categories (limit 5)
  const topCat = stats.topCategories.slice(0, 5);
  if (topCat.length === 0) {
    catWrapper.innerHTML = `<div class="empty-chart-state"><p>Tidak ada data kategori.</p></div>`;
  } else {
    const maxProfit = topCat[0].profit;
    catWrapper.innerHTML = `<div class="leaderboard-list">` + topCat.map((c, i) => `
      <div class="leaderboard-item">
        <div class="lb-rank">#${i+1}</div>
        <div class="lb-info">
          <div class="lb-name">${c.nama}</div>
          <div class="lb-bar-container">
            <div class="lb-bar" style="width:${(c.profit / maxProfit) * 100}%; background:var(--color-sage);"></div>
          </div>
        </div>
        <div class="lb-value" style="font-weight:600; color:var(--color-sage);">${formatCurrency(c.profit)}</div>
      </div>
    `).join('') + `</div>`;
  }
}

/**
 * Aggregate menu sales & profit from transactions
 */
function aggregateMenuStats(transactions, menus) {
  const menuStats = {};
  const categoryStats = {};
  
  const menuLookup = {};
  menus.forEach(m => {
    menuLookup[m.nama.toLowerCase().trim()] = m;
  });

  transactions.forEach(tx => {
    if (tx.items && Array.isArray(tx.items)) {
      // Use exact structured data from IndexedDB
      tx.items.forEach(item => {
        const nameKey = item.nama.toLowerCase().trim();
        const mInfo = menuLookup[nameKey] || { kategori: item.kategori || 'Lainnya' };
        
        if (!menuStats[nameKey]) {
          menuStats[nameKey] = { nama: item.nama, kategori: mInfo.kategori, qty: 0, profit: 0 };
        }
        menuStats[nameKey].qty += item.qty;
        menuStats[nameKey].profit += (item.hargaJual - item.hpp) * item.qty;
        
        const cat = mInfo.kategori;
        if (!categoryStats[cat]) categoryStats[cat] = { nama: cat, profit: 0 };
        categoryStats[cat].profit += (item.hargaJual - item.hpp) * item.qty;
      });
    } else if (tx.itemTerjual) {
      // Fallback: Parse string "Kopi Susu x2, Teh x1" from API
      const itemsStr = tx.itemTerjual.split(',');
      itemsStr.forEach(str => {
        const match = str.match(/(.+?)\s+x(\d+)$/);
        if (match) {
          const name = match[1].trim();
          const qty = parseInt(match[2], 10);
          const nameKey = name.toLowerCase();
          
          const mInfo = menuLookup[nameKey] || { kategori: 'Lainnya', hargaJual: 0, hpp: 0 };
          
          if (!menuStats[nameKey]) {
            menuStats[nameKey] = { nama: name, kategori: mInfo.kategori || 'Lainnya', qty: 0, profit: 0 };
          }
          
          menuStats[nameKey].qty += qty;
          const estimatedProfit = (mInfo.hargaJual - mInfo.hpp) * qty;
          menuStats[nameKey].profit += estimatedProfit;
          
          const cat = mInfo.kategori || 'Lainnya';
          if (!categoryStats[cat]) categoryStats[cat] = { nama: cat, profit: 0 };
          categoryStats[cat].profit += estimatedProfit;
        }
      });
    }
  });
  
  const sortedByQty = Object.values(menuStats).sort((a, b) => b.qty - a.qty);
  const sortedCatByProfit = Object.values(categoryStats).sort((a, b) => b.profit - a.profit);
  
  return { topMenus: sortedByQty, topCategories: sortedCatByProfit };
}

/**
 * Load data from IndexedDB
 */
async function loadLocalData(dateFilter) {
  try {
    const allTx = await getTransactions();
    transactionsList = filterTransactionsByDate(allTx, dateFilter);
    menuList = await getCachedMenu();

    // Calculate metrics from local data
    dashboardData = {
      pendapatan: transactionsList.reduce((sum, tx) => sum + (tx.totalHarga || 0), 0),
      totalTransaksi: transactionsList.length,
      profit: transactionsList.reduce((sum, tx) => sum + (tx.profitBersih || 0), 0),
    };
  } catch (err) {
    console.error('[Dashboard] Local data failed:', err);
    dashboardData = { pendapatan: 0, totalTransaksi: 0, profit: 0 };
    transactionsList = [];
  }
}

/**
 * Render metric cards
 */
function renderMetrics() {
  const data = dashboardData || { pendapatan: 0, totalTransaksi: 0, profit: 0 };

  const setVal = (id, val) => {
    const el = document.getElementById(id);
    if (el) {
      el.textContent = val;
      // Add count-up animation trigger
      el.style.animation = 'none';
      el.offsetHeight; // trigger reflow
      el.style.animation = 'fadeIn 0.4s ease';
    }
  };

  setVal('metric-revenue', formatCurrency(data.pendapatan));
  setVal('metric-transactions', data.totalTransaksi.toString());
  setVal('metric-profit', formatCurrency(data.profit));
}

/**
 * Render charts (both Line Chart and Donut Chart)
 */
function renderCharts() {
  const lineWrapper = document.getElementById('line-chart-wrapper');
  const donutWrapper = document.getElementById('donut-chart-wrapper');

  if (!lineWrapper || !donutWrapper) return;

  if (transactionsList.length === 0) {
    lineWrapper.innerHTML = `
      <div class="empty-chart-state">
        <div style="font-size:2rem; margin-bottom:var(--space-xs);">📊</div>
        <p>Belum ada transaksi pada tanggal ini.</p>
      </div>
    `;
    donutWrapper.innerHTML = `
      <div class="empty-chart-state">
        <div style="font-size:2rem; margin-bottom:var(--space-xs);">💳</div>
        <p>Tidak ada data metode pembayaran.</p>
      </div>
    `;
    return;
  }

  // 1. Process Line Chart
  const HOURS = ['08:00', '10:00', '12:00', '14:00', '16:00', '18:00', '20:00', '22:00'];
  const slots = aggregateHourlyData(transactionsList);
  const maxRevenue = Math.max(...slots.map(s => s.revenue), 0);
  const maxProfit = Math.max(...slots.map(s => s.profit), 0);
  const maxVal = Math.max(maxRevenue, maxProfit, 10000);
  const maxY = Math.ceil(maxVal * 1.15); // Add top padding for graphs

  lineWrapper.innerHTML = renderLineChartHTML(slots, maxY, HOURS);
  initLineChartTracking(slots, HOURS);

  // 2. Process Donut Chart
  donutWrapper.innerHTML = drawDonutChart(transactionsList);
}

/**
 * Aggregate transactions into 2-hour slots starting from 08:00
 */
function aggregateHourlyData(transactions) {
  // Slots: 08:00, 10:00, 12:00, 14:00, 16:00, 18:00, 20:00, 22:00
  const slots = Array(8).fill(0).map(() => ({ revenue: 0, profit: 0 }));

  transactions.forEach(tx => {
    const txDate = new Date(tx.waktu);
    const hour = txDate.getHours();

    let slotIdx = Math.floor((hour - 8) / 2);
    if (hour < 8) slotIdx = 0; // group earlier sales into morning slot
    if (slotIdx > 7) slotIdx = 7; // group late night sales into evening slot

    slots[slotIdx].revenue += tx.totalHarga || 0;
    slots[slotIdx].profit += tx.profitBersih || 0;
  });

  return slots;
}

/**
 * Generate HTML & SVG code for Line Chart
 */
function renderLineChartHTML(slots, maxY, hours) {
  const width = 500;
  const height = 220;
  const paddingLeft = 55;
  const paddingRight = 20;
  const paddingTop = 20;
  const paddingBottom = 30;
  const innerWidth = width - paddingLeft - paddingRight;
  const innerHeight = height - paddingTop - paddingBottom;

  const getX = (idx) => paddingLeft + (idx * innerWidth / 7);
  const getY = (val) => height - paddingBottom - (val / maxY * innerHeight);

  // Render X grid/labels
  let xLabelsHTML = '';
  hours.forEach((h, idx) => {
    const x = getX(idx);
    xLabelsHTML += `<text x="${x}" y="${height - 8}" text-anchor="middle" class="axis-label">${h}</text>`;
  });

  // Render Y grid/labels
  const gridVals = [0, maxY / 2, maxY];
  let yGridHTML = '';
  gridVals.forEach(val => {
    const y = getY(val);
    yGridHTML += `
      <line x1="${paddingLeft}" y1="${y}" x2="${width - paddingRight}" y2="${y}" stroke="rgba(196, 168, 130, 0.12)" stroke-width="1" stroke-dasharray="4 4" />
      <text x="${paddingLeft - 8}" y="${y + 4}" text-anchor="end" class="axis-label">${formatShortCurrency(val)}</text>
    `;
  });

  // Build line & area path coordinates
  let revenuePath = '';
  let profitPath = '';
  let revenueAreaPath = '';
  let profitAreaPath = '';

  slots.forEach((s, idx) => {
    const x = getX(idx);
    const yRev = getY(s.revenue);
    const yProf = getY(s.profit);

    if (idx === 0) {
      revenuePath = `M ${x} ${yRev}`;
      profitPath = `M ${x} ${yProf}`;
      revenueAreaPath = `M ${x} ${yRev}`;
      profitAreaPath = `M ${x} ${yProf}`;
    } else {
      revenuePath += ` L ${x} ${yRev}`;
      profitPath += ` L ${x} ${yProf}`;
      revenueAreaPath += ` L ${x} ${yRev}`;
      profitAreaPath += ` L ${x} ${yProf}`;
    }
  });

  if (slots.length > 0) {
    const xFirst = getX(0);
    const xLast = getX(7);
    const yBottom = height - paddingBottom;
    revenueAreaPath += ` L ${xLast} ${yBottom} L ${xFirst} ${yBottom} Z`;
    profitAreaPath += ` L ${xLast} ${yBottom} L ${xFirst} ${yBottom} Z`;
  }

  // Dots at key vertices
  let dotsHTML = '';
  slots.forEach((s, idx) => {
    const x = getX(idx);
    const yRev = getY(s.revenue);
    const yProf = getY(s.profit);
    dotsHTML += `
      <circle cx="${x}" cy="${yRev}" r="4" class="chart-dot revenue" fill="var(--color-mocha)" stroke="#FFF" stroke-width="1.5" />
      <circle cx="${x}" cy="${yProf}" r="4" class="chart-dot profit" fill="var(--color-sage)" stroke="#FFF" stroke-width="1.5" />
    `;
  });

  return `
    <div class="line-chart-wrapper-inner">
      <svg width="100%" height="100%" viewBox="0 0 ${width} ${height}" preserveAspectRatio="xMidYMid meet" id="line-chart-svg">
        <defs>
          <linearGradient id="grad-revenue" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="var(--color-mocha)" stop-opacity="0.25"/>
            <stop offset="100%" stop-color="var(--color-mocha)" stop-opacity="0"/>
          </linearGradient>
          <linearGradient id="grad-profit" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="var(--color-sage)" stop-opacity="0.25"/>
            <stop offset="100%" stop-color="var(--color-sage)" stop-opacity="0"/>
          </linearGradient>
          <filter id="shadow-line" x="-10%" y="-10%" width="120%" height="120%">
            <feDropShadow dx="0" dy="4" stdDeviation="3" flood-color="#3C2415" flood-opacity="0.12"/>
          </filter>
        </defs>

        <!-- Y Axis Grid Lines -->
        ${yGridHTML}

        <!-- X Axis Labels -->
        ${xLabelsHTML}

        <!-- Area Fills -->
        ${slots.length > 0 ? `
          <path d="${revenueAreaPath}" fill="url(#grad-revenue)" />
          <path d="${profitAreaPath}" fill="url(#grad-profit)" />
        ` : ''}

        <!-- Line Plots -->
        ${slots.length > 0 ? `
          <path d="${revenuePath}" fill="none" stroke="var(--color-mocha)" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" filter="url(#shadow-line)" />
          <path d="${profitPath}" fill="none" stroke="var(--color-sage)" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" />
        ` : ''}

        <!-- Vertex Nodes -->
        ${dotsHTML}

        <!-- Interactive Vertical Tracker Line -->
        <line id="chart-tracker-line" x1="0" y1="${paddingTop}" x2="0" y2="${height - paddingBottom}" stroke="var(--color-stone-light)" stroke-width="1.5" stroke-dasharray="3 3" style="display:none;" />
      </svg>
      <div id="chart-tooltip" class="chart-tooltip" style="display:none;"></div>
    </div>
  `;
}

/**
 * Initialize Mouse Tracking and Interactive Tooltips
 */
function initLineChartTracking(slots, hours) {
  const chartEl = document.getElementById('line-chart-svg');
  if (!chartEl) return;

  chartEl.addEventListener('mousemove', (e) => {
    const rect = chartEl.getBoundingClientRect();
    const x = e.clientX - rect.left; // relative pointer X

    const chartWidth = 500;
    const paddingLeft = 55;
    const paddingRight = 20;
    const innerWidth = chartWidth - paddingLeft - paddingRight;

    // Convert pixel position to fractional grid index
    const indexFloat = (x - paddingLeft) / innerWidth * 7;
    const index = Math.min(7, Math.max(0, Math.round(indexFloat)));

    const pointX = paddingLeft + (index * innerWidth / 7);

    const tracker = document.getElementById('chart-tracker-line');
    const tooltip = document.getElementById('chart-tooltip');

    if (tracker) {
      tracker.setAttribute('x1', pointX.toString());
      tracker.setAttribute('x2', pointX.toString());
      tracker.style.display = 'block';
    }

    if (tooltip) {
      const data = slots[index];
      const timeStart = hours[index];
      const timeEnd = hours[index + 1] || '24:00';

      tooltip.innerHTML = `
        <div class="tooltip-time">🕒 ${timeStart} - ${timeEnd}</div>
        <div class="tooltip-row">
          <span class="tooltip-dot" style="background:var(--color-mocha);"></span>
          Revenue: <strong style="color:var(--color-espresso);">${formatCurrency(data.revenue)}</strong>
        </div>
        <div class="tooltip-row">
          <span class="tooltip-dot" style="background:var(--color-sage);"></span>
          Profit: <strong style="color:var(--color-sage);">${formatCurrency(data.profit)}</strong>
        </div>
      `;
      tooltip.style.display = 'block';

      // Tooltip bounds positioning relative to chart element container
      const tooltipRect = tooltip.getBoundingClientRect();
      const wrapperRect = chartEl.parentElement.getBoundingClientRect();

      let leftPos = e.clientX - wrapperRect.left + 15;
      if (leftPos + tooltipRect.width > wrapperRect.width) {
        leftPos = e.clientX - wrapperRect.left - tooltipRect.width - 15;
      }

      let topPos = e.clientY - wrapperRect.top - 20;
      if (topPos < 10) topPos = 10;

      tooltip.style.left = `${leftPos}px`;
      tooltip.style.top = `${topPos}px`;
    }
  });

  chartEl.addEventListener('mouseleave', () => {
    const tracker = document.getElementById('chart-tracker-line');
    const tooltip = document.getElementById('chart-tooltip');
    if (tracker) tracker.style.display = 'none';
    if (tooltip) tooltip.style.display = 'none';
  });
}

/**
 * Generate HTML code for payment methods donut chart
 */
function drawDonutChart(transactions) {
  let cash = 0, qris = 0, transfer = 0;

  transactions.forEach(tx => {
    const method = (tx.metodePembayaran || 'Cash').toLowerCase();
    if (method === 'qris') qris += tx.totalHarga || 0;
    else if (method === 'transfer') transfer += tx.totalHarga || 0;
    else cash += tx.totalHarga || 0;
  });

  const total = cash + qris + transfer;

  if (total === 0) {
    return `<div class="empty-chart-state"><p>Tidak ada data pembayaran.</p></div>`;
  }

  const cashPct = Math.round((cash / total) * 100);
  const qrisPct = Math.round((qris / total) * 100);
  const transPct = 100 - cashPct - qrisPct; // resolve rounding fractions

  const circ = 314.16; // 2 * PI * r (r=50)
  const cashDash = (cash / total) * circ;
  const qrisDash = (qris / total) * circ;
  const transDash = (transfer / total) * circ;

  const cashOffset = 0;
  const qrisOffset = -cashDash;
  const transOffset = -(cashDash + qrisDash);

  return `
    <div class="donut-chart-container">
      <div class="donut-svg-wrapper">
        <svg width="100%" height="100%" viewBox="0 0 120 120" class="donut-svg">
          <circle cx="60" cy="60" r="50" fill="transparent" stroke="#EBE4D8" stroke-width="12" />
          
          <!-- Cash Segment -->
          ${cash > 0 ? `<circle cx="60" cy="60" r="50" fill="transparent" stroke="var(--color-sage)" stroke-width="12"
            stroke-dasharray="${cashDash} ${circ}" stroke-dashoffset="${cashOffset}" 
            stroke-linecap="round" class="donut-segment" transform="rotate(-90 60 60)" />` : ''}
            
          <!-- QRIS Segment -->
          ${qris > 0 ? `<circle cx="60" cy="60" r="50" fill="transparent" stroke="var(--color-clay)" stroke-width="12"
            stroke-dasharray="${qrisDash} ${circ}" stroke-dashoffset="${qrisOffset}" 
            stroke-linecap="round" class="donut-segment" transform="rotate(-90 60 60)" />` : ''}
            
          <!-- Transfer Segment -->
          ${transfer > 0 ? `<circle cx="60" cy="60" r="50" fill="transparent" stroke="var(--color-mocha)" stroke-width="12"
            stroke-dasharray="${transDash} ${circ}" stroke-dashoffset="${transOffset}" 
            stroke-linecap="round" class="donut-segment" transform="rotate(-90 60 60)" />` : ''}
            
          <g class="donut-center-text">
            <text x="60" y="56" text-anchor="middle" class="donut-total-title">TOTAL OMSET</text>
            <text x="60" y="74" text-anchor="middle" class="donut-total-val">${formatShortCurrency(total)}</text>
          </g>
        </svg>
      </div>
      <div class="donut-legend">
        <div class="legend-item">
          <span class="legend-dot" style="background:var(--color-sage);"></span>
          <span class="legend-label">Cash</span>
          <span class="legend-value">${cashPct}%</span>
        </div>
        <div class="legend-item">
          <span class="legend-dot" style="background:var(--color-clay);"></span>
          <span class="legend-label">QRIS</span>
          <span class="legend-value">${qrisPct}%</span>
        </div>
        <div class="legend-item">
          <span class="legend-dot" style="background:var(--color-mocha);"></span>
          <span class="legend-label">Transfer</span>
          <span class="legend-value">${transPct}%</span>
        </div>
      </div>
    </div>
  `;
}

/**
 * Helper to display values in short form (e.g. 2.4M or 80k)
 */
function formatShortCurrency(amount) {
  if (amount >= 1000000) {
    const val = amount / 1000000;
    return 'Rp ' + (val % 1 === 0 ? val.toFixed(0) : val.toFixed(1)) + 'jt';
  } else if (amount >= 1000) {
    return 'Rp ' + Math.round(amount / 1000) + 'k';
  }
  return 'Rp ' + amount;
}

/**
 * Render transactions table
 */
function renderTransactionsTable() {
  const tbody = document.getElementById('tx-tbody');
  const txCount = document.getElementById('tx-count');

  if (txCount) txCount.textContent = `${transactionsList.length} transaksi`;

  if (!tbody) return;

  if (transactionsList.length === 0) {
    tbody.innerHTML = `<tr><td colspan="7" class="text-center" style="padding:2rem; color:var(--color-stone);">
      Belum ada transaksi pada tanggal ini.
    </td></tr>`;
    return;
  }

  // Sort by time descending
  const sorted = [...transactionsList].sort((a, b) => new Date(b.waktu) - new Date(a.waktu));

  tbody.innerHTML = sorted.map(tx => {
    const paymentClass = (tx.metodePembayaran || 'cash').toLowerCase();
    return `
      <tr>
        <td style="font-size:var(--text-xs); font-weight:600; color:var(--color-mocha);">${tx.idTransaksi}</td>
        <td>${formatTime(tx.waktu)}</td>
        <td style="max-width:200px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;" title="${tx.itemTerjual || ''}">${tx.itemTerjual || '-'}</td>
        <td class="fw-600">${formatCurrency(tx.totalHarga)}</td>
        <td class="text-success fw-600">${formatCurrency(tx.profitBersih)}</td>
        <td>${formatCurrency(tx.pajak)}</td>
        <td><span class="payment-badge ${paymentClass}">${tx.metodePembayaran}</span></td>
      </tr>
    `;
  }).join('');
}
