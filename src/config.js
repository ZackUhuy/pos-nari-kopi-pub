/**
 * Nari Kopi POS — Configuration
 * Ganti API_URL dengan URL Web App dari Google Apps Script Anda.
 */
export const CONFIG = {
  // Google Apps Script Web App URL
  API_URL: 'https://script.google.com/macros/s/AKfycbxJkrNsWdo_gHjXha4eM8JEzOKSXWZZt8VOK68ZsIfGrKv1-igWDWJj781qZRFzBy3Ncg/exec',

  // PIN untuk akses halaman Admin
  ADMIN_PIN: '1234',

  // Nama toko (digunakan di struk & header)
  STORE_NAME: 'Nari Kopi',
  STORE_TAGLINE: 'Rasa yang Menyentuh Bumi',
  STORE_ADDRESS: 'Jl. Contoh No. 123, Kota',

  // Pajak PB1 (10%)
  TAX_RATE: 0.10,
  TAX_LABEL: 'PB1 10%',

  // Bluetooth Printer UUIDs (sesuaikan dengan printer Anda)
  PRINTER_SERVICE_UUID: '000018f0-0000-1000-8000-00805f9b34fb',
  PRINTER_CHAR_UUID: '00002af1-0000-1000-8000-00805f9b34fb',

  // Chunk size for Bluetooth data transfer (bytes)
  PRINTER_MTU: 200,

  // Sync interval (ms) — seberapa sering cek antrian offline
  SYNC_INTERVAL: 30000,
};
