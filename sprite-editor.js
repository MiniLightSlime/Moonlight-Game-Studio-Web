(() => {
  'use strict';
  const core = window.MoonlightStudio;
  if (!core) return;
  const $ = id => document.getElementById(id);
  const MAX_DIMENSION = 256;
  const MAX_SOURCE_IMAGE_PIXELS = 12000000;
  const MAX_SOURCE_IMAGE_DIMENSION = 8192;
  const HISTORY_LIMIT = 30;
  const palette = [
    // Neutrals
    '#111827', '#374151', '#6B7280', '#9CA3AF', '#D1D5DB', '#F3F4F6', '#FFFFFF', '#000000',
    // Warm: earth, reds, oranges and golds
    '#4C241D', '#8F3B2E', '#D45A43', '#F08A4B', '#F6B94A', '#F7D778', '#F4E7B2', '#8A633B',
    // Nature: greens and teals
    '#203B32', '#356B4B', '#5B9B57', '#A6C96A', '#D6E6A5', '#176B68', '#269C91', '#8BD3C7',
    // Cool: blues, indigo and violet
    '#203B70', '#315FA8', '#5795D1', '#A9D2F2', '#373B78', '#6257A5', '#9A83D6', '#D6B8E8'
  ];
  const state = {
    width: 32, height: 32, zoom: 12, autoFit: true, tool: 'pencil', color: '#F3F4F6',
    brush: 1, background: 'checkerboard', showPixelGrid: false, mirror: false, dirty: false, sourcePath: null, savedPath: null,
    undo: [], redo: []
  };
  const canvas = $('pixelCanvas');
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const planeCanvas = $('pixelPlaneCanvas');
  const planeCtx = planeCanvas.getContext('2d');
  const gridCanvas = $('pixelGridCanvas');
  const gridCtx = gridCanvas.getContext('2d');
  const hoverOutline = $('pixelHoverOutline');
  let hoveredPoint = null;
  let drawing = false;
  let strokeStart = null;
  let lastPoint = null;
  let strokeBefore = null;
  let selection = null;
  let selectionAction = null;
  let selectionAnchor = null;
  let selectionOrigin = null;
  let selectionSource = null;
  let selectionBefore = null;
  let selectionScaleHandle = null;
  let selectionAnimationFrame = null;
  let selectionDashOffset = 0;

  function calculateFitZoom(availableWidth, availableHeight, width, height) {
    if (![availableWidth, availableHeight, width, height].every(Number.isFinite) ||
        availableWidth <= 0 || availableHeight <= 0 || width < 1 || height < 1) return 1;
    return Math.max(1, Math.floor(Math.min(availableWidth / width, availableHeight / height)));
  }
  function fitCanvasToViewport() {
    const viewport = $('pixelCanvasViewport');
    if (!viewport) return false;
    const style = window.getComputedStyle(viewport);
    const padding = name => Number.parseFloat(style[name]) || 0;
    const availableWidth = viewport.clientWidth - padding('paddingLeft') - padding('paddingRight') - 2;
    const availableHeight = viewport.clientHeight - padding('paddingTop') - padding('paddingBottom') - 2;
    if (availableWidth <= 0 || availableHeight <= 0) return false;
    state.zoom = calculateFitZoom(availableWidth, availableHeight, state.width, state.height);
    return true;
  }
  function fitCanvas() {
    state.autoFit = true;
    if (!fitCanvasToViewport()) setStatus('Canvas will fit when the editor is visible');
    updateCanvasDisplay();
  }
  function zoomCanvas(amount) {
    if (state.autoFit) fitCanvasToViewport();
    state.autoFit = false;
    state.zoom = Math.max(1, Math.min(128, state.zoom + amount));
    updateCanvasDisplay();
  }
  function setStatus(message) { $('pixelStatus').textContent = message; }
  function captureSnapshot() {
    return { width: state.width, height: state.height, image: ctx.getImageData(0, 0, state.width, state.height) };
  }
  function snapshotsMatch(a, b) {
    if (!a || !b || a.width !== b.width || a.height !== b.height) return false;
    const left = a.image.data;
    const right = b.image.data;
    if (left.length !== right.length) return false;
    for (let i = 0; i < left.length; i++) if (left[i] !== right[i]) return false;
    return true;
  }
  function checkerboardMetrics(zoom) {
    const squareSize = Math.max(1, zoom * 2);
    return { squareSize, patternSize: squareSize * 2 };
  }
  function positionHoverOutline() {
    hoverOutline.style.left = (hoveredPoint.x * state.zoom) + 'px';
    hoverOutline.style.top = (hoveredPoint.y * state.zoom) + 'px';
    hoverOutline.style.width = state.zoom + 'px';
    hoverOutline.style.height = state.zoom + 'px';
    hoverOutline.style.borderWidth = Math.max(1, Math.min(2, state.zoom / 6)) + 'px';
  }
  function setHoveredPoint(point) {
    if (!point) {
      if (!hoveredPoint) return;
      hoveredPoint = null;
      hoverOutline.style.display = 'none';
      $('pixelCoords').textContent = 'X: — · Y: —';
      return;
    }
    if (hoveredPoint && hoveredPoint.x === point.x && hoveredPoint.y === point.y) return;
    hoveredPoint = { x: point.x, y: point.y };
    positionHoverOutline();
    hoverOutline.style.display = 'block';
    $('pixelCoords').textContent = 'X: ' + point.x + ' · Y: ' + point.y;
  }
  function isInsideCanvas(event) {
    const rect = canvas.getBoundingClientRect();
    return event.clientX >= rect.left && event.clientX < rect.right &&
      event.clientY >= rect.top && event.clientY < rect.bottom;
  }
  function updateCanvasDisplay() {
    if (state.autoFit) fitCanvasToViewport();
    const cssWidth = state.width * state.zoom;
    const cssHeight = state.height * state.zoom;
    const checkerboard = checkerboardMetrics(state.zoom);
    const wrap = $('pixelCanvasWrap');
    canvas.style.width = cssWidth + 'px';
    canvas.style.height = cssHeight + 'px';
    gridCanvas.style.width = cssWidth + 'px';
    gridCanvas.style.height = cssHeight + 'px';
    planeCanvas.style.width = cssWidth + 'px';
    planeCanvas.style.height = cssHeight + 'px';
    wrap.style.width = cssWidth + 'px';
    wrap.style.height = cssHeight + 'px';
    wrap.style.backgroundSize = checkerboard.patternSize + 'px ' + checkerboard.patternSize + 'px';
    wrap.style.backgroundPosition = '0 0, ' + checkerboard.squareSize + 'px ' + checkerboard.squareSize + 'px';
    wrap.classList.toggle('isometric-background', state.background === 'isometric');
    if (hoveredPoint) positionHoverOutline();
    $('pixelCanvasInfo').textContent = state.width + ' × ' + state.height + ' px';
    $('pixelWidth').value = state.width;
    $('pixelHeight').value = state.height;
    $('pixelZoomLabel').textContent = state.autoFit ? 'Fit · ' + state.zoom + '×' : state.zoom + '×';
    drawGrid();
    drawIsometricPlane();
  }
  function setCanvasDimensions(width, height) {
    setHoveredPoint(null);
    state.width = width;
    state.height = height;
    canvas.width = width;
    canvas.height = height;
    gridCanvas.width = width;
    gridCanvas.height = height;
    planeCanvas.width = width;
    planeCanvas.height = height;
    ctx.imageSmoothingEnabled = false;
    planeCtx.imageSmoothingEnabled = false;
    gridCtx.imageSmoothingEnabled = false;
    updateCanvasDisplay();
  }
  function drawIsometricPlane() {
    planeCtx.clearRect(0, 0, state.width, state.height);
    if (state.background !== 'isometric') return;
    // Use a high-contrast, two-pass guide so the 2:1 plane remains legible
    // over both light and dark sprite pixels at every zoom level.
    const verticalStep = Math.max(1, Math.min(state.width / 4, state.height / 2));
    const halfWidth = state.width / 2;
    const drawLines = (color, lineWidth) => {
      planeCtx.beginPath();
      planeCtx.strokeStyle = color;
      planeCtx.lineWidth = lineWidth / state.zoom;
      for (let offset = -halfWidth; offset <= state.height + halfWidth; offset += verticalStep) {
        const startY = offset;
        planeCtx.moveTo(0, startY);
        planeCtx.lineTo(state.width, startY + halfWidth);
        planeCtx.moveTo(0, startY);
        planeCtx.lineTo(state.width, startY - halfWidth);
      }
      planeCtx.stroke();
    };
    drawLines('rgba(255, 255, 255, .96)', 2.6);
    drawLines('rgba(25, 43, 64, .92)', 1.25);
  }
  function drawGrid() {
    gridCtx.clearRect(0, 0, state.width, state.height);
    if (state.showPixelGrid && state.zoom >= 4) {
      // One-screen-pixel solid separators keep individual pixels readable.
      gridCtx.save();
      gridCtx.beginPath();
      gridCtx.strokeStyle = 'rgba(18, 34, 52, .48)';
      gridCtx.lineWidth = 1 / state.zoom;
      for (let x = 1; x < state.width; x++) {
        const edge = x + 0.5 / state.zoom;
        gridCtx.moveTo(edge, 0);
        gridCtx.lineTo(edge, state.height);
      }
      for (let y = 1; y < state.height; y++) {
        const edge = y + 0.5 / state.zoom;
        gridCtx.moveTo(0, edge);
        gridCtx.lineTo(state.width, edge);
      }
      gridCtx.stroke();
      gridCtx.restore();
    }
    if (!selection) return;
    gridCtx.save();
    const outlineX = selection.x + 0.5 / state.zoom;
    const outlineY = selection.y + 0.5 / state.zoom;
    const outlineWidth = Math.max(0, selection.width - 1 / state.zoom);
    const outlineHeight = Math.max(0, selection.height - 1 / state.zoom);
    // High-contrast dashed marquee remains visible over light and dark art.
    gridCtx.lineWidth = 2.5 / state.zoom;
    gridCtx.strokeStyle = '#172536';
    gridCtx.setLineDash([3 / state.zoom, 2 / state.zoom]);
    gridCtx.lineDashOffset = selectionDashOffset;
    gridCtx.strokeRect(outlineX, outlineY, outlineWidth, outlineHeight);
    gridCtx.lineWidth = 1.25 / state.zoom;
    gridCtx.strokeStyle = '#ffffff';
    gridCtx.lineDashOffset = selectionDashOffset + 2.5 / state.zoom;
    gridCtx.strokeRect(outlineX, outlineY, outlineWidth, outlineHeight);
    gridCtx.setLineDash([]);
    const handleSize = 5 / state.zoom;
    const half = handleSize / 2;
    const right = selection.x + selection.width - 1;
    const bottom = selection.y + selection.height - 1;
    const middleX = (selection.x + right) / 2;
    const middleY = (selection.y + bottom) / 2;
    const handles = [
      [selection.x, selection.y], [middleX, selection.y], [right, selection.y],
      [right, middleY], [right, bottom], [middleX, bottom],
      [selection.x, bottom], [selection.x, middleY]
    ];
    gridCtx.fillStyle = '#ffffff';
    gridCtx.strokeStyle = '#172536';
    gridCtx.lineWidth = 1 / state.zoom;
    handles.forEach(([x, y]) => {
      gridCtx.fillRect(x - half, y - half, handleSize, handleSize);
      gridCtx.strokeRect(x - half, y - half, handleSize, handleSize);
    });
    gridCtx.restore();
    if (selection && selectionAnimationFrame === null) {
      selectionAnimationFrame = requestAnimationFrame(animateSelectionMarquee);
    }
  }
  function animateSelectionMarquee() {
    selectionAnimationFrame = null;
    if (!selection || !$('pixelEditorModal').classList.contains('open')) return;
    selectionDashOffset = (selectionDashOffset + 0.5) % 5;
    drawGrid();
  }
  function applySnapshot(snapshot) {
    setCanvasDimensions(snapshot.width, snapshot.height);
    ctx.putImageData(snapshot.image, 0, 0);
    drawGrid();
  }
  function updateHistoryButtons() {
    $('pixelUndoBtn').disabled = state.undo.length === 0;
    $('pixelRedoBtn').disabled = state.redo.length === 0;
  }
  function recordChange(before, message) {
    const after = captureSnapshot();
    if (snapshotsMatch(before, after)) return false;
    state.undo.push(before);
    if (state.undo.length > HISTORY_LIMIT) state.undo.shift();
    state.redo.length = 0;
    state.dirty = true;
    updateHistoryButtons();
    setStatus(message || 'Unsaved sprite changes');
    return true;
  }
  function resetHistory() {
    state.undo.length = 0;
    state.redo.length = 0;
    updateHistoryButtons();
  }
  function undo() {
    if (!state.undo.length) return;
    state.redo.push(captureSnapshot());
    applySnapshot(state.undo.pop());
    state.dirty = true;
    updateHistoryButtons();
    setStatus('Undo · unsaved changes');
  }
  function redo() {
    if (!state.redo.length) return;
    state.undo.push(captureSnapshot());
    applySnapshot(state.redo.pop());
    state.dirty = true;
    updateHistoryButtons();
    setStatus('Redo · unsaved changes');
  }
  function updateToolButtons() {
    document.querySelectorAll('[data-pixel-tool]').forEach(button => {
      const selected = button.dataset.pixelTool === state.tool;
      button.classList.toggle('active', selected);
      button.setAttribute('aria-pressed', String(selected));
    });
  }
  function setTool(tool) {
    state.tool = tool;
    canvas.style.cursor = 'crosshair';
    updateToolButtons();
    setStatus(tool.charAt(0).toUpperCase() + tool.slice(1) + ' tool selected');
  }
  function setColor(color) {
    state.color = color.toLowerCase();
    $('pixelColor').value = state.color;
    $('pixelColorValue').textContent = state.color.toUpperCase();
    $('pixelCurrentColorSwatch').style.backgroundColor = state.color;
  }
  function renderPalette() {
    const container = $('pixelPalette');
    container.replaceChildren();
    palette.forEach(color => {
      const swatch = document.createElement('button');
      swatch.type = 'button';
      swatch.className = 'pixel-swatch';
      swatch.style.backgroundColor = color;
      swatch.title = color.toUpperCase();
      swatch.setAttribute('aria-label', 'Select color ' + color);
      swatch.addEventListener('click', () => setColor(color));
      container.append(swatch);
    });
    setColor(state.color);
  }
  function setPointColor(x, y, color) {
    if (x < 0 || y < 0 || x >= state.width || y >= state.height) return;
    // An active marquee constrains all brush-based edits to its selected pixels.
    if (selection && !pointInSelection({ x, y }, selection)) return;
    if (color === null) ctx.clearRect(x, y, 1, 1);
    else { ctx.fillStyle = color; ctx.fillRect(x, y, 1, 1); }
  }
  function paintPixel(x, y, color) {
    const offset = Math.floor((state.brush - 1) / 2);
    for (let by = 0; by < state.brush; by++) {
      for (let bx = 0; bx < state.brush; bx++) {
        const px = x + bx - offset;
        const py = y + by - offset;
        setPointColor(px, py, color);
        if (state.mirror) setPointColor(state.width - 1 - px, py, color);
      }
    }
  }
  function drawLine(from, to, color) {
    let x0 = from.x;
    let y0 = from.y;
    const x1 = to.x;
    const y1 = to.y;
    const dx = Math.abs(x1 - x0);
    const sx = x0 < x1 ? 1 : -1;
    const dy = -Math.abs(y1 - y0);
    const sy = y0 < y1 ? 1 : -1;
    let error = dx + dy;
    while (true) {
      paintPixel(x0, y0, color);
      if (x0 === x1 && y0 === y1) break;
      const twice = 2 * error;
      if (twice >= dy) { error += dy; x0 += sx; }
      if (twice <= dx) { error += dx; y0 += sy; }
    }
  }
  function drawRectangle(from, to, color) {
    const left = Math.min(from.x, to.x);
    const right = Math.max(from.x, to.x);
    const top = Math.min(from.y, to.y);
    const bottom = Math.max(from.y, to.y);
    drawLine({ x: left, y: top }, { x: right, y: top }, color);
    if (bottom !== top) drawLine({ x: left, y: bottom }, { x: right, y: bottom }, color);
    if (bottom - top > 1) {
      drawLine({ x: left, y: top + 1 }, { x: left, y: bottom - 1 }, color);
      if (right !== left) drawLine({ x: right, y: top + 1 }, { x: right, y: bottom - 1 }, color);
    }
  }
  function hexToRgba(hex) {
    const value = hex.replace('#', '');
    return [parseInt(value.slice(0, 2), 16), parseInt(value.slice(2, 4), 16), parseInt(value.slice(4, 6), 16), 255];
  }
  function fillArea(x, y, color) {
    if (selection && !pointInSelection({ x, y }, selection)) return;
    const image = ctx.getImageData(0, 0, state.width, state.height);
    const data = image.data;
    const start = (y * state.width + x) * 4;
    const target = [data[start], data[start + 1], data[start + 2], data[start + 3]];
    const replacement = hexToRgba(color);
    if (target.every((value, index) => value === replacement[index])) return;
    const queue = new Int32Array(state.width * state.height);
    let head = 0;
    let tail = 0;
    function enqueue(index) {
      const px = index % state.width;
      const py = Math.floor(index / state.width);
      if (selection && !pointInSelection({ x: px, y: py }, selection)) return;
      const offset = index * 4;
      if (data[offset] !== target[0] || data[offset + 1] !== target[1] ||
          data[offset + 2] !== target[2] || data[offset + 3] !== target[3]) return;
      data[offset] = replacement[0];
      data[offset + 1] = replacement[1];
      data[offset + 2] = replacement[2];
      data[offset + 3] = replacement[3];
      queue[tail++] = index;
    }
    enqueue(y * state.width + x);
    while (head < tail) {
      const index = queue[head++];
      const px = index % state.width;
      const py = Math.floor(index / state.width);
      if (px > 0) enqueue(index - 1);
      if (px < state.width - 1) enqueue(index + 1);
      if (py > 0) enqueue(index - state.width);
      if (py < state.height - 1) enqueue(index + state.width);
    }
    ctx.putImageData(image, 0, 0);
  }
  function canvasPoint(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(state.width - 1, Math.floor((event.clientX - rect.left) * state.width / rect.width))),
      y: Math.max(0, Math.min(state.height - 1, Math.floor((event.clientY - rect.top) * state.height / rect.height)))
    };
  }
  function finishStroke(message) {
    if (!drawing) return;
    drawing = false;
    if (strokeBefore) recordChange(strokeBefore, message);
    strokeBefore = null;
    strokeStart = null;
    lastPoint = null;
    drawGrid();
  }
  function cancelStroke() {
    if (selectionAction) {
      if (selectionBefore && selectionAction !== 'marquee') applySnapshot(selectionBefore);
      selectionAction = null;
      selectionScaleHandle = null;
      selectionAnchor = null;
      selectionOrigin = null;
      selectionSource = null;
      selectionBefore = null;
      drawing = false;
      drawGrid();
      return;
    }
    if (!drawing) return;
    drawing = false;
    if (strokeBefore) applySnapshot(strokeBefore);
    strokeBefore = null;
    strokeStart = null;
    lastPoint = null;
    drawGrid();
  }
  function normalizeSelection(a, b) {
    const x = Math.min(a.x, b.x);
    const y = Math.min(a.y, b.y);
    return { x, y, width: Math.abs(a.x - b.x) + 1, height: Math.abs(a.y - b.y) + 1 };
  }
  function pointInSelection(point, rect) {
    return !!rect && point.x >= rect.x && point.y >= rect.y &&
      point.x < rect.x + rect.width && point.y < rect.y + rect.height;
  }
  function selectionHandleHit(point) {
    if (!selection) return null;
    const right = selection.x + selection.width - 1;
    const bottom = selection.y + selection.height - 1;
    const middleX = selection.x + Math.floor((selection.width - 1) / 2);
    const middleY = selection.y + Math.floor((selection.height - 1) / 2);
    const handles = [
      ['nw', selection.x, selection.y], ['n', middleX, selection.y], ['ne', right, selection.y],
      ['e', right, middleY], ['se', right, bottom], ['s', middleX, bottom],
      ['sw', selection.x, bottom], ['w', selection.x, middleY]
    ];
    const tolerance = Math.max(1, Math.ceil(3 / state.zoom));
    const hit = handles.find(([, x, y]) =>
      Math.abs(point.x - x) <= tolerance && Math.abs(point.y - y) <= tolerance);
    return hit ? hit[0] : null;
  }
  function beginSelectionAction(point, event) {
    selectionBefore = captureSnapshot();
    const handle = selectionHandleHit(point);
    if (handle) {
      selectionAction = 'scale';
      selectionScaleHandle = handle;
      selectionSource = ctx.getImageData(selection.x, selection.y, selection.width, selection.height);
      selectionOrigin = { x: selection.x, y: selection.y };
      const right = selection.x + selection.width - 1;
      const bottom = selection.y + selection.height - 1;
      selectionAnchor = {
        x: handle.includes('w') ? right : handle.includes('e') ? selection.x : null,
        y: handle.includes('n') ? bottom : handle.includes('s') ? selection.y : null
      };
      if (selectionAnchor.x === null) selectionAnchor.x = selection.x;
      if (selectionAnchor.y === null) selectionAnchor.y = selection.y;
    } else if (pointInSelection(point, selection)) {
      selectionAction = 'move';
      selectionSource = ctx.getImageData(selection.x, selection.y, selection.width, selection.height);
      selectionAnchor = { x: point.x - selection.x, y: point.y - selection.y };
      selectionOrigin = { x: selection.x, y: selection.y };
    } else {
      selectionAction = 'marquee';
      selectionAnchor = point;
      selectionOrigin = null;
      selection = { x: point.x, y: point.y, width: 1, height: 1 };
      selectionSource = null;
      drawGrid();
    }
    drawing = true;
    if (canvas.setPointerCapture) canvas.setPointerCapture(event.pointerId);
    setStatus(selectionAction === 'scale' ? 'Drag a selection handle to resize' :
      selectionAction === 'move' ? 'Drag inside the selection to move it' : 'Drag to select an area');
  }
  function renderSelectionPreview(point) {
    if (!selectionAction || !selectionAnchor) return;
    if (selectionAction === 'marquee') {
      selection = normalizeSelection(selectionAnchor, point);
      drawGrid();
      return;
    }
    applySnapshot(selectionBefore);
    if (selectionAction === 'move') {
      selection = {
        x: Math.max(0, Math.min(state.width - selectionSource.width, point.x - selectionAnchor.x)),
        y: Math.max(0, Math.min(state.height - selectionSource.height, point.y - selectionAnchor.y)),
        width: selectionSource.width, height: selectionSource.height
      };
    } else {
      const old = selectionBefore;
      const original = {
        x: selectionOrigin.x, y: selectionOrigin.y,
        width: selectionSource.width, height: selectionSource.height
      };
      const right = original.x + original.width - 1;
      const bottom = original.y + original.height - 1;
      let left = original.x, top = original.y, nextRight = right, nextBottom = bottom;
      if (selectionScaleHandle.includes('w')) left = Math.min(right, point.x);
      else if (selectionScaleHandle.includes('e')) nextRight = Math.max(original.x, point.x);
      if (selectionScaleHandle.includes('n')) top = Math.min(bottom, point.y);
      else if (selectionScaleHandle.includes('s')) nextBottom = Math.max(original.y, point.y);
      left = Math.max(0, Math.min(state.width - 1, left));
      top = Math.max(0, Math.min(state.height - 1, top));
      nextRight = Math.max(left, Math.min(state.width - 1, nextRight));
      nextBottom = Math.max(top, Math.min(state.height - 1, nextBottom));
      selection = { x: left, y: top, width: nextRight - left + 1, height: nextBottom - top + 1 };
    }
    ctx.putImageData(selectionBefore.image, 0, 0);
    ctx.clearRect(selectionOrigin.x, selectionOrigin.y, selectionSource.width, selectionSource.height);
    const temp = document.createElement('canvas');
    temp.width = selectionSource.width;
    temp.height = selectionSource.height;
    const tempCtx = temp.getContext('2d');
    tempCtx.putImageData(selectionSource, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(temp, selection.x, selection.y, selection.width, selection.height);
    drawGrid();
  }
  function deselect() {
    if (!selection) return;
    selection = null;
    drawGrid();
    setStatus('Selection cleared');
  }
  function selectAll() {
    selection = { x: 0, y: 0, width: state.width, height: state.height };
    setTool('select');
    drawGrid();
    setStatus('Selected entire sprite');
  }
  function nudgeSelection(dx, dy) {
    if (!selection) return;
    const nextX = Math.max(0, Math.min(state.width - selection.width, selection.x + dx));
    const nextY = Math.max(0, Math.min(state.height - selection.height, selection.y + dy));
    if (nextX === selection.x && nextY === selection.y) return;
    const before = captureSnapshot();
    const pixels = ctx.getImageData(selection.x, selection.y, selection.width, selection.height);
    ctx.clearRect(selection.x, selection.y, selection.width, selection.height);
    ctx.putImageData(pixels, nextX, nextY);
    selection.x = nextX;
    selection.y = nextY;
    recordChange(before, 'Moved selection 1 px');
    drawGrid();
  }
  function deleteSelection() {
    if (!selection) return;
    const before = captureSnapshot();
    ctx.clearRect(selection.x, selection.y, selection.width, selection.height);
    recordChange(before, 'Cleared selected pixels');
    drawGrid();
  }
  function finishSelectionAction() {
    if (!selectionAction) return;
    const action = selectionAction;
    selectionAction = null;
    selectionScaleHandle = null;
    selectionAnchor = null;
    selectionOrigin = null;
    selectionSource = null;
    drawing = false;
    if (action !== 'marquee' && selectionBefore) {
      recordChange(selectionBefore, action === 'move' ? 'Moved selected pixels' : 'Scaled selection with nearest-neighbor pixels');
    } else if (action === 'marquee') {
      setStatus(selection && selection.width > 1 && selection.height > 1
        ? 'Selected ' + selection.width + ' × ' + selection.height + ' px · drag to move, handles to resize'
        : 'Selection created');
    }
    selectionBefore = null;
    drawGrid();
  }
  function handlePointerDown(event) {
    if (event.button !== 0) return;
    event.preventDefault();
    canvas.focus({ preventScroll: true });
    const point = canvasPoint(event);
    setHoveredPoint(point);
    if (state.tool === 'select') {
      beginSelectionAction(point, event);
      return;
    }
    if (state.tool === 'eyedropper') {
      const sample = ctx.getImageData(point.x, point.y, 1, 1).data;
      const hex = sample[3] === 0 ? '#000000' : '#' + Array.from(sample.slice(0, 3), value => value.toString(16).padStart(2, '0')).join('');
      setColor(hex);
      setTool('pencil');
      setStatus('Picked ' + hex.toUpperCase());
      return;
    }
    if (state.tool === 'fill') {
      const before = captureSnapshot();
      fillArea(point.x, point.y, state.color);
      recordChange(before, 'Filled connected area');
      return;
    }
    drawing = true;
    strokeStart = point;
    lastPoint = point;
    strokeBefore = captureSnapshot();
    if (canvas.setPointerCapture) canvas.setPointerCapture(event.pointerId);
    if (state.tool === 'pencil') paintPixel(point.x, point.y, state.color);
    else if (state.tool === 'eraser') paintPixel(point.x, point.y, null);
  }
  function handlePointerMove(event) {
    const inside = isInsideCanvas(event);
    const point = inside ? canvasPoint(event) : null;
    setHoveredPoint(point);
    if (!drawing) {
      if (state.tool === 'select' && point) {
        const handle = selectionHandleHit(point);
        const cursors = { nw: 'nwse-resize', se: 'nwse-resize', ne: 'nesw-resize', sw: 'nesw-resize',
          n: 'ns-resize', s: 'ns-resize', e: 'ew-resize', w: 'ew-resize' };
        canvas.style.cursor = handle ? cursors[handle] : pointInSelection(point, selection) ? 'move' : 'crosshair';
      }
      return;
    }
    event.preventDefault();
    const currentPoint = canvasPoint(event);
    if (state.tool === 'select') {
      renderSelectionPreview(currentPoint);
      return;
    }
    if (state.tool === 'pencil') {
      drawLine(lastPoint, currentPoint, state.color);
      lastPoint = currentPoint;
    } else if (state.tool === 'eraser') {
      drawLine(lastPoint, currentPoint, null);
      lastPoint = currentPoint;
    } else if (state.tool === 'line' || state.tool === 'rectangle') {
      applySnapshot(strokeBefore);
      if (state.tool === 'line') drawLine(strokeStart, currentPoint, state.color);
      else drawRectangle(strokeStart, currentPoint, state.color);
    }
  }
  function handlePointerUp(event) {
    if (!drawing) return;
    setHoveredPoint(isInsideCanvas(event) ? canvasPoint(event) : null);
    const point = canvasPoint(event);
    if (state.tool === 'select') {
      finishSelectionAction();
      return;
    }
    if (state.tool === 'line' || state.tool === 'rectangle') {
      applySnapshot(strokeBefore);
      if (state.tool === 'line') drawLine(strokeStart, point, state.color);
      else drawRectangle(strokeStart, point, state.color);
    }
    finishStroke('Unsaved sprite changes');
  }
  function resizeSprite() {
    const width = Math.max(1, Math.min(MAX_DIMENSION, Number($('pixelWidth').value) || state.width));
    const height = Math.max(1, Math.min(MAX_DIMENSION, Number($('pixelHeight').value) || state.height));
    if (width === state.width && height === state.height) return;
    const before = captureSnapshot();
    const resized = new ImageData(width, height);
    const copyWidth = Math.min(width, state.width);
    const copyHeight = Math.min(height, state.height);
    for (let y = 0; y < copyHeight; y++) {
      const sourceStart = y * state.width * 4;
      const targetStart = y * width * 4;
      resized.data.set(before.image.data.subarray(sourceStart, sourceStart + copyWidth * 4), targetStart);
    }
    setCanvasDimensions(width, height);
    ctx.putImageData(resized, 0, 0);
    recordChange(before, 'Canvas resized to ' + width + ' × ' + height);
  }
  function transformSprite(kind) {
    const before = captureSnapshot();
    const oldWidth = state.width;
    const oldHeight = state.height;
    const nextWidth = kind === 'rotate' ? oldHeight : oldWidth;
    const nextHeight = kind === 'rotate' ? oldWidth : oldHeight;
    const next = new ImageData(nextWidth, nextHeight);
    for (let y = 0; y < oldHeight; y++) {
      for (let x = 0; x < oldWidth; x++) {
        let targetX = x;
        let targetY = y;
        if (kind === 'horizontal') targetX = oldWidth - 1 - x;
        else if (kind === 'vertical') targetY = oldHeight - 1 - y;
        else if (kind === 'rotate') { targetX = oldHeight - 1 - y; targetY = x; }
        const sourceIndex = (y * oldWidth + x) * 4;
        const targetIndex = (targetY * nextWidth + targetX) * 4;
        next.data.set(before.image.data.subarray(sourceIndex, sourceIndex + 4), targetIndex);
      }
    }
    setCanvasDimensions(nextWidth, nextHeight);
    ctx.putImageData(next, 0, 0);
    recordChange(before, kind === 'rotate' ? 'Rotated sprite' : 'Flipped sprite');
  }
  function clearSprite() {
    if (!window.confirm('Clear the entire sprite? This can be undone.')) return;
    const before = captureSnapshot();
    ctx.clearRect(0, 0, state.width, state.height);
    recordChange(before, 'Canvas cleared');
  }
  function safeSpriteName(value) {
    return String(value || 'sprite').trim().replace(/\.[^.]+$/, '').replace(/[^a-z0-9_-]+/gi, '-').replace(/^-+|-+$/g, '').slice(0, 64) || 'sprite';
  }
  function uniqueAssetPath(path) {
    const existing = new Set(core.getFiles().map(file => file.path.toLocaleLowerCase('en-US')));
    const key = value => value.toLocaleLowerCase('en-US');
    if (!existing.has(key(path))) return path;
    const dot = path.lastIndexOf('.');
    const base = dot > path.lastIndexOf('/') ? path.slice(0, dot) : path;
    const suffix = dot > path.lastIndexOf('/') ? path.slice(dot) : '';
    let index = 2;
    while (existing.has(key(base + '-' + index + suffix))) index++;
    return base + '-' + index + suffix;
  }
  async function saveToProject(saveAs = false) {
    const name = safeSpriteName($('pixelSpriteName').value);
    $('pixelSaveBtn').disabled = true;
    $('pixelSaveAsBtn').disabled = true;
    try {
      const data = canvas.toDataURL('image/png');
      let path = saveAs
        ? uniqueAssetPath('sprites/' + name + '.png')
        : state.savedPath || uniqueAssetPath('sprites/' + name + '.png');
      const collision = core.getFiles().find(file =>
        file.path.toLocaleLowerCase('en-US') === path.toLocaleLowerCase('en-US')
      );
      if (collision && (collision.path !== path || !collision.binary)) {
        path = uniqueAssetPath('sprites/' + name + '.png');
      }
      const filename = path.slice(path.lastIndexOf('/') + 1);
      const base64 = data.slice(data.indexOf(',') + 1);
      const byteSize = Math.max(0, Math.floor(base64.length * 3 / 4) - (base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0));
      await core.saveAsset({ path, name: filename, imageData: data, mimeType: 'image/png', byteSize });
      const existing = core.getFiles().find(file => file.path === path);
      if (existing) {
        existing.name = filename;
        existing.content = '';
        existing.binary = true;
        existing.imageData = data;
        existing.mimeType = 'image/png';
        existing.byteSize = byteSize;
        existing.savedContent = '';
      } else {
        core.addFile(filename, '', { path, binary: true, imageData: data, mimeType: 'image/png', byteSize, quiet: true });
      }
      core.syncExternalChanges();
      state.sourcePath = path;
      state.savedPath = path;
      state.dirty = false;
      $('pixelSpriteName').value = name;
      setStatus('Saved to project · ' + path);
      core.showToast('Saved ' + path);
    } catch (error) {
      setStatus(error && error.message ? error.message : 'Could not save this sprite.');
      core.showToast(error && error.message ? error.message : 'Could not save this sprite.', true);
    } finally {
      $('pixelSaveBtn').disabled = false;
      $('pixelSaveAsBtn').disabled = false;
    }
  }

  function downloadPNG() {
    const name = safeSpriteName($('pixelSpriteName').value);
    try {
      const link = document.createElement('a');
      link.href = canvas.toDataURL('image/png');
      link.download = name + '.png';
      document.body.append(link);
      link.click();
      link.remove();
      setStatus('Downloaded ' + name + '.png');
    } catch (error) {
      core.showToast(error && error.message ? error.message : 'Could not export this sprite.', true);
    }
  }
  function resetSprite(width, height) {
    selection = null;
    selectionAction = null;
    state.autoFit = true;
    state.savedPath = null;
    setCanvasDimensions(width, height);
    ctx.clearRect(0, 0, width, height);
    resetHistory();
    state.dirty = false;
    state.sourcePath = null;
    $('pixelSpriteName').value = 'new-sprite';
    setStatus('New transparent ' + width + ' × ' + height + ' sprite');
  }
  function newSprite() {
    if (state.dirty && !window.confirm('Discard the unsaved sprite changes?')) return;
    resetSprite(32, 32);
  }
  function imageFile(file) { return /\.(png|jpe?g|webp|gif|bmp|svg)$/i.test(file.name || ''); }
  function updateAssetSelect() {
    const select = $('pixelAssetSelect');
    const selected = select.value;
    select.replaceChildren();
    const placeholder = document.createElement('option');
    placeholder.value = '';
    placeholder.textContent = 'Choose an image…';
    select.append(placeholder);
    const images = core.getFiles().filter(file => imageFile(file));
    images.forEach(file => {
      const option = document.createElement('option');
      option.value = file.path;
      option.textContent = file.path;
      select.append(option);
    });
    if (images.some(file => file.path === selected)) select.value = selected;
    $('pixelOpenAssetBtn').disabled = images.length === 0;
    $('pixelAssetHint').textContent = images.length
      ? images.length + ' project image' + (images.length === 1 ? '' : 's') + ' available. Opening a PNG lets you edit and overwrite that same file; other formats are imported as a new PNG.'
      : 'Import an image into the project first, or use Import image above.';
  }
  async function sourceForAsset(file) {
    const sources = [];
    const addSource = value => {
      if (typeof value === 'string' && value && !sources.includes(value)) sources.push(value);
    };
    // Prefer the in-memory copy, but keep the durable asset-store copy as a fallback.
    // A stale or partially restored file entry must not hide a valid saved image.
    addSource(file.imageData);
    if (file.binary) {
      const stored = await core.readAsset(file.path);
      addSource(stored?.imageData);
    }
    if (/^data:image\//i.test(file.content || '')) addSource(file.content);
    if (!sources.length && /\.svg$/i.test(file.name) && typeof file.content === 'string') {
      addSource('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(file.content));
    }
    return sources;
  }
  async function assertSafeImageSource(source) {
    const response = await fetch(source);
    if (!response.ok) throw new Error('The image could not be read before decoding.');
    const buffer = await response.arrayBuffer();
    if (buffer.byteLength > 24 * 1024 * 1024) throw new Error('This image is larger than the 24 MB source-image limit.');
    const bytes = new Uint8Array(buffer), view = new DataView(buffer);
    let width = 0, height = 0;
    const ascii = (offset, length) => String.fromCharCode(...bytes.subarray(offset, offset + length));
    if (bytes.length >= 24 && ascii(1, 3) === 'PNG') {
      width = view.getUint32(16, false); height = view.getUint32(20, false);
    } else if (bytes.length >= 10 && (ascii(0, 6) === 'GIF87a' || ascii(0, 6) === 'GIF89a')) {
      width = view.getUint16(6, true); height = view.getUint16(8, true);
    } else if (bytes.length >= 30 && ascii(0, 4) === 'RIFF' && ascii(8, 4) === 'WEBP') {
      const kind = ascii(12, 4);
      if (kind === 'VP8X') {
        width = 1 + bytes[24] + (bytes[25] << 8) + (bytes[26] << 16);
        height = 1 + bytes[27] + (bytes[28] << 8) + (bytes[29] << 16);
      } else if (kind === 'VP8 ') {
        width = view.getUint16(26, true) & 0x3fff; height = view.getUint16(28, true) & 0x3fff;
      } else if (kind === 'VP8L' && bytes.length >= 25 && bytes[20] === 0x2f) {
        width = 1 + (((bytes[22] & 0x3f) << 8) | bytes[21]);
        height = 1 + (((bytes[24] & 0x0f) << 10) | (bytes[23] << 2) | ((bytes[22] & 0xc0) >> 6));
      }
    } else if (bytes.length >= 26 && ascii(0, 2) === 'BM') {
      width = Math.abs(view.getInt32(18, true)); height = Math.abs(view.getInt32(22, true));
    } else if (bytes.length >= 4 && bytes[0] === 0xff && bytes[1] === 0xd8) {
      let offset = 2;
      while (offset + 9 < bytes.length) {
        if (bytes[offset] !== 0xff) { offset++; continue; }
        const marker = bytes[offset + 1]; offset += 2;
        if (marker === 0xd8 || marker === 0xd9 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) continue;
        if (offset + 7 >= bytes.length) break;
        const length = view.getUint16(offset, false);
        if ((marker >= 0xc0 && marker <= 0xc3) || (marker >= 0xc5 && marker <= 0xc7) || (marker >= 0xc9 && marker <= 0xcb) || (marker >= 0xcd && marker <= 0xcf)) {
          height = view.getUint16(offset + 3, false); width = view.getUint16(offset + 5, false); break;
        }
        if (length < 2) break;
        offset += length;
      }
    } else {
      const head = new TextDecoder().decode(bytes.subarray(0, Math.min(bytes.length, 8192)));
      const svg = /<svg\b[^>]*>/i.exec(head)?.[0] || '';
      if (svg) {
        const widthMatch = /\bwidth\s*=\s*["']([0-9.]+)/i.exec(svg);
        const heightMatch = /\bheight\s*=\s*["']([0-9.]+)/i.exec(svg);
        width = Number(widthMatch?.[1]) || 0; height = Number(heightMatch?.[1]) || 0;
        if ((!width || !height) && /\bviewBox\s*=\s*["'][^"']*["']/i.test(svg)) {
          const values = /\bviewBox\s*=\s*["']([^"']+)["']/i.exec(svg)[1].trim().split(/[ ,]+/).map(Number);
          width = width || values[2] || 0; height = height || values[3] || 0;
        }
      }
    }
    if (width && height && (width > MAX_SOURCE_IMAGE_DIMENSION || height > MAX_SOURCE_IMAGE_DIMENSION || width * height > MAX_SOURCE_IMAGE_PIXELS)) {
      throw new Error('This image is too large to decode safely. Use an image under 8,192 px per side and 12 megapixels.');
    }
    return { width, height };
  }
  async function loadImageSource(source, filename, sourcePath) {
    if (!source) throw new Error('The selected image is not available in browser storage.');
    await assertSafeImageSource(source);
    const image = new Image();
    await new Promise((resolve, reject) => {
      image.onload = resolve;
      image.onerror = () => reject(new Error('The image could not be opened.'));
      image.src = source;
    });
    if (!image.naturalWidth || !image.naturalHeight) throw new Error('This image has no usable dimensions.');
    const scale = Math.min(1, MAX_DIMENSION / image.naturalWidth, MAX_DIMENSION / image.naturalHeight);
    const width = Math.max(1, Math.round(image.naturalWidth * scale));
    const height = Math.max(1, Math.round(image.naturalHeight * scale));
    state.autoFit = true;
    state.savedPath = sourcePath && /\.png$/i.test(sourcePath) ? sourcePath : null;
    setCanvasDimensions(width, height);
    ctx.clearRect(0, 0, width, height);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(image, 0, 0, width, height);
    resetHistory();
    state.dirty = false;
    state.sourcePath = sourcePath || null;
    const base = String(filename || 'sprite').replace(/\.[^.]+$/, '');
    $('pixelSpriteName').value = safeSpriteName(base);
    setStatus(scale < 1
      ? 'Imported and scaled to ' + width + ' × ' + height + ' px (maximum 256 px per side)'
      : 'Imported ' + width + ' × ' + height + ' px');
  }
  async function openSelectedAsset() {
    if (state.dirty && !window.confirm('Discard the current sprite edits and open another image?')) return;
    const path = $('pixelAssetSelect').value;
    const file = core.getFiles().find(item => item.path === path);
    if (!file) { setStatus('Choose an image from the project first.'); return; }
    $('pixelOpenAssetBtn').disabled = true;
    try {
      const sources = await sourceForAsset(file);
      if (!sources.length) throw new Error('The selected image is not available in browser storage.');
      let lastError = null;
      for (const source of sources) {
        try {
          await loadImageSource(source, file.name, file.path);
          lastError = null;
          break;
        } catch (error) {
          lastError = error;
        }
      }
      if (lastError) throw lastError;
    } catch (error) {
      core.showToast(error && error.message ? error.message : 'Could not open this image.', true);
      setStatus(error && error.message ? error.message : 'Could not open this image.');
    } finally {
      $('pixelOpenAssetBtn').disabled = false;
    }
  }
  async function importLocalImage(event) {
    if (state.dirty && !window.confirm('Discard the current sprite edits and import another image?')) { event.target.value = ''; return; }
    const file = event.target.files && event.target.files[0];
    if (!file) return;
    const objectUrl = URL.createObjectURL(file);
    try {
      await loadImageSource(objectUrl, file.name, null);
    } catch (error) {
      core.showToast(error && error.message ? error.message : 'Could not import this image.', true);
    } finally {
      URL.revokeObjectURL(objectUrl);
      event.target.value = '';
    }
  }
  function open() {
    core.ready.then(() => {
      updateAssetSelect();
      if (typeof core.openModal !== 'function') {
        core.showToast('The shared dialog manager is unavailable.', true);
        return;
      }
      core.openModal('pixelEditorModal');
      state.autoFit = true;
      requestAnimationFrame(() => {
        updateCanvasDisplay();
        canvas.focus({ preventScroll: true });
      });
    });
  }
  function bind() {
    renderPalette();
    updateToolButtons();
    updateCanvasDisplay();
    document.querySelectorAll('[data-pixel-tool]').forEach(button => {
      button.addEventListener('click', () => setTool(button.dataset.pixelTool));
    });
    $('pixelColor').addEventListener('input', event => setColor(event.target.value));
    $('pixelBrushSize').addEventListener('change', event => {
      state.brush = Math.max(1, Math.min(8, Number(event.target.value) || 1));
      setStatus('Brush size ' + state.brush + ' px');
    });
    $('pixelBackgroundSelect').addEventListener('change', event => {
      state.background = event.target.value;
      updateCanvasDisplay();
      setStatus(state.background === 'isometric' ? 'Isometric plane guide on · 2:1 angle' : 'Checkerboard background selected');
    });
    $('pixelGridToggle').addEventListener('change', event => {
      state.showPixelGrid = event.target.checked;
      drawGrid();
      setStatus(state.showPixelGrid ? 'Pixel grid on · solid separators appear at 4× zoom and above' : 'Pixel grid off');
    });
    $('pixelMirrorToggle').addEventListener('change', event => {
      state.mirror = event.target.checked;
      setStatus(state.mirror ? 'Horizontal mirror drawing on' : 'Mirror drawing off');
    });
    $('pixelUndoBtn').addEventListener('click', undo);
    $('pixelRedoBtn').addEventListener('click', redo);
    $('pixelResizeBtn').addEventListener('click', resizeSprite);
    $('pixelFlipHBtn').addEventListener('click', () => transformSprite('horizontal'));
    $('pixelFlipVBtn').addEventListener('click', () => transformSprite('vertical'));
    $('pixelRotateBtn').addEventListener('click', () => transformSprite('rotate'));
    $('pixelClearBtn').addEventListener('click', clearSprite);
    $('pixelNewBtn').addEventListener('click', newSprite);
    $('pixelImportBtn').addEventListener('click', () => $('pixelLocalImport').click());
    $('pixelLocalImport').addEventListener('change', importLocalImage);
    $('pixelOpenAssetBtn').addEventListener('click', openSelectedAsset);
    $('pixelSaveBtn').addEventListener('click', () => saveToProject());
    $('pixelSaveAsBtn').addEventListener('click', () => saveToProject(true));
    $('pixelDownloadBtn').addEventListener('click', downloadPNG);
    $('pixelZoomFit').addEventListener('click', fitCanvas);
    $('pixelZoomOut').addEventListener('click', () => zoomCanvas(-2));
    $('pixelZoomIn').addEventListener('click', () => zoomCanvas(2));
    $('pixelWidth').addEventListener('keydown', event => { if (event.key === 'Enter') resizeSprite(); });
    $('pixelHeight').addEventListener('keydown', event => { if (event.key === 'Enter') resizeSprite(); });
    canvas.addEventListener('pointerdown', handlePointerDown);
    canvas.addEventListener('pointermove', handlePointerMove);
    canvas.addEventListener('pointerleave', () => setHoveredPoint(null));
    canvas.addEventListener('pointerup', handlePointerUp);
    canvas.addEventListener('pointercancel', cancelStroke);
    canvas.addEventListener('lostpointercapture', cancelStroke);
    if ('ResizeObserver' in window) {
      const observer = new ResizeObserver(() => { if (state.autoFit && $('pixelEditorModal').classList.contains('open')) updateCanvasDisplay(); });
      observer.observe($('pixelCanvasViewport'));
    }
    window.addEventListener('resize', () => { if (state.autoFit && $('pixelEditorModal').classList.contains('open')) updateCanvasDisplay(); });
    document.addEventListener('keydown', event => {
      if (!$('pixelEditorModal').classList.contains('open')) return;
      const key = event.key.toLowerCase();
      const mod = event.ctrlKey || event.metaKey;
      if (mod && key === 's') { event.preventDefault(); event.stopImmediatePropagation(); saveToProject(); return; }
      const target = event.target;
      if (target && /INPUT|SELECT|TEXTAREA/.test(target.tagName)) return;
      if (mod && key === 'z') { event.preventDefault(); event.stopImmediatePropagation(); undo(); return; }
      if (mod && key === 'y') { event.preventDefault(); event.stopImmediatePropagation(); redo(); return; }
      if (mod && key === 'a') { event.preventDefault(); selectAll(); return; }
      if (mod && key === 'd') { event.preventDefault(); deselect(); return; }
      if (selection && state.tool === 'select' && ['arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(key)) {
        event.preventDefault();
        nudgeSelection(key === 'arrowleft' ? -1 : key === 'arrowright' ? 1 : 0,
          key === 'arrowup' ? -1 : key === 'arrowdown' ? 1 : 0);
        return;
      }
      if (key === 'escape') { event.preventDefault(); deselect(); return; }
      if (key === 'delete' || key === 'backspace') { if (selection && state.tool === 'select') { event.preventDefault(); deleteSelection(); return; } }
      if (key === 'b') setTool('pencil');
      else if (key === 'e') setTool('eraser');
      else if (key === 'g') setTool('fill');
      else if (key === 'i') setTool('eyedropper');
      else if (key === 'l') setTool('line');
      else if (key === 'r') setTool('rectangle');
      else if (key === 'm') setTool('select');
      else if (key === '[' || key === ']') {
        event.preventDefault();
        const sizes = [1, 2, 3, 4, 6, 8];
        const current = sizes.indexOf(state.brush);
        state.brush = sizes[Math.max(0, Math.min(sizes.length - 1, current + (key === ']' ? 1 : -1)))];
        $('pixelBrushSize').value = String(state.brush);
        setStatus('Brush size ' + state.brush + ' px');
      }
    });
  }
  window.MoonlightPixelEditor = { open };
  core.ready.then(bind).catch(error => console.error('Pixel sprite editor failed to initialize:', error));
})();