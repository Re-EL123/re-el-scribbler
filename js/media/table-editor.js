// Full table editing for the editor: rows, columns, cells, merge/split,
// header styling and table deletion.

import { refreshIcons } from '../core/ui.js';
import { isButtonDisabled, setButtonDisabled } from '../core/button-disabled.js';

let modal = null;
let createModal = null;
let table = null;
let selectedCell = null;
let originalNode = null;
let initialised = false;
let onChange = null;
let onInsert = null;
let clickHandler = null;

function el(id) { return document.getElementById(id); }

function cellsIn(row) { return [...(row?.children || [])].filter((cell) => /^(TD|TH)$/.test(cell.tagName)); }
function rowsIn(target) { return [...(target?.rows || [])]; }
function colCount(target) { return target ? Math.max(0, ...rowsIn(target).map((row) => cellsIn(row).length)) : 0; }

function selectedCellAt() {
  if (!table || !selectedCell) return null;
  return cellAt(selectedCell.row, selectedCell.col);
}

function mergeTargetRight() {
  const cell = selectedCellAt();
  const next = cell?.nextElementSibling;
  return Boolean(cell && next && /^(TD|TH)$/.test(next.tagName));
}

function mergeTargetDown() {
  if (!table || !selectedCell) return false;
  const below = rowsIn(table)[selectedCell.row + 1];
  const cell = selectedCellAt();
  const target = below ? cellsIn(below)[selectedCell.col] : null;
  return Boolean(cell && target);
}

function setTableButton(id, disabled) { setButtonDisabled(el(id), disabled); }

export function syncTableEditorState() {
  const hasTable = Boolean(table?.isConnected);
  const cell = selectedCellAt();
  const hasCell = Boolean(cell);
  const rows = rowsIn(table).length;
  const cols = colCount(table);
  // Selection and structural applicability are derived from the current cell.
  const oneRow = rows <= 1;
  const oneColumn = cols <= 1;
  const noCell = !hasCell;
  const noMergeRight = !mergeTargetRight();
  const noMergeDown = !mergeTargetDown();
  const noSplitSpan = !((cell?.colSpan || 1) > 1 || (cell?.rowSpan || 1) > 1);
  const firstRow = rowsIn(table)[0];
  const existingHeader = Boolean(cellsIn(firstRow)[0]?.tagName === 'TH');
  const noTable = !hasTable;
  const cellDisabled = noCell || noTable;

  ['table-row-above', 'table-row-below', 'table-col-left', 'table-col-right'].forEach((id) => setTableButton(id, cellDisabled));
  setTableButton('table-row-delete', cellDisabled || oneRow);
  setTableButton('table-col-delete', cellDisabled || oneColumn);
  setTableButton('table-cell-clear', cellDisabled);
  setTableButton('table-cell-delete', cellDisabled);
  setTableButton('table-merge-right', cellDisabled || noMergeRight);
  setTableButton('table-merge-down', cellDisabled || noMergeDown);
  setTableButton('table-split', cellDisabled || noSplitSpan);
  setTableButton('table-add-header', noTable || existingHeader || !firstRow || !cellsIn(firstRow).length);
  ['table-align-left', 'table-align-center', 'table-align-right', 'table-bold'].forEach((id) => setTableButton(id, cellDisabled));
  setTableButton('table-delete', noTable);
  setTableButton('table-editor-apply', noTable);
  setTableButton('table-editor-cancel', false);
  if (el('table-editor-modal')?.querySelector('[data-close="table-editor-modal"]')) {
    const close = el('table-editor-modal').querySelector('[data-close="table-editor-modal"]'); setButtonDisabled(close, false);
  }
  if (el('table-editor-modal')?.querySelector('.modal-close')) {
    const close = el('table-editor-modal').querySelector('.modal-close'); setButtonDisabled(close, false);
  }
  setTableButton('table-create', !onInsert);
  setTableButton('table-create-cancel', false);
  if (el('table-create-modal')?.querySelector('[data-close="table-create-modal"]')) {
    const close = el('table-create-modal').querySelector('[data-close="table-create-modal"]'); setButtonDisabled(close, false);
  }
  // Context checks used by test and render hooks; avoids relying on visual selection alone.
  return { hasTable, hasCell, rows, cols, canDeleteRow: !cellDisabled && !oneRow, canDeleteColumn: !cellDisabled && !oneColumn, canMergeRight: !cellDisabled && !noMergeRight, canMergeDown: !cellDisabled && !noMergeDown, canSplitCell: !cellDisabled && !noSplitSpan, existingHeader };
}

function info() {
  const rows = rowsIn(table).length;
  const cols = colCount(table);
  if (el('table-editor-info')) el('table-editor-info').textContent = `${rows} rows × ${cols} columns`;
  if (el('table-cell-info')) {
    el('table-cell-info').textContent = selectedCell
      ? `Selected: row ${selectedCell.row + 1}, column ${selectedCell.col + 1}`
      : 'Click a cell in the preview to select it.';
  }
}

function selectCell(cell) {
  document.querySelectorAll('#table-editor-preview td, #table-editor-preview th').forEach((item) => item.classList.remove('selected'));
  if (!cell) { selectedCell = null; info(); syncTableEditorState(); return; }
  cell.classList.add('selected');
  const row = cell.parentElement;
  const previewRows = [...(cell.closest('table')?.rows || [])];
  selectedCell = { row: previewRows.indexOf(row), col: cellsIn(row).indexOf(cell) };
  info(); syncTableEditorState();
}

function cellAt(rowIndex, colIndex) {
  const row = rowsIn(table)[rowIndex];
  return row ? cellsIn(row)[colIndex] : null;
}

function preview() {
  const host = el('table-editor-preview');
  if (!host || !table) return;
  const clone = table.cloneNode(true);
  clone.removeAttribute('id');
  host.innerHTML = '';
  host.appendChild(clone);
  clone.querySelectorAll('td, th').forEach((cell) => {
    cell.addEventListener('click', (event) => {
      event.preventDefault();
      selectCell(cell);
    });
  });
  const targetRow = selectedCell?.row ?? 0;
  const targetCol = selectedCell?.col ?? 0;
  selectCell(cellsIn(rowsIn(clone)[targetRow] || rowsIn(clone)[0] || [])[targetCol] || null);
  info(); syncTableEditorState();
}

function changed() {
  preview();
  if (onChange) onChange();
}

function ensureCells(row, count) {
  while (cellsIn(row).length < count) {
    const cell = document.createElement('td');
    cell.innerHTML = '&nbsp;';
    row.appendChild(cell);
  }
}

function insertRow(where) {
  const rows = rowsIn(table);
  const count = colCount(table);
  const row = document.createElement('tr');
  const header = where === 'above' && rows[0] && cellsIn(rows[0])[0]?.tagName === 'TH';
  for (let i = 0; i < count; i++) {
    const cell = document.createElement(header ? 'th' : 'td');
    cell.innerHTML = '&nbsp;';
    row.appendChild(cell);
  }
  const index = selectedCell?.row ?? rows.length - 1;
  const target = rows[where === 'above' ? index : index + 1];
  if (target) target.parentElement.insertBefore(row, target);
  else table.appendChild(row);
  if (selectedCell) selectedCell.row = where === 'above' ? index : index + 1;
  changed();
}

function insertColumn(where) {
  const index = selectedCell?.col ?? 0;
  rowsIn(table).forEach((row) => {
    const cell = document.createElement(row.children[0]?.tagName === 'TH' ? 'th' : 'td');
    cell.innerHTML = '&nbsp;';
    const reference = cellsIn(row)[where === 'left' ? index : index + 1];
    if (reference) row.insertBefore(cell, reference);
    else row.appendChild(cell);
  });
  if (selectedCell) selectedCell.col = where === 'left' ? index : index + 1;
  changed();
}

function deleteRow() {
  if (!selectedCell) return;
  const row = rowsIn(table)[selectedCell.row];
  if (!row || rowsIn(table).length <= 1) return;
  row.remove();
  selectedCell.row = Math.min(selectedCell.row, rowsIn(table).length - 1);
  changed();
}

function deleteColumn() {
  if (!selectedCell) return;
  const index = selectedCell.col;
  if (colCount(table) <= 1) return;
  rowsIn(table).forEach((row) => cellsIn(row)[index]?.remove());
  selectedCell.col = Math.min(index, colCount(table) - 1);
  changed();
}

function clearCell() {
  const cell = cellAt(selectedCell?.row, selectedCell?.col);
  if (!cell) return;
  cell.innerHTML = '&nbsp;';
  changed();
}

function deleteCell() {
  if (!selectedCell) return;
  const cell = cellAt(selectedCell.row, selectedCell.col);
  const row = cell?.parentElement;
  if (!cell || !row) return;
  cell.remove();
  if (!cellsIn(row).length) row.remove();
  if (!rowsIn(table).length) {
    const newRow = document.createElement('tr');
    newRow.innerHTML = '<td>&nbsp;</td>';
    table.appendChild(newRow);
  }
  selectedCell.col = Math.min(selectedCell.col, Math.max(0, colCount(table) - 1));
  changed();
}

function mergeRight() {
  const cell = cellAt(selectedCell?.row, selectedCell?.col);
  const next = cell?.nextElementSibling;
  if (!cell || !next || !/^(TD|TH)$/.test(next.tagName)) return;
  const span = (cell.colSpan || 1) + (next.colSpan || 1);
  cell.colSpan = span;
  cell.innerHTML = `${cell.innerHTML === '&nbsp;' ? '' : cell.innerHTML}${next.innerHTML === '&nbsp;' ? '' : next.innerHTML}` || '&nbsp;';
  next.remove();
  changed();
}

function mergeDown() {
  if (!selectedCell) return;
  const row = rowsIn(table)[selectedCell.row];
  const below = rowsIn(table)[selectedCell.row + 1];
  const cell = cellsIn(row)[selectedCell.col];
  const target = below ? cellsIn(below)[selectedCell.col] : null;
  if (!cell || !target) return;
  cell.rowSpan = (cell.rowSpan || 1) + (target.rowSpan || 1);
  cell.innerHTML = `${cell.innerHTML === '&nbsp;' ? '' : cell.innerHTML}${target.innerHTML === '&nbsp;' ? '' : target.innerHTML}` || '&nbsp;';
  target.remove();
  changed();
}

function splitCell() {
  const cell = cellAt(selectedCell?.row, selectedCell?.col);
  if (!cell) return;
  const row = cell.parentElement;
  const colSpan = cell.colSpan || 1;
  const rowSpan = cell.rowSpan || 1;
  cell.colSpan = 1;
  cell.rowSpan = 1;
  for (let i = 1; i < colSpan; i++) {
    const extra = document.createElement(cell.tagName);
    extra.innerHTML = '&nbsp;';
    row.insertBefore(extra, cell.nextElementSibling);
  }
  for (let r = 1; r < rowSpan; r++) {
    const belowRow = rowsIn(table)[selectedCell.row + r];
    if (!belowRow) break;
    for (let i = 0; i < colSpan; i++) {
      const extra = document.createElement(cell.tagName);
      extra.innerHTML = '&nbsp;';
      belowRow.insertBefore(extra, cellsIn(belowRow)[selectedCell.col] || null);
    }
  }
  changed();
}

function addHeader() {
  const header = cellsIn(rowsIn(table)[0] || [])[0]?.tagName === 'TH';
  if (header) return;
  const first = rowsIn(table)[0];
  if (!first) return;
  cellsIn(first).forEach((cell) => {
    const th = document.createElement('th');
    th.innerHTML = cell.innerHTML;
    cell.replaceWith(th);
  });
  changed();
}

function formatCell(patch) {
  const cell = cellAt(selectedCell?.row, selectedCell?.col);
  if (!cell) return;
  Object.assign(cell.style, patch);
  changed();
}

function deleteTable() {
  if (!table) return;
  const wrapper = table.closest('.media-wrapper');
  if (wrapper) wrapper.remove();
  else table.remove();
  table = null;
  selectedCell = null;
  closeTableEditor(true);
}

function wireOnce() {
  if (initialised) return;
  initialised = true;
  modal = el('table-editor-modal');
  createModal = el('table-create-modal');
  refreshIcons(modal);
  refreshIcons(createModal);

  const actions = {
    'table-row-above': () => insertRow('above'),
    'table-row-below': () => insertRow('below'),
    'table-col-left': () => insertColumn('left'),
    'table-col-right': () => insertColumn('right'),
    'table-row-delete': deleteRow,
    'table-col-delete': deleteColumn,
    'table-cell-clear': clearCell,
    'table-cell-delete': deleteCell,
    'table-merge-right': mergeRight,
    'table-merge-down': mergeDown,
    'table-split': splitCell,
    'table-add-header': addHeader,
    'table-delete': deleteTable,
    'table-align-left': () => formatCell({ textAlign: 'left' }),
    'table-align-center': () => formatCell({ textAlign: 'center' }),
    'table-align-right': () => formatCell({ textAlign: 'right' }),
    'table-bold': () => formatCell({ fontWeight: cellAt(selectedCell?.row, selectedCell?.col)?.style.fontWeight === 'bold' ? 'normal' : 'bold' }),
    'table-cell-color': (event) => formatCell({ backgroundColor: event.target.value })
  };
  Object.entries(actions).forEach(([id, fn]) => {
    el(id)?.addEventListener('click', (event) => {
      if (!table || isButtonDisabled(el(id))) return;
      fn(event);
    });
  });
  el('table-cell-color')?.addEventListener('input', (event) => formatCell({ backgroundColor: event.target.value }));

  el('table-editor-cancel')?.addEventListener('click', () => revertAndClose());
  modal?.querySelector('[data-close="table-editor-modal"]')?.addEventListener('click', () => revertAndClose());
  el('table-editor-apply')?.addEventListener('click', () => closeTableEditor());

  el('table-create')?.addEventListener('click', () => {
    if (!onInsert) return;
    const rows = Math.min(30, Math.max(1, Number(el('table-create-rows')?.value) || 3));
    const cols = Math.min(12, Math.max(1, Number(el('table-create-cols')?.value) || 3));
    const header = Boolean(el('table-create-header')?.checked);
    const html = `<table class="book-table"><tbody>${Array.from({ length: rows }, (_, r) =>
      `<tr>${Array.from({ length: cols }, (_, c) => {
        const tag = r === 0 && header ? 'th' : 'td';
        const content = r === 0 && header ? `Heading ${c + 1}` : '&nbsp;';
        return `<${tag} style="border:1px solid #cbd5e1;padding:8px;">${content}</${tag}>`;
      }).join('')}</tr>`
    ).join('')}</tbody></table><p><br></p>`;
    onInsert(html);
    closeTableCreate();
  });
  el('table-create-cancel')?.addEventListener('click', closeTableCreate);
  createModal?.querySelector('[data-close="table-create-modal"]')?.addEventListener('click', closeTableCreate);
}

function revertAndClose() {
  if (originalNode) {
    const parent = originalNode.parentNode;
    if (parent) parent.replaceChild(originalNode, table?.closest('.media-wrapper') || table || originalNode);
  }
  closeTableEditor();
}

export function openTableEditor(tableElement, { onChange: cb } = {}) {
  if (!tableElement) return;
  wireOnce();
  if (!modal) return;
  const wrapper = tableElement.closest('.media-wrapper');
  originalNode = (wrapper || tableElement).cloneNode(true);
  table = tableElement;
  onChange = cb || null;
  selectedCell = { row: 0, col: 0 };
  if (clickHandler) table.removeEventListener('click', clickHandler);
  clickHandler = () => {}; // table preview handles selection; keep a no-op for cleanup
  modal.style.display = 'flex';
  modal.removeAttribute('aria-hidden');
  preview();
  refreshIcons(modal);
  syncTableEditorState();
}

export function closeTableEditor() {
  if (!modal) return;
  modal.style.display = 'none';
  modal.setAttribute('aria-hidden', 'true');
  if (table && onChange) onChange();
  if (table && clickHandler) table.removeEventListener('click', clickHandler);
  clickHandler = null;
  table = null;
  selectedCell = null;
  originalNode = null;
  syncTableEditorState();
}

export function openTableCreate({ insert: cb } = {}) {
  wireOnce();
  if (!createModal) return;
  onInsert = cb || null;
  createModal.style.display = 'flex';
  createModal.removeAttribute('aria-hidden');
  if (el('table-create-rows')) el('table-create-rows').value = 3;
  if (el('table-create-cols')) el('table-create-cols').value = 3;
  if (el('table-create-header')) el('table-create-header').checked = true;
}

export function closeTableCreate() {
  if (!createModal) return;
  createModal.style.display = 'none';
  createModal.setAttribute('aria-hidden', 'true');
  onInsert = null;
}

export function applyTableAction(tableElement, action) {
  if (!tableElement || !tableElement.isConnected) return;
  wireOnce();
  const previousTable = table;
  const previousCell = selectedCell;
  table = tableElement;
  selectedCell = { row: 0, col: 0 };
  const actions = {
    row: () => insertRow('below'),
    column: () => insertColumn('right'),
    delete: () => {
      const wrapper = table?.closest('.media-wrapper');
      if (wrapper) wrapper.remove();
      else table?.remove();
      table = null;
    }
  };
  actions[action]?.();
  if (table !== null) { table = previousTable; selectedCell = previousCell; }
  syncTableEditorState();
  if (onChange) onChange();
}

export function initTableEditor(opts = {}) {
  wireOnce();
  if (opts.onChange) onChange = opts.onChange;
  if (opts.onInsert) onInsert = opts.onInsert;
}
