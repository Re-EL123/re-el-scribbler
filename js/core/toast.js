import { createIcons } from '../../vendor/lucide-subset.js';

const TYPE_ICONS = {
  info: 'info',
  success: 'circle-check',
  warning: 'circle-alert',
  error: 'circle-alert'
};

export function toast(message, type = 'info', duration = 3200) {
  let container = document.getElementById('toast-container');
  if (!container) {
    container = document.createElement('div');
    container.id = 'toast-container';
    container.className = 'toast-container';
    document.body.appendChild(container);
  }

  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.setAttribute('role', type === 'error' ? 'alert' : 'status');
  el.setAttribute('aria-live', type === 'error' ? 'assertive' : 'polite');
  el.setAttribute('aria-atomic', 'true');
  el.innerHTML = `
    <i data-lucide="${TYPE_ICONS[type] || 'info'}" class="toast-icon" aria-hidden="true"></i>
    <span class="toast-message">${escapeHtml(String(message))}</span>
    <button type="button" class="toast-close" aria-label="Close notification" title="Close">×</button>
  `;
  createIcons({ root: el, attrs: { 'aria-hidden': 'true' } });
  const close = () => {
    el.classList.add('hide');
    setTimeout(() => el.remove(), 200);
  };
  el.querySelector('.toast-close').addEventListener('click', close);
  container.appendChild(el);
  requestAnimationFrame(() => el.classList.add('show'));
  if (duration > 0) {
    setTimeout(close, duration);
  }
  return { close };
}

function escapeHtml(v) {
  return String(v).replace(/[&<>"']/g, c => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[c]));
}
