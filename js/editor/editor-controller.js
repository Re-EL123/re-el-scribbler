import { api } from '../core/api.js';
import { requireAuth, wireSignOut, currentUser } from '../core/guard.js';
import { initUI, refreshIcons, markReady } from '../core/ui.js';
import { toast } from '../core/toast.js';
import { showAssistantResult } from '../core/selection-bubble.js';
import { initMediaManager } from '../core/media-manager.js';
import { initWhiteboards, openQuickDraw, openWhiteboards, closeWhiteboards } from '../media/whiteboards.js';
import { openImageEditor } from '../media/image-editor.js';
import { openTableEditor, openTableCreate, applyTableAction, initTableEditor } from '../media/table-editor.js';
import { initSelectionBubble } from '../core/selection-bubble.js';
import { initFindReplace } from '../core/find-replace.js';
import { htmlToDocxBlob } from '../../vendor/html-to-docx-lite.js';
import { htmlToMarkdown, htmlToPlainText, buildFullHtml } from '../utils/export-format.js';
import { initEditorExpansion, getLayout, loadDocument as loadExpansionDocument, renderRibbonState } from './editor-expansion.js';
import { setButtonDisabled } from '../core/button-disabled.js';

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
  selectedTable: null,
  mediaManager: null,
  searchMatches: [],
  searchIndex: -1,
  savedRange: null,
  previewHtml: '',
  draftSectionType: 'chapter'
};

const contentEl = () => document.getElementById('page-content');

/* Bounded document history. Browser execCommand history cannot be inspected. */
const HISTORY_LIMIT = 100;
let historySnapshots = [];
let historyIndex = -1;
let historyRestoring = false;
let historySuspended = false;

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

function queryCommandValueSafe(command) {
  try { return document.queryCommandValue(command) || ''; } catch { return ''; }
}

function queryCommandStateSafe(command) {
  try { return Boolean(document.queryCommandState(command)); } catch { return false; }
}

function currentEditorElement() {
  const selection = window.getSelection();
  let node = selection?.anchorNode || selection?.focusNode;
  if (node?.nodeType === 3) node = node.parentElement;
  if (!node || node.nodeType !== 1 || !contentEl()?.contains(node)) return null;
  return node;
}

function inlineStyleValue(property) {
  const editor = contentEl();
  let node = currentEditorElement();
  while (node && node !== editor) {
    const value = node.style?.[property];
    if (value) return value;
    if (property === 'fontFamily') {
      const face = node.tagName === 'FONT' ? node.getAttribute('face') : '';
      if (face) return face;
    }
    if (property === 'color') {
      const value = node.tagName === 'FONT' ? node.getAttribute('color') : '';
      if (value) return value;
    }
    if (property === 'backgroundColor') {
      const value = node.tagName === 'FONT' ? node.getAttribute('bgcolor') : '';
      if (value) return value;
    }
    node = node.parentElement;
  }
  return '';
}

function normalizeFontName(value) {
  return String(value || '').trim().replace(/^['"]|['"]$/g, '').replace(/\\(['"])/g, '$1').replace(/\s+/g, ' ').toLowerCase();
}

function splitFontFamilyList(value) {
  return String(value || '').split(',').map((part) => normalizeFontName(part)).filter(Boolean);
}

function matchFontFamily(value) {
  const requested = splitFontFamilyList(value);
  if (!requested.length) return null;
  return FONT_FAMILIES.find((font) => {
    const concreteNames = [normalizeFontName(font.name), splitFontFamilyList(font.css)[0]].filter(Boolean);
    return requested.some((candidate) => concreteNames.includes(candidate));
  }) || null;
}

function currentFontFamily() {
  const commandValue = queryCommandValueSafe('fontName');
  if (commandValue) return commandValue;
  const inlineValue = inlineStyleValue('fontFamily');
  if (inlineValue) return inlineValue;
  const element = currentEditorElement() || contentEl();
  if (!element || typeof getComputedStyle !== 'function') return '';
  try { return getComputedStyle(element).fontFamily || ''; } catch { return ''; }
}

function currentColor(queryCommand, property, legacyAttribute = '') {
  const commandValue = queryCommandValueSafe(queryCommand);
  if (commandValue) {
    const normalizedCommand = normalizeColor(commandValue);
    if (normalizedCommand) return normalizedCommand;
  }
  const inlineValue = inlineStyleValue(property);
  if (inlineValue) {
    const normalizedInline = normalizeColor(inlineValue);
    if (normalizedInline) return normalizedInline;
  }
  if (legacyAttribute) {
    const legacyValue = inlineStyleValue(legacyAttribute);
    if (legacyValue) {
      const normalizedLegacy = normalizeColor(legacyValue);
      if (normalizedLegacy) return normalizedLegacy;
    }
  }
  const element = currentEditorElement() || contentEl();
  if (!element || typeof getComputedStyle !== 'function') return null;
  try {
    const computedValue = getComputedStyle(element)[property];
    if (computedValue) return normalizeColor(computedValue);
  } catch { /* fall back to no live color */ }
  return null;
}

function fontCssForName(name) {
  return FONT_FAMILIES.find((font) => font.name === name)?.css || name || '';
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
  clone.querySelectorAll('.media-handle, .media-inline-toolbar').forEach((node) => node.remove());
  clone.querySelectorAll('.selected, .dragging').forEach((node) => node.classList.remove('selected', 'dragging'));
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
  setButtonDisabled(button, busy);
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
  const editor = contentEl();
  if (sel.rangeCount > 0 && editor?.contains(sel.anchorNode)) {
    const range = sel.getRangeAt(0);
    const startConnected = range.startContainer === editor || editor.contains(range.startContainer);
    const endConnected = range.endContainer === editor || editor.contains(range.endContainer);
    if (startConnected && endConnected) state.savedRange = range.cloneRange();
  }
}

function restoreSelection() {
  if (!state.savedRange) return;
  const editor = contentEl();
  const startConnected = state.savedRange.startContainer === editor || editor?.contains(state.savedRange.startContainer);
  const endConnected = state.savedRange.endContainer === editor || editor?.contains(state.savedRange.endContainer);
  if (!editor || !startConnected || !endConnected) {
    state.savedRange = null;
    return;
  }
  const sel = window.getSelection();
  sel.removeAllRanges();
  try { sel.addRange(state.savedRange); } catch { state.savedRange = null; }
}

function unwrapElement(element) {
  const parent = element.parentNode;
  if (!parent) return;
  while (element.firstChild) parent.insertBefore(element.firstChild, element);
  parent.removeChild(element);
}

function clearInlineWrappers() {
  const sel = window.getSelection();
  if (!sel.rangeCount) return;
  const range = sel.getRangeAt(0);
  let leaf = sel.anchorNode;
  if (leaf?.nodeType === 3) leaf = leaf.parentElement;
  if (leaf?.nodeType === 1 && range.collapsed) {
    const wrapper = leaf.closest('code, mark, font, strike, s, sub, sup');
    if (wrapper) unwrapElement(wrapper);
    return;
  }
  contentEl().querySelectorAll('code, mark, font, strike, s, sub, sup').forEach((element) => {
    if (range.intersectsNode(element)) unwrapElement(element);
  });
}

const CLEAR_FORMAT_UNWRAP_TAGS = new Set([
  'A', 'ABBR', 'ACRONYM', 'B', 'BDI', 'BDO', 'BIG', 'BLINK', 'CITE', 'CODE',
  'DATA', 'DEL', 'DFN', 'EM', 'FONT', 'I', 'INS', 'KBD', 'LABEL', 'MARK',
  'NOBR', 'Q', 'S', 'SAMP', 'SMALL', 'SPAN', 'STRIKE', 'STRONG', 'SUB', 'SUP',
  'TIME', 'TT', 'U', 'VAR'
]);
const CLEAR_FORMAT_BLOCK_SELECTOR = 'p, h1, h2, h3, h4, h5, h6, blockquote, pre, div, li, caption, center, figcaption, .caption';
const CLEAR_FORMAT_TABLE_SELECTOR = 'table';
const CLEAR_FORMAT_LIST_SELECTOR = 'ul, ol';

function nodeIntersectsRange(node, range) {
  if (!range) return false;
  try {
    if (range.collapsed) {
      if (node.contains?.(range.startContainer)) return true;
      const parent = range.startContainer.nodeType === 1 ? range.startContainer : range.startContainer.parentNode;
      if (parent !== node) return false;
      const offset = range.startOffset;
      const before = parent.childNodes[offset - 1];
      const after = parent.childNodes[offset];
      return before === node || after === node;
    }
    return range.intersectsNode(node);
  } catch {
    return false;
  }
}

function clearStrippedAttributes(element) {
  ['style', 'class', 'align', 'valign', 'bgcolor', 'hspace', 'vspace', 'border',
    'cellpadding', 'cellspacing', 'width', 'height', 'face', 'color', 'size', 'background']
    .forEach((name) => element.removeAttribute(name));
  // Inline `align` is not valid on every element, but removing it is harmless.
  element.style?.removeProperty?.('text-align');
}

function stripFormattingRecursive(root) {
  if (!root || root.nodeType !== 1) return;
  const descendants = [...root.querySelectorAll('*')];
  descendants.reverse().forEach((element) => {
    if (CLEAR_FORMAT_UNWRAP_TAGS.has(element.tagName)) unwrapElement(element);
  });
  [root, ...root.querySelectorAll('*')].forEach(clearStrippedAttributes);
}

function convertBlockToParagraph(block) {
  const paragraph = document.createElement('p');
  while (block.firstChild) paragraph.appendChild(block.firstChild);
  block.replaceWith(paragraph);
  return paragraph;
}

function makeCellParagraph(cell) {
  const clone = cell.cloneNode(true);
  clone.querySelectorAll('table, img, .media-handle, .media-inline-toolbar').forEach((node) => node.remove());
  const paragraph = document.createElement('p');
  paragraph.innerHTML = clone.innerHTML.trim();
  const hasContent = clone.textContent.replace(/\u00a0/g, ' ').trim() || clone.querySelector('audio, canvas, embed, iframe, object, svg, video');
  return hasContent && paragraph.innerHTML.trim() !== '&nbsp;' ? paragraph : null;
}

function replaceTableWithParagraphs(table) {
  const paragraphs = [];
  const tableCaption = [...table.children].find((child) => child.tagName === 'CAPTION');
  if (tableCaption?.textContent.replace(/\u00a0/g, ' ').trim()) {
    const paragraph = makeCellParagraph(tableCaption);
    if (paragraph) paragraphs.push(paragraph);
  }
  [...table.querySelectorAll('td, th')].forEach((cell) => {
    if (cell.closest(CLEAR_FORMAT_TABLE_SELECTOR) !== table) return;
    const paragraph = makeCellParagraph(cell);
    if (paragraph) paragraphs.push(paragraph);
  });
  const replacement = paragraphs.length ? paragraphs : [document.createElement('p')];
  if (!paragraphs.length) replacement[0].appendChild(document.createElement('br'));
  const wrapper = table.closest('.media-wrapper');
  (wrapper?.classList.contains('table-wrapper') ? wrapper : table).replaceWith(...replacement);
  return replacement;
}

function listItemParagraphs(list) {
  const output = [];
  [...list.children].forEach((child) => {
    if (child.tagName !== 'LI') return;
    const clone = child.cloneNode(true);
    clone.querySelectorAll(CLEAR_FORMAT_LIST_SELECTOR).forEach((nestedList) => nestedList.remove());
    clone.querySelectorAll('.media-handle, .media-inline-toolbar').forEach((node) => node.remove());
    if (clone.innerHTML.trim() && clone.innerHTML.trim() !== '&nbsp;') {
      const paragraph = document.createElement('p');
      paragraph.innerHTML = clone.innerHTML;
      output.push(paragraph);
    }
    [...child.children].forEach((nestedChild) => {
      if (/^(UL|OL)$/.test(nestedChild.tagName)) output.push(...listItemParagraphs(nestedChild));
    });
  });
  return output;
}

function replaceListWithParagraphs(list) {
  const paragraphs = listItemParagraphs(list);
  const replacement = paragraphs.length ? paragraphs : [document.createElement('p')];
  list.replaceWith(...replacement);
  return replacement;
}

function clearFormattingDeep() {
  if (isEditorReadOnly()) return;
  const editor = contentEl();
  if (!editor) return;
  if (!selectionInEditor()) restoreSelection();
  const selectedMediaWrappers = [...editor.querySelectorAll('.media-wrapper.selected')];
  state.mediaManager?.clearSelection?.();

  const originalHtml = editor.innerHTML;
  const selection = window.getSelection();
  let range = null;
  if (selection?.rangeCount && contentEl().contains(selection.anchorNode)) range = selection.getRangeAt(0).cloneRange();
  else if (state.savedRange && contentEl().contains(state.savedRange.startContainer)) range = state.savedRange.cloneRange();

  const inScope = (node) => nodeIntersectsRange(node, range) ||
    Boolean(node.closest?.('.media-wrapper.selected')) ||
    selectedMediaWrappers.some((wrapper) => wrapper === node || wrapper.contains(node)) ||
    node === state.selectedImage || Boolean(node.contains?.(state.selectedImage)) ||
    node === state.selectedImage?.closest?.('.media-wrapper');
  const scoped = (selector) => [...editor.querySelectorAll(selector)].filter((node) => inScope(node) && node.isConnected);

  // Remove images first; media wrappers are removed/unwrapped afterwards.
  scoped('img').forEach((image) => image.remove());
  if (state.selectedImage && !state.selectedImage.isConnected) state.selectedImage = null;
  if (state.selectedTable && !state.selectedTable.isConnected) state.selectedTable = null;

  // Reset intentionally styled blocks, while retaining ordinary paragraphs' text.
  const generatedBlocks = [];
  const tables = scoped(CLEAR_FORMAT_TABLE_SELECTOR).filter((table) => table.isConnected);
  tables.forEach((table) => generatedBlocks.push(...replaceTableWithParagraphs(table)));

  const lists = scoped(CLEAR_FORMAT_LIST_SELECTOR).filter((list) =>
    list.isConnected && !list.parentElement?.closest(CLEAR_FORMAT_LIST_SELECTOR)
  );
  lists.forEach((list) => generatedBlocks.push(...replaceListWithParagraphs(list)));

  const existingBlocks = scoped(CLEAR_FORMAT_BLOCK_SELECTOR).filter((block) => block.isConnected);
  const blocks = [...new Set([...existingBlocks, ...generatedBlocks.filter((block) => block.isConnected)])];
  blocks.forEach((block) => {
    const tag = block.tagName;
    const needsParagraph = /^(H[1-6]|BLOCKQUOTE|PRE|CENTER)$/.test(tag) ||
      block.classList.contains('caption') || tag === 'CAPTION' || tag === 'FIGCAPTION' || tag === 'LI';
    const target = needsParagraph ? convertBlockToParagraph(block) : block;
    stripFormattingRecursive(target);
  });

  // Unwrap/remove leftover media chrome and wrappers before stripping classes.
  [...editor.querySelectorAll('.media-handle, .media-inline-toolbar')].filter(inScope).forEach((node) => node.remove());
  [...editor.querySelectorAll('.media-wrapper')].filter(inScope).forEach((wrapper) => {
    wrapper.querySelectorAll('.media-handle, .media-inline-toolbar').forEach((child) => child.remove());
    if (wrapper.children.length || wrapper.textContent.trim()) unwrapElement(wrapper);
    else wrapper.remove();
  });

  // Catch inline formatting in selected cells/content not inside a reset block,
  // remove intentional styles/classes/alignment, and unwrap leftover inline tags.
  [...editor.querySelectorAll('*')].filter(inScope).forEach((element) => {
    if (element.isConnected) clearStrippedAttributes(element);
  });
  [...editor.querySelectorAll('*')].filter(inScope).reverse().forEach((element) => {
    if (element.isConnected && CLEAR_FORMAT_UNWRAP_TAGS.has(element.tagName)) unwrapElement(element);
  });

  if (editor.innerHTML !== originalHtml) {
    rememberSelection();
    markUnsaved();
    document.dispatchEvent(new Event('selectionchange'));
  }
}

function applyTextStyle(value) {
  if (isEditorReadOnly()) return;
  contentEl().focus();
  if (!selectionInEditor()) restoreSelection();
  const before = contentEl().innerHTML;
  historySuspended = true;
  const generatedClasses = ['caption', 'caption-preview', 'title', 'subtitle', 'body', 'emphasis', 'strong', 'intense-quote', 'list-paragraph', 'named-style'];
  const special = {
    title: { tag: 'p', className: 'title' },
    subtitle: { tag: 'p', className: 'subtitle' },
    body: { tag: 'p', className: 'body' },
    emphasis: { tag: 'p', className: 'emphasis' },
    strong: { tag: 'p', className: 'strong' },
    'intense-quote': { tag: 'blockquote', className: 'intense-quote' },
    'list-paragraph': { tag: 'p', className: 'list-paragraph' }
  };
  try {
    if (value === 'caption') {
      document.execCommand('formatBlock', false, 'p');
      const block = currentEditorBlock();
      block?.classList.remove(...generatedClasses);
      block?.classList.add('caption');
    } else if (special[value]) {
      document.execCommand('formatBlock', false, special[value].tag);
      const block = currentEditorBlock();
      block?.classList.remove(...generatedClasses);
      block?.classList.add(special[value].className);
    } else {
      const map = { normal: 'p', h1: 'h1', h2: 'h2', h3: 'h3', h4: 'h4', h5: 'h5', h6: 'h6', quote: 'blockquote', caption: 'p' };
      document.execCommand('formatBlock', false, map[value] || 'p');
      currentEditorBlock()?.classList.remove(...generatedClasses);
    }
    if (value === 'normal') currentEditorBlock()?.classList.remove(...generatedClasses);
  } finally {
    historySuspended = false;
  }
  if (contentEl().innerHTML !== before) markUnsaved();
  rememberSelection();
  document.dispatchEvent(new Event('selectionchange'));
}

function currentEditorBlock() {
  const sel = window.getSelection();
  let node = sel?.anchorNode || sel?.focusNode;
  if (!node) return null;
  if (node.nodeType === 3) node = node.parentElement;
  if (!node || !contentEl().contains(node)) return null;
  return node.closest('p, h1, h2, h3, h4, h5, h6, blockquote, pre, li, div');
}

function clamp(value, min, max) { return Math.max(min, Math.min(max, value)); }

function hexByte(value) {
  return clamp(Math.round(value), 0, 255).toString(16).padStart(2, '0');
}

function colorHex(red, green, blue) { return `#${hexByte(red)}${hexByte(green)}${hexByte(blue)}`.toLowerCase(); }

function rgbComponent(value) {
  const token = String(value || '').trim();
  const number = Number.parseFloat(token);
  if (!Number.isFinite(number)) return null;
  return clamp(token.endsWith('%') ? number * 255 / 100 : number, 0, 255);
}

function alphaComponent(value) {
  if (value === undefined || value === null || value === '') return 1;
  const token = String(value).trim();
  const number = Number.parseFloat(token);
  if (!Number.isFinite(number)) return null;
  return clamp(token.endsWith('%') ? number / 100 : number, 0, 1);
}

function parsedRgb(red, green, blue, alpha = 1) {
  const channels = [red, green, blue].map(rgbComponent);
  const opacity = alphaComponent(alpha);
  if (channels.some((channel) => channel === null) || opacity === null) return null;
  if (opacity === 0) return null;
  return colorHex(...channels);
}

function parseCssColor(value) {
  if (value === null || value === undefined) return null;
  const raw = String(value).trim();
  if (!raw || raw.toLowerCase() === 'transparent') return null;

  const hex = raw.match(/^#([\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})$/i);
  if (hex) {
    let digits = hex[1];
    if (digits.length === 3 || digits.length === 4) digits = [...digits].map((digit) => digit + digit).join('');
    if (digits.length === 8) {
      if (digits.slice(6, 8).toLowerCase() === '00') return null;
      digits = digits.slice(0, 6);
    }
    return `#${digits.slice(0, 6).toLowerCase()}`;
  }

  const rgb = raw.match(/^rgba?\(\s*(.*?)\s*\)$/i);
  if (!rgb) return null;
  const inner = rgb[1];
  if (inner.includes(',')) {
    const parts = inner.split(',').map((part) => part.trim());
    if (parts.length !== 3 && parts.length !== 4) return null;
    return parsedRgb(parts[0], parts[1], parts[2], parts[3]);
  }
  const slash = inner.split('/');
  if (slash.length > 2) return null;
  const channels = slash[0].trim().split(/\s+/);
  if (channels.length !== 3) return null;
  return parsedRgb(channels[0], channels[1], channels[2], slash[1]?.trim());
}

function domColorToHex(value) {
  if (typeof document === 'undefined') return null;
  try {
    const probe = document.createElement('span');
    probe.style.color = '';
    probe.style.color = value;
    if (!probe.style.color) return null;
    return parseCssColor(probe.style.color) || canvasColorToHex(probe.style.color);
  } catch {
    return null;
  }
}

function canvasColorToHex(value) {
  if (typeof document === 'undefined') return null;
  try {
    const sample = document.createElement('canvas');
    sample.width = sample.height = 1;
    const context = sample.getContext('2d');
    if (!context) return null;
    context.fillStyle = '#000000';
    context.fillStyle = value;
    const fromBlack = context.fillStyle;
    context.fillStyle = '#ffffff';
    context.fillStyle = value;
    const fromWhite = context.fillStyle;
    if (fromBlack === fromWhite) return parseCssColor(fromBlack);
    if (fromBlack === '#000000' && fromWhite === '#ffffff') return null;
    return parseCssColor(fromBlack) || parseCssColor(fromWhite);
  } catch {
    return null;
  }
}

function normalizeColor(value) {
  return parseCssColor(value) || domColorToHex(value) || canvasColorToHex(value);
}

function exec(command, value) {
  if (isEditorReadOnly()) return false;
  contentEl().focus();
  if (!selectionInEditor()) restoreSelection();
  const styledCommands = ['foreColor', 'hiliteColor', 'fontName'];
  try {
    document.execCommand('styleWithCSS', false, styledCommands.includes(command));
  } catch {
    /* not supported everywhere */
  }
  const applied = document.execCommand(command, false, value);
  rememberSelection();
  if (applied) markUnsaved();
  document.dispatchEvent(new Event('selectionchange'));
  return applied;
}

function selectedText() {
  const selection = window.getSelection();
  return selection && selection.rangeCount ? selection.toString() : '';
}

function wrapSelection(tag) {
  if (isEditorReadOnly()) return;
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
  document.dispatchEvent(new Event('selectionchange'));
}

function insertHtml(html) {
  if (isEditorReadOnly()) return;
  contentEl().focus();
  if (!selectionInEditor()) restoreSelection();
  historySuspended = true;
  try { document.execCommand('insertHTML', false, html); } finally { historySuspended = false; }
  state.mediaManager?.refresh();
  rememberSelection();
  markUnsaved();
  document.dispatchEvent(new Event('selectionchange'));
}

/* ---------- Navigator ---------- */

const SECTION_GROUP = {
  front_matter: 'front_matter',
  chapter: 'chapter',
  part: 'chapter',
  appendix: 'back_matter',
  back_matter: 'back_matter'
};

const GROUP_META = {
  front_matter: { list: 'front-matter-list', icon: 'file-text', empty: 'No front matter yet' },
  chapter: { list: 'chapter-list', icon: 'file-text', empty: 'No chapters yet' },
  back_matter: { list: 'back-matter-list', icon: 'file-text', empty: 'No back matter yet' }
};

function sectionGroup(section) {
  return SECTION_GROUP[section?.section_type] || 'chapter';
}

function renderNavItem(doc, section) {
  const group = sectionGroup(section);
  const key = section?.id || `doc-${doc.id}`;
  const sectionId = section?.id || '';
  const actions = [
    `<button type="button" data-nav-action="rename" data-section="${escapeHtml(sectionId)}" data-doc="${escapeHtml(doc.id)}"><i data-lucide="pencil" aria-hidden="true"></i> Rename</button>`,
    section
      ? `<button type="button" data-nav-action="up" data-section="${escapeHtml(sectionId)}"><i data-lucide="arrow-up" aria-hidden="true"></i> Move up</button>
         <button type="button" data-nav-action="down" data-section="${escapeHtml(sectionId)}"><i data-lucide="arrow-down" aria-hidden="true"></i> Move down</button>`
      : '',
    `<button type="button" class="danger" data-nav-action="delete" data-section="${escapeHtml(sectionId)}" data-doc="${escapeHtml(doc.id)}"><i data-lucide="trash-2" aria-hidden="true"></i> Delete</button>`
  ].join('');
  return `
    <div class="chapter-item ${doc.id === state.activeDocId ? 'active' : ''}" data-doc-id="${escapeHtml(doc.id)}" data-section-id="${escapeHtml(sectionId)}" data-group="${group}" draggable="${section ? 'true' : 'false'}">
      <i data-lucide="${GROUP_META[group].icon}" aria-hidden="true"></i>
      <span class="chapter-name">${escapeHtml(doc.title)}</span>
      <button type="button" class="nav-item-menu" data-nav-menu="${escapeHtml(key)}" aria-label="Actions for ${escapeHtml(doc.title)}" aria-expanded="false"><i data-lucide="ellipsis" aria-hidden="true"></i></button>
      <div class="navigator-menu" data-nav-menu-for="${escapeHtml(key)}" hidden>${actions}</div>
    </div>
  `;
}

function closeNavigatorMenus() {
  document.querySelectorAll('[data-nav-menu-for]').forEach((menu) => { menu.hidden = true; });
  document.querySelectorAll('[data-nav-menu]').forEach((button) => button.setAttribute('aria-expanded', 'false'));
}

function moveSection(sectionId, direction) {
  const section = state.sections.find((item) => item.id === sectionId);
  if (!section) return;
  const siblings = state.sections
    .filter((item) => sectionGroup(item) === sectionGroup(section))
    .sort((a, b) => (a.position || 0) - (b.position || 0));
  const index = siblings.findIndex((item) => item.id === sectionId);
  const target = index + direction;
  if (index < 0 || target < 0 || target >= siblings.length) return;
  const other = siblings[target];
  const ownPosition = section.position || 0;
  section.position = other.position || 0;
  other.position = ownPosition;
  Promise.all([
    api(`/projects/${projectId}/structure`, { method: 'PATCH', body: { id: section.id, position: section.position } }),
    api(`/projects/${projectId}/structure`, { method: 'PATCH', body: { id: other.id, position: other.position } })
  ]).then(() => {
    renderNavigator();
    toast('Section moved.', 'success');
  }).catch((err) => {
    toast(err.message || 'Could not move the section', 'error');
  });
}

function runNavAction(action, sectionId, docId) {
  const section = state.sections.find((item) => item.id === sectionId);
  const doc = state.documents.find((item) => item.id === docId);
  if (action === 'rename') return openSectionModal(section, doc);
  if (action === 'up') return moveSection(sectionId, -1);
  if (action === 'down') return moveSection(sectionId, 1);
  if (action === 'delete') {
    askConfirm({
      title: 'Delete this section?',
      message: `“${doc?.title || 'This section'}” and its document will be removed from the book.`,
      label: 'Delete Section',
      onConfirm: async () => {
        if (section) {
          await api(`/projects/${projectId}/structure`, { method: 'DELETE', params: { id: section.id } });
          state.sections = state.sections.filter((item) => item.id !== section.id);
        }
        if (doc) {
          if (!section) {
            await api(`/projects/${projectId}/documents`, { method: 'DELETE', params: { id: doc.id } });
          }
          state.documents = state.documents.filter((item) => item.id !== doc.id);
        }
        if (state.activeDocId === docId) {
          state.activeDocId = null;
          const next = state.documents.slice().sort((a, b) => (a.position || 0) - (b.position || 0))[0];
          if (next) await selectDocument(next.id);
          else contentEl().innerHTML = '<p>No chapters yet. Add one from the navigator.</p>';
        }
        renderNavigator();
        toast('Section deleted.', 'success');
      }
    });
  }
}

const GROUP_SECTION_TYPE = {
  front_matter: 'front_matter',
  chapter: 'chapter',
  back_matter: 'back_matter'
};

async function persistGroupOrder(group) {
  const siblings = state.sections
    .filter((item) => sectionGroup(item) === group)
    .sort((a, b) => (a.position || 0) - (b.position || 0));
  try {
    await Promise.all(siblings.map((section) =>
      api(`/projects/${projectId}/structure`, {
        method: 'PATCH',
        body: { id: section.id, position: section.position, section_type: section.section_type }
      })
    ));
  } catch (err) {
    toast(err.message || 'Could not save the new order', 'error');
  }
}

function reorderSection(sectionId, dropGroup, beforeSectionId) {
  const original = state.sections.find((item) => item.id === sectionId);
  if (!original) return;
  if (beforeSectionId === sectionId) beforeSectionId = null;
  const wasGroup = sectionGroup(original);
  const moved = { ...original, section_type: wasGroup === dropGroup ? original.section_type : GROUP_SECTION_TYPE[dropGroup] };

  state.sections = state.sections.filter((item) => item.id !== sectionId);
  const siblings = state.sections
    .filter((item) => sectionGroup(item) === dropGroup)
    .sort((a, b) => (a.position || 0) - (b.position || 0));
  let insertIndex = beforeSectionId ? siblings.findIndex((item) => item.id === beforeSectionId) : -1;
  if (insertIndex < 0) insertIndex = siblings.length;
  siblings.splice(insertIndex, 0, moved);
  siblings.forEach((item, index) => { item.position = index; });
  state.sections.push(moved);

  renderNavigator();
  persistGroupOrder(dropGroup);
  if (wasGroup !== dropGroup) persistGroupOrder(wasGroup);
}

let draggedSectionId = null;

function wireDragAndDrop(list, group) {
  list._dndAbort?.abort();
  const controller = new AbortController();
  list._dndAbort = controller;
  const { signal } = controller;
  list.addEventListener('dragover', (event) => {
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
    list.classList.add('drop-target');
    const item = event.target.closest('.chapter-item[draggable="true"]');
    list.querySelectorAll('.drop-before').forEach((el) => el.classList.remove('drop-before'));
    if (item && item.dataset.sectionId) item.classList.add('drop-before');
  }, { signal });
  list.addEventListener('dragleave', (event) => {
    if (!list.contains(event.relatedTarget)) list.classList.remove('drop-target');
    list.querySelectorAll('.drop-before').forEach((el) => el.classList.remove('drop-before'));
  }, { signal });
  list.addEventListener('drop', (event) => {
    event.preventDefault();
    event.stopPropagation();
    list.classList.remove('drop-target');
    list.querySelectorAll('.drop-before').forEach((el) => el.classList.remove('drop-before'));
    const sectionId = event.dataTransfer.getData('text/plain') || draggedSectionId;
    const target = event.target.closest('.chapter-item[data-section-id]');
    const beforeSectionId = target?.dataset.sectionId && target.dataset.sectionId !== sectionId ? target.dataset.sectionId : null;
    if (sectionId) reorderSection(sectionId, group, beforeSectionId);
    draggedSectionId = null;
  }, { signal });

  list.querySelectorAll('.chapter-item[draggable="true"][data-section-id]').forEach((item) => {
    item.addEventListener('dragstart', (event) => {
      draggedSectionId = item.dataset.sectionId;
      event.dataTransfer.effectAllowed = 'move';
      event.dataTransfer.setData('text/plain', item.dataset.sectionId);
      item.classList.add('dragging');
    });
    item.addEventListener('dragend', () => {
      item.classList.remove('dragging');
      document.querySelectorAll('.drop-before').forEach((el) => el.classList.remove('drop-before'));
      document.querySelectorAll('.drop-target').forEach((el) => el.classList.remove('drop-target'));
      draggedSectionId = null;
    });
    item.addEventListener('mousedown', (event) => {
      if (event.target.closest('button')) event.preventDefault();
    });
  });
}

function renderNavigator() {
  const groups = {
    front_matter: [],
    chapter: [],
    back_matter: []
  };
  const sections = state.sections.slice().sort((a, b) => (a.position || 0) - (b.position || 0));
  sections.forEach((section) => {
    const docs = state.documents
      .filter((doc) => doc.section_id === section.id)
      .sort((a, b) => (a.position || 0) - (b.position || 0));
    docs.forEach((doc) => groups[sectionGroup(section)].push(renderNavItem(doc, section)));
  });
  state.documents
    .filter((doc) => !sections.some((section) => section.id === doc.section_id))
    .sort((a, b) => (a.position || 0) - (b.position || 0))
    .forEach((doc) => groups.chapter.push(renderNavItem(doc, null)));

  Object.entries(GROUP_META).forEach(([group, meta]) => {
    const list = document.getElementById(meta.list);
    if (!list) return;
    list.dataset.dropGroup = group;
    list.innerHTML = groups[group].length
      ? groups[group].join('')
      : `<div class="navigator-empty">${meta.empty}</div>`;
    refreshIcons(list);
    list.querySelectorAll('.chapter-item[data-doc-id]').forEach((item) => {
      item.addEventListener('click', () => selectDocument(item.dataset.docId));
    });
    list.querySelectorAll('[data-nav-menu]').forEach((button) => {
      button.addEventListener('click', (event) => {
        event.stopPropagation();
        const menu = list.querySelector(`[data-nav-menu-for="${button.dataset.navMenu}"]`);
        const wasOpen = menu && !menu.hidden;
        closeNavigatorMenus();
        if (menu && !wasOpen) {
          menu.hidden = false;
          button.setAttribute('aria-expanded', 'true');
        }
      });
    });
    list.querySelectorAll('[data-nav-action]').forEach((button) => {
      button.addEventListener('click', (event) => {
        event.stopPropagation();
        closeNavigatorMenus();
        runNavAction(button.dataset.navAction, button.dataset.section, button.dataset.doc);
      });
    });
    wireDragAndDrop(list, group);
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
    state.mediaManager?.clearSelection?.();
    clearTimeout(state.saveTimer);
    state.dirty = false;
    contentEl().innerHTML = doc.content_json?.html || '<p></p>';
    contentEl().setAttribute('aria-busy', 'false');
    state.mediaManager?.refresh();
    resetHistory(contentEl().innerHTML);
    loadExpansionDocument(doc);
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

function isEditorReadOnly() {
  const target = contentEl();
  return Boolean(
    document.body.classList.contains('view-read-mode') || document.body.classList.contains('protected-view') ||
    target?.getAttribute('contenteditable') === 'false' || target?.getAttribute('aria-readonly') === 'true'
  );
}

function syncHistoryButtons() {
  const readOnly = isEditorReadOnly();
  const undoAvailable = !readOnly && historyIndex > 0;
  const redoAvailable = !readOnly && historyIndex >= 0 && historyIndex < historySnapshots.length - 1;
  setButtonDisabled(document.getElementById('undo-btn'), !undoAvailable);
  setButtonDisabled(document.getElementById('redo-btn'), !redoAvailable);
  renderRibbonState?.();
}

function snapshotEditor() {
  return contentEl()?.innerHTML || '<p><br></p>';
}

function resetHistory(html = snapshotEditor()) {
  historySnapshots = [html];
  historyIndex = 0;
  syncHistoryButtons();
}

function recordHistory() {
  if (historyRestoring || historySuspended || !contentEl()) return false;
  const html = snapshotEditor();
  if (historyIndex >= 0 && historySnapshots[historyIndex] === html) {
    syncHistoryButtons();
    return false;
  }

  historySnapshots = historySnapshots.slice(0, historyIndex + 1);
  historySnapshots.push(html);
  if (historySnapshots.length > HISTORY_LIMIT) historySnapshots.shift();
  historyIndex = historySnapshots.length - 1;
  syncHistoryButtons();
  return true;
}

function markDirty() {
  state.dirty = true;
  setSaveStatus('Unsaved changes', 'status-unsaved');
  setSyncStatus('Not synced');
  updateWordCount();
  clearTimeout(state.saveTimer);
  state.saveTimer = setTimeout(save, 1200);
}

function markUnsaved() {
  markDirty();
  recordHistory();
}

function restoreHistorySnapshot(html) {
  const editor = contentEl();
  if (!editor) return;
  historyRestoring = true;
  try {
    state.mediaManager?.clearSelection?.();
    state.selectedImage = null;
    state.selectedTable = null;
    clearHighlights();
    editor.innerHTML = html;
    // Remove any transient media UI accidentally captured in an older snapshot.
    editor.querySelectorAll('.media-handle, .media-inline-toolbar').forEach((node) => node.remove());
    editor.querySelectorAll('.selected, .dragging').forEach((node) => node.classList.remove('selected', 'dragging'));
  } finally {
    historyRestoring = false;
  }
  state.mediaManager?.refresh?.();
  rememberSelection();
  markDirty();
  syncHistoryButtons();
  document.dispatchEvent(new Event('selectionchange'));
}

function undo() {
  if (historyIndex <= 0) return false;
  historyIndex -= 1;
  restoreHistorySnapshot(historySnapshots[historyIndex]);
  return true;
}

function redo() {
  if (historyIndex < 0 || historyIndex >= historySnapshots.length - 1) return false;
  historyIndex += 1;
  restoreHistorySnapshot(historySnapshots[historyIndex]);
  return true;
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
        layout_json: typeof getLayout === 'function' ? getLayout() : {},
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
  if (isEditorReadOnly()) return;
  contentEl().focus();
  if (!selectionInEditor()) restoreSelection();
  const before = contentEl().innerHTML;
  historySuspended = true;
  try {
    if (document.execCommand('fontSize', false, '7')) {
      const temporarySizes = new Set(['xxx-large', 'xx-large', 'x-large', 'large', 'medium', 'small', 'x-small', 'xx-small', '-webkit-xxx-large', '7']);
      contentEl().querySelectorAll('font[size="7"], span[style*="font-size"], font[style*="font-size"]').forEach((el) => {
        const generated = el.getAttribute('size') === '7' || temporarySizes.has(el.style?.fontSize || '');
        if (!generated) return;
        el.removeAttribute('size');
        el.style.fontSize = `${pt}pt`;
      });
    }
  } finally {
    historySuspended = false;
  }
  if (contentEl().innerHTML !== before) markUnsaved();
  rememberSelection();
  document.dispatchEvent(new Event('selectionchange'));
}

function applyLineHeight(value) {
  if (isEditorReadOnly()) return;
  contentEl().focus();
  if (!selectionInEditor()) restoreSelection();
  const sel = window.getSelection();
  if (!sel.rangeCount) return;
  const range = sel.getRangeAt(0);
  let changed = false;
  contentEl().querySelectorAll('p, h1, h2, h3, h4, h5, h6, blockquote, li, div').forEach((el) => {
    if (range.intersectsNode(el)) { el.style.lineHeight = value; changed = true; }
  });
  if (changed) markUnsaved();
  rememberSelection();
  document.dispatchEvent(new Event('selectionchange'));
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
  document.getElementById('clear-format-btn').addEventListener('click', clearFormattingDeep);
  document.getElementById('outdent-btn').addEventListener('click', () => exec('outdent'));
  document.getElementById('indent-btn').addEventListener('click', () => exec('indent'));

  document.getElementById('toolbar-text-color').addEventListener('change', (event) => {
    exec('foreColor', event.target.value);
  });
  document.getElementById('toolbar-highlight-color').addEventListener('change', (event) => {
    exec('hiliteColor', event.target.value);
  });

  document.getElementById('undo-btn').addEventListener('click', undo);
  document.getElementById('redo-btn').addEventListener('click', redo);
  syncHistoryButtons();

  document.getElementById('font-family').addEventListener('change', (e) => {
    exec('fontName', fontCssForName(e.target.value));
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
    applyTextStyle(e.target.value);
  });

  document.getElementById('insert-image').addEventListener('click', () => switchTab('image'));
  document.getElementById('insert-drawing').addEventListener('click', () => {
    rememberSelection();
    openQuickDraw();
  });
  document.getElementById('insert-table').addEventListener('click', () => {
    rememberSelection();
    openTableCreate({ insert: insertHtml });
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
      if (button) button.setAttribute('aria-pressed', String(queryCommandStateSafe(command)));
    });
    const codeButton = document.getElementById('code-btn');
    const leaf = currentEditorElement();
    const insideCode = Boolean(leaf?.closest?.('code') && contentEl().contains(leaf));
    if (codeButton) codeButton.setAttribute('aria-pressed', String(insideCode));

    const matchFont = matchFontFamily(currentFontFamily());
    const toolbarFont = document.getElementById('font-family');
    const inspectorFont = document.getElementById('text-font');
    if (matchFont && toolbarFont && document.activeElement !== toolbarFont) {
      toolbarFont.value = matchFont.name;
      syncFontPreview(toolbarFont);
    }
    if (matchFont && inspectorFont && document.activeElement !== inspectorFont) {
      inspectorFont.value = matchFont.name;
      syncFontPreview(inspectorFont);
    }

    const fontSize = document.getElementById('font-size');
    if (fontSize && document.activeElement !== fontSize) {
      const px = parseFloat(getComputedStyle(leaf?.nodeType === 1 ? leaf : contentEl()).fontSize) || 0;
      const pt = px * 0.75;
      let best = null;
      let bestDiff = Infinity;
      [...fontSize.options].forEach((option) => {
        const value = Number(option.value);
        const diff = Math.abs(value - pt);
        if (diff < bestDiff) { best = option.value; bestDiff = diff; }
      });
      if (best && bestDiff < 2) fontSize.value = best;
    }

    const style = document.getElementById('text-style');
    if (style && document.activeElement !== style) {
      const currentBlock = currentEditorBlock();
      let blockValue = String(queryCommandValueSafe('formatBlock') || '').replace(/[<>]/g, '').toLowerCase();
      if (!blockValue && currentBlock) blockValue = currentBlock.tagName.toLowerCase();
      if (currentBlock?.classList.contains('caption')) blockValue = 'caption';
      else if (currentBlock?.classList.contains('title')) blockValue = 'title';
      else if (currentBlock?.classList.contains('subtitle')) blockValue = 'subtitle';
      else if (currentBlock?.classList.contains('body')) blockValue = 'body';
      else if (currentBlock?.classList.contains('emphasis')) blockValue = 'emphasis';
      else if (currentBlock?.classList.contains('strong')) blockValue = 'strong';
      else if (currentBlock?.classList.contains('intense-quote')) blockValue = 'intense-quote';
      else if (currentBlock?.classList.contains('list-paragraph')) blockValue = 'list-paragraph';
      else if (blockValue === 'blockquote') blockValue = currentBlock?.classList.contains('intense-quote') ? 'intense-quote' : 'quote';
      else if (['p', 'div', '', 'null'].includes(blockValue)) blockValue = currentBlock?.classList.contains('title') ? 'title' : currentBlock?.classList.contains('subtitle') ? 'subtitle' : 'normal';
      else if (!['h1', 'h2', 'h3', 'h4', 'h5', 'h6'].includes(blockValue)) blockValue = 'normal';
      style.value = [...style.options].some((option) => option.value === blockValue) ? blockValue : 'normal';
    }

    const textColor = document.getElementById('toolbar-text-color');
    const colorValue = currentColor('foreColor', 'color', 'color');
    if (textColor && colorValue) textColor.value = colorValue;
    const highlight = document.getElementById('toolbar-highlight-color');
    const highlightValue = currentColor('hiliteColor', 'backgroundColor', 'bgcolor');
    if (highlight && highlightValue) highlight.value = highlightValue;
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
    const active = btn.dataset.tab === tab;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-selected', String(active));
    btn.setAttribute('tabindex', active ? '0' : '-1');
  });
  ['page', 'text', 'image', 'drawing', 'table'].forEach((name) => {
    const panel = document.getElementById(`inspector-${name}`);
    if (panel) panel.style.display = name === tab ? 'flex' : 'none';
  });
  if (tab === 'drawing') initDrawingCanvas();
}

function wireInspector() {
  const inspectorTabs = [...document.querySelectorAll('.inspector-tab')];
  inspectorTabs.forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
    btn.addEventListener('keydown', (event) => {
      const key = event.key;
      if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(key)) return;
      event.preventDefault();
      const current = inspectorTabs.indexOf(btn);
      let next = current;
      if (key === 'ArrowLeft') next = (current - 1 + inspectorTabs.length) % inspectorTabs.length;
      if (key === 'ArrowRight') next = (current + 1) % inspectorTabs.length;
      if (key === 'Home') next = 0;
      if (key === 'End') next = inspectorTabs.length - 1;
      inspectorTabs[next]?.focus();
      switchTab(inspectorTabs[next]?.dataset.tab || 'page');
    });
  });
  switchTab('page');

  document.getElementById('text-font').addEventListener('change', (e) => {
    exec('fontName', fontCssForName(e.target.value));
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

function applyImageEdit(dataUrl, imageElement, style = {}) {
  if (isEditorReadOnly() || !dataUrl || !imageElement) return;
  imageElement.src = dataUrl;
  imageElement.style.maxWidth = '100%';
  Object.assign(imageElement.style, style);
  state.selectedImage = imageElement;
  markUnsaved();
  toast('Image updated.', 'success');
}

function wireImageEditor() {
  document.getElementById('image-edit-btn')?.addEventListener('click', () => {
    if (isEditorReadOnly()) return;
    if (!state.selectedImage) {
      toast('Select an image on the page first.', 'warning');
      switchTab('image');
      return;
    }
    openImageEditor(state.selectedImage, { onApply: applyImageEdit });
  });
}

let proofTimer = null;
let proofResult = null;
let proofPending = false;
let proofDisabled = false;

function proofreadText() {
  const sel = window.getSelection();
  let text = sel?.toString().trim();
  if (!text && sel?.anchorNode) {
    const node = sel.anchorNode.nodeType === 3 ? sel.anchorNode.parentElement : sel.anchorNode;
    const block = node?.closest?.('p, h1, h2, h3, h4, h5, h6, blockquote, li, div');
    text = block?.textContent?.trim() || '';
  }
  if (!text) text = contentEl().innerText.slice(-1200).trim();
  return text.slice(0, 4000);
}

function syncProofreadState() {
  const hasText = Boolean(contentEl()?.innerText?.trim() || selectedText().trim());
  const canProofread = hasText && !proofPending && !proofDisabled;
  setButtonDisabled(document.getElementById('proofread-status'), !canProofread);
  ['proofread-grammar-check', 'proofread-full-check', 'proofread-clarity'].forEach((id) => setButtonDisabled(document.getElementById(id), !canProofread));
  ['proofread-spell-check'].forEach((id) => setButtonDisabled(document.getElementById(id), false));
  setButtonDisabled(document.getElementById('spell-toggle-btn'), false);
  setButtonDisabled(document.getElementById('proofread-split-toggle'), proofPending);
  renderRibbonState?.();
}

async function runProofread() {
  if (proofPending || proofDisabled) return; // Proofreading remains available in Read Mode and Protected View.
  const text = proofreadText();
  if (!text) { syncProofreadState(); return; }
  proofPending = true; syncProofreadState();
  const button = document.getElementById('proofread-status');
  const label = document.getElementById('proofread-label');
  if (label) label.textContent = 'Checking...';
  try {
    const res = await api('/assistant', { method: 'POST', body: { action: 'proofread', context: text } });
    proofResult = res;
    const count = res?.result?.issues?.length || 0;
    if (label) label.textContent = count ? `${count} issue${count === 1 ? '' : 's'}` : 'Proofread OK';
    const oldIcon = button?.querySelector('svg, i');
    oldIcon?.remove();
    button?.insertAdjacentHTML('afterbegin', `<i data-lucide="${count ? 'circle-alert' : 'circle-check'}"></i>`);
    refreshIcons(button);
  } catch (err) {
    if (err?.code === 'AI_NOT_CONFIGURED') proofDisabled = true;
    if (label) label.textContent = proofDisabled ? 'Proofread off' : 'Proofread unavailable';
  } finally {
    proofPending = false; syncProofreadState();
  }
}

function wireLiveProofread() {
  const editor = contentEl();
  const button = document.getElementById('proofread-status');
  syncProofreadState();
  editor.addEventListener('input', () => {
    clearTimeout(proofTimer);
    proofTimer = setTimeout(runProofread, 1400);
  });
  button?.addEventListener('click', () => {
    if (proofResult) showAssistantResult('proofread', proofResult, proofreadText());
    else runProofread();
  });
}

function loadImageElement(src) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Could not load that image'));
    image.src = src;
  });
}

async function transformInlineImage(image, action) {
  const source = await loadImageElement(image.src);
  const width = source.naturalWidth;
  const height = source.naturalHeight;
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (action === 'image-rotate-left' || action === 'image-rotate-right') {
    canvas.width = height;
    canvas.height = width;
    ctx.translate(canvas.width / 2, canvas.height / 2);
    ctx.rotate(action === 'image-rotate-left' ? -Math.PI / 2 : Math.PI / 2);
    ctx.drawImage(source, -width / 2, -height / 2);
  } else {
    canvas.width = width;
    canvas.height = height;
    ctx.translate(width / 2, height / 2);
    ctx.scale(action === 'image-flip-h' ? -1 : 1, action === 'image-flip-v' ? -1 : 1);
    ctx.drawImage(source, -width / 2, -height / 2);
  }
  return canvas.toDataURL('image/png');
}

function handleInlineMediaAction(action, wrapper) {
  if (isEditorReadOnly() || !wrapper) return;
  const media = wrapper.querySelector('.media');
  if (media?.tagName === 'TABLE') {
    if (action === 'table-edit') return openTableEditor(media, { onChange: markUnsaved });
    return applyTableAction(media, action.replace('table-', ''));
  }
  const image = media?.tagName === 'IMG' ? media : wrapper.querySelector('img');
  if (!image) return;
  if (action === 'image-edit' || action === 'image-crop') {
    state.selectedImage = image;
    return openImageEditor(image, { onApply: applyImageEdit });
  }
  if (action === 'image-delete') {
    wrapper.remove();
    markUnsaved();
    return;
  }
  transformInlineImage(image, action)
    .then((dataUrl) => {
      image.src = dataUrl;
      image.style.maxWidth = '100%';
      state.selectedImage = image;
      markUnsaved();
    })
    .catch((err) => toast(err.message || 'Could not transform image', 'error'));
}

function wireTableEditor() {
  initTableEditor({ onChange: markUnsaved, onInsert: insertHtml });
  document.getElementById('table-edit-btn')?.addEventListener('click', () => {
    if (isEditorReadOnly()) return;
    let table = state.selectedTable;
    if (!table || !contentEl().contains(table)) table = contentEl().querySelector('table');
    if (!table) {
      toast('Click a table in the document first.', 'warning');
      return;
    }
    openTableEditor(table, { onChange: markUnsaved });
  });
  document.getElementById('table-insert-btn')?.addEventListener('click', () => {
    if (isEditorReadOnly()) return;
    openTableCreate({ insert: insertHtml });
  });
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
  updateSearchCount(); document.dispatchEvent(new Event('selectionchange'));
}

function updateSearchCount() {
  const el = document.getElementById('search-count');
  if (!el) return;
  el.textContent = `${state.searchMatches.length ? state.searchIndex + 1 : 0}/${state.searchMatches.length}`;
}

function runSearch(query) {
  clearHighlights();
  if (!query) return;
  const escaped = String(query).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const matchCase = document.getElementById('find-match-case')?.checked || false;
  const wholeWord = document.getElementById('find-whole-word')?.checked || false;
  const regex = new RegExp(wholeWord ? `\\b${escaped}\\b` : escaped, matchCase ? 'g' : 'gi');
  const walker = document.createTreeWalker(contentEl(), NodeFilter.SHOW_TEXT);
  const textNodes = [];
  while (walker.nextNode()) textNodes.push(walker.currentNode);

  textNodes.forEach((node) => {
    if (node.parentElement?.closest('script,style,.document-print-header,.document-print-footer')) return;
    const original = node.nodeValue;
    regex.lastIndex = 0;
    let match = regex.exec(original);
    if (!match) return;
    const frag = document.createDocumentFragment();
    let lastIndex = 0;
    while (match) {
      frag.appendChild(document.createTextNode(original.slice(lastIndex, match.index)));
      const mark = document.createElement('mark');
      mark.className = 'search-hit';
      mark.textContent = match[0];
      frag.appendChild(mark);
      lastIndex = match.index + match[0].length;
      if (!match[0].length) regex.lastIndex += 1;
      match = regex.exec(original);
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
  updateSearchCount(); document.dispatchEvent(new Event('selectionchange'));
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
    timer = setTimeout(() => runSearch(input.value), 200);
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

const SECTION_LABELS = {
  front_matter: 'Front Matter',
  chapter: 'Chapter',
  back_matter: 'Back Matter'
};

function wireStructure() {
  document.querySelectorAll('[data-add-section]').forEach((button) => {
    button.addEventListener('click', () => {
      state.draftSectionType = button.dataset.addSection || 'chapter';
      const form = document.getElementById('chapter-form');
      const input = document.getElementById('chapter-title-input');
      const label = document.getElementById('chapter-submit-label');
      const name = SECTION_LABELS[state.draftSectionType] || 'Chapter';
      const count = state.sections.filter((item) => sectionGroup(item) === sectionGroup({ section_type: state.draftSectionType })).length + 1;
      input.value = `${name} ${count}`;
      setFieldError(form, 'title', []);
      setFormStatus(form, '', null);
      setButtonLoading(form.querySelector('[data-submit-button]'), false, label, 'Adding...', `Add ${name}`);
      document.getElementById('chapter-modal-title').textContent = `Add ${name}`;
      openEditorModal('chapter-modal', '#chapter-title-input');
      input.select();
    });
  });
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
    const name = SECTION_LABELS[state.draftSectionType] || 'Chapter';
    setFormStatus(form, `Adding ${name.toLowerCase()}...`, 'loading');
    setButtonLoading(button, true, label, 'Adding...', `Add ${name}`);
    try {
      const { section } = await api(`/projects/${projectId}/structure`, {
        method: 'POST',
        body: { title, section_type: state.draftSectionType }
      });
      const { document: doc } = await api(`/projects/${projectId}/documents`, {
        method: 'POST',
        body: { title, section_id: section.id }
      });
      if (!state.sections.some((item) => item.id === section.id)) state.sections.push(section);
      if (!state.documents.some((item) => item.id === doc.id)) state.documents.push(doc);
      setFormStatus(form, `${name} added.`, 'success');
      toast(`${name} added.`, 'success');
      renderNavigator();
      selectDocument(doc.id);
      window.setTimeout(() => closeEditorModal('chapter-modal'), 500);
    } catch (err) {
      setFormStatus(form, err.message || `Could not add the ${name.toLowerCase()}`, 'error');
      toast(err.message || `Could not add the ${name.toLowerCase()}`, 'error');
    } finally {
      setButtonLoading(button, false, label, 'Adding...', `Add ${name}`);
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
      if (btn.disabled) return;
      const fmt = btn.dataset.exportFormat;
      const nameEl = btn.querySelector('.panel-item-name');
      const originalLabel = nameEl?.textContent || '';
      setButtonDisabled(btn, true);
      if (nameEl) nameEl.textContent = 'Preparing...';
      try {
        const { export: data } = await api(`/projects/${projectId}/export`, { params: { format: fmt } });
        const project = data.project || {};
        const docs = data.documents || [];
        const name = safeName(project.title);
        const title = project.title || 'Untitled';
        const author = project.author_name || '';
        const body = docs.map((d) => d.html || '').join('\n');
        const printableBody = docs.map((d) => d.html || '').join('\n<div class="page-break"></div>\n');
        const fullHtml = buildFullHtml({
          title,
          author,
          subtitle: project.subtitle || '',
          body,
          language: project.language || 'en',
          generatedAt: data.generated_at || new Date().toISOString(),
          publisher: project.publisher || '',
          edition: project.edition || '',
          publicationYear: project.publication_year || null,
          isbn: project.isbn || ''
        });

        if (fmt === 'html') {
          downloadBlob(fullHtml, `${name}.html`, 'text/html;charset=utf-8');
        } else if (fmt === 'txt') {
          const header = `${title}\n${'='.repeat(Math.max(4, title.length))}\n${author ? `by ${author}\n` : ''}\n`;
          const text = docs.map((d) => htmlToPlainText(d.html || '')).join('\n\n');
          downloadBlob(`${header}${text}\n`, `${name}.txt`, 'text/plain;charset=utf-8');
        } else if (fmt === 'md') {
          const header = `# ${title}\n\n${author ? `*by ${author}*\n\n` : ''}`;
          const md = docs.map((d) => htmlToMarkdown(d.html || '')).join('\n');
          downloadBlob(`${header}${md}\n`, `${name}.md`, 'text/markdown;charset=utf-8');
        } else if (fmt === 'pdf') {
          const printable = buildFullHtml({
            title,
            author,
            subtitle: project.subtitle || '',
            body: printableBody,
            language: project.language || 'en',
            generatedAt: data.generated_at || new Date().toISOString(),
            publisher: project.publisher || '',
            edition: project.edition || '',
            publicationYear: project.publication_year || null,
            isbn: project.isbn || ''
          });
          const w = window.open('', '_blank', 'width=800,height=600');
          if (w) {
            w.document.write(printable);
            w.document.close();
            setTimeout(() => { w.print(); }, 300);
          } else {
            downloadBlob(printable, `${name}.html`, 'text/html;charset=utf-8');
          }
        } else if (fmt === 'docx') {
          try {
            const pubMeta = [
              project.publisher ? `<p>${escapeHtml(project.publisher)}</p>` : '',
              [project.edition, project.publication_year].filter(Boolean).map(escapeHtml).join(' · ') ? `<p>${[project.edition, project.publication_year].filter(Boolean).map(escapeHtml).join(' · ')}</p>` : '',
              project.isbn ? `<p>ISBN ${escapeHtml(project.isbn)}</p>` : ''
            ].join('');
            const docxBody = `<h1>${escapeHtml(title)}</h1>${author ? `<p><em>by ${escapeHtml(author)}</em></p>` : ''}${pubMeta}${body}`;
            const blob = htmlToDocxBlob(docxBody, title);
            downloadBlob(blob, `${name}.docx`, blob.type);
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
        setButtonDisabled(btn, false);
        if (nameEl) nameEl.textContent = originalLabel;
      }
    });
  });
}

function safeName(t){ return (t || 'book').replace(/[^\w\-]+/g, '_'); }
function downloadBlob(content, filename, type){
  const blob = content instanceof Blob ? content : new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}


function blockedReadOnlyShortcut(event) {
  const key = (event.key || '').toLowerCase();
  const modifier = event.ctrlKey || event.metaKey;
  if (key === 'delete' || key === 'backspace') return true;
  if (modifier && ['x', 'v', 'z', 'y', 'k', 'b', 'i', 'u'].includes(key)) return true;
  if (modifier && event.shiftKey && key === 'x') return true;
  if (modifier && event.shiftKey && key === 'z') return true;
  if (key === 'f2' || key === 'f12') return true; // rename/focus editing conveniences remain unavailable
  return false;
}

/* ---------- Keyboard / focus ---------- */

function insertWhiteboardImage(dataUrl, alt = 'Whiteboard') {
  if (!dataUrl) return;
  const editor = contentEl();
  const html = `<img src="${escapeHtml(dataUrl)}" alt="${escapeHtml(alt)}" style="max-width:100%;">`;
  editor.focus();
  let target = state.savedRange;
  if (!target || !editor.contains(target.startContainer)) {
    target = document.createRange();
    target.selectNodeContents(editor);
    target.collapse(false);
  }
  const sel = window.getSelection();
  sel.removeAllRanges();
  sel.addRange(target.cloneRange());
  historySuspended = true;
  try { document.execCommand('insertHTML', false, html); } finally { historySuspended = false; }
  state.mediaManager?.refresh();
  rememberSelection();
  markUnsaved();
}

function rangeAtPoint(x, y) {
  if (document.caretRangeFromPoint) return document.caretRangeFromPoint(x, y);
  if (document.caretPositionFromPoint) {
    const pos = document.caretPositionFromPoint(x, y);
    if (!pos) return null;
    const range = document.createRange();
    range.setStart(pos.offsetNode, pos.offset);
    range.collapse(true);
    return range;
  }
  return null;
}

function wireEditingBehaviour() {
  const editor = contentEl();

  editor.addEventListener('dragover', (event) => {
    const data = event.dataTransfer;
    const types = data ? Array.from(data.types || []) : [];
    if (types.includes('text/html') || types.includes('text/plain') || types.includes('text/uri-list')) event.preventDefault();
  });
  editor.addEventListener('drop', (event) => {
    const data = event.dataTransfer;
    if (!data) return;
    const html = data.getData('text/html') || '';
    const plain = data.getData('text/plain') || data.getData('text/uri-list') || '';
    const isImage = /<img\b/i.test(html) || /^data:image\//i.test(plain.trim());
    if (!isImage) return;
    event.preventDefault();
    event.stopPropagation();
    const range = rangeAtPoint(event.clientX, event.clientY);
    if (range) {
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(range);
    }
    if (html.includes('<img')) insertHtml(html);
    else insertHtml(`<img src="${escapeHtml(plain.trim())}" alt="Whiteboard drawing" style="max-width:100%;">`);
  });

  editor.addEventListener('input', () => {
    clearHighlights();
    markUnsaved();
  });
  editor.addEventListener('blur', save);
  editor.addEventListener('keyup', rememberSelection);
  editor.addEventListener('mouseup', rememberSelection);
  document.addEventListener('selectionchange', rememberSelection);

  editor.addEventListener('click', (e) => {
    const table = e.target.closest('table');
    if (table) {
      state.selectedTable = table;
      switchTab('table');
      return;
    }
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
    const key = e.key.toLowerCase();
    const modifier = e.ctrlKey || e.metaKey;
    const target = e.target;
    const readOnly = isEditorReadOnly();
    if (readOnly && blockedReadOnlyShortcut(e)) { e.preventDefault(); e.stopPropagation(); return; }
    const eventInEditor = target === editor || editor.contains(target) ||
      Boolean(target?.closest?.('.formatting-toolbar')) ||
      document.activeElement === editor || editor.contains(document.activeElement);
    if (modifier && eventInEditor && key === 'z') {
      e.preventDefault();
      e.stopPropagation();
      if (!readOnly) { if (e.shiftKey) redo(); else undo(); }
      return;
    }
    if (modifier && eventInEditor && key === 'y') {
      e.preventDefault();
      e.stopPropagation();
      if (!readOnly) redo();
      return;
    }
    if ((e.key === ' ' || e.key === 'Spacebar')) {
      const el = document.activeElement;
      const editable =
        el && (el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName));
      if (!readOnly && !editable) {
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
    if (!readOnly && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      openLinkModal();
    }
    if (!readOnly && (e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'x') {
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
  editor.addEventListener('beforeinput', (event) => { if (isEditorReadOnly()) event.preventDefault(); });
  editor.addEventListener('paste', (event) => { if (isEditorReadOnly()) event.preventDefault(); });
  editor.addEventListener('cut', (event) => { if (isEditorReadOnly()) event.preventDefault(); });
  editor.addEventListener('drop', (event) => { if (isEditorReadOnly()) event.preventDefault(); });
  editor.addEventListener('input', () => { renderRibbonState(); syncProofreadState(); });
}

function openLinkModal() {
  if (isEditorReadOnly()) return;
  rememberSelection();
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

function openSectionModal(section, doc) {
  const form = document.getElementById('section-form');
  const input = document.getElementById('section-title-input');
  document.getElementById('section-edit-id').value = section?.id || '';
  document.getElementById('section-edit-doc').value = doc?.id || '';
  input.value = doc?.title || section?.title || '';
  setFieldError(form, 'title', []);
  setFormStatus(form, '', null);
  setButtonLoading(form.querySelector('[data-submit-button]'), false, document.getElementById('section-save-label'), 'Saving...', 'Save title');
  openEditorModal('section-modal', '#section-title-input');
  input.select();
}

function wireSectionModal() {
  const form = document.getElementById('section-form');
  const input = document.getElementById('section-title-input');
  const button = form.querySelector('[data-submit-button]');
  const label = document.getElementById('section-save-label');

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
    const sectionId = document.getElementById('section-edit-id').value;
    const docId = document.getElementById('section-edit-doc').value;
    setFormStatus(form, 'Saving section...', 'loading');
    setButtonLoading(button, true, label, 'Saving...', 'Save title');
    try {
      if (sectionId) {
        const { section } = await api(`/projects/${projectId}/structure`, {
          method: 'PATCH',
          body: { id: sectionId, title }
        });
        const index = state.sections.findIndex((item) => item.id === sectionId);
        if (index >= 0) state.sections[index] = { ...state.sections[index], ...section };
      }
      if (docId) {
        const { document: doc } = await api(`/projects/${projectId}/documents`, {
          method: 'PATCH',
          body: { id: docId, title }
        });
        const index = state.documents.findIndex((item) => item.id === docId);
        if (index >= 0) state.documents[index] = { ...state.documents[index], ...doc };
        if (docId === state.activeDocId) document.getElementById('book-title').textContent = state.project.title;
      }
      setFormStatus(form, 'Section saved.', 'success');
      toast('Section renamed.', 'success');
      renderNavigator();
      window.setTimeout(() => closeEditorModal('section-modal'), 500);
    } catch (err) {
      setFormStatus(form, err.message || 'Could not save the section', 'error');
      toast(err.message || 'Could not save the section', 'error');
    } finally {
      setButtonLoading(button, false, label, 'Saving...', 'Save title');
    }
  });
}

function askConfirm({ title, message, label, onConfirm }) {
  document.getElementById('confirm-title').textContent = title;
  document.getElementById('confirm-message').textContent = message;
  const button = document.getElementById('confirm-action-btn');
  button.textContent = label;
  setButtonDisabled(button, false);
  openEditorModal('confirm-modal', '#confirm-action-btn');
  button.onclick = async () => {
    if (button.disabled) return;
    setButtonDisabled(button, true);
    button.textContent = 'Working...';
    try {
      await onConfirm();
      closeEditorModal('confirm-modal');
    } catch (err) {
      toast(err.message || 'That action failed', 'error');
      setButtonDisabled(button, false);
      button.textContent = label;
    }
  };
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
  wireImageEditor();
  wireTableEditor();
  wireStructure();
  wireChapterModal();
  wireSectionModal();
  wireTitle();
  wireLinkModal();
  wireSpellcheck();
  wireEditorExtras();
  wireExport();
  wirePreview();
  wireSearch();
  try { initFindReplace(document.getElementById('search-bar'), document.getElementById('search-input'), document.getElementById('search-prev'), document.getElementById('search-next'), document.getElementById('search-close')); } catch(e) {}
  wireEditingBehaviour();
  initEditorExpansion({
    projectId,
    apiFn: api,
    toast,
    currentUser,
    getActiveDocumentId: () => state.activeDocId,
    getProject: () => state.project,
    markUnsaved,
    save
  });
  wireLiveProofread();
  wireEditorNav();
  initWhiteboards({ insertImage: insertWhiteboardImage });
  if (location.hash === '#whiteboards') openWhiteboards();
  document.addEventListener('click', closeNavigatorMenus);
  wireZen();
  editorModalClose();
  renderNavigator();

  if (state.documents.length > 0) {
    const sorted = state.documents.slice().sort((a, b) => (a.position || 0) - (b.position || 0));
    const initial = sorted.find((doc) => doc.id === requestedDocId) || sorted[0];
    selectDocument(initial.id);
  } else {
    resetHistory(contentEl().innerHTML);
    setSaveStatus('No chapters', 'status-unsaved');
  }

  state.mediaManager = initMediaManager(contentEl(), { onAction: handleInlineMediaAction, onChange: markUnsaved });
  resetHistory(contentEl().innerHTML);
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
      closeWhiteboards();
      const sidebar = document.getElementById('editor-sidebar');
      if (sidebar && sidebar.classList.contains('collapsed')) {
        sidebar.classList.remove('collapsed');
        window.dispatchEvent(new Event('resize'));
      }
    });
  }
}

if (document.readyState === 'complete') {
  init();
} else {
  window.addEventListener('load', init, { once: true });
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
