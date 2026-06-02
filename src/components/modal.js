/**
 * Nari Kopi — Modal Component
 */

let activeModal = null;

/**
 * Show a modal dialog
 * @param {Object} options
 * @param {string} options.title - Modal title
 * @param {string} options.body - HTML content for modal body
 * @param {string} [options.footer] - HTML content for footer buttons
 * @param {Function} [options.onMount] - Callback after modal is rendered
 * @param {Function} [options.onClose] - Callback on modal close
 * @param {string} [options.size] - 'sm' | 'md' | 'lg'
 */
export function showModal({ title, body, footer = '', onMount, onClose, size = 'md' }) {
  // Close any existing modal
  closeModal();

  const sizeMap = { sm: '380px', md: '520px', lg: '700px' };

  // Create backdrop
  const backdrop = document.createElement('div');
  backdrop.className = 'modal-backdrop';
  backdrop.id = 'modal-backdrop';

  // Create container
  const container = document.createElement('div');
  container.className = 'modal-container';
  container.id = 'modal-container';
  container.style.maxWidth = sizeMap[size] || sizeMap.md;

  container.innerHTML = `
    <div class="modal-header">
      <h3>${title}</h3>
      <button class="modal-close" id="modal-close-btn" aria-label="Close">✕</button>
    </div>
    <div class="modal-body" id="modal-body">
      ${body}
    </div>
    ${footer ? `<div class="modal-footer" id="modal-footer">${footer}</div>` : ''}
  `;

  document.body.appendChild(backdrop);
  document.body.appendChild(container);

  // Trigger animation
  requestAnimationFrame(() => {
    backdrop.classList.add('show');
    container.classList.add('show');
  });

  // Close handlers
  const closeHandler = () => {
    closeModal();
    if (onClose) onClose();
  };

  backdrop.addEventListener('click', closeHandler);
  container.querySelector('#modal-close-btn').addEventListener('click', closeHandler);

  // ESC key
  const escHandler = (e) => {
    if (e.key === 'Escape') {
      closeHandler();
      document.removeEventListener('keydown', escHandler);
    }
  };
  document.addEventListener('keydown', escHandler);

  activeModal = { backdrop, container, escHandler };

  // onMount callback
  if (onMount) {
    requestAnimationFrame(() => onMount(container));
  }

  return container;
}

/**
 * Close the active modal
 */
export function closeModal() {
  if (!activeModal) return;

  const { backdrop, container, escHandler } = activeModal;

  backdrop.classList.remove('show');
  container.classList.remove('show');

  document.removeEventListener('keydown', escHandler);

  setTimeout(() => {
    backdrop.remove();
    container.remove();
  }, 300);

  activeModal = null;
}

/**
 * Update modal body content
 */
export function updateModalBody(html) {
  const body = document.getElementById('modal-body');
  if (body) body.innerHTML = html;
}

/**
 * Show a confirmation dialog
 * @param {string} message
 * @param {Function} onConfirm
 */
export function showConfirm(message, onConfirm) {
  showModal({
    title: 'Konfirmasi',
    body: `<p style="font-size: var(--text-sm); color: var(--color-charcoal);">${message}</p>`,
    footer: `
      <button class="btn btn-ghost" id="confirm-cancel">Batal</button>
      <button class="btn btn-danger" id="confirm-ok">Hapus</button>
    `,
    onMount: (container) => {
      container.querySelector('#confirm-cancel').addEventListener('click', closeModal);
      container.querySelector('#confirm-ok').addEventListener('click', () => {
        closeModal();
        onConfirm();
      });
    },
    size: 'sm',
  });
}
