/**
 * Nari Kopi — Offline Sync Service
 * Manages the sync queue and auto-syncs when online.
 */
import { CONFIG } from '../config.js';
import { 
  getSyncQueue, 
  removeFromSyncQueue, 
  getSyncQueueCount, 
  addToSyncQueue,
  getMenuSyncQueue,
  removeFromMenuSyncQueue,
  getMenuSyncQueueCount,
  addToMenuSyncQueue
} from './db.js';
import { 
  syncBatchTransactions,
  addMenuItem,
  updateMenuItem,
  deleteMenuItem
} from './api.js';
import { eventBus } from '../utils/helpers.js';

let isOnline = navigator.onLine;
let syncInterval = null;
let isSyncing = false;

/**
 * Get current online status
 */
export function getOnlineStatus() {
  return isOnline;
}

/**
 * Initialize sync service — listen for online/offline events
 */
export function initSync() {
  // Listen for browser online/offline events
  window.addEventListener('online', () => {
    isOnline = true;
    eventBus.emit('connectivity-change', true);
    updateStatusUI(true);
    // Attempt sync immediately when back online
    attemptSync();
  });

  window.addEventListener('offline', () => {
    isOnline = false;
    eventBus.emit('connectivity-change', false);
    updateStatusUI(false);
  });

  // Initial status
  updateStatusUI(isOnline);

  // Periodic sync check
  syncInterval = setInterval(() => {
    if (isOnline && !isSyncing) {
      attemptSync();
    }
  }, CONFIG.SYNC_INTERVAL);

  // Update queue badge on load
  updateQueueBadge();

  // Listen to sync request event from UI
  eventBus.on('sync-requested', attemptSync);

  console.log('[Sync] Service initialized, online:', isOnline);
}

/**
 * Attempt to sync all queued menu updates and transactions
 */
export async function attemptSync() {
  if (!isOnline || isSyncing) return;

  isSyncing = true;
  eventBus.emit('sync-active', true);

  let syncedMenuCount = 0;
  let syncedTxCount = 0;

  try {
    // 1. Process Menu Sync Queue first
    const menuQueue = await getMenuSyncQueue();
    if (menuQueue.length > 0) {
      console.log(`[Sync] Syncing ${menuQueue.length} menu modifications...`);
      
      for (const queueItem of menuQueue) {
        const { action, item } = queueItem;
        try {
          if (action === 'add') {
            await addMenuItem(item);
          } else if (action === 'update') {
            await updateMenuItem(item);
          } else if (action === 'delete') {
            await deleteMenuItem(item); // item is the ID
          }
          await removeFromMenuSyncQueue(queueItem.id);
          syncedMenuCount++;
        } catch (itemErr) {
          console.error(`[Sync] Failed to sync menu item action ${action} for ${queueItem.id}:`, itemErr);
          // Stop processing menu queue to prevent ordering issues (e.g. update before add)
          break;
        }
      }
    }

    // 2. Process Transactions Sync Queue
    const txQueue = await getSyncQueue();
    if (txQueue.length > 0) {
      console.log(`[Sync] Syncing ${txQueue.length} transactions...`);
      // Send batch to API
      const result = await syncBatchTransactions(txQueue);

      if (result && result.status === 'success') {
        // Remove all synced items from queue
        for (const item of txQueue) {
          await removeFromSyncQueue(item.idTransaksi);
        }
        syncedTxCount = txQueue.length;
        eventBus.emit('sync-complete', { count: txQueue.length });
      }
    }

    // 3. Show notifications if anything succeeded
    if (syncedMenuCount > 0 || syncedTxCount > 0) {
      let message = '';
      if (syncedMenuCount > 0 && syncedTxCount > 0) {
        message = `${syncedMenuCount} menu & ${syncedTxCount} transaksi berhasil disinkronkan!`;
      } else if (syncedMenuCount > 0) {
        message = `${syncedMenuCount} perubahan menu berhasil disinkronkan!`;
      } else {
        message = `${syncedTxCount} transaksi berhasil disinkronkan!`;
      }

      eventBus.emit('toast', {
        type: 'success',
        message,
      });

      // Emit event for pages to reload data
      eventBus.emit('sync-data-refreshed');
    }
  } catch (error) {
    console.error('[Sync] Sync failed:', error);
  } finally {
    isSyncing = false;
    eventBus.emit('sync-active', false);
    updateQueueBadge();
  }
}

/**
 * Queue a transaction for sync
 */
export async function queueTransaction(transaction) {
  await addToSyncQueue(transaction);
  updateQueueBadge();
  console.log('[Sync] Transaction queued:', transaction.idTransaksi);
}

/**
 * Queue a menu action for sync
 */
export async function queueMenuAction(action, item) {
  await addToMenuSyncQueue(action, item);
  updateQueueBadge();
  console.log(`[Sync] Menu action queued: ${action} -`, item.id || item);
}

/**
 * Update the UI status indicator
 */
function updateStatusUI(online) {
  const indicator = document.getElementById('status-indicator');
  if (!indicator) return;

  const dot = indicator.querySelector('.status-dot');
  const text = indicator.querySelector('.status-text');

  if (dot) {
    dot.classList.toggle('online', online);
    dot.classList.toggle('offline', !online);
  }
  if (text) {
    text.textContent = online ? 'Online' : 'Offline';
  }
}

/**
 * Update the sync queue badge count
 */
export async function updateQueueBadge() {
  const syncBtn = document.getElementById('btn-sync');
  const badge = document.getElementById('sync-badge');
  if (!syncBtn && !badge) return;

  const txCount = await getSyncQueueCount();
  const menuCount = await getMenuSyncQueueCount();
  const totalCount = txCount + menuCount;

  if (badge) {
    badge.textContent = totalCount;
  }

  if (syncBtn) {
    if (totalCount > 0) {
      syncBtn.style.display = 'flex';
      syncBtn.classList.add('pending');
    } else {
      syncBtn.style.display = 'none';
      syncBtn.classList.remove('pending');
    }
  }
}

/**
 * Cleanup
 */
export function destroySync() {
  if (syncInterval) {
    clearInterval(syncInterval);
    syncInterval = null;
  }
}
