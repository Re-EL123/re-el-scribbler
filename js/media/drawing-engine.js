// Full whiteboard engine: selectable objects, smart shape correction, paint
// bucket, text, transforms, undo/redo and local serialisation.

function uid() { return `o_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`; }

function clone(value) { return JSON.parse(JSON.stringify(value)); }

function dist(a, b) { return Math.hypot(b.x - a.x, b.y - a.y); }

function pointSegmentDistance(p, a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  if (!lenSq) return dist(p, a);
  let t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / lenSq;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

function bounds(obj) {
  if (obj.type === 'image') return { x: obj.x, y: obj.y, w: obj.w, h: obj.h };
  if (obj.type === 'text') {
    const p = obj.points[0];
    const size = Math.max(16, (obj.strokeWidth || 3) * 4);
    return { x: p.x, y: p.y - size, w: Math.max(40, (obj.text || '').length * size * 0.6), h: size * 1.4 };
  }
  const pts = obj.points || [];
  if (!pts.length) return { x: 0, y: 0, w: 0, h: 0 };
  const xs = pts.map((p) => p.x);
  const ys = pts.map((p) => p.y);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
}

function translateObject(obj, dx, dy) {
  if (obj.type === 'image') { obj.x += dx; obj.y += dy; return; }
  obj.points = obj.points.map((p) => ({ x: p.x + dx, y: p.y + dy }));
}

function scaleObject(obj, box, newBox) {
  if (obj.type === 'image') {
    obj.x = newBox.x; obj.y = newBox.y; obj.w = Math.max(20, newBox.w); obj.h = Math.max(20, newBox.h);
    return;
  }
  const sx = box.w ? newBox.w / box.w : 1;
  const sy = box.h ? newBox.h / box.h : 1;
  obj.points = obj.points.map((p) => ({
    x: newBox.x + (p.x - box.x) * sx,
    y: newBox.y + (p.y - box.y) * sy
  }));
  if (obj.type === 'text') obj.strokeWidth = Math.max(1, (obj.strokeWidth || 3) * ((sx + sy) / 2));
}

function rdp(points, epsilon) {
  if (points.length < 3) return points.slice();
  const first = points[0];
  const last = points[points.length - 1];
  let maxDist = 0;
  let index = 0;
  for (let i = 1; i < points.length - 1; i++) {
    const d = pointSegmentDistance(points[i], first, last);
    if (d > maxDist) { maxDist = d; index = i; }
  }
  if (maxDist > epsilon) {
    return [...rdp(points.slice(0, index + 1), epsilon).slice(0, -1), ...rdp(points.slice(index), epsilon)];
  }
  return [first, last];
}

function smoothPoints(points) {
  if (points.length < 3) return points;
  return points.map((p, i) => {
    if (i === 0 || i === points.length - 1) return p;
    const a = points[i - 1];
    const b = points[i + 1];
    return { x: (a.x + p.x * 2 + b.x) / 4, y: (a.y + p.y * 2 + b.y) / 4 };
  });
}

function smartCorrect(points, base) {
  const pts = points.filter((p, i, arr) => i === 0 || dist(p, arr[i - 1]) > 1.5);
  if (pts.length < 4) return { ...base, points: smoothPoints(pts) };
  const box = bounds({ points: pts });
  const diagonal = Math.hypot(box.w, box.h);
  const a = pts[0];
  const b = pts[pts.length - 1];
  const len = dist(a, b);
  const angle = Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI;
  const straightTolerance = Math.max(6, diagonal * 0.035);

  let maxDeviation = 0;
  for (const p of pts) maxDeviation = Math.max(maxDeviation, pointSegmentDistance(p, a, b));
  if (maxDeviation < straightTolerance && len > 30) {
    const snapped = Math.abs(((angle % 90) + 90) % 90);
    let end = b;
    if (snapped < 7 || snapped > 83) end = Math.abs(b.x - a.x) > Math.abs(b.y - a.y)
      ? { x: b.x, y: a.y }
      : { x: a.x, y: b.y };
    return { ...base, type: 'line', points: [a, end] };
  }

  const closed = dist(a, b) < Math.max(20, diagonal * 0.18);
  if (closed && diagonal > 40) {
    const cx = box.x + box.w / 2;
    const cy = box.y + box.h / 2;
    const rx = Math.max(box.w / 2, 1);
    const ry = Math.max(box.h / 2, 1);
    const edgeTolerance = Math.max(8, diagonal * 0.04);
    const nearEdges = pts.every((p) =>
      Math.min(Math.abs(p.x - box.x), Math.abs(p.x - (box.x + box.w)), Math.abs(p.y - box.y), Math.abs(p.y - (box.y + box.h))) < edgeTolerance
    );
    if (nearEdges && box.w > 25 && box.h > 25) {
      return { ...base, type: 'rect', points: [{ x: box.x, y: box.y }, { x: box.x + box.w, y: box.y + box.h }] };
    }
    const ellipseError = pts.reduce((sum, p) => {
      const value = ((p.x - cx) / rx) ** 2 + ((p.y - cy) / ry) ** 2;
      return sum + Math.abs(value - 1);
    }, 0) / pts.length;
    if (ellipseError < 0.28) {
      return { ...base, type: 'ellipse', points: [{ x: box.x, y: box.y }, { x: box.x + box.w, y: box.y + box.h }] };
    }
    const simplified = rdp(pts, Math.max(8, diagonal * 0.04));
    if (simplified.length === 3 || (simplified.length === 4 && dist(simplified[0], simplified[3]) < 12)) {
      const triangle = simplified.slice(0, 3).map((p) => ({ x: p.x, y: p.y }));
      return { ...base, type: 'triangle', points: triangle };
    }
  }

  return { ...base, points: smoothPoints(pts) };
}

function drawObject(ctx, obj) {
  if (!obj) return;
  ctx.save();
  if (obj.type === 'image' && obj.dataUrl) {
    const image = obj._image;
    if (image) ctx.drawImage(image, obj.x, obj.y, obj.w, obj.h);
    ctx.restore();
    return;
  }
  const pts = obj.points || [];
  if (!pts.length) { ctx.restore(); return; }
  ctx.globalAlpha = obj.opacity ?? 1;
  ctx.strokeStyle = obj.color || '#111827';
  ctx.fillStyle = obj.fillColor || obj.color || '#111827';
  ctx.lineWidth = obj.strokeWidth || 3;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const type = obj.type;
  if (type === 'freehand' || type === 'highlighter' || type === 'eraser') {
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    pts.slice(1).forEach((p) => ctx.lineTo(p.x, p.y));
    if (pts.length === 1) ctx.lineTo(pts[0].x + 0.01, pts[0].y + 0.01);
    ctx.stroke();
  } else if (type === 'line' || type === 'arrow') {
    const a = pts[0];
    const b = pts[1] || a;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
    if (type === 'arrow') {
      const angle = Math.atan2(b.y - a.y, b.x - a.x);
      const head = Math.max(10, (obj.strokeWidth || 3) * 3);
      ctx.beginPath();
      ctx.moveTo(b.x, b.y);
      ctx.lineTo(b.x - head * Math.cos(angle - Math.PI / 6), b.y - head * Math.sin(angle - Math.PI / 6));
      ctx.moveTo(b.x, b.y);
      ctx.lineTo(b.x - head * Math.cos(angle + Math.PI / 6), b.y - head * Math.sin(angle + Math.PI / 6));
      ctx.stroke();
    }
  } else if (type === 'rect') {
    const a = pts[0];
    const b = pts[1] || a;
    const x = Math.min(a.x, b.x);
    const y = Math.min(a.y, b.y);
    const w = Math.abs(b.x - a.x);
    const h = Math.abs(b.y - a.y);
    if (obj.fill) ctx.fillRect(x, y, w, h);
    ctx.strokeRect(x, y, w, h);
  } else if (type === 'ellipse') {
    const a = pts[0];
    const b = pts[1] || a;
    const x = Math.min(a.x, b.x);
    const y = Math.min(a.y, b.y);
    const w = Math.abs(b.x - a.x);
    const h = Math.abs(b.y - a.y);
    ctx.beginPath();
    ctx.ellipse(x + w / 2, y + h / 2, Math.max(w / 2, 0.01), Math.max(h / 2, 0.01), 0, 0, Math.PI * 2);
    if (obj.fill) ctx.fill();
    ctx.stroke();
  } else if (type === 'triangle') {
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    pts.slice(1).forEach((p) => ctx.lineTo(p.x, p.y));
    ctx.closePath();
    if (obj.fill) ctx.fill();
    ctx.stroke();
  } else if (type === 'text') {
    const size = Math.max(16, (obj.strokeWidth || 3) * 4);
    ctx.font = `${size}px Inter, sans-serif`;
    ctx.fillStyle = obj.color || '#111827';
    ctx.fillText(obj.text || '', pts[0].x, pts[0].y);
  }
  ctx.restore();
}

function hitTest(obj, point, tolerance) {
  if (!obj) return false;
  const box = bounds(obj);
  const margin = tolerance + (obj.strokeWidth || 3);
  if (point.x < box.x - margin || point.x > box.x + box.w + margin || point.y < box.y - margin || point.y > box.y + box.h + margin) return false;
  if (obj.type === 'image' || obj.type === 'text' || obj.fill) return true;
  if (obj.type === 'freehand' || obj.type === 'highlighter' || obj.type === 'eraser') {
    return obj.points.some((p, i) => i === 0 || pointSegmentDistance(point, obj.points[i - 1], p) < tolerance + obj.strokeWidth);
  }
  const pts = obj.points;
  for (let i = 0; i < pts.length; i++) {
    if (pointSegmentDistance(point, pts[i], pts[(i + 1) % pts.length]) < tolerance + obj.strokeWidth) return true;
  }
  return false;
}

export function initDrawing(canvasEl, opts = {}) {
  const canvas = canvasEl;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  let objects = [];
  let redoStack = [];
  let drawing = false;
  let current = null;
  let pointerId = null;
  let selectedId = null;
  let drag = null;
  let onChange = opts.onChange || null;
  let onSync = opts.onSync || null;
  let tool = opts.tool || 'pen';
  let style = {
    color: opts.color || '#111827',
    fillColor: opts.fillColor || '#bae6fd',
    strokeWidth: opts.strokeWidth || 3,
    opacity: opts.opacity ?? 1,
    fill: Boolean(opts.fill),
    smart: true,
    tolerance: 24,
    grid: false
  };

  function emit() { if (onChange) onChange(serialize()); if (onSync) onSync(); }
  function syncState() { if (onSync) onSync(); }
  function pos(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (event.clientX - rect.left) * (canvas.width / rect.width),
      y: (event.clientY - rect.top) * (canvas.height / rect.height)
    };
  }
  function baseObject(type) {
    return {
      id: uid(),
      type,
      color: style.color,
      fillColor: style.fillColor,
      strokeWidth: style.strokeWidth,
      opacity: style.opacity,
      fill: style.fill
    };
  }
  function selected() { return objects.find((obj) => obj.id === selectedId) || null; }
  function handles() {
    const obj = selected();
    if (!obj) return [];
    const b = bounds(obj);
    return [
      { name: 'nw', x: b.x, y: b.y },
      { name: 'ne', x: b.x + b.w, y: b.y },
      { name: 'se', x: b.x + b.w, y: b.y + b.h },
      { name: 'sw', x: b.x, y: b.y + b.h }
    ];
  }

  function render() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    if (style.grid) {
      ctx.save();
      ctx.strokeStyle = '#e5e7eb';
      ctx.lineWidth = 1;
      for (let x = 0; x < canvas.width; x += 40) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, canvas.height); ctx.stroke(); }
      for (let y = 0; y < canvas.height; y += 40) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(canvas.width, y); ctx.stroke(); }
      ctx.restore();
    }
    objects.forEach((obj) => drawObject(ctx, obj));
    if (current) drawObject(ctx, current);
    const obj = selected();
    if (obj && tool === 'select') {
      const b = bounds(obj);
      ctx.save();
      ctx.strokeStyle = '#0284C7';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([5, 4]);
      ctx.strokeRect(b.x - 6, b.y - 6, b.w + 12, b.h + 12);
      ctx.setLineDash([]);
      handles().forEach((h) => {
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#0284C7';
        ctx.fillRect(h.x - 5, h.y - 5, 10, 10);
        ctx.strokeRect(h.x - 5, h.y - 5, 10, 10);
      });
      ctx.restore();
    }
    if (onSync) onSync();
  }

  function push(obj) {
    if (!obj) return;
    objects.push(obj);
    redoStack = [];
    emit();
    render();
  }

  function onPointerDown(event) {
    if (event.button !== 0) return;
    event.preventDefault();
    const p = pos(event);
    try { canvas.setPointerCapture?.(event.pointerId); } catch { /* synthetic events */ }
    pointerId = event.pointerId;

    if (tool === 'select') {
      const obj = selected();
      const handle = obj ? handles().find((h) => dist(h, p) < 10) : null;
      if (handle) {
        drag = { mode: 'resize', handle: handle.name, box: bounds(obj), id: obj.id };
      } else {
        const hit = [...objects].reverse().find((item) => hitTest(item, p, 8));
        selectedId = hit?.id || null;
        if (hit) drag = {
          mode: 'move',
          start: p,
          original: hit.type === 'image'
            ? { x: hit.x, y: hit.y }
            : { points: hit.points.map((point) => ({ ...point })) },
          id: hit.id
        };
        render();
      }
      return;
    }

    if (tool === 'bucket') {
      floodFill(p);
      return;
    }

    if (tool === 'text') {
      const text = window.prompt('Text to add to the whiteboard:');
      if (text?.trim()) push({ ...baseObject('text'), points: [p], text: text.trim().slice(0, 200) });
      return;
    }

    drawing = true;
    if (tool === 'pen' || tool === 'highlighter' || tool === 'eraser') {
      const props = baseObject(tool === 'highlighter' ? 'highlighter' : tool === 'eraser' ? 'eraser' : 'freehand');
      if (tool === 'highlighter') { props.opacity = 0.32; props.strokeWidth = style.strokeWidth * 3; }
      if (tool === 'eraser') { props.color = '#ffffff'; props.strokeWidth = style.strokeWidth * 4; }
      current = { ...props, points: [p] };
    } else {
      current = { ...baseObject(tool), points: [p, p] };
    }
    render();
  }

  function onPointerMove(event) {
    if (!drawing || !current) return;
    const p = pos(event);
    if (drag?.mode === 'move') {
      const obj = objects.find((item) => item.id === drag.id);
      const original = drag.original;
      if (obj) {
        if (obj.type === 'image') {
          obj.x = original.x;
          obj.y = original.y;
        } else {
          obj.points = original.points.map((point) => ({ ...point }));
        }
        translateObject(obj, p.x - drag.start.x, p.y - drag.start.y);
      }
    } else if (drag?.mode === 'resize') {
      const obj = objects.find((item) => item.id === drag.id);
      if (obj) {
        const box = drag.box;
        const next = { ...box };
        if (drag.handle.includes('e')) next.w = Math.max(20, p.x - box.x);
        if (drag.handle.includes('s')) next.h = Math.max(20, p.y - box.y);
        if (drag.handle.includes('w')) { next.x = Math.min(p.x, box.x + box.w - 20); next.w = box.x + box.w - next.x; }
        if (drag.handle.includes('n')) { next.y = Math.min(p.y, box.y + box.h - 20); next.h = box.y + box.h - next.y; }
        scaleObject(obj, box, next);
      }
    } else if (current.type === 'freehand' || current.type === 'highlighter' || current.type === 'eraser') {
      current.points.push(p);
    } else if (current.points.length === 2) {
      current.points[1] = p;
    }
    render();
  }

  function onPointerUp(event) {
    try { canvas.releasePointerCapture?.(pointerId); } catch { /* synthetic events */ }
    pointerId = null;
    if (drag) {
      if (drag.mode === 'move' || drag.mode === 'resize') emit();
      drag = null;
      render();
      return;
    }
    if (!drawing) return;
    const p = pos(event);
    if (current?.type === 'freehand' || current?.type === 'highlighter' || current?.type === 'eraser') current.points.push(p);
    else if (current?.points?.length === 2) current.points[1] = p;
    drawing = false;
    if (current) {
      if (current.type === 'freehand' && style.smart) push(smartCorrect(current.points, current));
      else if (current.type === 'freehand' || current.type === 'highlighter' || current.type === 'eraser') push(current);
      else if (dist(current.points[0], current.points[1]) > 2) push(current);
    }
    current = null;
    render();
  }

  function floodFill(p) {
    const x = Math.max(0, Math.min(canvas.width - 1, Math.floor(p.x)));
    const y = Math.max(0, Math.min(canvas.height - 1, Math.floor(p.y)));
    render();
    const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const data = image.data;
    const start = (y * canvas.width + x) * 4;
    const target = [data[start], data[start + 1], data[start + 2], data[start + 3]];
    const tolerance = style.tolerance;
    const width = canvas.width;
    const height = canvas.height;
    const visited = new Uint8Array(width * height);
    const stack = new Int32Array(width * height);
    let top = 0;
    let count = 0;
    let minX = x, maxX = x, minY = y, maxY = y;
    stack[top++] = y * width + x;
    visited[y * width + x] = 1;
    const matches = (i) => {
      const j = i * 4;
      return Math.abs(data[j] - target[0]) <= tolerance &&
        Math.abs(data[j + 1] - target[1]) <= tolerance &&
        Math.abs(data[j + 2] - target[2]) <= tolerance &&
        Math.abs(data[j + 3] - target[3]) <= tolerance;
    };
    while (top) {
      const index = stack[--top];
      const px = index % width;
      const py = Math.floor(index / width);
      const offset = index * 4;
      const fill = target[3] < 128 ? [255, 255, 255, 255] : [style.fillColor || style.color, '', ''];
      if (typeof fill[0] === 'string') {
        const hex = fill[0].replace('#', '');
        const full = hex.length === 3 ? hex.split('').map((c) => c + c).join('') : hex;
        const rgb = [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16));
        data[offset] = rgb[0]; data[offset + 1] = rgb[1]; data[offset + 2] = rgb[2]; data[offset + 3] = 255;
      } else {
        data[offset] = fill[0]; data[offset + 1] = fill[1]; data[offset + 2] = fill[2]; data[offset + 3] = fill[3];
      }
      count++;
      minX = Math.min(minX, px); maxX = Math.max(maxX, px); minY = Math.min(minY, py); maxY = Math.max(maxY, py);
      const neighbours = [
        px > 0 ? index - 1 : -1,
        px < width - 1 ? index + 1 : -1,
        py > 0 ? index - width : -1,
        py < height - 1 ? index + width : -1
      ];
      for (const next of neighbours) {
        if (next >= 0 && !visited[next] && matches(next)) { visited[next] = 1; stack[top++] = next; }
      }
    }
    if (!count) return;
    ctx.putImageData(image, 0, 0);
    const cropX = Math.max(0, minX - 1);
    const cropY = Math.max(0, minY - 1);
    const cropW = Math.min(width - cropX, maxX - cropX + 2);
    const cropH = Math.min(height - cropY, maxY - cropY + 2);
    const patch = document.createElement('canvas');
    patch.width = cropW; patch.height = cropH;
    patch.getContext('2d').drawImage(canvas, cropX, cropY, cropW, cropH, 0, 0, cropW, cropH);
    const obj = {
      id: uid(),
      type: 'image',
      x: cropX, y: cropY, w: cropW, h: cropH,
      dataUrl: patch.toDataURL('image/png')
    };
    loadImage(obj.dataUrl).then((image) => { obj._image = image; render(); }).catch(() => {});
    push(obj);
  }

  function loadImage(src) {
    return new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = reject;
      image.src = src;
    });
  }

  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('pointerleave', onPointerUp);
  render();

  function serialize() {
    return {
      objects: objects.map((obj) => {
        const copy = clone(obj);
        delete copy._image;
        return copy;
      }),
      selectedId
    };
  }

  async function restore(data) {
    const raw = Array.isArray(data) ? data : data?.objects || data?.strokes || [];
    objects = raw.map((obj) => obj.type === 'image' && obj.dataUrl
      ? { ...clone(obj), _image: null }
      : clone(obj));
    await Promise.all(objects.filter((obj) => obj.dataUrl).map(async (obj) => {
      try { obj._image = await loadImage(obj.dataUrl); } catch { /* ignore */ }
    }));
    redoStack = [];
    selectedId = null;
    render();
  }

  return {
    setTool(next) { tool = next || 'pen'; selectedId = null; render(); syncState(); },
    setStyle(patch = {}) { style = { ...style, ...patch }; render(); },
    getTool: () => tool,
    serialize,
    restore,
    undo() {
      if (!objects.length) return;
      redoStack.push(objects.pop());
      selectedId = null;
      render(); emit(); syncState();
    },
    redo() {
      if (!redoStack.length) return;
      objects.push(redoStack.pop());
      render(); emit(); syncState();
    },
    clear() { if (!objects.length) return; objects = []; redoStack = []; selectedId = null; render(); emit(); syncState(); },
    deleteSelected() {
      if (!selectedId) return;
      objects = objects.filter((obj) => obj.id !== selectedId);
      selectedId = null; render(); emit(); syncState();
    },
    duplicateSelected() {
      const obj = selected();
      if (!obj) return;
      const copy = clone(obj);
      copy.id = uid();
      translateObject(copy, 24, 24);
      delete copy._image;
      if (copy.dataUrl) loadImage(copy.dataUrl).then((image) => { copy._image = image; render(); }).catch(() => {});
      objects.push(copy);
      selectedId = copy.id;
      render(); emit(); syncState();
    },
    bringForward() {
      const index = objects.findIndex((obj) => obj.id === selectedId);
      if (index < 0 || index >= objects.length - 1) return;
      const [obj] = objects.splice(index, 1);
      objects.push(obj);
      render(); emit(); syncState();
    },
    sendBackward() {
      const index = objects.findIndex((obj) => obj.id === selectedId);
      if (index <= 0) return;
      const [obj] = objects.splice(index, 1);
      objects.unshift(obj);
      render(); emit(); syncState();
    },
    select(id) { selectedId = objects.some((obj) => obj.id === id) ? id : null; render(); syncState(); },
    clearSelection() { selectedId = null; render(); syncState(); },
    toDataURL() { render(); return canvas.toDataURL('image/png'); },
    canUndo: () => objects.length > 0, // current implementation can undo any appended object
    canRedo: () => redoStack.length > 0,
    hasSelection: () => Boolean(selectedId),
    setOnChange(fn) { onChange = fn; },
    setOnSync(fn) { onSync = fn || null; syncState(); },
    destroy() {
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('pointerleave', onPointerUp);
    }
  };
}
