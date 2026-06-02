/**
 * Nari Kopi — CSV Export Service
 */

/**
 * Convert array of objects to CSV string
 * @param {Array<Object>} data
 * @param {Array<string>} headers - Column headers
 * @param {Array<string>} keys - Object keys in order
 * @returns {string}
 */
export function toCSV(data, headers, keys) {
  const rows = [headers.join(',')];

  for (const item of data) {
    const values = keys.map(key => {
      let val = item[key] ?? '';
      // Escape commas and quotes
      if (typeof val === 'string' && (val.includes(',') || val.includes('"') || val.includes('\n'))) {
        val = '"' + val.replace(/"/g, '""') + '"';
      }
      return val;
    });
    rows.push(values.join(','));
  }

  return rows.join('\n');
}

/**
 * Trigger CSV download
 * @param {string} csvContent
 * @param {string} filename
 */
export function downloadCSV(csvContent, filename) {
  const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' });
  const link = document.createElement('a');
  const url = URL.createObjectURL(blob);
  link.setAttribute('href', url);
  link.setAttribute('download', filename);
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/**
 * Export transactions to CSV
 * @param {Array} transactions
 * @param {string} dateLabel - e.g. "2026-05-28"
 */
export function exportTransactionsCSV(transactions, dateLabel) {
  const headers = [
    'ID Transaksi',
    'Waktu',
    'Item Terjual',
    'Total Harga',
    'Total HPP',
    'Profit Bersih',
    'Pajak PB1',
    'Metode Pembayaran',
  ];

  const keys = [
    'idTransaksi',
    'waktu',
    'itemTerjual',
    'totalHarga',
    'totalHPP',
    'profitBersih',
    'pajak',
    'metodePembayaran',
  ];

  const csvContent = toCSV(transactions, headers, keys);
  const filename = `Laporan_NariKopi_${dateLabel}.csv`;
  downloadCSV(csvContent, filename);
}
