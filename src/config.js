/**
 * Nari Kopi POS — Configuration
 * Ganti API_URL dengan URL Web App dari Google Apps Script Anda.
 */
export const CONFIG = {
  // Google Apps Script Web App URL — Use Vercel Serverless proxy in production, direct connection in development
  API_URL: import.meta.env.DEV
    ? (import.meta.env.VITE_API_URL || '')
    : `${window.location.origin}/api/proxy`,

  // API Secret — Only used in development (in production, Vercel proxy handles this)
  API_SECRET: import.meta.env.DEV
    ? (import.meta.env.VITE_API_SECRET || '')
    : '',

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
