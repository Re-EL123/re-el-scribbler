import { initDrawing } from './drawing-engine.js';
import { refreshIcons } from '../core/ui.js';

const STORAGE_KEY = 'scribbler.whiteboards';

let boards = [];
let activeBoard = null;
let engine = null;
let quickEngine = null;
let quickWired = false;
let insertImageCallback = null;
let initialised = false;

function loadBoards() {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
    boards = Array.isArray(parsed) ? parsed : [];
  } catch {
    boards = [];
  }
}

function saveBoards() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(boards)); } catch { /* ignore */ }
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));
}

function newBoard(title = `Whiteboard ${boards.length + 1}`) {
  const board = {
    id: `wb_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    title,
    objects: [],
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString()
  };
  boards.unshift(board);
  saveBoards();
  selectBoard(board.id);
  renderBoardList();
  return board;
}

function currentBoard() { return activeBoard; }

function selectBoard(id) {
  persistActive();
  activeBoard = boards.find((board) => board.id === id) || boards[0] || null;
  if (!activeBoard) activeBoard = newBoard('Whiteboard 1');
  if (engine) engine.restore(activeBoard.objects || activeBoard.strokes || []);
  renderBoardList();
}

function persistActive() {
  if (!activeBoard || !engine) return;
  activeBoard.objects = engine.serialize().objects;
  activeBoard.updated_at = new Date().toISOString();
  saveBoards();
}

function renderBoardList() {
  const list = document.getElementById('wb-board-list');
  if (!list) return;
  if (!boards.length) {
    list.innerHTML = '<p class="navigator-empty">No whiteboards yet.</p>';
    return;
  }
  list.innerHTML = boards.map((board) => `
    <button type="button" class="wb-board-item ${board.id === activeBoard?.id ? 'active' : ''}" data-wb-board="${escapeHtml(board.id)}">
      <i data-lucide="shapes" aria-hidden="true"></i>
      <span>${escapeHtml(board.title)}</span>
      <small>${(board.objects || board.strokes || []).length} objects</small>
    </button>
  `).join('');
  list.querySelectorAll('[data-wb-board]').forEach((button) => {
    button.addEventListener('click', () => selectBoard(button.dataset.wbBoard));
  });
  refreshIcons(list);
}

function setMode(on) {
  const view = document.getElementById('whiteboards-view');
  const editorMain = document.querySelector('.editor-main');
  const chaptersNav = document.getElementById('editor-nav-chapters');
  const whiteboardsNav = document.getElementById('editor-nav-whiteboards');
  document.body.classList.toggle('whiteboards-mode', on);
  if (view) view.hidden = !on;
  if (editorMain) editorMain.hidden = on;
  if (chaptersNav) {
    chaptersNav.classList.toggle('active', !on);
    if (!on) chaptersNav.setAttribute('aria-current', 'page');
    else chaptersNav.removeAttribute('aria-current');
  }
  if (whiteboardsNav) {
    whiteboardsNav.classList.toggle('active', on);
    if (on) whiteboardsNav.setAttribute('aria-current', 'page');
    else whiteboardsNav.removeAttribute('aria-current');
  }
  if (on && engine) {
    requestAnimationFrame(() => { selectBoard(activeBoard?.id); });
  }
}

function insertImage(dataUrl, alt = 'Whiteboard drawing') {
  if (!dataUrl || !insertImageCallback) return;
  insertImageCallback(dataUrl, alt);
}

function wireDrawingToolbar(engineInstance, prefix) {
  const query = (suffix) => document.getElementById(`${prefix}-${suffix}`);
  let activeTool = 'pen';
  document.querySelectorAll(`[data-${prefix}-tool]`).forEach((button) => {
    button.addEventListener('click', () => {
      activeTool = button.dataset[`${prefix}Tool`] || 'pen';
      document.querySelectorAll(`[data-${prefix}-tool]`).forEach((item) => item.classList.toggle('active', item === button));
      engineInstance.setTool(activeTool);
    });
  });
  const initial = document.querySelector(`[data-${prefix}-tool="pen"]`);
  if (initial) initial.classList.add('active');

  query('color')?.addEventListener('input', (event) => engineInstance.setStyle({ color: event.target.value }));
  query('fill-color')?.addEventListener('input', (event) => engineInstance.setStyle({ fillColor: event.target.value }));
  query('fill')?.addEventListener('change', (event) => engineInstance.setStyle({ fill: event.target.checked }));
  query('size')?.addEventListener('input', (event) => engineInstance.setStyle({ strokeWidth: Number(event.target.value) || 3 }));
  query('smart')?.addEventListener('change', (event) => engineInstance.setStyle({ smart: event.target.checked }));
  query('grid')?.addEventListener('change', (event) => engineInstance.setStyle({ grid: event.target.checked }));
  query('tolerance')?.addEventListener('input', (event) => engineInstance.setStyle({ tolerance: Number(event.target.value) || 24 }));
  query('delete-object')?.addEventListener('click', () => engineInstance.deleteSelected());
  query('duplicate-object')?.addEventListener('click', () => engineInstance.duplicateSelected());
  query('bring-forward')?.addEventListener('click', () => engineInstance.bringForward());
  query('send-backward')?.addEventListener('click', () => engineInstance.sendBackward());
  query('undo')?.addEventListener('click', () => engineInstance.undo());
  query('redo')?.addEventListener('click', () => engineInstance.redo());
  query('clear')?.addEventListener('click', () => engineInstance.clear());
}

function downloadPng() {
  if (!engine || !activeBoard) return;
  persistActive();
  const url = engine.toDataURL();
  const a = document.createElement('a');
  a.href = url;
  a.download = `${(activeBoard.title || 'whiteboard').replace(/[^\w\-]+/g, '_')}.png`;
  a.click();
}

export function openQuickDraw() {
  const modal = document.getElementById('whiteboard-modal');
  if (!modal) return;
  modal.style.display = 'flex';
  modal.removeAttribute('aria-hidden');
  if (!quickEngine) {
    const canvas = document.getElementById('quick-draw-canvas');
    if (canvas) {
      quickEngine = initDrawing(canvas, { color: '#111827', strokeWidth: 3 });
    }
  }
  if (quickEngine && !quickWired) {
    quickWired = true;
    wireDrawingToolbar(quickEngine, 'quick');
    document.getElementById('quick-insert')?.addEventListener('click', () => {
      insertImage(quickEngine.toDataURL(), 'Quick drawing');
      closeQuickDraw();
    });
    document.getElementById('quick-close')?.addEventListener('click', closeQuickDraw);
    modal.querySelectorAll('[data-close="whiteboard-modal"]').forEach((el) => {
      el.addEventListener('click', closeQuickDraw);
    });
  }
  document.querySelector('#whiteboard-modal [data-quick-tool="pen"]')?.classList.add('active');
}

export function closeQuickDraw() {
  const modal = document.getElementById('whiteboard-modal');
  if (!modal) return;
  modal.style.display = 'none';
  modal.setAttribute('aria-hidden', 'true');
}

export function openWhiteboards() { setMode(true); }
export function closeWhiteboards() { persistActive(); setMode(false); }

export function initWhiteboards({ insertImage: onInsert } = {}) {
  if (initialised) return;
  initialised = true;
  insertImageCallback = onInsert || null;
  loadBoards();
  if (!boards.length) newBoard('Whiteboard 1');
  else activeBoard = boards[0];

  const canvas = document.getElementById('whiteboard-canvas');
  if (canvas) {
    engine = initDrawing(canvas, { color: '#111827', strokeWidth: 3 });
    engine.restore(activeBoard.strokes || []);
    engine.setOnChange(() => { persistActive(); renderBoardList(); });
    wireDrawingToolbar(engine, 'wb');
  }

  document.getElementById('editor-nav-whiteboards')?.addEventListener('click', (event) => {
    event.preventDefault();
    openWhiteboards();
  });
  document.getElementById('wb-new')?.addEventListener('click', () => newBoard());
  document.getElementById('wb-duplicate')?.addEventListener('click', () => {
    persistActive();
    const source = activeBoard;
    if (!source) return;
    const copy = { ...source, id: `wb_${Date.now()}`, title: `${source.title} copy`, created_at: new Date().toISOString() };
    boards.unshift(copy);
    saveBoards();
    selectBoard(copy.id);
  });
  document.getElementById('wb-rename')?.addEventListener('click', () => {
    if (!activeBoard) return;
    const title = window.prompt('Whiteboard title:', activeBoard.title);
    if (!title?.trim()) return;
    activeBoard.title = title.trim().slice(0, 120);
    activeBoard.updated_at = new Date().toISOString();
    saveBoards();
    renderBoardList();
  });
  document.getElementById('wb-delete')?.addEventListener('click', () => {
    if (!activeBoard) return;
    if (!window.confirm(`Delete “${activeBoard.title}”?`)) return;
    boards = boards.filter((board) => board.id !== activeBoard.id);
    activeBoard = null;
    saveBoards();
    if (!boards.length) newBoard('Whiteboard 1');
    else selectBoard(boards[0].id);
  });
  document.getElementById('wb-insert')?.addEventListener('click', () => {
    persistActive();
    const dataUrl = engine?.toDataURL();
    const alt = activeBoard?.title || 'Whiteboard';
    closeWhiteboards(); // make the editor visible before restoring/focusing a range
    insertImage(dataUrl, alt);
  });
  document.getElementById('wb-download')?.addEventListener('click', downloadPng);
  document.getElementById('wb-drag')?.addEventListener('dragstart', (event) => {
    if (!engine || !event.dataTransfer) return;
    persistActive();
    const dataUrl = engine.toDataURL();
    const html = `<img src="${dataUrl}" alt="${escapeHtml(activeBoard?.title || 'Whiteboard')}" style="max-width:100%;">`;
    event.dataTransfer.effectAllowed = 'copy';
    event.dataTransfer.setData('text/html', html);
    event.dataTransfer.setData('text/plain', dataUrl);
    event.dataTransfer.setData('text/uri-list', dataUrl);
  });
}

export { currentBoard };
