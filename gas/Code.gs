/**
 * ============================================
 * NARI KOPI — Google Apps Script Backend
 * ============================================
 * 
 * INSTRUKSI SETUP:
 * 1. Buat Google Spreadsheet baru
 * 2. Buat 2 tab/sheet:
 *    - "sheet_menu" dengan header: ID | Kategori | Nama | Foto | HargaJual | HPP | Stok
 *    - "sheet_transaksi" dengan header: IDTransaksi | Waktu | ItemTerjual | TotalHarga | TotalHPP | ProfitBersih | PajakPB1 | MetodePembayaran
 * 3. Buka Extensions > Apps Script
 * 4. Paste semua kode ini ke Code.gs
 * 5. Ganti SPREADSHEET_ID di bawah dengan ID spreadsheet Anda
 * 6. Deploy > New Deployment > Web App
 *    - Execute as: Me
 *    - Who has access: Anyone
 * 7. Copy URL Web App dan paste ke config.js di proyek web
 *
 * CATATAN: Semua operasi (termasuk write) dilakukan melalui doGet
 * karena fetch() browser melakukan 302 redirect yang menghilangkan
 * POST body. Data dikirim via query parameter `payload`.
 */

// ======= KONFIGURASI =======
const SPREADSHEET_ID = 'GANTI_DENGAN_ID_SPREADSHEET_ANDA'; // <-- GANTI INI
const SHEET_MENU = 'sheet_menu';
const SHEET_TRANSAKSI = 'sheet_transaksi';

// ======= MAIN HANDLER =======

/**
 * Handle ALL requests via GET
 * Write operations receive data through the `payload` query parameter.
 */
function doGet(e) {
  try {
    var action = e.parameter.action || '';
    var payload = {};

    // Parse payload if exists (contains JSON data for write operations)
    if (e.parameter.payload) {
      try {
        payload = JSON.parse(e.parameter.payload);
      } catch (parseErr) {
        return jsonResponse({ status: 'error', message: 'Invalid payload JSON: ' + parseErr.toString() });
      }
    }

    switch (action) {
      // ---- READ Operations ----
      case 'getMenu':
        return jsonResponse(getMenu());

      case 'getTransactions':
        return jsonResponse(getTransactions(e.parameter.date || payload.date));

      case 'getDashboard':
        return jsonResponse(getDashboard(e.parameter.date || payload.date));

      // ---- WRITE Operations (data in payload) ----
      case 'addMenu':
        return jsonResponse(addMenu(payload.item));

      case 'updateMenu':
        return jsonResponse(updateMenu(payload.item));

      case 'deleteMenu':
        return jsonResponse(deleteMenu(payload.id));

      case 'saveTransaction':
        return jsonResponse(saveTransaction(payload.transaction));

      case 'syncBatch':
        return jsonResponse(syncBatch(payload.transactions));

      default:
        return jsonResponse({ status: 'error', message: 'Unknown action: ' + action });
    }
  } catch (error) {
    return jsonResponse({ status: 'error', message: error.toString() });
  }
}

/**
 * Handle POST requests (fallback — may not receive body due to 302 redirect)
 */
function doPost(e) {
  try {
    var body = JSON.parse(e.postData.contents);
    var action = body.action;

    switch (action) {
      case 'addMenu':
        return jsonResponse(addMenu(body.item));
      case 'updateMenu':
        return jsonResponse(updateMenu(body.item));
      case 'deleteMenu':
        return jsonResponse(deleteMenu(body.id));
      case 'saveTransaction':
        return jsonResponse(saveTransaction(body.transaction));
      case 'syncBatch':
        return jsonResponse(syncBatch(body.transactions));
      default:
        return jsonResponse({ status: 'error', message: 'Unknown POST action: ' + action });
    }
  } catch (error) {
    return jsonResponse({ status: 'error', message: 'POST error: ' + error.toString() });
  }
}

// ======= MENU CRUD =======

/**
 * Get all menu items
 */
function getMenu() {
  var sheet = getSheet(SHEET_MENU);
  var data = sheet.getDataRange().getValues();

  if (data.length <= 1) {
    return { status: 'success', data: [] };
  }

  var items = [];
  for (var i = 1; i < data.length; i++) {
    var row = data[i];
    if (!row[0]) continue; // skip empty rows

    items.push({
      id: String(row[0]),
      kategori: String(row[1] || ''),
      nama: String(row[2] || ''),
      foto: String(row[3] || ''),
      hargaJual: Number(row[4]) || 0,
      hpp: Number(row[5]) || 0,
      stok: row[6] !== '' && row[6] !== undefined && row[6] !== null ? Number(row[6]) : '',
    });
  }

  return { status: 'success', data: items };
}

/**
 * Add new menu item
 */
function addMenu(item) {
  if (!item || !item.nama) {
    return { status: 'error', message: 'Item data is required. Received: ' + JSON.stringify(item) };
  }

  var sheet = getSheet(SHEET_MENU);
  sheet.appendRow([
    item.id || generateId('MNU'),
    item.kategori || '',
    item.nama,
    item.foto || '',
    Number(item.hargaJual) || 0,
    Number(item.hpp) || 0,
    item.stok !== '' && item.stok !== undefined ? Number(item.stok) : '',
  ]);

  return { status: 'success', message: 'Menu "' + item.nama + '" berhasil ditambahkan' };
}

/**
 * Update existing menu item by ID
 */
function updateMenu(item) {
  if (!item || !item.id) {
    return { status: 'error', message: 'Item ID is required' };
  }

  var sheet = getSheet(SHEET_MENU);
  var data = sheet.getDataRange().getValues();

  for (var i = 1; i < data.length; i++) {
    if (String(data[i][0]) === String(item.id)) {
      var row = i + 1; // 1-indexed
      sheet.getRange(row, 1, 1, 7).setValues([[
        item.id,
        item.kategori || data[i][1],
        item.nama || data[i][2],
        item.foto !== undefined ? item.foto : data[i][3],
        item.hargaJual !== undefined ? Number(item.hargaJual) : data[i][4],
        item.hpp !== undefined ? Number(item.hpp) : data[i][5],
        item.stok !== undefined && item.stok !== '' ? Number(item.stok) : data[i][6],
      ]]);

      return { status: 'success', message: 'Menu "' + item.nama + '" berhasil diperbarui' };
    }
  }

  return { status: 'error', message: 'Menu not found: ' + item.id };
}

/**
 * Delete menu item by ID
 */
function deleteMenu(id) {
  if (!id) {
    return { status: 'error', message: 'ID is required' };
  }

  var sheet = getSheet(SHEET_MENU);
  var data = sheet.getDataRange().getValues();

  for (var i = 1; i < data.length; i++) {
    if (String(data[i][0]) === String(id)) {
      sheet.deleteRow(i + 1);
      return { status: 'success', message: 'Menu deleted' };
    }
  }

  return { status: 'error', message: 'Menu not found: ' + id };
}

// ======= TRANSACTIONS =======

/**
 * Save a single transaction
 */
function saveTransaction(tx) {
  if (!tx || !tx.idTransaksi) {
    return { status: 'error', message: 'Transaction data is required' };
  }

  var sheet = getSheet(SHEET_TRANSAKSI);

  // Check for duplicate (idempotent)
  if (isDuplicateTransaction(sheet, tx.idTransaksi)) {
    return { status: 'success', message: 'Transaction already exists (idempotent)' };
  }

  sheet.appendRow([
    tx.idTransaksi,
    tx.waktu || new Date().toISOString(),
    tx.itemTerjual || '',
    Number(tx.totalHarga) || 0,
    Number(tx.totalHPP) || 0,
    Number(tx.profitBersih) || 0,
    Number(tx.pajak) || 0,
    tx.metodePembayaran || 'Cash',
  ]);

  return { status: 'success', message: 'Transaction saved: ' + tx.idTransaksi };
}

/**
 * Sync batch of transactions (from offline queue)
 */
function syncBatch(transactions) {
  if (!transactions || !Array.isArray(transactions)) {
    return { status: 'error', message: 'Transactions array is required' };
  }

  var sheet = getSheet(SHEET_TRANSAKSI);
  var saved = 0;
  var skipped = 0;

  for (var t = 0; t < transactions.length; t++) {
    var tx = transactions[t];
    if (!tx.idTransaksi) continue;

    // Skip duplicates (idempotent)
    if (isDuplicateTransaction(sheet, tx.idTransaksi)) {
      skipped++;
      continue;
    }

    sheet.appendRow([
      tx.idTransaksi,
      tx.waktu || new Date().toISOString(),
      tx.itemTerjual || '',
      Number(tx.totalHarga) || 0,
      Number(tx.totalHPP) || 0,
      Number(tx.profitBersih) || 0,
      Number(tx.pajak) || 0,
      tx.metodePembayaran || 'Cash',
    ]);
    saved++;
  }

  return {
    status: 'success',
    message: 'Synced: ' + saved + ' saved, ' + skipped + ' skipped (duplicates)',
    saved: saved,
    skipped: skipped,
  };
}

/**
 * Get transactions by date
 */
function getTransactions(dateStr) {
  var sheet = getSheet(SHEET_TRANSAKSI);
  var data = sheet.getDataRange().getValues();

  if (data.length <= 1) {
    return { status: 'success', data: [] };
  }

  var items = [];

  for (var i = 1; i < data.length; i++) {
    var row = data[i];
    if (!row[0]) continue;

    var txDate = new Date(row[1]);
    var txDateStr = txDate.getFullYear() + '-' +
      ('0' + (txDate.getMonth() + 1)).slice(-2) + '-' +
      ('0' + txDate.getDate()).slice(-2);

    // Filter by date if provided
    if (dateStr && txDateStr !== dateStr) continue;

    items.push({
      idTransaksi: String(row[0]),
      waktu: row[1],
      itemTerjual: String(row[2] || ''),
      totalHarga: Number(row[3]) || 0,
      totalHPP: Number(row[4]) || 0,
      profitBersih: Number(row[5]) || 0,
      pajak: Number(row[6]) || 0,
      metodePembayaran: String(row[7] || 'Cash'),
    });
  }

  return { status: 'success', data: items };
}

/**
 * Get dashboard aggregation data
 */
function getDashboard(dateStr) {
  var txResult = getTransactions(dateStr);
  var transactions = txResult.data || [];

  var pendapatan = 0;
  var profit = 0;
  for (var i = 0; i < transactions.length; i++) {
    pendapatan += transactions[i].totalHarga;
    profit += transactions[i].profitBersih;
  }
  var totalTransaksi = transactions.length;

  return {
    status: 'success',
    data: {
      pendapatan: pendapatan,
      totalTransaksi: totalTransaksi,
      profit: profit,
      tanggal: dateStr || 'all',
    },
  };
}

// ======= HELPER FUNCTIONS =======

/**
 * Get a sheet by name
 */
function getSheet(name) {
  var ss = SpreadsheetApp.openById(SPREADSHEET_ID);
  var sheet = ss.getSheetByName(name);
  if (!sheet) {
    throw new Error('Sheet not found: ' + name + '. Jalankan setupSheets() terlebih dahulu.');
  }
  return sheet;
}

/**
 * Create JSON response with CORS headers
 */
function jsonResponse(data) {
  return ContentService
    .createTextOutput(JSON.stringify(data))
    .setMimeType(ContentService.MimeType.JSON);
}

/**
 * Check for duplicate transaction ID
 */
function isDuplicateTransaction(sheet, idTransaksi) {
  var data = sheet.getDataRange().getValues();
  for (var i = 1; i < data.length; i++) {
    if (String(data[i][0]) === String(idTransaksi)) return true;
  }
  return false;
}

/**
 * Generate a simple ID
 */
function generateId(prefix) {
  var chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  var result = prefix + '-';
  for (var i = 0; i < 6; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return result;
}

/**
 * ============================================
 * SETUP HELPER — Run once to create sheets
 * ============================================
 * Run this function manually from Apps Script editor
 * to auto-create the required sheets with headers.
 */
function setupSheets() {
  var ss = SpreadsheetApp.openById(SPREADSHEET_ID);

  // Create sheet_menu
  var menuSheet = ss.getSheetByName(SHEET_MENU);
  if (!menuSheet) {
    menuSheet = ss.insertSheet(SHEET_MENU);
  }
  menuSheet.getRange(1, 1, 1, 7).setValues([
    ['ID', 'Kategori', 'Nama', 'Foto', 'HargaJual', 'HPP', 'Stok']
  ]);
  menuSheet.getRange(1, 1, 1, 7).setFontWeight('bold');
  menuSheet.setFrozenRows(1);

  // Create sheet_transaksi
  var txSheet = ss.getSheetByName(SHEET_TRANSAKSI);
  if (!txSheet) {
    txSheet = ss.insertSheet(SHEET_TRANSAKSI);
  }
  txSheet.getRange(1, 1, 1, 8).setValues([
    ['IDTransaksi', 'Waktu', 'ItemTerjual', 'TotalHarga', 'TotalHPP', 'ProfitBersih', 'PajakPB1', 'MetodePembayaran']
  ]);
  txSheet.getRange(1, 1, 1, 8).setFontWeight('bold');
  txSheet.setFrozenRows(1);

  Logger.log('✅ Sheets created successfully!');
}

/**
 * ============================================
 * TEST HELPER — Run to test API manually
 * ============================================
 */
function testAddMenu() {
  var result = addMenu({
    id: 'MNU-TEST',
    kategori: 'Kopi',
    nama: 'Test Espresso',
    foto: '',
    hargaJual: 20000,
    hpp: 5000,
    stok: 99
  });
  Logger.log(JSON.stringify(result));
}
