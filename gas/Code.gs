/**
 * ============================================
 * NARI KOPI — Google Apps Script Backend
 * ============================================
 * 
 * INSTRUKSI SETUP:
 * 1. Buat Google Spreadsheet baru
 * 2. Buat 3 tab/sheet:
 *    - "sheet_menu" dengan header: ID | Kategori | Nama | Foto | HargaJual | HPP | Stok
 *    - "sheet_transaksi" dengan header: IDTransaksi | Waktu | ItemTerjual | TotalHarga | TotalHPP | ProfitBersih | PajakPB1 | MetodePembayaran
 *    - "sheet_users" dengan header: Username | Password | Role | Nama | CreatedAt
 * 3. Buka Extensions > Apps Script
 * 4. Paste semua kode ini ke Code.gs
 * 5. Ganti SPREADSHEET_ID dan API_SECRET di bawah
 * 6. Deploy > New Deployment > Web App
 *    - Execute as: Me
 *    - Who has access: Anyone
 * 7. Copy URL Web App dan paste ke config.js di proyek web
 * 8. Jalankan setupSheets() sekali untuk membuat sheet + akun default
 *
 * KEAMANAN:
 * - Semua request harus menyertakan API_SECRET (shared key)
 * - Write operations memerlukan auth token (didapat saat login)
 * - Rate limiting: max 10 request/menit per action
 * - Auth token expired setelah 24 jam
 */

// ======= KONFIGURASI =======
const SPREADSHEET_ID = 'GANTI_DENGAN_ID_SPREADSHEET_ANDA'; // <-- GANTI INI
const SHEET_MENU = 'sheet_menu';
const SHEET_TRANSAKSI = 'sheet_transaksi';
const SHEET_USERS = 'sheet_users';

// Shared secret antara frontend & backend — GANTI DENGAN STRING RANDOM ANDA
const API_SECRET = 'GANTI_DENGAN_SECRET_RANDOM_ANDA';

// Rate limit: max requests per menit per action
const RATE_LIMIT = 10;

// Token expiry: 24 jam (dalam ms)
const TOKEN_EXPIRY_MS = 24 * 60 * 60 * 1000;

// ======= SECURITY HELPERS =======

/**
 * Validate API secret key
 */
function validateApiSecret(secret) {
  return secret === API_SECRET;
}

/**
 * Generate a secure random auth token
 */
function generateAuthToken() {
  var chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  var token = '';
  for (var i = 0; i < 48; i++) {
    token += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return token;
}

/**
 * Store auth token in PropertiesService (server-side, not accessible from client)
 */
function storeAuthToken(username, token) {
  var props = PropertiesService.getScriptProperties();
  var tokenData = JSON.stringify({
    username: username,
    createdAt: new Date().getTime()
  });
  props.setProperty('token_' + token, tokenData);
}

/**
 * Validate auth token — returns username if valid, null if invalid/expired
 */
function validateAuthToken(token) {
  if (!token) return null;

  var props = PropertiesService.getScriptProperties();
  var raw = props.getProperty('token_' + token);
  if (!raw) return null;

  try {
    var tokenData = JSON.parse(raw);
    var elapsed = new Date().getTime() - tokenData.createdAt;

    // Check expiry
    if (elapsed > TOKEN_EXPIRY_MS) {
      // Token expired — clean up
      props.deleteProperty('token_' + token);
      return null;
    }

    return tokenData.username;
  } catch (e) {
    return null;
  }
}

/**
 * Revoke auth token (for logout)
 */
function revokeAuthToken(token) {
  if (!token) return;
  var props = PropertiesService.getScriptProperties();
  props.deleteProperty('token_' + token);
}

/**
 * Rate limiting using CacheService
 * Returns true if under limit, false if exceeded
 */
function checkRateLimit(action) {
  var cache = CacheService.getScriptCache();
  var key = 'rate_' + action + '_' + getApproxClientId();
  var current = cache.get(key);

  if (current === null) {
    cache.put(key, '1', 60); // expires in 60 seconds
    return true;
  }

  var count = parseInt(current, 10);
  if (count >= RATE_LIMIT) {
    return false; // Rate limit exceeded
  }

  cache.put(key, String(count + 1), 60);
  return true;
}

/**
 * Approximate client identification for rate limiting
 * (GAS doesn't expose IP, so we use a hash of available info)
 */
function getApproxClientId() {
  // In GAS Web App context, we can't get real IP
  // Use a simplified approach — rate limit per action globally
  return 'global';
}

// ======= MAIN HANDLER =======

/**
 * Handle ALL requests via GET
 */
function doGet(e) {
  try {
    var action = e.parameter.action || '';
    var secret = e.parameter.secret || '';
    var payload = {};

    // 1. Validate API secret on ALL requests
    if (!validateApiSecret(secret)) {
      return jsonResponse({ status: 'error', message: 'Akses ditolak: API key tidak valid' });
    }

    // 2. Rate limiting
    if (!checkRateLimit(action)) {
      return jsonResponse({ status: 'error', message: 'Terlalu banyak permintaan. Coba lagi dalam 1 menit.' });
    }

    // 3. Parse payload
    if (e.parameter.payload) {
      try {
        payload = JSON.parse(e.parameter.payload);
      } catch (parseErr) {
        return jsonResponse({ status: 'error', message: 'Invalid payload JSON: ' + parseErr.toString() });
      }
    }

    // 4. Extract auth token from payload (for write operations)
    var authToken = payload.authToken || e.parameter.authToken || '';

    switch (action) {
      // ---- AUTH (no token required, only API secret) ----
      case 'login':
        return jsonResponse(loginUser(payload.username, payload.password));

      case 'logout':
        revokeAuthToken(authToken);
        return jsonResponse({ status: 'success', message: 'Logged out' });

      // ---- READ Operations (API secret only) ----
      case 'getMenu':
        return jsonResponse(getMenu());

      case 'getTransactions':
        return jsonResponse(requireAuth(authToken, function() {
          return getTransactions(e.parameter.date || payload.date);
        }));

      case 'getDashboard':
        return jsonResponse(requireAuth(authToken, function() {
          return getDashboard(e.parameter.date || payload.date);
        }));

      // ---- WRITE Operations (API secret + auth token required) ----
      case 'addMenu':
        return jsonResponse(requireAuth(authToken, function() {
          return addMenu(payload.item);
        }));

      case 'updateMenu':
        return jsonResponse(requireAuth(authToken, function() {
          return updateMenu(payload.item);
        }));

      case 'deleteMenu':
        return jsonResponse(requireAuth(authToken, function() {
          return deleteMenu(payload.id);
        }));

      case 'saveTransaction':
        return jsonResponse(requireAuth(authToken, function() {
          return saveTransaction(payload.transaction);
        }));

      case 'syncBatch':
        return jsonResponse(requireAuth(authToken, function() {
          return syncBatch(payload.transactions);
        }));

      default:
        return jsonResponse({ status: 'error', message: 'Unknown action: ' + action });
    }
  } catch (error) {
    return jsonResponse({ status: 'error', message: error.toString() });
  }
}

/**
 * Require valid auth token — wrapper for protected actions
 */
function requireAuth(token, callback) {
  var username = validateAuthToken(token);
  if (!username) {
    return { status: 'error', message: 'Sesi tidak valid atau sudah kadaluarsa. Silakan login ulang.', code: 'AUTH_EXPIRED' };
  }
  return callback(username);
}

/**
 * Handle POST requests (fallback)
 */
function doPost(e) {
  try {
    var body = JSON.parse(e.postData.contents);

    // Validate API secret
    if (!validateApiSecret(body.secret)) {
      return jsonResponse({ status: 'error', message: 'Akses ditolak: API key tidak valid' });
    }

    var action = body.action;
    var authToken = body.authToken || '';

    switch (action) {
      case 'login':
        return jsonResponse(loginUser(body.username, body.password));
      case 'addMenu':
        return jsonResponse(requireAuth(authToken, function() { return addMenu(body.item); }));
      case 'updateMenu':
        return jsonResponse(requireAuth(authToken, function() { return updateMenu(body.item); }));
      case 'deleteMenu':
        return jsonResponse(requireAuth(authToken, function() { return deleteMenu(body.id); }));
      case 'saveTransaction':
        return jsonResponse(requireAuth(authToken, function() { return saveTransaction(body.transaction); }));
      case 'syncBatch':
        return jsonResponse(requireAuth(authToken, function() { return syncBatch(body.transactions); }));
      default:
        return jsonResponse({ status: 'error', message: 'Unknown POST action: ' + action });
    }
  } catch (error) {
    return jsonResponse({ status: 'error', message: 'POST error: ' + error.toString() });
  }
}

// ======= AUTHENTICATION =======

/**
 * Hash password using SHA-256
 */
function hashPassword(password) {
  var digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, password, Utilities.Charset.UTF_8);
  return digest.map(function(byte) {
    return ('0' + (byte & 0xFF).toString(16)).slice(-2);
  }).join('');
}

/**
 * Login user — verify credentials and return auth token
 */
function loginUser(username, password) {
  if (!username || !password) {
    return { status: 'error', message: 'Username dan password wajib diisi' };
  }

  var sheet = getSheet(SHEET_USERS);
  var data = sheet.getDataRange().getValues();
  var hashedInput = hashPassword(password);

  for (var i = 1; i < data.length; i++) {
    var row = data[i];
    if (!row[0]) continue;

    if (String(row[0]).toLowerCase() === String(username).toLowerCase()) {
      // Check password
      if (String(row[1]) === hashedInput) {
        // Generate auth token
        var token = generateAuthToken();
        storeAuthToken(String(row[0]), token);

        return {
          status: 'success',
          data: {
            username: String(row[0]),
            role: String(row[2]),
            nama: String(row[3] || row[0]),
            authToken: token, // Send token back to client
          },
        };
      } else {
        return { status: 'error', message: 'Password salah' };
      }
    }
  }

  return { status: 'error', message: 'Username tidak ditemukan' };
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
    if (!row[0]) continue;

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
      var row = i + 1;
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

function getSheet(name) {
  var ss = SpreadsheetApp.openById(SPREADSHEET_ID);
  var sheet = ss.getSheetByName(name);
  if (!sheet) {
    throw new Error('Sheet not found: ' + name + '. Jalankan setupSheets() terlebih dahulu.');
  }
  return sheet;
}

function jsonResponse(data) {
  return ContentService
    .createTextOutput(JSON.stringify(data))
    .setMimeType(ContentService.MimeType.JSON);
}

function isDuplicateTransaction(sheet, idTransaksi) {
  var data = sheet.getDataRange().getValues();
  for (var i = 1; i < data.length; i++) {
    if (String(data[i][0]) === String(idTransaksi)) return true;
  }
  return false;
}

function generateId(prefix) {
  var chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  var result = prefix + '-';
  for (var i = 0; i < 6; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return result;
}

// ======= SETUP =======

function setupSheets() {
  var ss = SpreadsheetApp.openById(SPREADSHEET_ID);

  var menuSheet = ss.getSheetByName(SHEET_MENU);
  if (!menuSheet) {
    menuSheet = ss.insertSheet(SHEET_MENU);
  }
  menuSheet.getRange(1, 1, 1, 7).setValues([
    ['ID', 'Kategori', 'Nama', 'Foto', 'HargaJual', 'HPP', 'Stok']
  ]);
  menuSheet.getRange(1, 1, 1, 7).setFontWeight('bold');
  menuSheet.setFrozenRows(1);

  var txSheet = ss.getSheetByName(SHEET_TRANSAKSI);
  if (!txSheet) {
    txSheet = ss.insertSheet(SHEET_TRANSAKSI);
  }
  txSheet.getRange(1, 1, 1, 8).setValues([
    ['IDTransaksi', 'Waktu', 'ItemTerjual', 'TotalHarga', 'TotalHPP', 'ProfitBersih', 'PajakPB1', 'MetodePembayaran']
  ]);
  txSheet.getRange(1, 1, 1, 8).setFontWeight('bold');
  txSheet.setFrozenRows(1);

  var userSheet = ss.getSheetByName(SHEET_USERS);
  if (!userSheet) {
    userSheet = ss.insertSheet(SHEET_USERS);
  }
  userSheet.getRange(1, 1, 1, 5).setValues([
    ['Username', 'Password', 'Role', 'Nama', 'CreatedAt']
  ]);
  userSheet.getRange(1, 1, 1, 5).setFontWeight('bold');
  userSheet.setFrozenRows(1);

  var existingData = userSheet.getDataRange().getValues();
  if (existingData.length <= 1) {
    var now = new Date().toISOString();
    // GANTI password di bawah sebelum menjalankan setupSheets()
    userSheet.appendRow(['owner', hashPassword('GANTI_PASSWORD_OWNER'), 'owner', 'Owner Nari Kopi', now]);
    userSheet.appendRow(['kasir', hashPassword('GANTI_PASSWORD_KASIR'), 'karyawan', 'Kasir 1', now]);
    Logger.log('✅ Default users created: owner & kasir — Pastikan Anda sudah mengganti password default!');
  }

  Logger.log('✅ All sheets created successfully!');
}

// ======= TEST & ADMIN HELPERS =======

function testAddMenu() {
  var result = addMenu({
    id: 'MNU-TEST', kategori: 'Kopi', nama: 'Test Espresso',
    foto: '', hargaJual: 20000, hpp: 5000, stok: 99
  });
  Logger.log(JSON.stringify(result));
}

function testLogin() {
  // GANTI dengan username & password yang sudah Anda set di setupSheets()
  var result = loginUser('owner', 'GANTI_PASSWORD_ANDA');
  Logger.log(JSON.stringify(result));
}

/**
 * TAMBAH USER BARU — Jalankan dari editor
 * Contoh: addUser('kasir2', 'password123', 'karyawan', 'Kasir Dua')
 * Role: 'owner' atau 'karyawan'
 */
function addUser(username, password, role, nama) {
  username = username || 'kasir2';
  password = password || 'kasir234';
  role     = role     || 'karyawan';
  nama     = nama     || 'Kasir 2';

  var sheet = getSheet(SHEET_USERS);
  var data = sheet.getDataRange().getValues();

  for (var i = 1; i < data.length; i++) {
    if (String(data[i][0]).toLowerCase() === username.toLowerCase()) {
      Logger.log('❌ Username "' + username + '" sudah ada!');
      return;
    }
  }

  sheet.appendRow([username, hashPassword(password), role, nama, new Date().toISOString()]);
  Logger.log('✅ User berhasil ditambahkan: ' + username + ' (' + role + ')');
}

/**
 * Bersihkan semua auth token yang expired
 * Jalankan secara manual atau via trigger harian
 */
function cleanupExpiredTokens() {
  var props = PropertiesService.getScriptProperties();
  var all = props.getProperties();
  var now = new Date().getTime();
  var cleaned = 0;

  for (var key in all) {
    if (key.indexOf('token_') === 0) {
      try {
        var data = JSON.parse(all[key]);
        if (now - data.createdAt > TOKEN_EXPIRY_MS) {
          props.deleteProperty(key);
          cleaned++;
        }
      } catch (e) {
        props.deleteProperty(key);
        cleaned++;
      }
    }
  }

  Logger.log('🧹 Cleaned ' + cleaned + ' expired tokens');
}
