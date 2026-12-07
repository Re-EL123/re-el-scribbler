// Lightweight full-canvas drawing engine. Strokes are replayable JSON so
// boards can be saved locally, duplicated, restored, undone and exported.

function cloneStroke(stroke) {
  return JSON.parse(JSON.stringify(stroke));
}

function drawStroke(ctx, stroke) {
  if (!stroke || !Array.isArray(stroke.points)) return;
  const points = stroke.points;
  if (!points.length) return;
  ctx.save();
  ctx.globalAlpha = stroke.opacity ?? 1;
  ctx.strokeStyle = stroke.color || '#111827';
  ctx.fillStyle = stroke.fillColor || stroke.color || '#111827';
  ctx.lineWidth = stroke.strokeWidth || 3;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const type = stroke.type || 'freehand';
  if (type === 'freehand' || type === 'line' || type === 'arrow') {
    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);
    if (type === 'freehand') {
      points.slice(1).forEach((p) => ctx.lineTo(p.x, p.y));
      if (points.length === 1) ctx.lineTo(points[0].x + 0.01, points[0].y + 0.01);
    } else {
      const end = points[1] || points[0];
      ctx.lineTo(end.x, end.y);
      if (type === 'arrow') {
        const start = points[0];
        const angle = Math.atan2(end.y - start.y, end.x - start.x);
        const head = Math.max(10, (stroke.strokeWidth || 3) * 3);
        ctx.moveTo(end.x, end.y);
        ctx.lineTo(end.x - head * Math.cos(angle - Math.PI / 6), end.y - head * Math.sin(angle - Math.PI / 6));
        ctx.moveTo(end.x, end.y);
        ctx.lineTo(end.x - head * Math.cos(angle + Math.PI / 6), end.y - head * Math.sin(angle + Math.PI / 6));
      }
    }
    ctx.stroke();
  } else if (type === 'rect') {
    const a = points[0];
    const b = points[1] || a;
    const x = Math.min(a.x, b.x);
    const y = Math.min(a.y, b.y);
    const w = Math.abs(b.x - a.x);
    const h = Math.abs(b.y - a.y);
    if (stroke.fill) ctx.fillRect(x, y, w, h);
    ctx.strokeRect(x, y, w, h);
  } else if (type === 'ellipse') {
    const a = points[0];
    const b = points[1] || a;
    const x = Math.min(a.x, b.x);
    const y = Math.min(a.y, b.y);
    const w = Math.abs(b.x - a.x);
    const h = Math.abs(b.y - a.y);
    ctx.beginPath();
    ctx.ellipse(x + w / 2, y + h / 2, Math.max(w / 2, 0.01), Math.max(h / 2, 0.01), 0, 0, Math.PI * 2);
    if (stroke.fill) ctx.fill();
    ctx.stroke();
  } else if (type === 'triangle') {
    const a = points[0];
    const b = points[1] || a;
    const x = Math.min(a.x, b.x);
    const y = Math.min(a.y, b.y);
    const w = Math.abs(b.x - a.x);
    const h = Math.abs(b.y - a.y);
    ctx.beginPath();
    ctx.moveTo(x + w / 2, y);
    ctx.lineTo(x + w, y + h);
    ctx.lineTo(x, y + h);
    ctx.closePath();
    if (stroke.fill) ctx.fill();
    ctx.stroke();
  } else if (type === 'text') {
    ctx.font = `${Math.max(16, (stroke.strokeWidth || 3) * 4)}px Inter, sans-serif`;
    ctx.fillStyle = stroke.color || '#111827';
    ctx.fillText(stroke.text || '', points[0].x, points[0].y);
  }
  ctx.restore();
}

export function initDrawing(canvasEl, opts = {}) {
  const canvas = canvasEl;
  const ctx = canvas.getContext('2d');
  let strokes = [];
  let redoStack = [];
  let drawing = false;
  let currentStroke = null;
  let pointerId = null;
  let tool = opts.tool || 'pen';
  let style = {
    color: opts.color || '#111827',
    fillColor: opts.fillColor || '#bae6fd',
    strokeWidth: opts.strokeWidth || 3,
    opacity: opts.opacity ?? 1,
    fill: Boolean(opts.fill)
  };
  let onChange = opts.onChange || null;

  function render() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    strokes.forEach((stroke) => drawStroke(ctx, stroke));
    if (drawing && currentStroke) drawStroke(ctx, currentStroke);
  }

  function emit() { if (onChange) onChange(serialize()); }
  function pos(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (event.clientX - rect.left) * (canvas.width / rect.width),
      y: (event.clientY - rect.top) * (canvas.height / rect.height)
    };
  }
  function baseStroke(type) {
    return {
      type,
      color: style.color,
      fillColor: style.fillColor,
      strokeWidth: style.strokeWidth,
      opacity: style.opacity,
      fill: style.fill
    };
  }
  function makeStroke(at) {
    if (tool === 'highlighter') {
      return { ...baseStroke('freehand'), opacity: 0.32, strokeWidth: style.strokeWidth * 3, points: [at] };
    }
    if (tool === 'eraser') {
      return { ...baseStroke('freehand'), color: '#ffffff', strokeWidth: style.strokeWidth * 4, points: [at] };
    }
    if (tool === 'pen') return { ...baseStroke('freehand'), points: [at] };
    const shapes = ['line', 'arrow', 'rect', 'ellipse', 'triangle'];
    if (shapes.includes(tool)) return { ...baseStroke(tool), points: [at, at] };
    return { ...baseStroke('freehand'), points: [at] };
  }
  function strokeLength(stroke) {
    const [a, b] = stroke.points;
    return a && b ? Math.hypot(b.x - a.x, b.y - a.y) : 99;
  }

  function onPointerDown(event) {
    if (event.button !== 0) return;
    event.preventDefault();
    drawing = true;
    pointerId = event.pointerId;
    canvas.setPointerCapture?.(event.pointerId);
    currentStroke = makeStroke(pos(event));
    render();
  }
  function onPointerMove(event) {
    if (!drawing || !currentStroke) return;
    event.preventDefault();
    const at = pos(event);
    if (currentStroke.type === 'freehand') currentStroke.points.push(at);
    else if (currentStroke.points.length === 2) currentStroke.points[1] = at;
    render();
  }
  function onPointerUp(event) {
    if (!drawing) return;
    event.preventDefault();
    const at = pos(event);
    if (currentStroke?.type === 'freehand') currentStroke.points.push(at);
    else if (currentStroke?.points?.length === 2) currentStroke.points[1] = at;
    drawing = false;
    canvas.releasePointerCapture?.(pointerId);
    pointerId = null;
    if (currentStroke) {
      if (currentStroke.type !== 'freehand' && strokeLength(currentStroke) > 1) strokes.push(currentStroke);
      else if (currentStroke.type === 'freehand' && currentStroke.points.length) strokes.push(currentStroke);
      redoStack = [];
      emit();
    }
    currentStroke = null;
    render();
  }

  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('pointerleave', onPointerUp);
  render();

  function serialize() { return { strokes: cloneStroke(strokes) }; }

  return {
    setTool(nextTool) { tool = nextTool || 'pen'; },
    setStyle(patch = {}) { style = { ...style, ...patch }; },
    serialize,
    restore(data) {
      strokes = Array.isArray(data) ? cloneStroke(data) : cloneStroke(data?.strokes || []);
      redoStack = [];
      render();
    },
    undo() {
      if (!strokes.length) return;
      redoStack.push(strokes.pop());
      render();
      emit();
    },
    redo() {
      if (!redoStack.length) return;
      strokes.push(redoStack.pop());
      render();
      emit();
    },
    clear() {
      if (!strokes.length) return;
      strokes = [];
      redoStack = [];
      render();
      emit();
    },
    toDataURL() { render(); return canvas.toDataURL('image/png'); },
    canUndo: () => strokes.length > 0,
    canRedo: () => redoStack.length > 0,
    setOnChange(fn) { onChange = fn; },
    destroy() {
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('pointerleave', onPointerUp);
    }
  };
}
