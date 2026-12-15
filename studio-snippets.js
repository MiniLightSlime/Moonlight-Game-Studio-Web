(() => {
  'use strict';
  window.MoonlightStudioSnippets = [
    { id: 'loop', title: 'Game loop with delta time', category: 'Core', description: 'A stable animation loop that uses delta time for frame-rate independent movement.', code: [
      'let previousTime = 0;',
      'function gameLoop(timestamp) {',
      '  const deltaTime = Math.min((timestamp - previousTime) / 1000 || 0, 0.05);',
      '  previousTime = timestamp;',
      '  update(deltaTime);',
      '  render();',
      '  requestAnimationFrame(gameLoop);',
      '}',
      'requestAnimationFrame(gameLoop);'
    ].join('\n') },
    { id: 'keyboard', title: 'Keyboard input map', category: 'Input', description: 'Track held keys without repeating keydown logic in every update.', code: [
      'const input = new Set();',
      "window.addEventListener('keydown', event => input.add(event.key.toLowerCase()));",
      "window.addEventListener('keyup', event => input.delete(event.key.toLowerCase()));",
      "window.addEventListener('blur', () => input.clear());",
      "const isDown = key => input.has(key.toLowerCase());",
      "// Example: const moving = isDown('a') || isDown('arrowleft');"
    ].join('\n') },
    { id: 'collision', title: 'Rectangle collision', category: 'Physics', description: 'Axis-aligned bounding-box overlap test for simple 2D games.', code: [
      'function rectanglesOverlap(a, b) {',
      '  return a.x < b.x + b.width &&',
      '    a.x + a.width > b.x &&',
      '    a.y < b.y + b.height &&',
      '    a.y + a.height > b.y;',
      '}'
    ].join('\n') },
    { id: 'save', title: 'Save and load game state', category: 'Systems', description: 'Persist a small game state in localStorage with safe parsing.', code: [
      "const SAVE_KEY = 'my-game-save-v1';",
      'function saveGame(state) {',
      '  try { localStorage.setItem(SAVE_KEY, JSON.stringify(state)); }',
      "  catch (error) { console.warn('Could not save game', error); }",
      '}',
      'function loadGame(defaultState) {',
      '  try { return { ...defaultState, ...JSON.parse(localStorage.getItem(SAVE_KEY) || \'{}\') }; }',
      '  catch { return { ...defaultState }; }',
      '}'
    ].join('\n') },
    { id: 'canvas', title: 'High-DPI canvas setup', category: 'Rendering', description: 'Keep a canvas crisp on high-density screens while drawing in CSS pixels.', code: [
      'function resizeCanvas(canvas, context, width, height) {',
      '  const dpr = Math.min(window.devicePixelRatio || 1, 2);',
      '  canvas.width = Math.round(width * dpr);',
      '  canvas.height = Math.round(height * dpr);',
      "  canvas.style.width = width + 'px';",
      "  canvas.style.height = height + 'px';",
      '  context.setTransform(dpr, 0, 0, dpr, 0, 0);',
      '}'
    ].join('\n') },
    { id: 'scenes', title: 'Simple scene manager', category: 'Systems', description: 'Switch between named game scenes with enter and update hooks.', code: [
      'const scenes = new Map();',
      'let currentScene = null;',
      'function registerScene(name, scene) { scenes.set(name, scene); }',
      'function changeScene(name) {',
      '  const next = scenes.get(name);',
      "  if (!next) throw new Error('Unknown scene: ' + name);",
      '  currentScene?.exit?.();',
      '  currentScene = next;',
      '  currentScene.enter?.();',
      '}',
      '// In your game loop: currentScene?.update?.(deltaTime);'
    ].join('\n') },
    { id: 'pause', title: 'Pause and resume', category: 'Systems', description: 'A small pause state for stopping updates while keeping rendering available.', code: [
      'let isPaused = false;',
      "window.addEventListener('keydown', event => { if (event.key.toLowerCase() === 'p') isPaused = !isPaused; });",
      'function gameLoop(deltaTime) {',
      '  if (!isPaused) update(deltaTime);',
      '  render();',
      '}'
    ].join('\n') },
    { id: 'pool', title: 'Reusable object pool', category: 'Performance', description: 'Reuse frequently created objects such as bullets or particles.', code: [
      'function createPool(factory, reset, size = 32) {',
      '  const free = Array.from({ length: size }, factory);',
      '  return {',
      '    acquire() { return free.pop() || factory(); },',
      '    release(item) { reset(item); free.push(item); }',
      '  };',
      '}'
    ].join('\n') },
    { id: 'audio', title: 'Simple sound effects', category: 'Audio', description: 'Play short audio files from your project with a small helper.', code: [
      'const sounds = new Map();',
      'function registerSound(name, url) {',
      '  const audio = new Audio(url);',
      '  sounds.set(name, audio);',
      '}',
      'function playSound(name, volume = 1) {',
      '  const original = sounds.get(name);',
      '  if (!original) return;',
      '  const sound = original.cloneNode();',
      '  sound.volume = Math.max(0, Math.min(1, volume));',
      '  sound.play().catch(error => console.warn(\'Audio playback was blocked\', error));',
      '}'
    ].join('\n') },
    { id: 'touch', title: 'Pointer and touch input', category: 'Input', description: 'Use Pointer Events for mouse, pen, and touch with one handler.', code: [
      "const surface = document.querySelector('#game');",
      "surface.addEventListener('pointerdown', event => {",
      '  const bounds = surface.getBoundingClientRect();',
      '  const x = event.clientX - bounds.left;',
      '  const y = event.clientY - bounds.top;',
      '  console.log(\'Pointer at\', x, y);',
      '});'
    ].join('\n') },
    { id: 'tilemap', title: 'Grid tile lookup', category: 'Worlds', description: 'Convert world coordinates to a tile and read a simple tilemap.', code: [
      'const tileSize = 32;',
      'const map = [',
      "  '11111111',",
      "  '10000001',",
      "  '10200001',",
      "  '10000001',",
      "  '11111111'",
      '];',
      'function tileAt(x, y) {',
      '  const column = Math.floor(x / tileSize);',
      '  const row = Math.floor(y / tileSize);',
      '  return map[row]?.[column] ?? null;',
      '}'
    ].join('\n') },
    { id: 'particles', title: 'Basic particle burst', category: 'Effects', description: 'Create and update lightweight particles for impact or pickup effects.', code: [
      'const particles = [];',
      'function burst(x, y, amount = 16) {',
      '  for (let i = 0; i < amount; i++) {',
      '    const angle = Math.random() * Math.PI * 2;',
      '    const speed = 50 + Math.random() * 180;',
      '    particles.push({ x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, life: 0.6 });',
      '  }',
      '}',
      'function updateParticles(dt) {',
      '  for (let i = particles.length - 1; i >= 0; i--) {',
      '    const p = particles[i]; p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt;',
      '    if (p.life <= 0) particles.splice(i, 1);',
      '  }',
      '}'
    ].join('\n') }
    ,
    { id: 'gamepad', title: 'Gamepad input', category: 'Input', description: 'Read a connected controller using the browser Gamepad API.', code: [
      'function readGamepadInput() {',
      '  const pad = navigator.getGamepads?.()[0];',
      '  if (!pad) return { x: 0, y: 0, confirm: false };',
      '  return { x: pad.axes[0] || 0, y: pad.axes[1] || 0, confirm: !!pad.buttons[0]?.pressed };',
      '}'
    ].join('\n') },
    { id: 'camera', title: '2D follow camera', category: 'Rendering', description: 'Keep a target centered while clamping the camera to world bounds.', code: [
      'const camera = { x: 0, y: 0 };',
      'function followCamera(target, viewWidth, viewHeight, worldWidth, worldHeight) {',
      '  camera.x = Math.max(0, Math.min(worldWidth - viewWidth, target.x - viewWidth / 2));',
      '  camera.y = Math.max(0, Math.min(worldHeight - viewHeight, target.y - viewHeight / 2));',
      '}',
      'function worldToScreen(point) { return { x: point.x - camera.x, y: point.y - camera.y }; }'
    ].join('\n') }
  ];
})();
