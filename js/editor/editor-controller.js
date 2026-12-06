import { api } from '../core/api.js';
import { requireAuth, wireSignOut, currentUser } from '../core/guard.js';
import { initUI, refreshIcons, markReady } from '../core/ui.js';
import { toast } from '../core/toast.js';
import { initMediaManager } from '../core/media-manager.js';
import { initSelectionBubble } from '../core/selection-bubble.js';
import { initFindReplace } from '../core/find-replace.js';
import { htmlToDocxBlob } from '../../vendor/html-to-docx-lite.js';

const params = new URLSearchParams(location.search);
const projectId = params.get('projectId');
const requestedDocId = params.get('docId');

const state = {
  project: null,
  sections: [],
  documents: [],
  activeDocId: null,
  activeRevision: null,
  dirty: false,
  saving: false,
  saveTimer: null,
  selectedImage: null,
  searchMatches: [],
  searchIndex: -1,
  savedRange: null,
  previewHtml: ''
};

const contentEl = () => document.getElementById('page-content');

const FONT_FAMILIES = [
  { name: 'Inter', css: "'Inter', sans-serif" },
  { name: 'Georgia', css: "Georgia, serif" },
  { name: 'Times New Roman', css: "'Times New Roman', serif" },
  { name: 'Arial', css: "Arial, sans-serif" },
  { name: 'Helvetica', css: "Helvetica, sans-serif" },
  { name: 'Garamond', css: "Garamond, serif" },
  { name: 'Open Sans', css: "'Open Sans', sans-serif" },
  { name: 'Lato', css: "Lato, sans-serif" },
  { name: 'Lora', css: "'Lora', serif" },
  { name: 'Merriweather', css: "'Merriweather', serif" },
  { name: 'Roboto Slab', css: "'Roboto Slab', serif" },
  { name: 'Source Serif 4', css: "'Source Serif 4', serif" },
  { name: 'Work Sans', css: "'Work Sans', sans-serif" },
  { name: 'Courier New', css: "'Courier New', monospace" },
  { name: 'Verdana', css: "Verdana, sans-serif" },
  { name: 'Palatino Linotype', css: "'Palatino Linotype', serif" },
  { name: 'Trebuchet MS', css: "'Trebuchet MS', sans-serif" },
  { name: 'Book Antiqua', css: "'Book Antiqua', serif" }
];

function syncFontPreview(select) {
  if (!select) return;
  const font = FONT_FAMILIES.find((item) => item.name === select.value);
  select.style.fontFamily = font ? font.css : '';
}

function populateFontSelects() {
  ['font-family', 'text-font'].forEach((id) => {
    const select = document.getElementById(id);
    if (!select) return;
    const previous = select.value || 'Inter';
    select.innerHTML = FONT_FAMILIES
      .map((font) => `<option value="${escapeHtml(font.name)}" style="font-family:${font.css}">${escapeHtml(font.name)}</option>`)
      .join('');
    select.value = FONT_FAMILIES.some((font) => font.name === previous) ? previous : 'Inter';
    syncFontPreview(select);
  });
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[c]));
}

function countWords(html) {
  const text = String(html || '').replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ');
  const matches = text.trim().match(/\S+/g);
  return matches ? matches.length : 0;
}

function getCleanHtml() {
  const clone = contentEl().cloneNode(true);
  clone.querySelectorAll('mark.search-hit').forEach((mark) => {
    const parent = mark.parentNode;
    while (mark.firstChild) parent.insertBefore(mark.firstChild, mark);
    parent.removeChild(mark);
  });
  return clone.innerHTML;
}

function setSaveStatus(text, statusClass) {
  const el = document.getElementById('save-status');
  el.querySelector('.status-text').textContent = text;
  el.classList.remove('status-saved', 'status-saving', 'status-unsaved');
  if (statusClass) el.classList.add(statusClass);
  const icons = { 'status-saved': 'icon-saved', 'status-saving': 'icon-saving', 'status-unsaved': 'icon-error' };
  el.querySelectorAll('.status-icon').forEach((icon) => icon.setAttribute('hidden', ''));
  const active = icons[statusClass] && el.querySelector(`.${icons[statusClass]}`);
  if (active) active.removeAttribute('hidden');
}

function setSyncStatus(text) {
  document.getElementById('sync-status').textContent = text;
}

/* ---------- Modal & form helpers ---------- */

let lastModalFocus = null;

function openEditorModal(id, focusSelector) {
  const modal = document.getElementById(id);
  if (!modal) return;
  lastModalFocus = document.activeElement;
  modal.removeAttribute('aria-hidden');
  modal.style.display = 'flex';
  const target = (focusSelector && modal.querySelector(focusSelector)) ||
    modal.querySelector('input, select, textarea, button, a[href]');
  if (target) target.focus();
}

function closeEditorModal(id) {
  const modal = document.getElementById(id);
  if (!modal) return;
  modal.style.display = 'none';
  modal.setAttribute('aria-hidden', 'true');
  if (lastModalFocus && document.contains(lastModalFocus)) lastModalFocus.focus();
  lastModalFocus = null;
}

function setFieldError(form, name, messages) {
  const group = form.querySelector(`[data-field="${name}"]`);
  const error = group?.querySelector('.field-error');
  const input = group?.querySelector('input, textarea, select');
  if (!group || !error || !input) return;
  const text = error.querySelector('span') || error;
  const visible = Array.isArray(messages) ? messages.length > 0 : Boolean(messages);
  text.textContent = visible ? (Array.isArray(messages) ? messages[0] : messages) : '';
  error.hidden = !visible;
  group.classList.toggle('has-error', visible);
  input.setAttribute('aria-invalid', String(visible));
}

function setFormStatus(form, message, type) {
  const box = form.querySelector('.form-status');
  if (!box) return;
  const text = box.querySelector('[data-status-text]') || box;
  text.textContent = message || '';
  box.hidden = !message;
  box.classList.remove('form-status-loading', 'form-status-error', 'form-status-success');
  box.querySelectorAll('.status-icon').forEach((icon) => icon.setAttribute('hidden', ''));
  if (message && type) {
    box.classList.add(`form-status-${type}`);
    const icon = box.querySelector(`.status-${type}`);
    if (icon) icon.removeAttribute('hidden');
  }
}

function setButtonLoading(button, busy, label, loadingText, defaultText) {
  if (!button) return;
  button.disabled = busy;
  button.dataset.loading = String(busy);
  if (label) label.textContent = busy ? loadingText : defaultText;
  const defaultIcon = button.querySelector('.btn-icon:not(.btn-spinner)');
  const spinner = button.querySelector('.btn-spinner');
  if (defaultIcon) defaultIcon.toggleAttribute('hidden', busy);
  if (spinner) spinner.toggleAttribute('hidden', !busy);
}

function titleError(value) {
  const title = String(value || '').trim();
  if (!title) return ['A title is required.'];
  if (title.length > 200) return ['Use 200 characters or fewer.'];
  return [];
}

/* ---------- Selection preservation ---------- */

function selectionInEditor() {
  const sel = window.getSelection();
  return sel.rangeCount > 0 && contentEl().contains(sel.anchorNode);
}

function rememberSelection() {
  const sel = window.getSelection();
  if (sel.rangeCount > 0 && contentEl().contains(sel.anchorNode)) {
    state.savedRange = sel.getRangeAt(0).cloneRange();
  }
}

function restoreSelection() {
  if (!state.savedRange) return;
  const sel = window.getSelection();
  sel.removeAllRanges();
  sel.addRange(state.savedRange);
}

function exec(command, value) {
  contentEl().focus();
  if (!selectionInEditor()) restoreSelection();
  const styledCommands = ['foreColor', 'hiliteColor', 'fontName'];
  try {
    document.execCommand('styleWithCSS', false, styledCommands.includes(command));
  } catch {
    /* not supported everywhere */
  }
  document.execCommand(command, false, value);
  rememberSelection();
  markUnsaved();
}

function selectedText() {
  const selection = window.getSelection();
  return selection && selection.rangeCount ? selection.toString() : '';
}

function wrapSelection(tag) {
  const text = selectedText().trim();
  if (!text) {
    toast('Select some text first.', 'warning');
    return;
  }
  const markup = `<${tag}>${escapeHtml(text)}</${tag}>`;
  contentEl().focus();
  if (!selectionInEditor()) restoreSelection();
  document.execCommand('insertHTML', false, markup);
  rememberSelection();
  markUnsaved();
}

function insertHtml(html) {
  contentEl().focus();
  if (!selectionInEditor()) restoreSelection();
  document.execCommand('insertHTML', false, html);
  markUnsaved();
}

/* ---------- Navigator ---------- */

function renderNavigator() {
  const chapterList = document.getElementById('chapter-list');
  const docs = state.documents.slice().sort((a, b) => (a.position || 0) - (b.position || 0));

  if (docs.length === 0) {
    chapterList.innerHTML = '<div class="chapter-item"><span class="chapter-name">No chapters yet</span></div>';
    return;
  }

  chapterList.innerHTML = docs
    .map(
      (doc) => `
      <div class="chapter-item ${doc.id === state.activeDocId ? 'active' : ''}" data-doc-id="${doc.id}">
        <i data-lucide="file-text"></i>
        <span class="chapter-name">${escapeHtml(doc.title)}</span>
      </div>`
    )
    .join('');

  refreshIcons(chapterList);

  chapterList.querySelectorAll('.chapter-item[data-doc-id]').forEach((item) => {
    item.addEventListener('click', () => selectDocument(item.dataset.docId));
  });
}

async function selectDocument(docId) {
  if (state.dirty) await save();
  state.activeDocId = docId;
  clearHighlights();
  setSaveStatus('Loading...', 'status-saving');
  try {
    const { document: doc } = await api(`/projects/${projectId}/documents`, { params: { id: docId } });
    state.activeRevision = doc.revision;
    contentEl().innerHTML = doc.content_json?.html || '<p></p>';
    updateWordCount();
    setSaveStatus('Saved', 'status-saved');
    setSyncStatus('Synced');
    renderNavigator();
    focusEditor();
  } catch (err) {
    setSaveStatus('Load failed', 'status-unsaved');
    setSyncStatus(err.message);
  }
}

function focusEditor() {
  const apply = () => {
    contentEl().focus();
    const sel = window.getSelection();
    if (sel.rangeCount === 0) {
      const range = document.createRange();
      range.selectNodeContents(contentEl());
      range.collapse(false);
      sel.removeAllRanges();
      sel.addRange(range);
    }
    rememberSelection();
  };
  // Focusing before stylesheets load forces a layout pass (FOUC warning).
  if (document.readyState === 'complete') apply();
  else window.addEventListener('load', apply, { once: true });
}

function updateWordCount() {
  const words = countWords(getCleanHtml());
  document.getElementById('word-count').textContent = words.toLocaleString();
  const target = Number(state.project?.target_word_count) || 85000;
  const percent = target > 0 ? Math.min(100, Math.round((words / target) * 100)) : 0;
  const bar = document.getElementById('writing-progress-bar');
  if (bar) bar.style.width = `${percent}%`;
  const wrap = document.getElementById('writing-progress');
  if (wrap) wrap.setAttribute('aria-valuenow', String(percent));
  const label = document.getElementById('progress-label');
  if (label) label.textContent = `${percent}%`;
}

function markUnsaved() {
  state.dirty = true;
  setSaveStatus('Unsaved changes', 'status-unsaved');
  setSyncStatus('Not synced');
  updateWordCount();
  clearTimeout(state.saveTimer);
  state.saveTimer = setTimeout(save, 1200);
}

async function save() {
  if (!state.dirty || !state.activeDocId || state.saving) return;
  state.saving = true;
  setSaveStatus('Saving...', 'status-saving');
  const html = getCleanHtml();
  try {
    const { document: doc } = await api(`/projects/${projectId}/documents`, {
      method: 'PATCH',
      body: {
        id: state.activeDocId,
        content_json: { format: 'html', html, updated_at: new Date().toISOString() },
        expected_revision: state.activeRevision
      }
    });
    state.activeRevision = doc.revision;
    state.dirty = false;
    setSaveStatus('Saved', 'status-saved');
    setSyncStatus('Synced');
    const local = state.documents.find((d) => d.id === state.activeDocId);
    if (local) {
      local.revision = doc.revision;
      local.word_count = doc.word_count;
    }
  } catch (err) {
    setSaveStatus('Save failed', 'status-unsaved');
    setSyncStatus(err.message);
  } finally {
    state.saving = false;
  }
}

/* ---------- Toolbar ---------- */

function applyFontSize(pt) {
  contentEl().focus();
  if (!selectionInEditor()) restoreSelection();
  document.execCommand('fontSize', false, '7');
  contentEl().querySelectorAll('font[size="7"]').forEach((el) => {
    el.removeAttribute('size');
    el.style.fontSize = `${pt}pt`;
  });
  markUnsaved();
}

function applyLineHeight(value) {
  contentEl().focus();
  if (!selectionInEditor()) restoreSelection();
  const sel = window.getSelection();
  if (!sel.rangeCount) return;
  const range = sel.getRangeAt(0);
  contentEl().querySelectorAll('p, h1, h2, h3, h4, h5, h6, blockquote, li, div').forEach((el) => {
    if (range.intersectsNode(el)) el.style.lineHeight = value;
  });
  markUnsaved();
}

function wireToolbar() {
  document.querySelectorAll('.toolbar-btn, .formatting-toolbar button').forEach((btn) => {
    btn.addEventListener('mousedown', (e) => e.preventDefault());
  });

  document.getElementById('bold-btn').addEventListener('click', () => exec('bold'));
  document.getElementById('italic-btn').addEventListener('click', () => exec('italic'));
  document.getElementById('underline-btn').addEventListener('click', () => exec('underline'));
  document.getElementById('align-left').addEventListener('click', () => exec('justifyLeft'));
  document.getElementById('align-center').addEventListener('click', () => exec('justifyCenter'));
  document.getElementById('align-right').addEventListener('click', () => exec('justifyRight'));
  document.getElementById('align-justify').addEventListener('click', () => exec('justifyFull'));
  document.getElementById('bullets').addEventListener('click', () => exec('insertUnorderedList'));
  document.getElementById('numbers').addEventListener('click', () => exec('insertOrderedList'));
  document.getElementById('strike-btn').addEventListener('click', () => exec('strikeThrough'));
  document.getElementById('code-btn').addEventListener('click', () => wrapSelection('code'));
  document.getElementById('sub-btn').addEventListener('click', () => exec('subscript'));
  document.getElementById('sup-btn').addEventListener('click', () => exec('superscript'));
  document.getElementById('link-btn').addEventListener('click', openLinkModal);
  document.getElementById('clear-format-btn').addEventListener('click', () => exec('removeFormat'));
  document.getElementById('outdent-btn').addEventListener('click', () => exec('outdent'));
  document.getElementById('indent-btn').addEventListener('click', () => exec('indent'));

  document.getElementById('toolbar-text-color').addEventListener('change', (event) => {
    exec('foreColor', event.target.value);
  });
  document.getElementById('toolbar-highlight-color').addEventListener('change', (event) => {
    exec('hiliteColor', event.target.value);
  });

  document.getElementById('undo-btn').addEventListener('click', () => exec('undo'));
  document.getElementById('redo-btn').addEventListener('click', () => exec('redo'));

  document.getElementById('font-family').addEventListener('change', (e) => {
    exec('fontName', e.target.value);
    const inspectorFont = document.getElementById('text-font');
    if (inspectorFont) {
      inspectorFont.value = e.target.value;
      syncFontPreview(inspectorFont);
    }
    syncFontPreview(e.target);
  });
  document.getElementById('font-size').addEventListener('change', (e) => {
    applyFontSize(e.target.value);
  });
  document.getElementById('text-style').addEventListener('change', (e) => {
    const map = { normal: 'p', h1: 'h1', h2: 'h2', h3: 'h3', h4: 'h4', quote: 'blockquote', caption: 'p' };
    exec('formatBlock', map[e.target.value] || 'p');
    e.target.value = 'normal';
  });

  document.getElementById('insert-image').addEventListener('click', () => switchTab('image'));
  document.getElementById('insert-drawing').addEventListener('click', () => switchTab('drawing'));
  document.getElementById('insert-table').addEventListener('click', () => {
    const rows = ['', '', ''];
    const cells = '<td style="border:1px solid #cbd5e1;padding:8px;">&nbsp;</td>'.repeat(3);
    const table = `<table style="border-collapse:collapse;width:100%;margin:1rem 0;"><tbody>${rows
      .map(() => `<tr>${cells}</tr>`)
      .join('')}</tbody></table><p><br></p>`;
    insertHtml(table);
  });

  document.getElementById('search-btn').addEventListener('click', toggleSearch);
  document.getElementById('preview-btn').addEventListener('click', openPreview);

  const commands = {
    'bold-btn': 'bold',
    'italic-btn': 'italic',
    'underline-btn': 'underline',
    'strike-btn': 'strikeThrough',
    'sub-btn': 'subscript',
    'sup-btn': 'superscript',
    'align-left': 'justifyLeft',
    'align-center': 'justifyCenter',
    'align-right': 'justifyRight',
    'align-justify': 'justifyFull',
    bullets: 'insertUnorderedList',
    numbers: 'insertOrderedList'
  };
  const updateStates = () => {
    Object.entries(commands).forEach(([id, command]) => {
      const button = document.getElementById(id);
      if (button) button.setAttribute('aria-pressed', String(document.queryCommandState(command)));
    });
  };
  document.addEventListener('selectionchange', () => {
    if (selectionInEditor()) updateStates();
  });
  contentEl().addEventListener('keyup', updateStates);
  contentEl().addEventListener('mouseup', updateStates);
}

/* ---------- Inspector tabs ---------- */

function switchTab(tab) {
  document.querySelectorAll('.inspector-tab').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.tab === tab);
  });
  ['page', 'text', 'image', 'drawing'].forEach((name) => {
    const panel = document.getElementById(`inspector-${name}`);
    if (panel) panel.style.display = name === tab ? 'flex' : 'none';
  });
  if (tab === 'drawing') initDrawingCanvas();
}

function wireInspector() {
  document.querySelectorAll('.inspector-tab').forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });

  document.getElementById('text-font').addEventListener('change', (e) => {
    exec('fontName', e.target.value);
    const toolbarFont = document.getElementById('font-family');
    if (toolbarFont) {
      toolbarFont.value = e.target.value;
      syncFontPreview(toolbarFont);
    }
    syncFontPreview(e.target);
  });
  document.getElementById('text-size').addEventListener('change', (e) => applyFontSize(e.target.value));
  document.getElementById('text-color').addEventListener('input', (e) => exec('foreColor', e.target.value));
  document.getElementById('text-lineheight').addEventListener('input', (e) => applyLineHeight(e.target.value));
  document.querySelectorAll('[data-align]').forEach((btn) => {
    btn.addEventListener('click', () => exec(btn.dataset.align));
  });

  const imageUrl = document.getElementById('image-url');
  imageUrl.addEventListener('input', () => {
    if (imageUrl.getAttribute('aria-invalid') === 'true') imageUrl.removeAttribute('aria-invalid');
  });
  document.getElementById('image-insert-url').addEventListener('click', () => {
    const url = imageUrl.value.trim();
    const valid = /^https?:\/\/\S+$/i.test(url) || /^data:image\//i.test(url);
    if (!url || !valid) {
      imageUrl.setAttribute('aria-invalid', 'true');
      toast('Enter a valid http(s) image URL.', 'warning');
      imageUrl.focus();
      return;
    }
    insertHtml(`<img src="${escapeHtml(url)}" alt="" style="max-width:100%;">`);
    imageUrl.value = '';
    imageUrl.removeAttribute('aria-invalid');
  });
  document.getElementById('image-upload').addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      insertHtml(`<img src="${reader.result}" alt="${escapeHtml(file.name)}" style="max-width:100%;">`);
      e.target.value = '';
    };
    reader.readAsDataURL(file);
  });
  document.getElementById('image-width').addEventListener('change', (e) => {
    if (!state.selectedImage || !e.target.value) return;
    state.selectedImage.style.width = `${e.target.value}px`;
    state.selectedImage.style.maxWidth = '100%';
    markUnsaved();
  });

  wireDrawing();
}

/* ---------- Drawing ---------- */

let drawInitialised = false;

function initDrawingCanvas() {
  if (drawInitialised) return;
  drawInitialised = true;
  const canvas = document.getElementById('draw-canvas');
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  let drawing = false;

  const pos = (e) => {
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return { x: (e.clientX - rect.left) * scaleX, y: (e.clientY - rect.top) * scaleY };
  };

  canvas.addEventListener('pointerdown', (e) => {
    drawing = true;
    canvas.setPointerCapture(e.pointerId);
    const { x, y } = pos(e);
    ctx.beginPath();
    ctx.moveTo(x, y);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!drawing) return;
    const { x, y } = pos(e);
    ctx.strokeStyle = document.getElementById('draw-color').value;
    ctx.lineWidth = Number(document.getElementById('draw-size').value);
    ctx.lineTo(x, y);
    ctx.stroke();
  });
  const stop = () => {
    drawing = false;
  };
  canvas.addEventListener('pointerup', stop);
  canvas.addEventListener('pointerleave', stop);

  document.getElementById('draw-clear').addEventListener('click', () => {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  });
  document.getElementById('draw-insert').addEventListener('click', () => {
    insertHtml(`<img src="${canvas.toDataURL('image/png')}" alt="drawing" style="max-width:100%;">`);
  });
}

function wireDrawing() {
  /* listeners attached inside initDrawingCanvas on first activation */
}

/* ---------- Search ---------- */

function toggleSearch() {
  const bar = document.getElementById('search-bar');
  const open = bar.style.display === 'none';
  bar.style.display = open ? 'flex' : 'none';
  if (open) {
    document.getElementById('search-input').focus();
  } else {
    clearHighlights();
  }
}

function clearHighlights() {
  contentEl().querySelectorAll('mark.search-hit').forEach((mark) => {
    const parent = mark.parentNode;
    while (mark.firstChild) parent.insertBefore(mark.firstChild, mark);
    parent.removeChild(mark);
    parent.normalize();
  });
  state.searchMatches = [];
  state.searchIndex = -1;
  updateSearchCount();
}

function updateSearchCount() {
  const el = document.getElementById('search-count');
  if (!el) return;
  el.textContent = `${state.searchMatches.length ? state.searchIndex + 1 : 0}/${state.searchMatches.length}`;
}

function runSearch(query) {
  clearHighlights();
  if (!query) return;
  const lower = query.toLowerCase();
  const walker = document.createTreeWalker(contentEl(), NodeFilter.SHOW_TEXT);
  const textNodes = [];
  while (walker.nextNode()) textNodes.push(walker.currentNode);

  textNodes.forEach((node) => {
    const original = node.nodeValue;
    const lowerText = original.toLowerCase();
    if (!lowerText.includes(lower)) return;
    const frag = document.createDocumentFragment();
    let lastIndex = 0;
    let i = lowerText.indexOf(lower);
    while (i !== -1) {
      frag.appendChild(document.createTextNode(original.slice(lastIndex, i)));
      const mark = document.createElement('mark');
      mark.className = 'search-hit';
      mark.textContent = original.slice(i, i + query.length);
      frag.appendChild(mark);
      lastIndex = i + query.length;
      i = lowerText.indexOf(lower, lastIndex);
    }
    frag.appendChild(document.createTextNode(original.slice(lastIndex)));
    node.parentNode.replaceChild(frag, node);
  });

  state.searchMatches = Array.from(contentEl().querySelectorAll('mark.search-hit'));
  state.searchIndex = state.searchMatches.length ? 0 : -1;
  highlightCurrent();
}

function highlightCurrent() {
  state.searchMatches.forEach((m) => m.classList.remove('current'));
  const current = state.searchMatches[state.searchIndex];
  if (current) {
    current.classList.add('current');
    current.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }
  updateSearchCount();
}

function stepSearch(delta) {
  if (!state.searchMatches.length) return;
  state.searchIndex = (state.searchIndex + delta + state.searchMatches.length) % state.searchMatches.length;
  highlightCurrent();
}

function wireSearch() {
  const input = document.getElementById('search-input');
  let timer;
  input.addEventListener('input', () => {
    clearTimeout(timer);
    timer = setTimeout(() => runSearch(input.value.trim()), 200);
  });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      stepSearch(e.shiftKey ? -1 : 1);
    }
    if (e.key === 'Escape') toggleSearch();
  });
  document.getElementById('search-next').addEventListener('click', () => stepSearch(1));
  document.getElementById('search-prev').addEventListener('click', () => stepSearch(-1));
  document.getElementById('search-close').addEventListener('click', toggleSearch);
}

/* ---------- Preview ---------- */

async function openPreview() {
  const container = document.getElementById('preview-content');
  const meta = document.getElementById('preview-meta');
  openEditorModal('preview-modal');
  container.innerHTML = '<p>Loading preview...</p>';
  meta.textContent = 'Loading preview...';
  try {
    const { export: data } = await api(`/projects/${projectId}/export`, { params: { format: 'html' } });
    const head = `<h1>${escapeHtml(data.project.title)}</h1>${
      data.project.author_name ? `<p><em>by ${escapeHtml(data.project.author_name)}</em></p>` : ''
    }`;
    state.previewHtml = head + (data.documents || []).map((d) => d.html || '').join('<hr>');
    container.innerHTML = state.previewHtml;
    meta.textContent = `${data.project.title} · ${(data.documents || []).length} ${(data.documents || []).length === 1 ? 'chapter' : 'chapters'}`;
  } catch (err) {
    state.previewHtml = '';
    meta.textContent = 'Preview unavailable';
    container.innerHTML = `<p>${escapeHtml(err.message)}</p>`;
  }
}

function wirePreview() {
  document.getElementById('preview-print').addEventListener('click', () => window.print());
  document.getElementById('preview-download').addEventListener('click', () => {
    if (!state.previewHtml) {
      toast('The preview is not ready yet.', 'warning');
      return;
    }
    const title = state.project?.title || 'book';
    const full = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${escapeHtml(title)}</title>
<style>body{font-family:Georgia,serif;max-width:40rem;margin:2rem auto;padding:0 1rem;line-height:1.8;color:#111827;}img{max-width:100%;}</style>
</head><body>${state.previewHtml}</body></html>`;
    downloadBlob(full, `${safeName(title)}.html`, 'text/html');
    toast('Preview downloaded.', 'success');
  });
}

/* ---------- Structure / title / export ---------- */

function wireStructure() {
  const open = () => {
    const form = document.getElementById('chapter-form');
    const input = document.getElementById('chapter-title-input');
    input.value = `Chapter ${state.documents.length + 1}`;
    setFieldError(form, 'title', []);
    setFormStatus(form, '', null);
    setButtonLoading(form.querySelector('[data-submit-button]'), false, document.getElementById('chapter-submit-label'), 'Adding...', 'Add Chapter');
    openEditorModal('chapter-modal', '#chapter-title-input');
    input.select();
  };
  document.getElementById('add-chapter').addEventListener('click', open);
  document.getElementById('add-section').addEventListener('click', open);
}

function wireChapterModal() {
  const form = document.getElementById('chapter-form');
  const input = document.getElementById('chapter-title-input');
  const button = form.querySelector('[data-submit-button]');
  const label = document.getElementById('chapter-submit-label');

  input.addEventListener('input', () => setFieldError(form, 'title', titleError(input.value)));
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const errors = titleError(input.value);
    setFieldError(form, 'title', errors);
    if (errors.length) {
      setFormStatus(form, errors[0], 'error');
      input.focus();
      return;
    }
    const title = input.value.trim();
    setFormStatus(form, 'Adding chapter...', 'loading');
    setButtonLoading(button, true, label, 'Adding...', 'Add Chapter');
    try {
      const { section } = await api(`/projects/${projectId}/structure`, {
        method: 'POST',
        body: { title, section_type: 'chapter' }
      });
      const { document: doc } = await api(`/projects/${projectId}/documents`, {
        method: 'POST',
        body: { title, section_id: section.id }
      });
      if (!state.documents.some((item) => item.id === doc.id)) state.documents.push(doc);
      setFormStatus(form, 'Chapter added.', 'success');
      toast('Chapter added.', 'success');
      renderNavigator();
      selectDocument(doc.id);
      window.setTimeout(() => closeEditorModal('chapter-modal'), 500);
    } catch (err) {
      setFormStatus(form, err.message || 'Could not add the chapter', 'error');
      toast(err.message || 'Could not add the chapter', 'error');
    } finally {
      setButtonLoading(button, false, label, 'Adding...', 'Add Chapter');
    }
  });
}

function wireTitle() {
  const form = document.getElementById('rename-book-form');
  const input = document.getElementById('rename-book-input');
  const button = form.querySelector('[data-submit-button]');
  const label = document.getElementById('rename-book-label');

  document.getElementById('rename-book').addEventListener('click', () => {
    input.value = state.project?.title || '';
    setFieldError(form, 'title', []);
    setFormStatus(form, '', null);
    setButtonLoading(button, false, label, 'Saving...', 'Save title');
    openEditorModal('rename-book-modal', '#rename-book-input');
    input.select();
  });

  input.addEventListener('input', () => {
    setFieldError(form, 'title', titleError(input.value));
    const status = form.querySelector('.form-status');
    if (status?.classList.contains('form-status-error')) setFormStatus(form, '', null);
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const errors = titleError(input.value);
    setFieldError(form, 'title', errors);
    if (errors.length) {
      setFormStatus(form, errors[0], 'error');
      input.focus();
      return;
    }
    setFormStatus(form, 'Saving title...', 'loading');
    setButtonLoading(button, true, label, 'Saving...', 'Save title');
    try {
      const { project } = await api(`/projects/${projectId}`, {
        method: 'PATCH',
        body: { title: input.value.trim() }
      });
      state.project = project;
      document.getElementById('book-title').textContent = project.title;
      document.title = `${project.title} - Re-EL Scribbler`;
      setFormStatus(form, 'Book renamed.', 'success');
      toast('Book renamed.', 'success');
      window.setTimeout(() => closeEditorModal('rename-book-modal'), 500);
    } catch (err) {
      setFormStatus(form, err.message || 'Could not rename the book', 'error');
      toast(err.message || 'Could not rename the book', 'error');
    } finally {
      setButtonLoading(button, false, label, 'Saving...', 'Save title');
    }
  });
}

function wireExport() {
  document.getElementById('export-btn').addEventListener('click', () => {
    const modal = document.getElementById('export-modal');
    if (modal) {
      openEditorModal('export-modal');
      refreshIcons(modal);
    }
  });
  document.querySelectorAll('#export-modal [data-export-format]').forEach(btn => {
    btn.addEventListener('click', async () => {
      const fmt = btn.dataset.exportFormat;
      const nameEl = btn.querySelector('.panel-item-name');
      const originalLabel = nameEl?.textContent || '';
      btn.disabled = true;
      if (nameEl) nameEl.textContent = 'Preparing...';
      try {
        const { export: data } = await api(`/projects/${projectId}/export`, { params: { format: fmt } });
        if (fmt === 'html') {
          const body = (data.documents || []).map((d) => d.html).join('\n');
          const full = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${escapeHtml(data.project.title)}</title>
<style>body{font-family:Georgia,serif;max-width:40rem;margin:2rem auto;padding:0 1rem;line-height:1.8;color:#111827;}img{max-width:100%;}</style>
</head><body><h1>${escapeHtml(data.project.title)}</h1>${data.project.author_name ? `<p><em>by ${escapeHtml(data.project.author_name)}</em></p>` : ''}${body}</body></html>`;
          downloadBlob(full, `${safeName(data.project.title)}.html`, 'text/html');
        } else if (fmt === 'txt') {
          const text = (data.documents || []).map((d) => stripHtml(d.html)).join('\n\n');
          downloadBlob(text, `${safeName(data.project.title)}.txt`, 'text/plain');
        } else if (fmt === 'md') {
          const md = (data.documents || []).map((d) => stripHtmlToMd(d.html)).join('\n\n');
          downloadBlob(md, `${safeName(data.project.title)}.md`, 'text/markdown');
        } else if (fmt === 'pdf') {
          const body = (data.documents || []).map((d) => d.html).join('\n');
          const full = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${escapeHtml(data.project.title)}</title>
<style>body{font-family:Georgia,serif;max-width:40rem;margin:2rem auto;padding:1rem;line-height:1.8;color:#111827;}img{max-width:100%;page-break-inside:avoid;}table{page-break-inside:avoid;}</style>
</head><body><h1>${escapeHtml(data.project.title)}</h1>${data.project.author_name ? `<p><em>by ${escapeHtml(data.project.author_name)}</em></p>` : ''}${body}</body></html>`;
          const w = window.open('', '_blank', 'width=800,height=600');
          if (w) {
            w.document.write(full);
            w.document.close();
            setTimeout(() => { w.print(); }, 300);
          } else {
            downloadBlob(full, `${safeName(data.project.title)}.html`, 'text/html');
          }
        } else if (fmt === 'docx') {
          const body = (data.documents || []).map((d) => d.html).join('\n');
          try {
            const blob = htmlToDocxBlob(body, data.project.title);
            downloadBlob(blob, `${safeName(data.project.title)}.docx`, blob.type);
          } catch (e) {
            toast('DOCX export failed', 'error');
          }
        }
        const modal = document.getElementById('export-modal');
        if (modal) closeEditorModal('export-modal');
        toast(`${originalLabel || 'Export'} download started.`, 'success');
      } catch (err) {
        toast(err.message, 'error');
      } finally {
        btn.disabled = false;
        if (nameEl) nameEl.textContent = originalLabel;
      }
    });
  });
}

function safeName(t){ return (t || 'book').replace(/[^\w\-]+/g, '_'); }
function downloadBlob(content, filename, type){
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename; a.click();
  URL.revokeObjectURL(url);
}
function stripHtml(h){ return String(h||'').replace(/<[^>]*>/g,' ').replace(/&nbsp;/g,' ').replace(/\s+/g,' ').trim(); }
function stripHtmlToMd(h){ return stripHtml(h); }


/* ---------- Keyboard / focus ---------- */

function wireEditingBehaviour() {
  const editor = contentEl();

  editor.addEventListener('input', () => {
    clearHighlights();
    markUnsaved();
  });
  editor.addEventListener('blur', save);
  editor.addEventListener('keyup', rememberSelection);
  editor.addEventListener('mouseup', rememberSelection);
  document.addEventListener('selectionchange', rememberSelection);

  editor.addEventListener('click', (e) => {
    if (e.target.tagName === 'IMG') {
      state.selectedImage = e.target;
      document.getElementById('image-width').value = parseInt(e.target.style.width, 10) || '';
      switchTab('image');
    } else {
      state.selectedImage = null;
    }
  });

  const canvasContainer = document.querySelector('.canvas-container');
  canvasContainer.addEventListener('mousedown', (e) => {
    if (editor.contains(e.target)) return;
    e.preventDefault();
    focusEditor();
  });

  document.addEventListener('keydown', (e) => {
    if ((e.key === ' ' || e.key === 'Spacebar')) {
      const el = document.activeElement;
      const editable =
        el && (el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName));
      if (!editable) {
        e.preventDefault();
        focusEditor();
      }
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
      e.preventDefault();
      save();
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
      e.preventDefault();
      if (document.getElementById('search-bar').style.display === 'none') toggleSearch();
      else document.getElementById('search-input').focus();
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      openLinkModal();
    }
    if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'x') {
      e.preventDefault();
      exec('strikeThrough');
    }
  });

  window.addEventListener('beforeunload', (event) => {
    if (state.dirty) {
      event.preventDefault();
      event.returnValue = '';
    }
  });
}

function openLinkModal() {
  const form = document.getElementById('link-form');
  const url = document.getElementById('link-url');
  const text = document.getElementById('link-text');
  url.value = '';
  text.value = selectedText().trim().slice(0, 200);
  setFieldError(form, 'url', []);
  setFormStatus(form, '', null);
  openEditorModal('link-modal', '#link-url');
}

function wireLinkModal() {
  const form = document.getElementById('link-form');
  const url = document.getElementById('link-url');
  const text = document.getElementById('link-text');
  const validate = () => {
    const value = url.value.trim();
    if (!value) return ['A URL is required.'];
    if (!/^https?:\/\/\S+$/i.test(value) && !/^mailto:[^\s@]+@[^\s@]+\.[^\s@]+$/i.test(value)) {
      return ['Enter a valid http(s) or mailto URL.'];
    }
    return [];
  };

  url.addEventListener('input', () => {
    if (url.getAttribute('aria-invalid') === 'true') {
      setFieldError(form, 'url', []);
      url.removeAttribute('aria-invalid');
    }
  });
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const errors = validate();
    setFieldError(form, 'url', errors);
    if (errors.length) {
      url.focus();
      return;
    }
    const href = url.value.trim();
    const label = text.value.trim() || href;
    insertHtml(`<a href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer">${escapeHtml(label)}</a>`);
    closeEditorModal('link-modal');
    toast('Link inserted.', 'success');
  });
}

function wireSpellcheck() {
  const button = document.getElementById('spell-toggle-btn');
  const label = document.getElementById('spell-status');
  const icon = button.querySelector('i[data-lucide]');
  let enabled = true;
  contentEl().spellcheck = true;
  button.addEventListener('click', () => {
    enabled = !enabled;
    contentEl().spellcheck = enabled;
    button.setAttribute('aria-pressed', String(enabled));
    label.textContent = `Spelling: ${enabled ? 'On' : 'Off'}`;
    if (icon) icon.setAttribute('data-lucide', enabled ? 'check' : 'x');
    refreshIcons(button);
  });
}

function wireEditorExtras() {
  document.getElementById('shortcuts-btn').addEventListener('click', () => {
    openEditorModal('shortcuts-modal');
  });
  document.getElementById('editor-new-book-btn').addEventListener('click', () => {
    location.href = 'dashboard.html#my-books';
  });
}

/* ---------- Init ---------- */

async function init() {
  initUI();

  if (!requireAuth()) return;
  if (!projectId) {
    location.replace('dashboard.html');
    return;
  }

  wireSignOut();
  const user = currentUser();
  if (user) {
    const nameEl = document.getElementById('user-name');
    const emailEl = document.getElementById('user-email');
    if (nameEl) nameEl.textContent = user.display_name || user.user_metadata?.display_name || user.email?.split('@')[0] || 'Writer';
    if (emailEl) emailEl.textContent = user.email || '';
  }

  try {
    const data = await api(`/projects/${projectId}`);
    state.project = data.project;
    state.sections = data.structure.sections || [];
    state.documents = data.structure.documents || [];
  } catch (err) {
    toast(err.message, 'error');
    location.replace('dashboard.html');
    return;
  }

  document.getElementById('book-title').textContent = state.project.title;
  document.getElementById('target-words').textContent = (
    state.project.target_word_count || 85000
  ).toLocaleString();
  document.title = `${state.project.title} - Re-EL Scribbler`;

  populateFontSelects();
  wireToolbar();
  wireInspector();
  wireStructure();
  wireChapterModal();
  wireTitle();
  wireLinkModal();
  wireSpellcheck();
  wireEditorExtras();
  wireExport();
  wirePreview();
  wireSearch();
  try { initFindReplace(document.getElementById('search-bar'), document.getElementById('search-input'), document.getElementById('search-prev'), document.getElementById('search-next'), document.getElementById('search-close')); } catch(e) {}
  wireEditingBehaviour();
  wireEditorNav();
  wireZen();
  editorModalClose();
  renderNavigator();

  if (state.documents.length > 0) {
    const sorted = state.documents.slice().sort((a, b) => (a.position || 0) - (b.position || 0));
    const initial = sorted.find((doc) => doc.id === requestedDocId) || sorted[0];
    selectDocument(initial.id);
  } else {
    setSaveStatus('No chapters', 'status-unsaved');
  }

  initMediaManager(contentEl());
  initSelectionBubble(contentEl(), async (payload) => {
    try {
      const res = await api('/assistant', { method: 'POST', body: payload });
      return res;
    } catch (e) {
      toast(e.message || 'AI not available', 'error');
      return { result: '' };
    }
  });
  markReady();
}

function wireEditorNav() {
  const chaptersNav = document.getElementById('editor-nav-chapters');
  if (chaptersNav) {
    chaptersNav.addEventListener('click', (event) => {
      event.preventDefault();
      const sidebar = document.getElementById('editor-sidebar');
      if (sidebar && sidebar.classList.contains('collapsed')) {
        sidebar.classList.remove('collapsed');
        window.dispatchEvent(new Event('resize'));
      }
    });
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}

function wireZen() {
  const btn = document.getElementById('zen-btn');
  if (!btn) return;
  const icon = btn.querySelector('i[data-lucide]');
  const label = btn.querySelector('.btn-label');
  function applyZen(zen) {
    document.body.classList.toggle('zen', zen);
    try { localStorage.setItem('scribbler.zen', zen ? '1' : '0'); } catch (e) {}
    if (icon) icon.setAttribute('data-lucide', zen ? 'minimize-2' : 'maximize-2');
    if (label) label.textContent = zen ? 'Exit Zen' : 'Zen';
    refreshIcons(btn);
    btn.setAttribute('aria-pressed', String(zen));
    btn.title = zen ? 'Exit Zen Mode (Esc)' : 'Zen Mode';
  }
  btn.addEventListener('click', () => applyZen(!document.body.classList.contains('zen')));
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && document.body.classList.contains('zen')) {
      applyZen(false);
    }
  });
  try {
    if (localStorage.getItem('scribbler.zen') === '1') applyZen(true);
  } catch (e) {}
}

function editorModalClose() {
  document.querySelectorAll('[data-close]').forEach((el) => {
    el.addEventListener('click', () => closeEditorModal(el.dataset.close));
  });
  document.addEventListener('keydown', (event) => {
    const modal = [...document.querySelectorAll('.modal')].reverse()
      .find((item) => item.style.display === 'flex');
    if (!modal) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      closeEditorModal(modal.id);
      return;
    }
    if (event.key !== 'Tab') return;
    const focusable = [...modal.querySelectorAll('input:not([type="hidden"]), select, textarea, button, a[href]')]
      .filter((el) => !el.disabled && el.getClientRects().length);
    if (!focusable.length) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  });
}
