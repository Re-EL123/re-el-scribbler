// Selectable, draggable, resizable media with an inline action toolbar that
// lives on the page itself (not only in the inspector).

function wrapTables(node) {
  if (!node) return;
  node.querySelectorAll('table:not([data-wrapped])').forEach((table) => {
    const wrapper = document.createElement('div');
    wrapper.className = 'media-wrapper table-wrapper';
    wrapper.dataset.wrapped = '1';
    table.parentNode.insertBefore(wrapper, table);
    wrapper.appendChild(table);
    table.classList.add('media');
  });
}

function wrapImages(node) {
  if (!node) return;
  node.querySelectorAll('img').forEach((image) => {
    if (image.closest('.media-wrapper')) return;
    const wrapper = document.createElement('div');
    wrapper.className = 'media-wrapper image-wrapper';
    image.parentNode.insertBefore(wrapper, image);
    wrapper.appendChild(image);
    image.classList.add('media');
    image.draggable = false;
  });
}

export function initMediaManager(root, opts = {}) {
  if (!root) return;
  wrapTables(root);
  wrapImages(root);
  const { onAction = null, onChange = null } = opts;
  let selected = null;
  let dragging = null;
  let resizing = null;
  let startX, startY, startLeft, startTop, startW, startH;

  root.addEventListener('click', (event) => {
    if (event.target.closest('.media-action, .media-handle.remove')) return;
    const wrapper = event.target.closest('.media-wrapper');
    if (wrapper) {
      select(wrapper);
      return;
    }
    clearSelection();
  }, true);

  root.addEventListener('dragstart', (event) => {
    if (event.target.closest('.media-wrapper')) event.preventDefault();
  }, true);

  root.addEventListener('mousedown', startDrag, true);
  root.addEventListener('touchstart', (event) => startDrag(event.touches[0]), { passive: false, capture: true });
  window.addEventListener('mousemove', drag);
  window.addEventListener('touchmove', (event) => drag(event.touches[0]), { passive: false });
  window.addEventListener('mouseup', endDrag);
  window.addEventListener('touchend', endDrag);

  document.addEventListener('keydown', (event) => {
    if (!selected) return;
    if (event.key === 'Delete' || event.key === 'Backspace') {
      event.preventDefault();
      removeSelected();
    }
    if (event.key === 'Escape') {
      event.preventDefault();
      clearSelection();
    }
  });

  function select(wrapper) {
    clearSelection();
    selected = wrapper;
    selected.classList.add('selected');
    makeHandles(selected);
    makeToolbar(selected);
  }

  function clearSelection() {
    if (!selected) return;
    selected.classList.remove('selected');
    selected.querySelectorAll('.media-handle, .media-inline-toolbar').forEach((node) => node.remove());
    selected = null;
  }

  function removeSelected() {
    if (!selected || !selected.parentNode) return;
    selected.parentNode.removeChild(selected);
    selected = null;
    onChange?.('remove');
  }

  function makeToolbar(wrapper) {
    const media = wrapper.querySelector('.media');
    const isTable = media?.tagName === 'TABLE';
    const actions = isTable
      ? [
          ['table-edit', 'Edit table', 'table-properties'],
          ['table-row', 'Add row', 'rows-3'],
          ['table-column', 'Add column', 'columns-3'],
          ['table-delete', 'Delete table', 'trash-2']
        ]
      : [
          ['image-crop', 'Crop / edit', 'crop'],
          ['image-rotate-left', 'Rotate left', 'rotate-ccw'],
          ['image-rotate-right', 'Rotate right', 'rotate-cw'],
          ['image-flip-h', 'Flip horizontal', 'flip-horizontal'],
          ['image-flip-v', 'Flip vertical', 'flip-vertical'],
          ['image-edit', 'Full editor', 'wand-sparkles'],
          ['image-delete', 'Delete image', 'trash-2']
        ];
    const toolbar = document.createElement('div');
    toolbar.className = 'media-inline-toolbar';
    toolbar.innerHTML = actions.map(([action, title, icon]) =>
      `<button type="button" class="media-action" data-media-action="${action}" title="${title}" aria-label="${title}"><i data-lucide="${icon}"></i></button>`
    ).join('');
    toolbar.addEventListener('click', (event) => {
      const button = event.target.closest('[data-media-action]');
      if (!button) return;
      event.stopPropagation();
      onAction?.(button.dataset.mediaAction, wrapper);
    });
    wrapper.appendChild(toolbar);
  }

  function makeHandles(wrapper) {
    ['br', 'bl', 'tr', 'tl', 'move'].forEach((dir) => {
      const handle = document.createElement('div');
      handle.className = `media-handle ${dir}`;
      handle.dataset.dir = dir;
      handle.title = dir === 'move' ? 'Move' : 'Resize';
      wrapper.appendChild(handle);
    });
    const remove = document.createElement('button');
    remove.className = 'media-handle remove';
    remove.innerHTML = '&times;';
    remove.title = 'Remove (Delete/Backspace)';
    remove.style.left = '50%';
    remove.style.top = '-20px';
    remove.style.marginTop = '-16px';
    remove.addEventListener('click', (event) => { event.stopPropagation(); removeSelected(); });
    wrapper.appendChild(remove);
  }

  function startDrag(event) {
    if (event.target.closest('.media-action')) return;
    const handle = event.target.closest('.media-handle');
    const wrapper = event.target.closest('.media-wrapper');
    if (handle?.classList.contains('remove')) return;
    if (handle && wrapper && wrapper.classList.contains('selected')) {
      resizing = handle.dataset.dir === 'move' ? 'move' : handle.dataset.dir;
      dragging = wrapper;
      startX = event.clientX; startY = event.clientY;
      startLeft = parseFloat(wrapper.style.left) || 0; startTop = parseFloat(wrapper.style.top) || 0;
      startW = wrapper.offsetWidth; startH = wrapper.offsetHeight;
      wrapper.classList.add('dragging');
      event.preventDefault();
      event.stopPropagation();
    } else if (wrapper) {
      if (!wrapper.classList.contains('selected')) select(wrapper);
      dragging = wrapper;
      startX = event.clientX; startY = event.clientY;
      startLeft = parseFloat(wrapper.style.left) || 0; startTop = parseFloat(wrapper.style.top) || 0;
      startW = wrapper.offsetWidth; startH = wrapper.offsetHeight;
      resizing = 'move';
      wrapper.classList.add('dragging');
      event.preventDefault();
      event.stopPropagation();
    }
  }

  function drag(event) {
    if (!dragging || !resizing) return;
    const dx = event.clientX - startX;
    const dy = event.clientY - startY;
    const media = dragging.querySelector('.media');
    if (resizing === 'move') {
      // Relative offsets keep the element in document flow so it scrolls with
      // the page instead of floating at fixed viewport coordinates.
      dragging.style.position = 'relative';
      dragging.style.left = `${startLeft + dx}px`;
      dragging.style.top = `${startTop + dy}px`;
    } else {
      let width = startW;
      let height = startH;
      if (resizing.includes('r')) width = Math.max(40, startW + dx);
      if (resizing.includes('l')) width = Math.max(40, startW - dx);
      if (resizing.includes('b')) height = Math.max(40, startH + dy);
      if (resizing.includes('t')) height = Math.max(40, startH - dy);
      if (media) {
        media.style.width = `${width}px`;
        media.style.height = `${height}px`;
      }
    }
  }

  function endDrag() {
    if (dragging) {
      dragging.classList.remove('dragging');
      onChange?.('transform');
    }
    dragging = null;
    resizing = null;
  }

  return {
    select,
    clearSelection,
    refresh() { wrapTables(root); wrapImages(root); },
    get selected() { return selected; }
  };
}
