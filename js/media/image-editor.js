// Full image transform editor: crop, rotate, flip, filters, resize, undo/redo.
// Applies the edited PNG back to the selected <img> in the editor.

import { refreshIcons } from '../core/ui.js';

let initialised = false;
let modal = null;
let canvas = null;
let ctx = null;
let img = null;
let sourceDataUrl = '';
let cropRect = null;
let cropMode = false;
let dragging = null;
let aspect = 'free';
let history = [];
let historyIndex = -1;
let onApply = null;
let selectedImage = null;
let errorEl = null;

const DEFAULTS = {
  rotation: 0,
  flipH: false,
  flipV: false,
  brightness: 100,
  contrast: 100,
  saturate: 100,
  grayscale: 0,
  blur: 0,
  width: null,
  height: null
};

let state = { ...DEFAULTS };

function el(id) { return document.getElementById(id); }

function setError(message) {
  if (!errorEl) return;
  errorEl.textContent = message || '';
  errorEl.hidden = !message;
}

function loadImage(dataUrl) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Could not load that image. Remote images may block editing.'));
    image.src = dataUrl;
  });
}

function resetState() {
  state = { ...DEFAULTS };
  cropRect = null;
  cropMode = false;
  dragging = null;
  aspect = 'free';
  ['image-rotate', 'image-flip-h', 'image-flip-v', 'image-brightness', 'image-contrast',
    'image-saturate', 'image-grayscale', 'image-blur', 'image-width', 'image-height'].forEach((id) => {
    const input = el(id);
    if (!input) return;
  });
  const values = {
    'image-brightness': 100, 'image-contrast': 100, 'image-saturate': 100,
    'image-grayscale': 0, 'image-blur': 0
  };
  Object.entries(values).forEach(([id, value]) => { if (el(id)) el(id).value = value; });
  if (el('image-rotation')) el('image-rotation').value = 0;
  if (el('image-aspect')) el('image-aspect').value = 'free';
  const cropButton = el('image-crop-toggle');
  if (cropButton) { cropButton.classList.remove('active'); cropButton.setAttribute('aria-pressed', 'false'); }
  document.querySelectorAll('[data-image-aspect]').forEach((b) => b.classList.toggle('active', b.dataset.imageAspect === 'free'));
}

function filterString() {
  return `brightness(${state.brightness}%) contrast(${state.contrast}%) saturate(${state.saturate}%) grayscale(${state.grayscale}%) blur(${state.blur}px)`;
}

function renderTo(target, includeCrop = false) {
  if (!img) return null;
  const angle = (state.rotation || 0) * Math.PI / 180;
  const rad = Math.abs(Math.cos(angle));
  const sin = Math.abs(Math.sin(angle));
  const w = img.naturalWidth;
  const h = img.naturalHeight;
  const outW = Math.max(1, Math.round(w * rad + h * sin));
  const outH = Math.max(1, Math.round(w * sin + h * rad));
  target.width = outW;
  target.height = outH;
  const tctx = target.getContext('2d');
  tctx.clearRect(0, 0, outW, outH);
  tctx.save();
  tctx.translate(outW / 2, outH / 2);
  tctx.rotate(angle);
  tctx.scale(state.flipH ? -1 : 1, state.flipV ? -1 : 1);
  tctx.filter = filterString();
  tctx.drawImage(img, -w / 2, -h / 2);
  tctx.restore();
  tctx.filter = 'none';

  if (includeCrop && cropRect) {
    const rect = clampCrop(cropRect, outW, outH);
    const cropped = document.createElement('canvas');
    cropped.width = Math.max(1, Math.round(rect.w));
    cropped.height = Math.max(1, Math.round(rect.h));
    cropped.getContext('2d').drawImage(target, rect.x, rect.y, rect.w, rect.h, 0, 0, cropped.width, cropped.height);
    return cropped;
  }
  return target;
}

function render() {
  if (!canvas || !ctx || !img) return;
  renderTo(canvas, false);
  const overlay = el('image-crop-overlay');
  const wrap = el('image-editor-canvas-wrap');
  if (!overlay || !wrap) return;
  if (!cropMode || !cropRect) { overlay.hidden = true; return; }
  overlay.hidden = false;
  const scaleX = canvas.clientWidth / canvas.width;
  const scaleY = canvas.clientHeight / canvas.height;
  overlay.style.left = `${cropRect.x * scaleX}px`;
  overlay.style.top = `${cropRect.y * scaleY}px`;
  overlay.style.width = `${cropRect.w * scaleX}px`;
  overlay.style.height = `${cropRect.h * scaleY}px`;
  if (el('image-crop-size')) {
    el('image-crop-size').textContent = `${Math.round(cropRect.w)} × ${Math.round(cropRect.h)} px`;
  }
}

function clampCrop(rect, maxW, maxH) {
  const r = { ...rect };
  r.w = Math.max(20, Math.min(r.w, maxW));
  r.h = Math.max(20, Math.min(r.h, maxH));
  r.x = Math.max(0, Math.min(r.x, maxW - r.w));
  r.y = Math.max(0, Math.min(r.y, maxH - r.h));
  return r;
}

function applyAspect(rect) {
  if (aspect === 'free' || !rect) return rect;
  const ratios = { '1:1': 1, '4:3': 4 / 3, '16:9': 16 / 9, '3:2': 3 / 2 };
  const ratio = ratios[aspect];
  const next = { ...rect };
  if (next.w / next.h > ratio) next.w = next.h * ratio;
  else next.h = next.w / ratio;
  return next;
}

function canvasPoint(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (event.clientX - rect.left) * (canvas.width / rect.width),
    y: (event.clientY - rect.top) * (canvas.height / rect.height)
  };
}

function onPointerDown(event) {
  if (!cropMode || !img) return;
  event.preventDefault();
  const point = canvasPoint(event);
  if (cropRect) {
    const x2 = cropRect.x + cropRect.w;
    const y2 = cropRect.y + cropRect.h;
    const handle = event.target.dataset?.cropHandle;
    dragging = handle === 'move' || (!handle && point.x > cropRect.x && point.x < x2 && point.y > cropRect.y && point.y < y2)
      ? { mode: 'move', start: point, rect: { ...cropRect } }
      : { mode: 'resize', handle: handle || 'se', start: point, rect: { ...cropRect } };
  } else {
    dragging = { mode: 'new', start: point, rect: { x: point.x, y: point.y, w: 0, h: 0 } };
  }
  canvas.setPointerCapture?.(event.pointerId);
}

function onPointerMove(event) {
  if (!dragging) return;
  const point = canvasPoint(event);
  const d = dragging;
  let next = { ...d.rect };
  if (d.mode === 'new') {
    next = { x: Math.min(d.start.x, point.x), y: Math.min(d.start.y, point.y), w: Math.abs(point.x - d.start.x), h: Math.abs(point.y - d.start.y) };
  } else if (d.mode === 'move') {
    next.x = d.rect.x + (point.x - d.start.x);
    next.y = d.rect.y + (point.y - d.start.y);
  } else {
    const h = d.handle;
    if (h.includes('e')) next.w = d.rect.w + (point.x - d.start.x);
    if (h.includes('s')) next.h = d.rect.h + (point.y - d.start.y);
    if (h.includes('w')) { next.x = d.rect.x + (point.x - d.start.x); next.w = d.rect.w - (point.x - d.start.x); }
    if (h.includes('n')) { next.y = d.rect.y + (point.y - d.start.y); next.h = d.rect.h - (point.y - d.start.y); }
    if (h === 'e') next.h = d.rect.h;
    if (h === 's') next.w = d.rect.w;
    if (next.w < 0) { next.x += next.w; next.w = Math.abs(next.w); }
    if (next.h < 0) { next.y += next.h; next.h = Math.abs(next.h); }
  }
  cropRect = applyAspect(clampCrop(next, canvas.width, canvas.height));
  render();
}

function onPointerUp() {
  if (!dragging) return;
  dragging = null;
  if (cropRect && cropRect.w > 20 && cropRect.h > 20) cropRect = clampCrop(cropRect, canvas.width, canvas.height);
  else cropRect = null;
  render();
}

async function setImage(dataUrl, { resetHistory = true } = {}) {
  img = await loadImage(dataUrl);
  sourceDataUrl = dataUrl;
  if (resetHistory) {
    history = [dataUrl];
    historyIndex = 0;
  }
  render();
  syncHistoryButtons();
  syncDimensions();
}

function syncDimensions() {
  if (!img) return;
  if (el('image-width')) el('image-width').value = img.naturalWidth;
  if (el('image-height')) el('image-height').value = img.naturalHeight;
}

function syncHistoryButtons() {
  if (el('image-undo')) el('image-undo').disabled = historyIndex <= 0;
  if (el('image-redo')) el('image-redo').disabled = historyIndex >= history.length - 1;
}

function commit(dataUrl) {
  history = history.slice(0, historyIndex + 1);
  history.push(dataUrl);
  historyIndex = history.length - 1;
  setImage(dataUrl, { resetHistory: false }).catch((err) => setError(err.message));
  syncHistoryButtons();
}

async function bake() {
  if (!img) return;
  const output = renderTo(document.createElement('canvas'), false);
  const dataUrl = output.toDataURL('image/png');
  state = { ...DEFAULTS };
  cropRect = null;
  cropMode = false;
  const toggle = el('image-crop-toggle');
  if (toggle) { toggle.classList.remove('active'); toggle.setAttribute('aria-pressed', 'false'); }
  commit(dataUrl);
}

async function applyCrop() {
  if (!img || !cropRect) { setError('Drag on the image to choose a crop area first.'); return; }
  const output = renderTo(document.createElement('canvas'), true);
  const dataUrl = output.toDataURL('image/png');
  state = { ...DEFAULTS };
  cropRect = null;
  cropMode = false;
  const toggle = el('image-crop-toggle');
  if (toggle) { toggle.classList.remove('active'); toggle.setAttribute('aria-pressed', 'false'); }
  commit(dataUrl);
}

function rotate(degrees) {
  state.rotation = (state.rotation + degrees + 360) % 360;
  if (el('image-rotation')) el('image-rotation').value = state.rotation;
  render();
}

function resizeFromInputs() {
  const w = Number(el('image-width')?.value) || img?.naturalWidth;
  const h = Number(el('image-height')?.value) || img?.naturalHeight;
  if (!img || !w || !h) return;
  const output = document.createElement('canvas');
  output.width = w; output.height = h;
  const tmp = renderTo(document.createElement('canvas'), false);
  output.getContext('2d').drawImage(tmp, 0, 0, w, h);
  commit(output.toDataURL('image/png'));
}

function wireOnce() {
  if (initialised) return;
  initialised = true;
  modal = el('image-editor-modal');
  canvas = el('image-edit-canvas');
  ctx = canvas.getContext('2d');
  errorEl = el('image-editor-error');

  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('pointerleave', onPointerUp);

  el('image-crop-toggle')?.addEventListener('click', (event) => {
    cropMode = !cropMode;
    event.currentTarget.classList.toggle('active', cropMode);
    event.currentTarget.setAttribute('aria-pressed', String(cropMode));
    if (!cropMode) cropRect = null;
    render();
  });
  document.querySelectorAll('[data-image-aspect]').forEach((button) => {
    button.addEventListener('click', () => {
      aspect = button.dataset.imageAspect;
      document.querySelectorAll('[data-image-aspect]').forEach((item) => item.classList.toggle('active', item === button));
      if (cropRect) { cropRect = applyAspect(cropRect); render(); }
    });
  });
  el('image-crop-apply')?.addEventListener('click', applyCrop);
  el('image-crop-clear')?.addEventListener('click', () => { cropRect = null; render(); });

  el('image-rotate-left')?.addEventListener('click', () => rotate(-90));
  el('image-rotate-right')?.addEventListener('click', () => rotate(90));
  el('image-rotation')?.addEventListener('input', (event) => {
    state.rotation = Number(event.target.value) || 0;
    render();
  });
  el('image-flip-h')?.addEventListener('click', () => { state.flipH = !state.flipH; render(); });
  el('image-flip-v')?.addEventListener('click', () => { state.flipV = !state.flipV; render(); });

  const sliders = {
    'image-brightness': 'brightness', 'image-contrast': 'contrast', 'image-saturate': 'saturate',
    'image-grayscale': 'grayscale', 'image-blur': 'blur'
  };
  Object.entries(sliders).forEach(([id, key]) => {
    el(id)?.addEventListener('input', (event) => {
      state[key] = Number(event.target.value) || 0;
      render();
    });
  });

  el('image-apply-adjust')?.addEventListener('click', bake);
  el('image-resize')?.addEventListener('click', resizeFromInputs);
  el('image-replace')?.addEventListener('change', async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const url = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
    resetState();
    await setImage(url);
  });
  el('image-undo')?.addEventListener('click', () => {
    if (historyIndex <= 0) return;
    historyIndex -= 1;
    setImage(history[historyIndex], { resetHistory: false });
    syncHistoryButtons();
  });
  el('image-redo')?.addEventListener('click', () => {
    if (historyIndex >= history.length - 1) return;
    historyIndex += 1;
    setImage(history[historyIndex], { resetHistory: false });
    syncHistoryButtons();
  });
  el('image-reset')?.addEventListener('click', async () => {
    if (!selectedImage) return;
    resetState();
    await setImage(selectedImage.src);
  });
  el('image-editor-cancel')?.addEventListener('click', closeImageEditor);
  modal?.querySelector('[data-close="image-editor-modal"]')?.addEventListener('click', closeImageEditor);
  el('image-editor-apply')?.addEventListener('click', async () => {
    try {
      const output = renderTo(document.createElement('canvas'), false);
      const dataUrl = output.toDataURL('image/png');
      if (onApply) await onApply(dataUrl, selectedImage);
      closeImageEditor();
    } catch (err) {
      setError(err.message || 'Could not apply the image');
    }
  });
  refreshIcons(modal);
}

export function openImageEditor(imageElement, { onApply: applyCallback } = {}) {
  if (!imageElement) return;
  wireOnce();
  if (!modal) return;
  selectedImage = imageElement;
  onApply = applyCallback || null;
  resetState();
  modal.style.display = 'flex';
  modal.removeAttribute('aria-hidden');
  setError('');
  setImage(imageElement.src).catch((err) => setError(err.message));
  refreshIcons(modal);
}

export function closeImageEditor() {
  if (!modal) return;
  modal.style.display = 'none';
  modal.setAttribute('aria-hidden', 'true');
}

export function initImageEditor(root, opts = {}) {
  wireOnce();
  if (opts.onApply) onApply = opts.onApply;
}
