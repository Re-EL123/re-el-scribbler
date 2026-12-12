// Full image transform editor: crop, smart crop, perspective, shapes, lighting,
// targeted adjustments, sharpening, blur, filters, duotones and shadows.

import { refreshIcons } from '../core/ui.js';
import { isButtonDisabled, setButtonDisabled } from '../core/button-disabled.js';

let initialised = false;
let modal = null;
let canvas = null;
let ctx = null;
let img = null;
let cropRect = null;
let cropMode = false;
let dragging = null;
let aspect = 'free';
let history = [];
let historyIndex = -1;
let onChangeCallback = null;
let onApplyCallback = null;
let selectedImage = null;
let errorEl = null;
let renderTimer = null;
let perspectiveQuad = null;
let perspectiveDrag = -1;

const DEFAULTS = {
  rotation: 0,
  flipH: false,
  flipV: false,
  brightness: 100,
  contrast: 100,
  saturate: 100,
  grayscale: 0,
  blur: 0,
  highlights: 0,
  shadows: 0,
  sharpness: 0,
  target: 'whole',
  shape: 'none',
  radius: 16,
  bgBlur: 0,
  autoFocus: false,
  faceRetouch: false,
  filter: 'none',
  duoA: '#2563eb',
  duoB: '#f472b6',
  shadow: 'none',
  perspective: false
};

let state = { ...DEFAULTS };

function el(id) { return document.getElementById(id); }

function setError(message) {
  if (!errorEl) return;
  errorEl.textContent = message || '';
  errorEl.hidden = !message;
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Could not load that image. Remote images may block editing.'));
    image.src = src;
  });
}

function clamp(value, min, max) { return Math.max(min, Math.min(max, value)); }

function targetWeight(x, y, w, h) {
  if (state.target === 'whole') return 1;
  const dx = (x - w / 2) / (w / 2);
  const dy = (y - h / 2) / (h / 2);
  const d = Math.min(1, Math.hypot(dx, dy) / 1.414);
  if (state.target === 'foreground') return clamp(1 - d * 1.7, 0, 1);
  return clamp((d - 0.35) * 1.9, 0, 1);
}

function hexRgb(hex) {
  const raw = String(hex || '#000000').replace('#', '');
  const full = raw.length === 3 ? raw.split('').map((c) => c + c).join('') : raw;
  return [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16) || 0);
}

function filterString() {
  return `brightness(${state.brightness}%) contrast(${state.contrast}%) saturate(${state.saturate}%) grayscale(${state.grayscale}%) blur(${state.blur}px)`;
}

function drawBase(target) {
  if (!img) return null;
  const w = img.naturalWidth;
  const h = img.naturalHeight;
  const angle = state.rotation * Math.PI / 180;
  const outW = Math.max(1, Math.round(w * Math.abs(Math.cos(angle)) + h * Math.abs(Math.sin(angle))));
  const outH = Math.max(1, Math.round(w * Math.abs(Math.sin(angle)) + h * Math.abs(Math.cos(angle))));
  target.width = outW;
  target.height = outH;
  const tctx = target.getContext('2d');
  tctx.fillStyle = '#ffffff';
  tctx.fillRect(0, 0, outW, outH);
  tctx.save();
  tctx.translate(outW / 2, outH / 2);
  tctx.rotate(angle);
  tctx.scale(state.flipH ? -1 : 1, state.flipV ? -1 : 1);
  tctx.filter = filterString();
  tctx.drawImage(img, -w / 2, -h / 2);
  tctx.restore();
  tctx.filter = 'none';
  return target;
}

function drawTri(context, image, sx, sy, sw, sh, x1, y1, x2, y2, x3, y3) {
  context.save();
  context.beginPath();
  context.moveTo(x1, y1); context.lineTo(x2, y2); context.lineTo(x3, y3); context.closePath();
  context.clip();
  const d = x1 * (y2 - y3) + x2 * (y3 - y1) + x3 * (y1 - y2);
  if (!d) { context.restore(); return; }
  const a = ((sx * (y2 - y3) + sw * (y3 - y1) + (sx + sw) * (y1 - y2)) / d);
  const b = ((sy * (x3 - x2) + sy * (x2 - x1) + (sy + sh) * (x1 - x3)) / d);
  const c = ((sx * (x2 * y3 - x3 * y2) + sw * (x3 * y1 - x1 * y3) + (sx + sw) * (x1 * y2 - x2 * y1)) / d);
  const e = ((sy * (x1 * y3 - x3 * x1) + sy * (x2 * x1 - x1 * x2) + (sy + sh) * (x3 * x2 - x2 * x3)) / d);
  context.transform(a, b, c, e, 0, 0);
  context.drawImage(image, 0, 0);
  context.restore();
}

function applyPerspective(source) {
  if (!state.perspective || !perspectiveQuad) return source;
  const quad = perspectiveQuad;
  const w = source.width;
  const h = source.height;
  const out = document.createElement('canvas');
  out.width = w; out.height = h;
  const octx = out.getContext('2d');
  octx.fillStyle = '#ffffff';
  octx.fillRect(0, 0, w, h);
  drawTri(octx, source, 0, 0, w, h, quad[0].x, quad[0].y, quad[1].x, quad[1].y, quad[2].x, quad[2].y);
  drawTri(octx, source, 0, 0, w, h, quad[0].x, quad[0].y, quad[2].x, quad[2].y, quad[3].x, quad[3].y);
  return out;
}

function blurCanvas(source, amount) {
  const out = document.createElement('canvas');
  out.width = source.width; out.height = source.height;
  const octx = out.getContext('2d');
  octx.filter = `blur(${amount}px)`;
  octx.drawImage(source, 0, 0);
  octx.filter = 'none';
  return out;
}

function processPixels(source) {
  const needsTone = state.highlights !== 0 || state.shadows !== 0;
  const needsSharpen = state.sharpness > 0 || state.autoFocus || state.faceRetouch;
  const needsFilter = state.filter !== 'none';
  const needsBlur = state.bgBlur > 0;
  if (!needsTone && !needsSharpen && !needsFilter && !needsBlur) return source;

  const out = document.createElement('canvas');
  out.width = source.width; out.height = source.height;
  const octx = out.getContext('2d', { willReadFrequently: true });
  octx.drawImage(source, 0, 0);
  const image = octx.getImageData(0, 0, out.width, out.height);
  const data = image.data;
  const w = out.width;
  const h = out.height;
  const blurred = needsBlur ? blurCanvas(source, state.bgBlur) : null;
  const blurData = blurred?.getContext('2d').getImageData(0, 0, w, h).data || null;
  const original = needsSharpen ? new Uint8ClampedArray(data) : null;
  const duoA = hexRgb(state.duoA);
  const duoB = hexRgb(state.duoB);

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const weight = targetWeight(x, y, w, h);

      if (needsTone) {
        const lum = (data[i] + data[i + 1] + data[i + 2]) / 765;
        const hi = state.highlights / 100 * lum * 70 * weight;
        const sh = state.shadows / 100 * (1 - lum) * 70 * weight;
        data[i] = clamp(data[i] + hi + sh, 0, 255);
        data[i + 1] = clamp(data[i + 1] + hi + sh, 0, 255);
        data[i + 2] = clamp(data[i + 2] + hi + sh, 0, 255);
      }

      if (needsBlur && blurData) {
        const bw = targetWeight(x, y, w, h) === 0 ? 0 : (state.target === 'background' ? weight : 1 - weight);
        if (bw > 0) {
          data[i] = data[i] * (1 - bw) + blurData[i] * bw;
          data[i + 1] = data[i + 1] * (1 - bw) + blurData[i + 1] * bw;
          data[i + 2] = data[i + 2] * (1 - bw) + blurData[i + 2] * bw;
        }
      }

      if (state.faceRetouch) {
        const cw = clamp(1 - Math.hypot((x - w / 2) / (w / 3), (y - h / 2) / (h / 3)), 0, 1) * 0.35;
        if (cw > 0 && blurData) {
          data[i] = data[i] * (1 - cw) + blurData[i] * cw + 2;
          data[i + 1] = data[i + 1] * (1 - cw) + blurData[i + 1] * cw + 1;
        }
      }

      if (needsFilter) {
        const r = data[i];
        const g = data[i + 1];
        const b = data[i + 2];
        if (state.filter === 'sepia') {
          data[i] = clamp(r * 0.39 + g * 0.76 + b * 0.19, 0, 255);
          data[i + 1] = clamp(r * 0.35 + g * 0.68 + b * 0.16, 0, 255);
          data[i + 2] = clamp(r * 0.27 + g * 0.53 + b * 0.13, 0, 255);
        } else if (state.filter === 'vintage') {
          data[i] = clamp(r * 0.93 + 18, 0, 255);
          data[i + 1] = clamp(g * 0.9 + 12, 0, 255);
          data[i + 2] = clamp(b * 0.75, 0, 255);
        } else if (state.filter === 'cool') {
          data[i] = clamp(r * 0.88, 0, 255);
          data[i + 2] = clamp(b * 1.12, 0, 255);
        } else if (state.filter === 'warm') {
          data[i] = clamp(r * 1.12, 0, 255);
          data[i + 2] = clamp(b * 0.88, 0, 255);
        } else if (state.filter === 'mono') {
          const v = r * 0.299 + g * 0.587 + b * 0.114;
          data[i] = data[i + 1] = data[i + 2] = v;
        } else if (state.filter === 'duotone') {
          const v = (r * 0.299 + g * 0.587 + b * 0.114) / 255;
          data[i] = clamp(duoA[0] * (1 - v) + duoB[0] * v, 0, 255);
          data[i + 1] = clamp(duoA[1] * (1 - v) + duoB[1] * v, 0, 255);
          data[i + 2] = clamp(duoA[2] * (1 - v) + duoB[2] * v, 0, 255);
        }
      }

      if ((state.sharpness > 0 || state.autoFocus) && original && x > 0 && y > 0 && x < w - 1 && y < h - 1) {
        const focus = state.autoFocus ? clamp(1 - Math.hypot((x - w / 2) / (w / 2), (y - h / 2) / (h / 2)), 0, 1) : weight;
        const amount = (state.sharpness / 100) * focus;
        if (amount > 0) {
          const idx = (yy, xx) => ((yy * w + xx) * 4);
          for (let c = 0; c < 3; c++) {
            const center = original[idx(y, x) + c];
            const blur = (
              original[idx(y - 1, x) + c] + original[idx(y + 1, x) + c] +
              original[idx(y, x - 1) + c] + original[idx(y, x + 1) + c]
            ) / 4;
            data[i + c] = clamp(center + (center - blur) * amount, 0, 255);
          }
        }
      }
    }
  }
  octx.putImageData(image, 0, 0);
  return out;
}

function cropCanvas(source, rect) {
  const r = clampCrop(rect, source.width, source.height);
  const cropped = document.createElement('canvas');
  cropped.width = Math.max(1, Math.round(r.w));
  cropped.height = Math.max(1, Math.round(r.h));
  cropped.getContext('2d').drawImage(source, r.x, r.y, r.w, r.h, 0, 0, cropped.width, cropped.height);
  return cropped;
}

function compose(includeCrop = true) {
  if (!img) return null;
  let out = drawBase(document.createElement('canvas'));
  out = applyPerspective(out);
  out = processPixels(out);
  if (includeCrop && cropRect) out = cropCanvas(out, cropRect);
  return out;
}

function clampCrop(rect, maxW, maxH) {
  const r = { ...rect };
  r.w = Math.max(20, Math.min(r.w, maxW));
  r.h = Math.max(20, Math.min(r.h, maxH));
  r.x = clamp(r.x, 0, maxW - r.w);
  r.y = clamp(r.y, 0, maxH - r.h);
  return r;
}

function applyAspect(rect) {
  if (aspect === 'free' || !rect) { syncImageEditorState(); return rect; }
  const ratios = { '1:1': 1, '4:3': 4 / 3, '16:9': 16 / 9, '3:2': 3 / 2 };
  const ratio = ratios[aspect];
  const next = { ...rect };
  if (next.w / next.h > ratio) next.w = next.h * ratio;
  else next.h = next.w / ratio;
  syncImageEditorState(); return next;
}

function canvasPoint(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (event.clientX - rect.left) * (canvas.width / rect.width),
    y: (event.clientY - rect.top) * (canvas.height / rect.height)
  };
}

function setImageButton(id, disabled) { setButtonDisabled(el(id), disabled); }

export function syncImageEditorState() {
  const renderReady = Boolean(canvas && ctx);
  const canRender = renderReady && Boolean(img);
  const hasCrop = Boolean(cropRect && cropRect.w > 0 && cropRect.h > 0);
  const hasCropMode = cropMode && hasCrop;
  const canUndo = historyIndex > 0;
  const canRedo = historyIndex >= 0 && historyIndex < history.length - 1;
  const canReset = canRender && Boolean(selectedImage?.src || selectedImage?.currentSrc || history[0]);
  const canSmartCrop = canRender && Boolean(img?.naturalWidth && img?.naturalHeight);
  const canPerspective = canRender && Array.isArray(perspectiveQuad) && perspectiveQuad.length === 4;
  const canResize = canRender && Number(el('image-width')?.value) > 0 && Number(el('image-height')?.value) > 0;
  const canApply = canRender;

  // Rendered buttons are synchronized explicitly; native fields are synchronized below.

  setImageButton('image-crop-toggle', !canRender);
  setImageButton('image-crop-apply', !canRender || !hasCrop);
  setImageButton('image-crop-clear', !canRender || !hasCrop);
  document.querySelectorAll('[data-image-aspect]').forEach((button) => setButtonDisabled(button, !canRender || !cropMode));
  setImageButton('image-rotate-left', !canRender);
  setImageButton('image-rotate-right', !canRender);
  setImageButton('image-flip-h', !canRender);
  setImageButton('image-flip-v', !canRender);
  setImageButton('image-undo', !canRender || !canUndo);
  setImageButton('image-redo', !canRender || !canRedo);
  setImageButton('image-reset', !canReset);
  setImageButton('image-auto-adjust', !canRender);
  setImageButton('image-apply-adjust', !canRender);
  setImageButton('image-smart-crop', !canSmartCrop);
  setImageButton('image-perspective', !canRender || !canPerspective);
  setImageButton('image-resize', !canResize);
  setImageButton('image-editor-cancel', false);
  setImageButton('image-editor-apply', !canApply);
  const close = el('image-editor-modal')?.querySelector('[data-close="image-editor-modal"]'); setButtonDisabled(close, false);

  // Native form controls receive the same inapplicable-state treatment.
  ['image-rotation', 'image-brightness', 'image-contrast', 'image-saturate', 'image-grayscale', 'image-blur', 'image-highlights', 'image-shadows', 'image-sharpen', 'image-target',
    'image-shape', 'image-radius', 'image-bg-blur', 'image-auto-focus', 'image-face-retouch', 'image-filter', 'image-duo-a', 'image-duo-b', 'image-shadow', 'image-width', 'image-height',
  ].forEach((id) => { const control = el(id); if (control) control.disabled = !canRender; });
  const radius = el('image-radius'); if (radius) radius.disabled = !canRender || state.shape !== 'rounded';
  const duoA = el('image-duo-a'); if (duoA) duoA.disabled = !canRender || state.filter !== 'duotone';
  const duoB = el('image-duo-b'); if (duoB) duoB.disabled = !canRender || state.filter !== 'duotone';
  const replace = el('image-replace'); if (replace) replace.disabled = !canRender;

  return { canRender, hasCrop, hasCropMode, canUndo, canRedo, canReset, canSmartCrop, canPerspective, canResize, canApply, canShapeFilter: canRender, canTransform: canRender };
}

function render() {
  if (!canvas || !ctx) { syncImageEditorState(); return; }
  if (!img) { syncImageEditorState(); return; }
  const out = compose(false);
  if (!out) { syncImageEditorState(); return; }
  canvas.width = out.width;
  canvas.height = out.height;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(out, 0, 0);
  const overlay = el('image-crop-overlay');
  if (!overlay) { syncImageEditorState(); return; }
  if (!cropMode || !cropRect) { overlay.hidden = true; syncImageEditorState(); return; }
  overlay.hidden = false;
  const scaleX = canvas.clientWidth / canvas.width;
  const scaleY = canvas.clientHeight / canvas.height;
  overlay.style.left = `${cropRect.x * scaleX}px`;
  overlay.style.top = `${cropRect.y * scaleY}px`;
  overlay.style.width = `${cropRect.w * scaleX}px`;
  overlay.style.height = `${cropRect.h * scaleY}px`;
  if (el('image-crop-size')) el('image-crop-size').textContent = `${Math.round(cropRect.w)} × ${Math.round(cropRect.h)} px`;
  syncImageEditorState();
}

function queueRender() {
  clearTimeout(renderTimer);
  renderTimer = setTimeout(render, 90);
}

function emit() { if (onChangeCallback) onChangeCallback(compose(true).toDataURL('image/png')); }

function push(dataUrl) {
  history = history.slice(0, historyIndex + 1);
  history.push(dataUrl);
  historyIndex = history.length - 1;
  syncHistoryButtons();
}

async function setImage(dataUrl, { resetHistory = true } = {}) {
  img = await loadImage(dataUrl);
  if (resetHistory) { history = [dataUrl]; historyIndex = 0; }
  perspectiveQuad = [
    { x: 0, y: 0 }, { x: img.naturalWidth, y: 0 },
    { x: img.naturalWidth, y: img.naturalHeight }, { x: 0, y: img.naturalHeight }
  ];
  syncHistoryButtons();
  syncDimensions();
  render();
}

function syncDimensions() {
  if (!img) return;
  if (el('image-width')) el('image-width').value = img.naturalWidth;
  if (el('image-height')) el('image-height').value = img.naturalHeight;
}

function syncHistoryButtons() { syncImageEditorState(); }

async function bake() {
  if (!img) return;
  const dataUrl = compose(true).toDataURL('image/png');
  Object.assign(state, {
    rotation: 0, flipH: false, flipV: false,
    highlights: 0, shadows: 0, sharpness: 0,
    bgBlur: 0, autoFocus: false, faceRetouch: false,
    filter: 'none', perspective: false
  });
  cropRect = null;
  cropMode = false;
  perspectiveQuad = null;
  const cropToggle = el('image-crop-toggle');
  if (cropToggle) { cropToggle.classList.remove('active'); cropToggle.setAttribute('aria-pressed', 'false'); }
  const perspectiveToggle = el('image-perspective');
  if (perspectiveToggle) { perspectiveToggle.classList.remove('active'); perspectiveToggle.setAttribute('aria-pressed', 'false'); }
  resetControlValues();
  push(dataUrl);
  await setImage(dataUrl, { resetHistory: false });
}

function resetControlValues() {
  const values = {
    'image-brightness': 100, 'image-contrast': 100, 'image-saturate': 100,
    'image-grayscale': 0, 'image-blur': 0, 'image-highlights': 0, 'image-shadows': 0,
    'image-sharpen': 0, 'image-bg-blur': 0, 'image-radius': 16
  };
  Object.entries(values).forEach(([id, value]) => { if (el(id)) el(id).value = value; });
  if (el('image-rotation')) el('image-rotation').value = 0;
  if (el('image-auto-focus')) el('image-auto-focus').checked = false;
  if (el('image-face-retouch')) el('image-face-retouch').checked = false;
  if (el('image-filter')) el('image-filter').value = 'none';
  if (el('image-target')) el('image-target').value = 'whole';
}

function resetState() {
  state = { ...DEFAULTS };
  cropRect = null;
  cropMode = false;
  dragging = null;
  aspect = 'free';
  perspectiveQuad = null;
  resetControlValues();
  if (el('image-shape')) el('image-shape').value = 'none';
  if (el('image-shadow')) el('image-shadow').value = 'none';
  if (el('image-crop-toggle')) { el('image-crop-toggle').classList.remove('active'); el('image-crop-toggle').setAttribute('aria-pressed', 'false'); }
  if (el('image-perspective')) { el('image-perspective').classList.remove('active'); el('image-perspective').setAttribute('aria-pressed', 'false'); }
  document.querySelectorAll('[data-image-aspect]').forEach((button) => button.classList.toggle('active', button.dataset.imageAspect === 'free'));
  syncImageEditorState();
}

function outputStyle() {
  const radius = Number(state.radius) || 16;
  const clips = {
    none: '',
    rounded: `inset(0 round ${radius}px)`,
    circle: 'circle(50%)',
    triangle: 'polygon(50% 0, 100% 100%, 0 100%)',
    hexagon: 'polygon(25% 0, 75% 0, 100% 50%, 75% 100%, 25% 100%, 0 50%)'
  };
  const shadows = {
    none: '',
    drop: '0 10px 24px rgba(15,23,42,0.28)',
    '3d': '6px 6px 0 rgba(15,23,42,0.25), 12px 12px 22px rgba(15,23,42,0.22)'
  };
  return {
    clipPath: clips[state.shape] || '',
    borderRadius: state.shape === 'rounded' ? `${radius}px` : '',
    boxShadow: shadows[state.shadow] || '',
    transform: state.shadow === '3d' ? 'perspective(600px) rotateX(4deg)' : ''
  };
}

function onPointerDown(event) {
  if (event.button !== 0) return;
  event.preventDefault();
  try { canvas.setPointerCapture?.(event.pointerId); } catch { /* ignore */ }
  const p = canvasPoint(event);

  if (state.perspective && perspectiveQuad) {
    const index = perspectiveQuad.findIndex((q) => Math.hypot(q.x - p.x, q.y - p.y) < 30);
    if (index >= 0) { perspectiveDrag = index; return; }
  }

  if (cropMode) {
    if (cropRect) {
      const x2 = cropRect.x + cropRect.w;
      const y2 = cropRect.y + cropRect.h;
      const handle = event.target.dataset?.cropHandle;
      dragging = handle === 'move' || (!handle && p.x > cropRect.x && p.x < x2 && p.y > cropRect.y && p.y < y2)
        ? { mode: 'move', start: p, rect: { ...cropRect } }
        : { mode: 'resize', handle: handle || 'se', start: p, rect: { ...cropRect } };
    } else {
      dragging = { mode: 'new', start: p, rect: { x: p.x, y: p.y, w: 0, h: 0 } };
    }
  }
}

function onPointerMove(event) {
  if (perspectiveDrag >= 0 && perspectiveQuad) {
    perspectiveQuad[perspectiveDrag] = canvasPoint(event);
    render();
    return;
  }
  if (!dragging) return;
  const p = canvasPoint(event);
  const d = dragging;
  let next = { ...d.rect };
  if (d.mode === 'new') {
    next = { x: Math.min(d.start.x, p.x), y: Math.min(d.start.y, p.y), w: Math.abs(p.x - d.start.x), h: Math.abs(p.y - d.start.y) };
  } else if (d.mode === 'move') {
    next.x = d.rect.x + (p.x - d.start.x);
    next.y = d.rect.y + (p.y - d.start.y);
  } else {
    const h = d.handle;
    if (h.includes('e')) next.w = d.rect.w + (p.x - d.start.x);
    if (h.includes('s')) next.h = d.rect.h + (p.y - d.start.y);
    if (h.includes('w')) { next.x = d.rect.x + (p.x - d.start.x); next.w = d.rect.w - (p.x - d.start.x); }
    if (h.includes('n')) { next.y = d.rect.y + (p.y - d.start.y); next.h = d.rect.h - (p.y - d.start.y); }
    if (h === 'e') next.h = d.rect.h;
    if (h === 's') next.w = d.rect.w;
    if (next.w < 0) { next.x += next.w; next.w = Math.abs(next.w); }
    if (next.h < 0) { next.y += next.h; next.h = Math.abs(next.h); }
  }
  cropRect = applyAspect(clampCrop(next, canvas.width, canvas.height));
  render();
}

function onPointerUp() {
  if (perspectiveDrag >= 0) { perspectiveDrag = -1; return; }
  if (!dragging) return;
  dragging = null;
  cropRect = cropRect && cropRect.w > 20 && cropRect.h > 20 ? clampCrop(cropRect, canvas.width, canvas.height) : null;
  render();
}

function smartCrop() {
  if (!img) return;
  const source = drawBase(document.createElement('canvas'));
  const scale = Math.min(1, 220 / Math.max(source.width, source.height));
  const sample = document.createElement('canvas');
  sample.width = Math.max(1, Math.round(source.width * scale));
  sample.height = Math.max(1, Math.round(source.height * scale));
  const sctx = sample.getContext('2d', { willReadFrequently: true });
  sctx.drawImage(source, 0, 0, sample.width, sample.height);
  const data = sctx.getImageData(0, 0, sample.width, sample.height).data;
  const ratio = aspect === 'free' ? source.width / source.height : { '1:1': 1, '4:3': 4 / 3, '16:9': 16 / 9, '3:2': 3 / 2 }[aspect];
  let cropW = source.width * 0.8;
  let cropH = cropW / ratio;
  if (cropH > source.height * 0.9) { cropH = source.height * 0.9; cropW = cropH * ratio; }
  let best = -1;
  let bestX = (source.width - cropW) / 2;
  let bestY = (source.height - cropH) / 2;
  const sw = Math.max(1, Math.round(cropW * scale));
  const sh = Math.max(1, Math.round(cropH * scale));
  for (let y = 0; y + sh <= sample.height; y += 8) {
    for (let x = 0; x + sw <= sample.width; x += 8) {
      let energy = 0;
      let count = 0;
      for (let yy = y; yy < y + sh; yy += 3) {
        for (let xx = x; xx < x + sw; xx += 3) {
          const i = (yy * sample.width + xx) * 4;
          const lum = (data[i] + data[i + 1] + data[i + 2]) / 3;
          energy += lum * lum;
          count++;
        }
      }
      const score = energy / Math.max(1, count);
      if (score > best) { best = score; bestX = x / scale; bestY = y / scale; }
    }
  }
  cropRect = { x: bestX, y: bestY, w: cropW, h: cropH };
  cropMode = true;
  const toggle = el('image-crop-toggle');
  if (toggle) { toggle.classList.add('active'); toggle.setAttribute('aria-pressed', 'true'); }
  render();
  setError('');
}

function autoAdjust() {
  const source = drawBase(document.createElement('canvas'));
  const image = source.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, source.width, source.height).data;
  let min = 255;
  let max = 0;
  let sum = 0;
  let count = 0;
  for (let i = 0; i < image.length; i += 40) {
    const lum = (image[i] + image[i + 1] + image[i + 2]) / 3;
    min = Math.min(min, lum); max = Math.max(max, lum); sum += lum; count++;
  }
  const mean = sum / Math.max(1, count);
  state.brightness = clamp(Math.round(100 + (128 - mean) * 0.5), 60, 160);
  state.contrast = clamp(Math.round(100 * (255 / Math.max(32, max - min))), 80, 180);
  if (el('image-brightness')) el('image-brightness').value = state.brightness;
  if (el('image-contrast')) el('image-contrast').value = state.contrast;
  render();
  setStatus('Auto-adjust applied. Click Apply edits to keep it.');
}

function setStatus(message) {
  const target = el('image-editor-error');
  if (!target) return;
  target.textContent = message || '';
  target.hidden = !message;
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
  const cropOverlay = el('image-crop-overlay');
  cropOverlay?.addEventListener('pointerdown', (event) => { event.stopPropagation(); onPointerDown(event); });

  el('image-crop-toggle')?.addEventListener('click', (event) => {
    if (isButtonDisabled(event.currentTarget)) return;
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
      if (cropRect) { cropRect = applyAspect(cropRect); render(); } else syncImageEditorState();
    });
  });
  el('image-crop-apply')?.addEventListener('click', () => {
    if (isButtonDisabled(el('image-crop-apply'))) return;
    if (!cropRect) { setError('Drag on the image to choose a crop area first.'); return; }
    bake();
  });
  el('image-crop-clear')?.addEventListener('click', () => { if (isButtonDisabled(el('image-crop-clear'))) return; cropRect = null; render(); });
  el('image-smart-crop')?.addEventListener('click', smartCrop);
  el('image-auto-adjust')?.addEventListener('click', autoAdjust);
  el('image-perspective')?.addEventListener('click', (event) => {
    state.perspective = !state.perspective;
    event.currentTarget.classList.toggle('active', state.perspective);
    event.currentTarget.setAttribute('aria-pressed', String(state.perspective));
    render();
  });

  el('image-rotate-left')?.addEventListener('click', () => { state.rotation = (state.rotation - 90 + 360) % 360; if (el('image-rotation')) el('image-rotation').value = state.rotation; render(); });
  el('image-rotate-right')?.addEventListener('click', () => { state.rotation = (state.rotation + 90) % 360; if (el('image-rotation')) el('image-rotation').value = state.rotation; render(); });
  el('image-rotation')?.addEventListener('input', (event) => { state.rotation = Number(event.target.value) || 0; queueRender(); });
  el('image-flip-h')?.addEventListener('click', () => { state.flipH = !state.flipH; render(); });
  el('image-flip-v')?.addEventListener('click', () => { state.flipV = !state.flipV; render(); });

  const sliders = {
    'image-brightness': 'brightness', 'image-contrast': 'contrast', 'image-saturate': 'saturate',
    'image-grayscale': 'grayscale', 'image-blur': 'blur', 'image-highlights': 'highlights',
    'image-shadows': 'shadows', 'image-sharpen': 'sharpness', 'image-radius': 'radius', 'image-bg-blur': 'bgBlur'
  };
  Object.entries(sliders).forEach(([id, key]) => {
    el(id)?.addEventListener('input', (event) => {
      state[key] = key === 'radius' ? Number(event.target.value) || 0 : Number(event.target.value) || 0;
      queueRender();
    });
  });
  ['image-target', 'image-shape', 'image-filter', 'image-shadow'].forEach((id) => {
    el(id)?.addEventListener('change', (event) => {
      const key = { 'image-target': 'target', 'image-shape': 'shape', 'image-filter': 'filter', 'image-shadow': 'shadow' }[id];
      state[key] = event.target.value;
      queueRender();
    });
  });
  ['image-duo-a', 'image-duo-b'].forEach((id) => {
    el(id)?.addEventListener('input', (event) => {
      state[id === 'image-duo-a' ? 'duoA' : 'duoB'] = event.target.value;
      queueRender();
    });
  });
  el('image-auto-focus')?.addEventListener('change', (event) => { state.autoFocus = event.target.checked; queueRender(); });
  el('image-face-retouch')?.addEventListener('change', (event) => { state.faceRetouch = event.target.checked; queueRender(); });

  el('image-apply-adjust')?.addEventListener('click', () => { if (!isButtonDisabled(el('image-apply-adjust'))) bake(); });
  el('image-resize')?.addEventListener('click', () => {
    if (isButtonDisabled(el('image-resize'))) return;
    const w = Number(el('image-width')?.value) || img?.naturalWidth;
    const h = Number(el('image-height')?.value) || img?.naturalHeight;
    if (!img || !w || !h) return;
    const output = document.createElement('canvas');
    output.width = w; output.height = h;
    output.getContext('2d').drawImage(compose(true), 0, 0, w, h);
    push(output.toDataURL('image/png'));
    setImage(output.toDataURL('image/png'), { resetHistory: false });
  });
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
    if (isButtonDisabled(el('image-undo')) || historyIndex <= 0) return;
    historyIndex -= 1;
    setImage(history[historyIndex], { resetHistory: false });
  });
  el('image-redo')?.addEventListener('click', () => {
    if (isButtonDisabled(el('image-redo')) || historyIndex >= history.length - 1) return;
    historyIndex += 1;
    setImage(history[historyIndex], { resetHistory: false });
  });
  el('image-reset')?.addEventListener('click', async () => {
    if (isButtonDisabled(el('image-reset'))) return;
    if (!selectedImage) return;
    resetState();
    await setImage(selectedImage.src);
  });
  el('image-width')?.addEventListener('input', syncImageEditorState);
  el('image-height')?.addEventListener('input', syncImageEditorState);
  el('image-editor-cancel')?.addEventListener('click', closeImageEditor);
  modal?.querySelector('[data-close="image-editor-modal"]')?.addEventListener('click', closeImageEditor);
  el('image-editor-apply')?.addEventListener('click', async () => {
    if (isButtonDisabled(el('image-editor-apply')) || !img) return;
    try {
      const dataUrl = compose(true).toDataURL('image/png');
      if (onApplyCallback) await onApplyCallback(dataUrl, selectedImage, outputStyle());
      closeImageEditor();
    } catch (err) {
      setError(err.message || 'Could not apply the image');
    }
  });
  refreshIcons(modal);
}

export function openImageEditor(imageElement, { onApply } = {}) {
  if (!imageElement) return;
  wireOnce();
  if (!modal) return;
  selectedImage = imageElement;
  onApplyCallback = onApply || null;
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
  syncImageEditorState();
}

export function initImageEditor(opts = {}) {
  wireOnce();
  if (opts.onApply) onApplyCallback = opts.onApply;
}
