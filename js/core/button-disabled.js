/* Shared disabled-state synchronization and activation guards for every button. */

export const BUTTON_SELECTOR = 'button, [role="button"]';
export const DISABLED_CLASSES = ['is-disabled', 'disabled', 'inactive'];
const GUARD_EVENTS = ['click', 'mousedown', 'mouseup', 'pointerdown', 'pointerup', 'keydown', 'keyup', 'keypress', 'dragstart', 'dragend', 'submit'];
const ACTIVATION_KEYS = new Set(['Enter', ' ', 'Space', 'Spacebar', 'SpaceBar']);
const guardRoots = new WeakSet();

export function isButtonDisabled(button) {
  if (!button) return false;
  return Boolean(
    button.disabled === true ||
    button.getAttribute?.('aria-disabled') === 'true' ||
    button.classList?.contains('is-disabled') ||
    button.classList?.contains('disabled') ||
    button.classList?.contains('inactive') ||
    button.dataset?.disabled === 'true'
  );
}

export function syncButtonDisabled(button, disabled = isButtonDisabled(button)) {
  if (!button) return;
  const next = Boolean(disabled);
  if (typeof button.disabled === 'boolean' && button.disabled !== next) button.disabled = next;
  if (button.getAttribute?.('aria-disabled') !== String(next)) button.setAttribute('aria-disabled', String(next));
  DISABLED_CLASSES.forEach((className) => {
    if (button.classList?.contains(className) !== next) button.classList?.toggle(className, next);
  });
  if (button.dataset) {
    if (next) button.dataset.disabled = 'true'; else delete button.dataset.disabled;
  }
  return button;
}

export function setButtonDisabled(button, disabled) {
  return syncButtonDisabled(button, disabled);
}

function eventButton(event) {
  const target = event?.target;
  if (!target || typeof target.closest !== 'function') return null;
  return target.closest(BUTTON_SELECTOR) || target.closest('.media-handle') || target.closest('.media-inline-toolbar');
}

function keyboardActivation(event) {
  return ACTIVATION_KEYS.has(event.key) || ACTIVATION_KEYS.has(event.key === ' ' ? ' ' : event.key) || event.code === 'Space' || event.code === 'Enter';
}

export function blockDisabledButtonEvent(event) {
  const button = eventButton(event);
  if (!button || !isButtonDisabled(button)) return;
  if ((event.type === 'keydown' || event.type === 'keyup' || event.type === 'keypress') && !keyboardActivation(event)) return;
  event.preventDefault?.();
  event.stopPropagation?.();
  event.stopImmediatePropagation?.();
}

export function attachDisabledGuard(button) {
  if (!button || guardRoots.has(button)) return;
  guardRoots.add(button);
  GUARD_EVENTS.forEach((type) => button.addEventListener?.(type, blockDisabledButtonEvent, true));
}

export function syncRenderedButtons(root = document) {
  const scope = root?.querySelectorAll ? root : document;
  const buttons = [...(scope.querySelectorAll?.(BUTTON_SELECTOR) || [])];
  if (scope.matches?.(BUTTON_SELECTOR)) buttons.unshift(scope);
  scope.querySelectorAll?.('.media-handle').forEach((node) => buttons.push(node));
  buttons.forEach((button) => {
    syncButtonDisabled(button);
    attachDisabledGuard(button);
  });
}

function installDisabledButtonGuards() {
  if (typeof document === 'undefined') return;
  const doc = document;
  GUARD_EVENTS.forEach((type) => doc.addEventListener(type, blockDisabledButtonEvent, true));
  const scan = () => syncRenderedButtons(doc);
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', scan, { once: true }); else scan();
  if (typeof MutationObserver !== 'undefined' && doc.documentElement) {
    const observer = new MutationObserver((records) => {
      for (const record of records) {
        if (record.type === 'attributes') {
          const target = record.target;
          if (target?.matches?.(BUTTON_SELECTOR) || target?.classList?.contains('media-handle')) syncButtonDisabled(target);
        } else if (record.addedNodes?.length) {
          record.addedNodes.forEach((node) => { if (node?.nodeType === 1) syncRenderedButtons(node); });
        }
      }
    });
    observer.observe(doc.documentElement, { subtree: true, childList: true, attributes: true, attributeFilter: ['disabled', 'aria-disabled', 'class'] });
  }
}

if (typeof document !== 'undefined') installDisabledButtonGuards();
