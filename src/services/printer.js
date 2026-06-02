/**
 * Nari Kopi — Web Bluetooth Thermal Printer (ESC/POS)
 * Handles connection and printing to Bluetooth thermal printers.
 */
import { CONFIG } from '../config.js';
import { formatCurrency } from '../utils/formatter.js';
import { eventBus } from '../utils/helpers.js';

let device = null;
let characteristic = null;
let isConnected = false;

// ESC/POS Command Constants
const ESC = 0x1B;
const GS = 0x1D;
const COMMANDS = {
  INIT: new Uint8Array([ESC, 0x40]),                         // Initialize printer
  BOLD_ON: new Uint8Array([ESC, 0x45, 0x01]),                // Bold on
  BOLD_OFF: new Uint8Array([ESC, 0x45, 0x00]),               // Bold off
  ALIGN_CENTER: new Uint8Array([ESC, 0x61, 0x01]),           // Center align
  ALIGN_LEFT: new Uint8Array([ESC, 0x61, 0x00]),             // Left align
  ALIGN_RIGHT: new Uint8Array([ESC, 0x61, 0x02]),            // Right align
  FONT_NORMAL: new Uint8Array([ESC, 0x21, 0x00]),            // Normal size
  FONT_DOUBLE_HEIGHT: new Uint8Array([ESC, 0x21, 0x10]),     // Double height
  FONT_DOUBLE: new Uint8Array([ESC, 0x21, 0x30]),            // Double width+height
  LINE_FEED: new Uint8Array([0x0A]),                         // Line feed
  CUT: new Uint8Array([GS, 0x56, 0x00]),                     // Full cut
  PARTIAL_CUT: new Uint8Array([GS, 0x56, 0x01]),             // Partial cut
  FEED_AND_CUT: new Uint8Array([GS, 0x56, 0x42, 0x03]),     // Feed 3 lines then cut
};

/**
 * Check if Web Bluetooth is supported
 */
export function isBluetoothSupported() {
  return 'bluetooth' in navigator;
}

/**
 * Get current connection status
 */
export function isPrinterConnected() {
  return isConnected && characteristic != null;
}

/**
 * Connect to Bluetooth thermal printer
 * Must be called from a user gesture (button click)
 */
export async function connectPrinter() {
  if (!isBluetoothSupported()) {
    throw new Error('Web Bluetooth tidak didukung di browser ini.');
  }

  try {
    // Request device with filter
    device = await navigator.bluetooth.requestDevice({
      filters: [
        { services: [CONFIG.PRINTER_SERVICE_UUID] },
      ],
      optionalServices: [CONFIG.PRINTER_SERVICE_UUID],
    });

    // Listen for disconnection
    device.addEventListener('gattserverdisconnected', onDisconnected);

    // Connect to GATT server
    const server = await device.gatt.connect();
    const service = await server.getPrimaryService(CONFIG.PRINTER_SERVICE_UUID);
    characteristic = await service.getCharacteristic(CONFIG.PRINTER_CHAR_UUID);

    isConnected = true;
    updatePrinterUI(true);
    eventBus.emit('printer-status', true);
    console.log('[Printer] Connected to:', device.name);

    return true;
  } catch (error) {
    console.error('[Printer] Connection failed:', error);
    isConnected = false;
    updatePrinterUI(false);
    throw error;
  }
}

/**
 * Disconnect printer
 */
export function disconnectPrinter() {
  if (device && device.gatt.connected) {
    device.gatt.disconnect();
  }
  onDisconnected();
}

/**
 * Handle disconnection
 */
function onDisconnected() {
  isConnected = false;
  characteristic = null;
  updatePrinterUI(false);
  eventBus.emit('printer-status', false);
  console.log('[Printer] Disconnected');
}

/**
 * Update printer button UI
 */
function updatePrinterUI(connected) {
  const btn = document.getElementById('btn-printer');
  if (!btn) return;

  const icon = btn.querySelector('.printer-icon');
  if (connected) {
    btn.classList.add('connected');
    btn.title = `Printer: ${device?.name || 'Terhubung'}`;
    if (icon) icon.textContent = '🖨️';
  } else {
    btn.classList.remove('connected');
    btn.title = 'Hubungkan Printer';
    if (icon) icon.textContent = '🖨️';
  }
}

/**
 * Send data to printer in chunks
 */
async function sendData(data) {
  if (!characteristic) {
    throw new Error('Printer tidak terhubung');
  }

  const chunkSize = CONFIG.PRINTER_MTU;
  for (let i = 0; i < data.length; i += chunkSize) {
    const chunk = data.slice(i, i + chunkSize);
    await characteristic.writeValue(chunk);
    // Small delay between chunks
    await new Promise(resolve => setTimeout(resolve, 50));
  }
}

/**
 * Convert string to Uint8Array
 */
function textToBytes(text) {
  const encoder = new TextEncoder();
  return encoder.encode(text);
}

/**
 * Merge multiple Uint8Arrays
 */
function mergeArrays(...arrays) {
  const totalLength = arrays.reduce((sum, arr) => sum + arr.length, 0);
  const result = new Uint8Array(totalLength);
  let offset = 0;
  for (const arr of arrays) {
    result.set(arr, offset);
    offset += arr.length;
  }
  return result;
}

/**
 * Create separator line
 */
function separator(char = '-', width = 32) {
  return textToBytes(char.repeat(width) + '\n');
}

/**
 * Format a two-column line for receipt
 */
function twoColumnLine(left, right, width = 32) {
  const maxLeft = width - right.length - 1;
  const leftTrimmed = left.length > maxLeft ? left.substring(0, maxLeft) : left;
  const spaces = width - leftTrimmed.length - right.length;
  return leftTrimmed + ' '.repeat(Math.max(1, spaces)) + right + '\n';
}

/**
 * Print receipt for a transaction
 * @param {Object} transaction - Transaction data
 * @param {Array} items - Cart items array
 */
export async function printReceipt(transaction, items) {
  if (!isPrinterConnected()) {
    console.warn('[Printer] Not connected, skipping print');
    return false;
  }

  try {
    const width = 32; // 58mm paper ≈ 32 chars
    const now = new Date();
    const dateStr = now.toLocaleDateString('id-ID', { day: '2-digit', month: '2-digit', year: 'numeric' });
    const timeStr = now.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });

    let data = mergeArrays(
      COMMANDS.INIT,

      // === HEADER ===
      COMMANDS.ALIGN_CENTER,
      COMMANDS.FONT_DOUBLE_HEIGHT,
      COMMANDS.BOLD_ON,
      textToBytes(CONFIG.STORE_NAME + '\n'),
      COMMANDS.BOLD_OFF,
      COMMANDS.FONT_NORMAL,
      textToBytes(CONFIG.STORE_TAGLINE + '\n'),
      textToBytes(CONFIG.STORE_ADDRESS + '\n'),
      COMMANDS.LINE_FEED,

      // === DATE & ID ===
      COMMANDS.ALIGN_LEFT,
      separator('=', width),
      textToBytes(twoColumnLine('Tanggal', dateStr, width)),
      textToBytes(twoColumnLine('Waktu', timeStr, width)),
      textToBytes(twoColumnLine('No.', transaction.idTransaksi, width)),
      separator('=', width),

      // === ITEMS ===
      COMMANDS.LINE_FEED,
    );

    // Item lines
    for (const item of items) {
      const qtyPrice = `${item.qty}x ${formatCurrency(item.hargaJual)}`;
      const lineTotal = formatCurrency(item.hargaJual * item.qty);
      data = mergeArrays(
        data,
        textToBytes(item.nama + '\n'),
        textToBytes(twoColumnLine('  ' + qtyPrice, lineTotal, width)),
      );
    }

    // === TOTALS ===
    data = mergeArrays(
      data,
      separator('-', width),
      COMMANDS.BOLD_ON,
      textToBytes(twoColumnLine('Subtotal', formatCurrency(transaction.subtotal), width)),
      textToBytes(twoColumnLine(CONFIG.TAX_LABEL, formatCurrency(transaction.pajak), width)),
      separator('=', width),
      COMMANDS.FONT_DOUBLE_HEIGHT,
      textToBytes(twoColumnLine('TOTAL', formatCurrency(transaction.totalHarga), width)),
      COMMANDS.FONT_NORMAL,
      COMMANDS.BOLD_OFF,
      separator('=', width),
    );

    // Payment method
    data = mergeArrays(
      data,
      textToBytes(twoColumnLine('Bayar', transaction.metodePembayaran, width)),
    );

    if (transaction.metodePembayaran === 'Cash' && transaction.uangDiterima) {
      data = mergeArrays(
        data,
        textToBytes(twoColumnLine('Tunai', formatCurrency(transaction.uangDiterima), width)),
        textToBytes(twoColumnLine('Kembali', formatCurrency(transaction.kembalian), width)),
      );
    }

    // === FOOTER ===
    data = mergeArrays(
      data,
      COMMANDS.LINE_FEED,
      COMMANDS.ALIGN_CENTER,
      separator('-', width),
      textToBytes('Terima Kasih!\n'),
      textToBytes('Selamat Menikmati ☕\n'),
      separator('-', width),
      COMMANDS.LINE_FEED,
      COMMANDS.LINE_FEED,
      COMMANDS.LINE_FEED,
      COMMANDS.FEED_AND_CUT,
    );

    await sendData(data);
    console.log('[Printer] Receipt printed successfully');
    return true;
  } catch (error) {
    console.error('[Printer] Print failed:', error);
    eventBus.emit('toast', {
      type: 'error',
      message: 'Gagal mencetak struk: ' + error.message,
    });
    return false;
  }
}
