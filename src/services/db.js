/**
 * Nari Kopi — IndexedDB Manager
 * Manages local database for offline support.
 */

const DB_NAME = 'NariKopiDB';
const DB_VERSION = 2;

let dbInstance = null;

/**
 * Open/initialize the IndexedDB database
 * @returns {Promise<IDBDatabase>}
 */
function openDB() {
  if (dbInstance) return Promise.resolve(dbInstance);

  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = (event) => {
      const db = event.target.result;

      // Cache menu data for offline access
      if (!db.objectStoreNames.contains('menuCache')) {
        db.createObjectStore('menuCache', { keyPath: 'id' });
      }

      // All local transactions
      if (!db.objectStoreNames.contains('transactions')) {
        const txStore = db.createObjectStore('transactions', { keyPath: 'idTransaksi' });
        txStore.createIndex('waktu', 'waktu', { unique: false });
      }

      // Sync queue for offline transactions
      if (!db.objectStoreNames.contains('syncQueue')) {
        const sqStore = db.createObjectStore('syncQueue', { keyPath: 'idTransaksi' });
        sqStore.createIndex('timestamp', 'timestamp', { unique: false });
      }

      // Sync queue for offline menu modifications (V2)
      if (!db.objectStoreNames.contains('menuSyncQueue')) {
        db.createObjectStore('menuSyncQueue', { keyPath: 'id' });
      }
    };

    request.onsuccess = (event) => {
      dbInstance = event.target.result;
      resolve(dbInstance);
    };

    request.onerror = (event) => {
      console.error('IndexedDB error:', event.target.error);
      reject(event.target.error);
    };
  });
}

/**
 * Generic: get all items from a store
 */
async function getAll(storeName) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const store = tx.objectStore(storeName);
    const request = store.getAll();
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

/**
 * Generic: get single item by key
 */
async function getByKey(storeName, key) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const store = tx.objectStore(storeName);
    const request = store.get(key);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

/**
 * Generic: put (add/update) item
 */
async function put(storeName, item) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    const request = store.put(item);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

/**
 * Generic: delete item by key
 */
async function remove(storeName, key) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    const request = store.delete(key);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
}

/**
 * Generic: clear all items in a store
 */
async function clearStore(storeName) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    const request = store.clear();
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
}

/**
 * Generic: count items in a store
 */
async function count(storeName) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const store = tx.objectStore(storeName);
    const request = store.count();
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

// ==========================================
// Menu Cache Operations
// ==========================================

export async function getCachedMenu() {
  return getAll('menuCache');
}

export async function setCachedMenu(menuItems) {
  await clearStore('menuCache');
  for (const item of menuItems) {
    await put('menuCache', item);
  }
}

// ==========================================
// Transaction Operations
// ==========================================

export async function saveTransaction(transaction) {
  await put('transactions', transaction);
}

export async function getTransactions() {
  return getAll('transactions');
}

export async function getTransactionById(id) {
  return getByKey('transactions', id);
}

// ==========================================
// Sync Queue Operations
// ==========================================

export async function addToSyncQueue(transaction) {
  const item = { ...transaction, timestamp: new Date().toISOString() };
  await put('syncQueue', item);
}

export async function getSyncQueue() {
  return getAll('syncQueue');
}

export async function removeFromSyncQueue(idTransaksi) {
  await remove('syncQueue', idTransaksi);
}

export async function clearSyncQueue() {
  await clearStore('syncQueue');
}

export async function getSyncQueueCount() {
  return count('syncQueue');
}

// ==========================================
// Menu Sync Queue Operations
// ==========================================

export async function addToMenuSyncQueue(action, item) {
  const queueItem = {
    id: `MSQ-${Date.now()}-${Math.random().toString(36).substring(2, 6).toUpperCase()}`,
    action, // 'add' | 'update' | 'delete'
    item,   // Menu item object or ID string for delete
    timestamp: new Date().toISOString()
  };
  await put('menuSyncQueue', queueItem);
  return queueItem.id;
}

export async function getMenuSyncQueue() {
  return getAll('menuSyncQueue');
}

export async function removeFromMenuSyncQueue(id) {
  await remove('menuSyncQueue', id);
}

export async function clearMenuSyncQueue() {
  await clearStore('menuSyncQueue');
}

export async function getMenuSyncQueueCount() {
  return count('menuSyncQueue');
}

// Initialize DB on import
export async function initDB() {
  await openDB();
  console.log('[DB] IndexedDB initialized');
}
