(() => {
  'use strict';
  const core = window.MoonlightStudio;
  if (!core) return;
  const $ = id => document.getElementById(id);
  const PROJECT_KEY = 'moonlight-game-studio-project-meta-v1';
  const project = { name: 'Untitled Game', width: 1280, height: 720, startFile: 'index.html', template: 'blank' };
  const scene = { width: 1280, height: 720, background: '#101827', objects: [] };
  let selectedSceneId = null;
  let sceneDrag = null;
  let selectedAssetId = null;
  let selectedSnippetId = null;
  let diagnostics = [];
  const imageCache = new Map();
  const ext = name => (String(name).split('.').pop() || '').toLowerCase();
  const allFiles = () => core.getFiles();
  const assets = () => allFiles().filter(file => file.binary || /\.svg$/i.test(file.name));
  const safeSlug = value => String(value || 'moonlight-game').trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'moonlight-game';
  function safeProjectPath(value) {
    const normalized = String(value || '').replace(/\\/g, '/');
    if (!normalized || normalized.startsWith('/') || /^[a-z]:/i.test(normalized) || normalized.includes(String.fromCharCode(0))) return null;
    const parts = normalized.split('/').filter(part => part && part !== '.');
    if (!parts.length || parts.some(part => part === '..')) return null;
    return parts.join('/');
  }
  const escapeHTML = value => String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  const show = id => {
    const modal = $(id);
    if (!modal) return;
    modal.classList.add('open');
    modal.setAttribute('aria-hidden', 'false');
    const focusable = modal.querySelector('input,select,button,textarea');
    if (focusable) setTimeout(() => focusable.focus(), 30);
  };
  const hide = id => {
    const modal = $(id);
    if (!modal) return;
    modal.classList.remove('open');
    modal.setAttribute('aria-hidden', 'true');
  };
  const download = (blob, filename) => {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2500);
  };
  function saveProjectMeta() {
    try { localStorage.setItem(PROJECT_KEY, JSON.stringify(project)); } catch {}
    updateProjectUI();
  }
  function loadProjectMeta() {
    try {
      const saved = JSON.parse(localStorage.getItem(PROJECT_KEY) || 'null');
      if (saved && typeof saved === 'object') {
        if (typeof saved.name === 'string') project.name = saved.name.slice(0, 80);
        if (Number.isFinite(saved.width)) project.width = Math.max(320, Math.min(7680, saved.width));
        if (Number.isFinite(saved.height)) project.height = Math.max(240, Math.min(4320, saved.height));
        if (typeof saved.startFile === 'string') project.startFile = saved.startFile;
        if (typeof saved.template === 'string') project.template = saved.template;
      }
    } catch {}
    $('projectName').value = project.name;
    $('projectWidth').value = project.width;
    $('projectHeight').value = project.height;
    $('projectTemplate').value = project.template;
    updateProjectUI();
  }
  function updateProjectUI() {
    const files = allFiles();
    const binaryCount = assets().length;
    const dirtyCount = files.filter(file => !file.binary && file.content !== file.savedContent).length;
    $('projectSummary').textContent = project.name + ' · ' + files.length + ' files';
    $('projectFileCount').textContent = files.length;
    $('projectAssetCount').textContent = binaryCount;
    $('projectDirtyCount').textContent = dirtyCount;
    const select = $('projectStartFile');
    const current = project.startFile;
    select.replaceChildren();
    const htmlFiles = files.filter(file => !file.binary && /\.html?$/i.test(file.name));
    if (!htmlFiles.length) {
      const option = document.createElement('option');
      option.value = '';
      option.textContent = 'No HTML file yet';
      select.append(option);
    } else {
      htmlFiles.forEach(file => {
        const option = document.createElement('option');
        option.value = file.path;
        option.textContent = file.path;
        select.append(option);
      });
    }
    select.value = htmlFiles.some(file => file.path === current) ? current : (htmlFiles[0]?.path || '');
    project.startFile = select.value;
    if ($('buildSummary')) {
      $('buildSummary').replaceChildren();
      [
        files.length + ' project files',
        binaryCount + ' imported assets',
        project.width + ' × ' + project.height + ' design size',
        dirtyCount ? dirtyCount + ' unsaved source files' : 'No unsaved source files'
      ].forEach(label => {
        const span = document.createElement('span');
        span.textContent = label;
        $('buildSummary').append(span);
      });
    }
  }
  function markProjectSaved() {
    allFiles().forEach(file => { if (!file.binary) file.savedContent = file.content; });
    core.syncExternalChanges();
    updateProjectUI();
  }
  function projectData() {
    return {
      format: 'moonlight-game-studio-project',
      formatVersion: 1,
      project: Object.assign({}, project),
      files: allFiles().map(file => ({
        name: file.name,
        path: file.path,
        binary: !!file.binary,
        content: file.binary ? undefined : file.content,
        imageData: file.binary ? file.imageData : undefined,
        mimeType: file.binary ? file.mimeType : undefined,
        byteSize: file.binary ? file.byteSize : undefined
      }))
    };
  }
  async function saveProject() {
    const payload = projectData();
    for (const item of payload.files) {
      if (item.binary && !item.imageData) {
        const stored = await core.readAsset(item.path).catch(() => null);
        if (stored?.imageData) item.imageData = stored.imageData;
        else { core.showToast('Could not retrieve asset data for ' + item.path + '. Re-import that asset before saving.', true); return; }
      }
    }
    const text = JSON.stringify(payload, null, 2);
    const filename = safeSlug(project.name) + '.mgsp';
    const blob = new Blob([text], { type: 'application/json' });
    let saved = false;
    if ('showSaveFilePicker' in window) {
      try {
        const handle = await window.showSaveFilePicker({
          suggestedName: filename,
          types: [{ description: 'Moonlight Game Studio project', accept: { 'application/json': ['.mgsp'] } }]
        });
        const stream = await handle.createWritable();
        await stream.write(blob);
        await stream.close();
        saved = true;
      } catch (error) {
        if (error && error.name === 'AbortError') return;
      }
    }
    if (!saved) download(blob, filename);
    markProjectSaved();
    saveProjectMeta();
    core.showToast('Project saved as ' + filename);
  }
  async function importProjectObject(data) {
    if (!data || data.format !== 'moonlight-game-studio-project' || data.formatVersion !== 1 || !Array.isArray(data.files)) {
      throw new Error('This is not a supported Moonlight Game Studio project file.');
    }
    if (data.files.length > 1500) throw new Error('The project contains too many files to open safely.');
    const clean = [];
    for (const item of data.files) {
      if (!item || typeof item.path !== 'string' || typeof item.name !== 'string') continue;
      const safePath = safeProjectPath(item.path);
      if (!safePath) throw new Error('The project contains an unsafe file path: ' + item.path);
      if (clean.some(existing => existing.path === safePath)) throw new Error('The project contains duplicate file paths: ' + safePath);
      if (item.binary) {
        if (typeof item.imageData !== 'string' || !item.imageData.startsWith('data:')) continue;
        if (item.imageData.length > 45 * 1024 * 1024) throw new Error('An asset is too large to import in this browser.');
        clean.push({ name: item.name, path: safePath, binary: true, imageData: item.imageData, mimeType: item.mimeType || '', byteSize: Number(item.byteSize) || 0 });
      } else if (typeof item.content === 'string') {
        if (item.content.length > 12 * 1024 * 1024) throw new Error(item.name + ' is too large to import as a text file.');
        clean.push({ name: item.name, path: safePath, binary: false, content: item.content });
      }
    }
    if (!clean.length) throw new Error('The project file does not contain any usable files.');
    if (allFiles().length && !confirm('Replace the current project? Files and unsaved edits in this workspace will be removed.')) return;
    await core.clearFiles();
    selectedAssetId = null; imageCache.clear();
    for (const item of clean) {
      if (item.binary) {
        core.addFile(item.name, '', { path: item.path, binary: true, imageData: item.imageData, mimeType: item.mimeType, byteSize: item.byteSize, quiet: true });
        await core.saveAsset({ path: item.path, name: item.name, imageData: item.imageData, mimeType: item.mimeType, byteSize: item.byteSize }).catch(() => {});
      } else {
        core.addFile(item.name, item.content, { path: item.path, quiet: true });
      }
    }
    const incoming = data.project || {};
    project.name = typeof incoming.name === 'string' ? incoming.name.slice(0, 80) : 'Imported Game';
    project.width = Math.max(320, Math.min(7680, Number(incoming.width) || 1280));
    project.height = Math.max(240, Math.min(4320, Number(incoming.height) || 720));
    project.template = typeof incoming.template === 'string' ? incoming.template : 'blank';
    project.startFile = typeof incoming.startFile === 'string' ? incoming.startFile : 'index.html';
    $('projectName').value = project.name;
    $('projectWidth').value = project.width;
    $('projectHeight').value = project.height;
    $('projectTemplate').value = project.template;
    saveProjectMeta();
    core.syncExternalChanges();
    const start = allFiles().find(file => file.path === project.startFile) || allFiles().find(file => !file.binary && /\.html?$/i.test(file.name));
    if (start) core.activate(start.id);
    markProjectSaved();
    core.showToast('Opened ' + project.name);
    hide('projectModal');
  }
  async function openProjectFile(file) {
    try {
      const text = await file.text();
      await importProjectObject(JSON.parse(text));
    } catch (error) {
      core.showToast(error?.message || 'Could not open project file', true);
    }
  }
  function makeTemplateFiles(id, title) {
    const page = [
      '<!doctype html>',
      '<html lang="en">',
      '<head>',
      '  <meta charset="utf-8">',
      '  <meta name="viewport" content="width=device-width, initial-scale=1">',
      '  <meta name="theme-color" content="#101827">',
      '  <title>' + escapeHTML(title) + '</title>',
      '  <link rel="stylesheet" href="style.css">',
      '  <script src="game.js" defer></script>',
      '</head>',
      '<body>',
      '  <main id="game-root"></main>',
      '</body>',
      '</html>'
    ].join('\n');
    const templates = {
      blank: {
        html: page,
        css: [
          ':root { color-scheme: dark; font-family: system-ui, sans-serif; background: #101827; color: #edf4ff; }',
          '* { box-sizing: border-box; }',
          'body { margin: 0; min-height: 100vh; display: grid; place-items: center; }',
          '#game-root { width: min(900px, calc(100% - 32px)); min-height: 420px; padding: 32px; border: 1px solid #334c68; border-radius: 18px; background: #17263a; }'
        ].join('\n'),
        js: [
          "'use strict';",
          "const root = document.querySelector('#game-root');",
          "root.innerHTML = '<h1>My game</h1><p>Start building here.</p>';",
          "// Add your game systems in this file."
        ].join('\n')
      },
      clicker: {
        html: [
          '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>' + escapeHTML(title) + '</title><link rel="stylesheet" href="style.css"><script src="game.js" defer></script></head>',
          '<body><main class="game"><p class="eyebrow">IDLE GAME STARTER</p><h1>' + escapeHTML(title) + '</h1><div class="currency" id="currency">0</div><p class="muted">coins</p><button class="big-click" id="clickButton">Collect</button><section class="shop"><h2>Upgrades</h2><button id="powerUpgrade">Stronger clicks <span>Cost: 25</span></button><button id="autoUpgrade">Auto collector <span>Cost: 100</span></button></section><p class="muted" id="message">Your progress saves in this browser.</p></main></body></html>'
        ].join('\n'),
        css: [
          '* { box-sizing: border-box; } body { margin: 0; min-height: 100vh; display: grid; place-items: center; padding: 24px; color: #eaf2ff; background: radial-gradient(circle at top, #1b3c5c, #08111d 65%); font-family: system-ui, sans-serif; }',
          '.game { width: min(520px, 100%); padding: 30px; border: 1px solid #3a6383; border-radius: 20px; background: #101e30; text-align: center; box-shadow: 0 20px 60px #0007; }',
          '.eyebrow, .muted { color: #8eaec7; font-size: .8rem; letter-spacing: .1em; } h1 { margin: 8px 0 22px; } .currency { color: #a9dcff; font-size: 3.5rem; font-weight: 800; font-variant-numeric: tabular-nums; }',
          'button { width: 100%; margin: 7px 0; padding: 14px; border: 1px solid #4a83aa; border-radius: 10px; background: #1c4565; color: white; font: inherit; cursor: pointer; } button:hover { background: #28648d; } .big-click { min-height: 74px; font-size: 1.25rem; font-weight: 800; background: linear-gradient(135deg, #236b9d, #183a5b); }',
          '.shop { margin-top: 28px; text-align: left; } .shop h2 { font-size: 1rem; } .shop button { display: flex; justify-content: space-between; } .shop span { color: #b4d5ec; }'
        ].join('\n'),
        js: [
          "'use strict';",
          "const saveKey = 'moonlight-clicker-save-v1';",
          "const state = { coins: 0, power: 1, auto: 0 };",
          "const costs = { power: 25, auto: 100 };",
          "const currency = document.querySelector('#currency');",
          "function render() { currency.textContent = Math.floor(state.coins).toLocaleString(); document.querySelector('#powerUpgrade span').textContent = 'Cost: ' + costs.power; document.querySelector('#autoUpgrade span').textContent = 'Cost: ' + costs.auto; }",
          "function save() { try { localStorage.setItem(saveKey, JSON.stringify(state)); } catch (error) { console.warn('Save unavailable', error); } }",
          "try { Object.assign(state, JSON.parse(localStorage.getItem(saveKey) || '{}')); } catch {}",
          "document.querySelector('#clickButton').addEventListener('click', () => { state.coins += state.power; render(); save(); });",
          "document.querySelector('#powerUpgrade').addEventListener('click', () => { if (state.coins < costs.power) return; state.coins -= costs.power; state.power += 1; costs.power = Math.ceil(costs.power * 1.65); render(); save(); });",
          "document.querySelector('#autoUpgrade').addEventListener('click', () => { if (state.coins < costs.auto) return; state.coins -= costs.auto; state.auto += 1; costs.auto = Math.ceil(costs.auto * 1.8); render(); save(); });",
          "setInterval(() => { if (state.auto) { state.coins += state.auto; render(); save(); } }, 1000);",
          "render();"
        ].join('\n')
      },
      platformer: {
        html: [
          '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>' + escapeHTML(title) + '</title><link rel="stylesheet" href="style.css"><script src="game.js" defer></script></head>',
          '<body><main><h1>' + escapeHTML(title) + '</h1><canvas id="game" width="960" height="540" aria-label="Platform game"></canvas><p>Move: A / D or arrow keys · Jump: W, Space, or Up</p></main></body></html>'
        ].join('\n'),
        css: [
          '* { box-sizing: border-box; } body { margin: 0; min-height: 100vh; display: grid; place-items: center; padding: 20px; background: #101827; color: #eaf3ff; font-family: system-ui, sans-serif; } main { width: min(960px, 100%); text-align: center; } h1 { margin: 0 0 12px; } canvas { display: block; width: 100%; height: auto; border: 1px solid #4d789b; border-radius: 12px; background: #9bd8f4; } p { color: #9fb7cb; font-size: .85rem; }'
        ].join('\n'),
        js: [
          "'use strict';",
          "const canvas = document.querySelector('#game'); const ctx = canvas.getContext('2d');",
          "const keys = new Set(); const player = { x: 70, y: 390, w: 32, h: 42, vx: 0, vy: 0, grounded: false };",
          "const platforms = [{ x: 0, y: 500, w: 960, h: 40 }, { x: 180, y: 410, w: 150, h: 18 }, { x: 420, y: 335, w: 160, h: 18 }, { x: 690, y: 265, w: 150, h: 18 }];",
          "window.addEventListener('keydown', event => { keys.add(event.key.toLowerCase()); if ([' ', 'arrowup', 'arrowleft', 'arrowright'].includes(event.key.toLowerCase())) event.preventDefault(); });",
          "window.addEventListener('keyup', event => keys.delete(event.key.toLowerCase())); window.addEventListener('blur', () => keys.clear());",
          "function overlaps(a, b) { return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y; }",
          "function update(dt) { const left = keys.has('a') || keys.has('arrowleft'); const right = keys.has('d') || keys.has('arrowright'); player.vx = (right ? 260 : 0) - (left ? 260 : 0); if ((keys.has(' ') || keys.has('w') || keys.has('arrowup')) && player.grounded) { player.vy = -590; player.grounded = false; } player.vy += 1450 * dt; player.x = Math.max(0, Math.min(canvas.width - player.w, player.x + player.vx * dt)); const oldBottom = player.y + player.h; player.y += player.vy * dt; player.grounded = false; for (const p of platforms) if (player.vy >= 0 && oldBottom <= p.y && overlaps(player, p)) { player.y = p.y - player.h; player.vy = 0; player.grounded = true; } if (player.y > canvas.height) { player.x = 70; player.y = 390; player.vy = 0; } }",
          "function draw() { ctx.clearRect(0, 0, canvas.width, canvas.height); const sky = ctx.createLinearGradient(0, 0, 0, canvas.height); sky.addColorStop(0, '#78c8ef'); sky.addColorStop(1, '#e0f6ff'); ctx.fillStyle = sky; ctx.fillRect(0, 0, canvas.width, canvas.height); ctx.fillStyle = '#347b54'; for (const p of platforms) ctx.fillRect(p.x, p.y, p.w, p.h); ctx.fillStyle = '#f3a64a'; ctx.fillRect(player.x, player.y, player.w, player.h); }",
          "let last = 0; function loop(time) { const dt = Math.min((time - last) / 1000 || 0, 0.033); last = time; update(dt); draw(); requestAnimationFrame(loop); } requestAnimationFrame(loop);"
        ].join('\n')
      },
      topdown: {
        html: [
          '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>' + escapeHTML(title) + '</title><link rel="stylesheet" href="style.css"><script src="game.js" defer></script></head>',
          '<body><main><h1>' + escapeHTML(title) + '</h1><canvas id="game" width="800" height="480" aria-label="Top-down adventure"></canvas><p>Move with WASD or arrow keys. Collect the glowing crystals.</p><strong id="score">Crystals: 0</strong></main></body></html>'
        ].join('\n'),
        css: [
          '* { box-sizing: border-box; } body { margin: 0; min-height: 100vh; display: grid; place-items: center; padding: 18px; background: #101827; color: #eaf3ff; font-family: system-ui, sans-serif; } main { width: min(800px, 100%); text-align: center; } canvas { display: block; width: 100%; height: auto; border: 1px solid #476c89; border-radius: 10px; background: #182b32; } p { color: #9db4c9; }'
        ].join('\n'),
        js: [
          "'use strict';",
          "const canvas = document.querySelector('#game'); const ctx = canvas.getContext('2d'); const tile = 40;",
          "const map = ['####################', '#..............#...#', '#..##...........#..#', '#........##........#', '#..................#', '#..#...............#', '#..#....####.......#', '#..................#', '#......#...........#', '#..............#...#', '#..................#', '####################'];",
          "const player = { x: 80, y: 80, size: 24, speed: 190 }; const keys = new Set(); let score = 0;",
          "let crystals = [{ x: 300, y: 100 }, { x: 620, y: 220 }, { x: 460, y: 420 }, { x: 140, y: 360 }];",
          "window.addEventListener('keydown', event => keys.add(event.key.toLowerCase())); window.addEventListener('keyup', event => keys.delete(event.key.toLowerCase())); window.addEventListener('blur', () => keys.clear());",
          "function blocked(x, y) { const col = Math.floor(x / tile); const row = Math.floor(y / tile); return !map[row] || map[row][col] === '#'; }",
          "function update(dt) { let dx = (keys.has('d') || keys.has('arrowright') ? 1 : 0) - (keys.has('a') || keys.has('arrowleft') ? 1 : 0); let dy = (keys.has('s') || keys.has('arrowdown') ? 1 : 0) - (keys.has('w') || keys.has('arrowup') ? 1 : 0); const length = Math.hypot(dx, dy) || 1; dx /= length; dy /= length; const nx = player.x + dx * player.speed * dt; const ny = player.y + dy * player.speed * dt; if (!blocked(nx, player.y) && !blocked(nx + player.size, player.y + player.size)) player.x = nx; if (!blocked(player.x, ny) && !blocked(player.x + player.size, ny + player.size)) player.y = ny; crystals = crystals.filter(c => { if (Math.hypot(player.x + 12 - c.x, player.y + 12 - c.y) < 22) { score++; document.querySelector('#score').textContent = 'Crystals: ' + score; return false; } return true; }); }",
          "function draw() { ctx.fillStyle = '#203d36'; ctx.fillRect(0, 0, canvas.width, canvas.height); map.forEach((row, y) => [...row].forEach((cell, x) => { if (cell === '#') { ctx.fillStyle = '#456b61'; ctx.fillRect(x * tile, y * tile, tile, tile); ctx.strokeStyle = '#29463e'; ctx.strokeRect(x * tile, y * tile, tile, tile); } else { ctx.fillStyle = '#294b3d'; ctx.fillRect(x * tile, y * tile, tile, tile); } })); crystals.forEach(c => { ctx.fillStyle = '#72e4ff'; ctx.beginPath(); ctx.arc(c.x, c.y, 9, 0, Math.PI * 2); ctx.fill(); }); ctx.fillStyle = '#f1bd71'; ctx.fillRect(player.x, player.y, player.size, player.size); }",
          "let last = 0; function loop(time) { const dt = Math.min((time - last) / 1000 || 0, 0.04); last = time; update(dt); draw(); requestAnimationFrame(loop); } requestAnimationFrame(loop);"
        ].join('\n')
      },
      puzzle: {
        html: [
          '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>' + escapeHTML(title) + '</title><link rel="stylesheet" href="style.css"><script src="game.js" defer></script></head>',
          '<body><main class="game"><p class="eyebrow">PUZZLE STARTER</p><h1>' + escapeHTML(title) + '</h1><p>Slide the numbered tiles into order. Click a tile next to the empty space.</p><div id="board" class="board"></div><div class="footer"><span id="moves">Moves: 0</span><button id="shuffle">Shuffle</button><span id="message">Arrange 1 to 15</span></div></main></body></html>'
        ].join('\n'),
        css: [
          '* { box-sizing: border-box; } body { margin: 0; min-height: 100vh; display: grid; place-items: center; padding: 20px; background: #101827; color: #edf5ff; font-family: system-ui, sans-serif; } .game { width: min(500px, 100%); padding: 24px; border: 1px solid #36536d; border-radius: 16px; background: #17283b; } h1 { margin: 6px 0; } p { color: #a8bed1; line-height: 1.5; } .eyebrow { font-size: .72rem; letter-spacing: .1em; } .board { display: grid; grid-template-columns: repeat(4, 1fr); gap: 7px; margin: 20px 0; } .tile { aspect-ratio: 1; border: 1px solid #5687ac; border-radius: 8px; background: #285579; color: white; font-size: 1.35rem; font-weight: 800; cursor: pointer; } .tile.empty { border-color: transparent; background: #0c1725; cursor: default; } .footer { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; color: #a8bed1; font-size: .8rem; } .footer button { padding: 8px 13px; border: 1px solid #5687ac; border-radius: 7px; background: #204664; color: white; cursor: pointer; }'
        ].join('\n'),
        js: [
          "'use strict';",
          "const board = document.querySelector('#board'); let tiles = []; let moves = 0;",
          "function solved() { return tiles.every((value, index) => value === (index + 1) % 16); }",
          "function render() { board.replaceChildren(); tiles.forEach((value, index) => { const button = document.createElement('button'); button.className = 'tile' + (value ? '' : ' empty'); button.textContent = value || ''; button.disabled = !value; button.addEventListener('click', () => move(index)); board.append(button); }); document.querySelector('#moves').textContent = 'Moves: ' + moves; if (solved()) document.querySelector('#message').textContent = 'Solved! Nice work.'; }",
          "function move(index) { const empty = tiles.indexOf(0); const row = Math.floor(index / 4); const col = index % 4; const er = Math.floor(empty / 4); const ec = empty % 4; if (Math.abs(row - er) + Math.abs(col - ec) !== 1) return; [tiles[index], tiles[empty]] = [tiles[empty], tiles[index]]; moves++; render(); }",
          "function shuffle() { tiles = Array.from({ length: 16 }, (_, index) => (index + 1) % 16); for (let i = 0; i < 500; i++) { const empty = tiles.indexOf(0); const row = Math.floor(empty / 4); const col = empty % 4; const choices = []; if (row) choices.push(empty - 4); if (row < 3) choices.push(empty + 4); if (col) choices.push(empty - 1); if (col < 3) choices.push(empty + 1); const next = choices[Math.floor(Math.random() * choices.length)]; [tiles[empty], tiles[next]] = [tiles[next], tiles[empty]]; } moves = 0; document.querySelector('#message').textContent = 'Arrange 1 to 15'; render(); }",
          "document.querySelector('#shuffle').addEventListener('click', shuffle); shuffle();"
        ].join('\n')
      },
      visualnovel: {
        html: [
          '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>' + escapeHTML(title) + '</title><link rel="stylesheet" href="style.css"><script src="game.js" defer></script></head>',
          '<body><main class="novel"><div class="scene-art" id="sceneArt">◇</div><section class="dialogue"><p id="speaker">Narrator</p><div id="text" class="story-text"></div><div id="choices" class="choices"></div></section><button id="next" class="next">Continue</button></main></body></html>'
        ].join('\n'),
        css: [
          '* { box-sizing: border-box; } body { margin: 0; min-height: 100vh; display: grid; place-items: center; padding: 18px; background: radial-gradient(circle at top, #29435c, #0b1421 72%); color: #edf4ff; font-family: system-ui, sans-serif; } .novel { width: min(850px, 100%); } .scene-art { display: grid; place-items: center; height: min(42vh, 300px); border: 1px solid #54728e; border-radius: 14px 14px 0 0; background: linear-gradient(135deg, #315b79, #17283b); color: #bce5ff; font-size: 5rem; } .dialogue { padding: 22px; border: 1px solid #405d76; background: #111e2d; } #speaker { margin: 0 0 8px; color: #8ecaff; font-weight: 800; } .story-text { min-height: 65px; line-height: 1.65; } .choices { display: grid; gap: 8px; margin-top: 16px; } .choices button, .next { padding: 11px 14px; border: 1px solid #5683a7; border-radius: 8px; background: #204360; color: white; cursor: pointer; font: inherit; text-align: left; } .next { display: block; width: 100%; margin-top: 10px; text-align: center; }'
        ].join('\n'),
        js: [
          "'use strict';",
          "const story = {",
          "  start: { speaker: 'Narrator', text: 'You wake beneath a quiet blue sky. A small path leads into the forest.', choices: [{ text: 'Follow the path', next: 'forest' }, { text: 'Explore the nearby ruins', next: 'ruins' }] },",
          "  forest: { speaker: 'Mira', text: 'A traveler waves from beside an old lantern. She seems relieved to see you.', choices: [{ text: 'Ask about the lantern', next: 'lantern' }, { text: 'Keep walking', next: 'ending' }] },",
          "  ruins: { speaker: 'Narrator', text: 'The ruins are covered in glowing symbols. One of them responds to your touch.', choices: [{ text: 'Touch the symbol', next: 'lantern' }, { text: 'Leave the ruins', next: 'forest' }] },",
          "  lantern: { speaker: 'Mira', text: 'The lantern is a guide. It only shines for someone willing to help others.', choices: [{ text: 'Offer to help', next: 'ending' }] },",
          "  ending: { speaker: 'Narrator', text: 'Your journey has only just begun. Add more scenes and branches to make this story your own.', choices: [{ text: 'Start again', next: 'start' }] }",
          "};",
          "let current = 'start';",
          "function showScene(id) { current = id; const node = story[id]; document.querySelector('#speaker').textContent = node.speaker; document.querySelector('#text').textContent = node.text; const choices = document.querySelector('#choices'); choices.replaceChildren(); node.choices.forEach(choice => { const button = document.createElement('button'); button.textContent = choice.text; button.addEventListener('click', () => showScene(choice.next)); choices.append(button); }); document.querySelector('#next').hidden = node.choices.length > 0; }",
          "document.querySelector('#next').addEventListener('click', () => showScene('start')); showScene(current);"
        ].join('\n')
      }
    };
    const selected = templates[id] || templates.blank;
    return [
      { name: 'index.html', path: 'index.html', content: selected.html },
      { name: 'style.css', path: 'style.css', content: selected.css },
      { name: 'game.js', path: 'game.js', content: selected.js }
    ];
  }
  async function createProject() {
    const name = $('projectName').value.trim() || 'Untitled Game';
    const width = Math.max(320, Math.min(7680, Number($('projectWidth').value) || 1280));
    const height = Math.max(240, Math.min(4320, Number($('projectHeight').value) || 720));
    const template = $('projectTemplate').value;
    if (allFiles().length && !confirm('Create a new project and replace the current workspace?')) return;
    await core.clearFiles();
    selectedAssetId = null; imageCache.clear();
    Object.assign(project, { name, width, height, template, startFile: 'index.html' });
    makeTemplateFiles(template, name).forEach(file => core.addFile(file.name, file.content, { path: file.path, quiet: true }));
    const start = allFiles().find(file => file.path === 'index.html');
    if (start) core.activate(start.id);
    saveProjectMeta();
    markProjectSaved();
    hide('projectModal');
    core.showToast('Created ' + name + ' · ' + template + ' template');
  }
  function bytesFromDataURL(value) {
    const parts = String(value).split(',', 2);
    if (parts.length !== 2) return new Uint8Array();
    if (/;base64/i.test(parts[0])) {
      const binary = atob(parts[1]);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
      return bytes;
    }
    return new TextEncoder().encode(decodeURIComponent(parts[1]));
  }
  function crc32(bytes) {
    let crc = 0xffffffff;
    for (let i = 0; i < bytes.length; i++) {
      crc ^= bytes[i];
      for (let j = 0; j < 8; j++) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
    }
    return (crc ^ 0xffffffff) >>> 0;
  }
  function zipStored(entries) {
    if (entries.length > 65535) throw new Error('ZIP exports support up to 65,535 files. Remove some files and try again.');
    const encoder = new TextEncoder();
    const localParts = [];
    const centralParts = [];
    let offset = 0;
    const now = new Date();
    const dosTime = (now.getHours() << 11) | (now.getMinutes() << 5) | Math.floor(now.getSeconds() / 2);
    const dosDate = ((Math.max(1980, now.getFullYear()) - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
    const write16 = (view, at, value) => view.setUint16(at, value, true);
    const write32 = (view, at, value) => view.setUint32(at, value >>> 0, true);
    entries.forEach(entry => {
      const name = encoder.encode(entry.name.replace(/\\/g, '/'));
      const data = entry.data instanceof Uint8Array ? entry.data : encoder.encode(String(entry.data));
      if (name.length > 65535) throw new Error('A ZIP filename is too long to export.');
      if (data.length > 0xffffffff || offset + 30 + name.length + data.length > 0xffffffff) throw new Error('This project exceeds the 4 GiB ZIP format limit. Split the project into smaller exports.');
      const checksum = crc32(data);
      const local = new Uint8Array(30 + name.length);
      const lv = new DataView(local.buffer);
      write32(lv, 0, 0x04034b50); write16(lv, 4, 20); write16(lv, 6, 0x0800);
      write16(lv, 8, 0); write16(lv, 10, dosTime); write16(lv, 12, dosDate);
      write32(lv, 14, checksum); write32(lv, 18, data.length); write32(lv, 22, data.length);
      write16(lv, 26, name.length); write16(lv, 28, 0); local.set(name, 30);
      localParts.push(local, data);
      const central = new Uint8Array(46 + name.length);
      const cv = new DataView(central.buffer);
      write32(cv, 0, 0x02014b50); write16(cv, 4, 20); write16(cv, 6, 20);
      write16(cv, 8, 0x0800); write16(cv, 10, 0); write16(cv, 12, dosTime);
      write16(cv, 14, dosDate); write32(cv, 16, checksum); write32(cv, 20, data.length);
      write32(cv, 24, data.length); write16(cv, 28, name.length); write16(cv, 30, 0);
      write16(cv, 32, 0); write16(cv, 34, 0); write16(cv, 36, 0); write32(cv, 38, 0);
      write32(cv, 42, offset); central.set(name, 46);
      centralParts.push(central);
      offset += local.length + data.length;
    });
    const centralSize = centralParts.reduce((sum, part) => sum + part.length, 0);
    if (centralSize > 0xffffffff || offset > 0xffffffff) throw new Error('This project exceeds the 4 GiB ZIP format limit. Split the project into smaller exports.');
    const end = new Uint8Array(22);
    const ev = new DataView(end.buffer);
    ev.setUint32(0, 0x06054b50, true); ev.setUint16(4, 0, true); ev.setUint16(6, 0, true);
    ev.setUint16(8, entries.length, true); ev.setUint16(10, entries.length, true);
    ev.setUint32(12, centralSize, true); ev.setUint32(16, offset, true); ev.setUint16(20, 0, true);
    return new Blob([...localParts, ...centralParts, end], { type: 'application/zip' });
  }
  async function exportZip() {
    try {
      const files = allFiles();
      if (!files.some(file => !file.binary && /\.html?$/i.test(file.name))) {
        core.showToast('Add an HTML starting page before exporting.', true);
        return;
      }
      const entries = [];
      const paths = new Set();
      for (const file of files) {
        const safePath = safeProjectPath(file.path);
        if (!safePath) throw new Error('Cannot export unsafe project path: ' + file.path);
        if (paths.has(safePath)) throw new Error('Duplicate project path cannot be exported: ' + safePath);
        paths.add(safePath);
        if (file.binary) {
          let data = file.imageData;
          if (!data) {
            const stored = await core.readAsset(file.path).catch(() => null);
            data = stored?.imageData || '';
          }
          if (!data) throw new Error('Could not include asset ' + file.path + ' in the ZIP.');
          entries.push({ name: safePath, data: bytesFromDataURL(data) });
        } else {
          entries.push({ name: safePath, data: new TextEncoder().encode(file.content) });
        }
      }
      const manifest = {
        name: project.name,
        width: project.width,
        height: project.height,
        startFile: project.startFile,
        format: 'moonlight-game-studio-web-build',
        formatVersion: 1
      };
      const manifestPath = uniqueProjectPath('moonlight-project.json');
      entries.push({ name: manifestPath, data: new TextEncoder().encode(JSON.stringify(manifest, null, 2)) });
      const blob = zipStored(entries);
      download(blob, safeSlug(project.name) + '-web.zip');
      core.showToast('Exported ' + entries.length + ' files as a web ZIP');
    } catch (error) {
      core.showToast(error?.message || 'Could not create the web ZIP.', true);
    }
  }

  function classifyAsset(file) {
    const extension = ext(file.name);
    if (/^(png|jpe?g|gif|webp|svg|ico|bmp|avif)$/.test(extension)) return 'image';
    if (/^(mp3|wav|ogg|m4a|aac|flac)$/.test(extension)) return 'audio';
    if (/^(mp4|webm|mov)$/.test(extension)) return 'video';
    if (/^(woff2?|ttf|otf|eot)$/.test(extension)) return 'font';
    return 'other';
  }
  function assetSource(file) {
    if (!file) return '';
    if (file.imageData) return file.imageData;
    if (/\.svg$/i.test(file.name) && !file.binary) return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(file.content);
    return '';
  }
  function renderAssetBrowser() {
    const list = $('assetList');
    const query = $('assetSearch').value.trim().toLowerCase();
    const filter = $('assetFilter').value;
    const visible = assets().filter(file => {
      const type = classifyAsset(file);
      return (filter === 'all' || type === filter) && (!query || file.name.toLowerCase().includes(query) || file.path.toLowerCase().includes(query));
    });
    list.replaceChildren();
    $('assetSummary').textContent = assets().length + ' assets in this project';
    visible.forEach(file => {
      const row = document.createElement('div');
      row.className = 'asset-row' + (file.id === selectedAssetId ? ' selected' : '');
      const choose = document.createElement('button');
      choose.type = 'button';
      choose.className = 'asset-row-main';
      choose.style.cssText = 'display:flex;flex-direction:row;align-items:center;gap:10px;min-width:0;flex:1;border:0;background:transparent;color:inherit;text-align:left;cursor:pointer';
      const thumb = document.createElement('span');
      thumb.className = 'asset-thumb';
      const source = assetSource(file);
      if (classifyAsset(file) === 'image' && source) {
        const img = document.createElement('img'); img.src = source; img.alt = ''; thumb.append(img);
      } else {
        thumb.textContent = ext(file.name).toUpperCase().slice(0, 5) || 'FILE';
      }
      const meta = document.createElement('span');
      meta.className = 'asset-row-main';
      const name = document.createElement('strong'); name.textContent = file.name;
      const detail = document.createElement('small'); detail.textContent = file.path + ' · ' + (file.byteSize ? formatSize(file.byteSize) : classifyAsset(file));
      meta.append(name, detail);
      choose.append(thumb, meta);
      choose.addEventListener('click', () => { selectedAssetId = file.id; renderAssetBrowser(); showAssetPreview(file); });
      const remove = document.createElement('button');
      remove.type = 'button'; remove.className = 'asset-delete'; remove.textContent = '×'; remove.title = 'Remove asset'; remove.setAttribute('aria-label', 'Remove ' + file.name);
      remove.addEventListener('click', async () => {
        if (!confirm('Remove ' + file.path + ' from this project?')) return;
        await core.removeFile(file.id);
        if (selectedAssetId === file.id) selectedAssetId = null;
        renderAssetBrowser(); updateProjectUI();
      });
      row.append(choose, remove);
      list.append(row);
    });
    if (!visible.length) {
      const empty = document.createElement('p');
      empty.className = 'muted-copy';
      empty.textContent = query ? 'No assets match this search.' : 'No imported assets yet. Use Import to add images, audio, fonts, and other files.';
      list.append(empty);
    }
  }
  function formatSize(bytes) {
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1048576) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / 1048576).toFixed(2) + ' MB';
  }
  function showAssetPreview(file) {
    const panel = $('assetPreview');
    const details = $('assetDetails');
    panel.replaceChildren();
    details.textContent = file.path + ' · ' + classifyAsset(file).toUpperCase() + ' · ' + (file.byteSize ? formatSize(file.byteSize) : 'text asset');
    const source = assetSource(file);
    const type = classifyAsset(file);
    $('spriteSlicer').hidden = type !== 'image';
    $('spriteSliceInfo').textContent = type === 'image' ? 'Set the grid dimensions, then slice the image.' : 'Choose a sprite sheet image to begin.';
    if (type === 'image' && source) {
      const image = document.createElement('img'); image.src = source; image.alt = file.name; panel.append(image);
    } else if (type === 'audio' && source) {
      const audio = document.createElement('audio'); audio.controls = true; audio.src = source; panel.append(audio);
      const label = document.createElement('strong'); label.textContent = file.name; panel.append(label);
    } else if (type === 'video' && source) {
      const video = document.createElement('video'); video.controls = true; video.src = source; panel.append(video);
    } else if (type === 'font' && source) {
      const style = document.createElement('style');
      style.textContent = '@font-face{font-family:StudioAssetPreview;src:url("' + source.replace(/"/g, '') + '")}';
      panel.append(style);
      const sample = document.createElement('div'); sample.className = 'font-sample'; sample.style.fontFamily = 'StudioAssetPreview,system-ui'; sample.textContent = 'Moonlight Game Studio · Aa Bb 123'; panel.append(sample);
    } else {
      const title = document.createElement('strong'); title.textContent = file.name;
      const hint = document.createElement('span'); hint.textContent = source ? 'This file can be included in your exported project.' : 'This asset is stored with the project and will be included in exports.';
      panel.append(title, hint);
    }
  }
  function openAssetBrowser() {
    renderAssetBrowser();
    if (selectedAssetId) {
      const file = allFiles().find(item => item.id === selectedAssetId);
      if (file) showAssetPreview(file);
    } else {
      $('assetPreview').innerHTML = '<strong>Select an asset</strong><span>Images, audio, and video can be previewed here.</span>';
      $('assetDetails').textContent = '';
      $('spriteSlicer').hidden = true;
    }
    show('assetModal');
  }
  function normalizeLocalPath(raw, basePath) {
    const value = String(raw || '').trim();
    if (!value || /^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/i.test(value)) return null;
    try {
      const base = String(basePath || '');
      const directory = base.includes('/') ? base.slice(0, base.lastIndexOf('/') + 1) : '';
      const url = new URL(value.split(/[?#]/)[0], 'https://moonlight.invalid/' + directory);
      return decodeURIComponent(url.pathname.replace(/^\/+/, ''));
    } catch { return null; }
  }
  function runDiagnostics() {
    const issues = [];
    const files = allFiles();
    const add = (level, file, line, message) => issues.push({ level, path: file?.path || '', fileId: file?.id || null, line: line || 1, message });
    const byPath = new Map(files.map(file => [file.path.replace(/^\/+/, ''), file]));
    const lineAt = (source, index) => source.slice(0, index).split('\n').length;
    if (!files.some(file => !file.binary && /\.html?$/i.test(file.name))) {
      add('error', null, 1, 'This project has no HTML page to run.');
    }
    if (!byPath.has('index.html')) add('warning', null, 1, 'No index.html was found at the project root. Many static hosts expect one.');
    if (project.startFile && !byPath.has(project.startFile.replace(/^\/+/, ''))) add('error', null, 1, 'The selected starting page is missing: ' + project.startFile);
    files.forEach(file => {
      if (file.binary) return;
      const source = file.content || '';
      if (source.length > 3 * 1024 * 1024) add('warning', file, 1, 'This text file is over 3 MB and may slow down browser editing.');
      if (/\.html?$/i.test(file.name)) {
        core.lintHTML(source).forEach(issue => add('error', file, issue.line, issue.msg));
        if (!/<title\b[^>]*>[\s\S]*?<\/title>/i.test(source)) add('warning', file, 1, 'This page has no document title.');
        if (!/<meta\b[^>]*name\s*=\s*['"]viewport['"]/i.test(source)) add('warning', file, 1, 'Add a viewport meta tag for better mobile sizing.');
        const ids = new Map();
        const idPattern = /\bid\s*=\s*(['"])(.*?)\1/gi;
        let idMatch;
        while ((idMatch = idPattern.exec(source))) {
          const value = idMatch[2];
          if (ids.has(value)) add('warning', file, lineAt(source, idMatch.index), 'Duplicate HTML id: ' + value);
          else ids.set(value, true);
        }
        const refs = /<(?:img|script|link|audio|video|source|iframe|track|object)\b[^>]*?\b(?:src|href|poster|data)\s*=\s*(['"])(.*?)\1/gi;
        let ref;
        while ((ref = refs.exec(source))) {
          const path = normalizeLocalPath(ref[2], file.path);
          if (path && !byPath.has(path)) add('error', file, lineAt(source, ref.index), 'Missing local file reference: ' + ref[2]);
        }
      }
      if (/\.css$/i.test(file.name)) {
        const refs = /url\(\s*(['"]?)(.*?)\1\s*\)/gi;
        let ref;
        while ((ref = refs.exec(source))) {
          const path = normalizeLocalPath(ref[2], file.path);
          if (path && !byPath.has(path)) add('error', file, lineAt(source, ref.index), 'Missing CSS asset: ' + ref[2]);
        }
        const imports = /@import\s+(?:url\(\s*)?(['"])(.*?)\1/gi;
        while ((ref = imports.exec(source))) {
          const path = normalizeLocalPath(ref[2], file.path);
          if (path && !byPath.has(path)) add('error', file, lineAt(source, ref.index), 'Missing CSS import: ' + ref[2]);
        }
      }
      if (/\.m?js$/i.test(file.name)) {
        const refs = /(?:from\s*|import\s*\(|import\s+|fetch\s*\()\s*(['"])(\.{1,2}\/[^'"]+)\1/g;
        let ref;
        while ((ref = refs.exec(source))) {
          const path = normalizeLocalPath(ref[2], file.path);
          if (path && !byPath.has(path)) add('error', file, lineAt(source, ref.index), 'Missing JavaScript dependency: ' + ref[2]);
        }
      }
    });
    diagnostics = issues.sort((a, b) => ({ error: 0, warning: 1, info: 2 }[a.level] - { error: 0, warning: 1, info: 2 }[b.level]));
    renderDiagnostics();
    return diagnostics;
  }
  function renderDiagnostics() {
    const errors = diagnostics.filter(item => item.level === 'error').length;
    const warnings = diagnostics.filter(item => item.level === 'warning').length;
    $('diagnosticsCounts').textContent = errors + ' errors · ' + warnings + ' warnings';
    $('diagnosticsSummary').textContent = diagnostics.length ? 'Review the findings below. Select an item to jump to its source.' : 'No issues found.';
    const list = $('diagnosticsList');
    list.replaceChildren();
    if (!diagnostics.length) {
      const empty = document.createElement('p'); empty.className = 'muted-copy'; empty.textContent = 'Your project passed the available checks.'; list.append(empty); return;
    }
    diagnostics.forEach(issue => {
      const button = document.createElement('button');
      button.type = 'button'; button.className = 'diagnostic-item';
      const level = document.createElement('span'); level.className = 'diagnostic-level ' + issue.level; level.textContent = issue.level;
      const copy = document.createElement('span'); copy.className = 'diagnostic-copy';
      const message = document.createElement('strong'); message.textContent = issue.message;
      const location = document.createElement('small'); location.textContent = (issue.path || 'Project') + (issue.path ? ':' + issue.line : '');
      copy.append(message, location); button.append(level, copy);
      button.addEventListener('click', () => {
        const file = allFiles().find(item => item.id === issue.fileId);
        if (file && !file.binary) { core.activate(file.id); core.jumpTo(file.id, issue.line); hide('diagnosticsModal'); }
      });
      list.append(button);
    });
  }
  function openDiagnostics() {
    runDiagnostics();
    show('diagnosticsModal');
  }
  const snippets = [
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
  function renderSnippets() {
    const query = $('snippetSearch').value.trim().toLowerCase();
    const list = $('snippetList');
    list.replaceChildren();
    snippets.filter(item => !query || (item.title + ' ' + item.category + ' ' + item.description).toLowerCase().includes(query)).forEach(item => {
      const button = document.createElement('button');
      button.type = 'button'; button.className = 'snippet-row' + (item.id === selectedSnippetId ? ' selected' : '');
      const title = document.createElement('strong'); title.textContent = item.title;
      const detail = document.createElement('small'); detail.textContent = item.category + ' · ' + item.description;
      button.append(title, detail);
      button.addEventListener('click', () => selectSnippet(item.id));
      list.append(button);
    });
  }
  function selectSnippet(id) {
    const item = snippets.find(entry => entry.id === id);
    if (!item) return;
    selectedSnippetId = id;
    $('snippetName').textContent = item.title;
    $('snippetDescription').textContent = item.description;
    $('snippetCode').textContent = item.code;
    $('insertSnippetBtn').disabled = false;
    renderSnippets();
  }
  function openSnippets() {
    renderSnippets();
    if (!selectedSnippetId && snippets[0]) selectSnippet(snippets[0].id);
    show('snippetsModal');
  }
  function insertSelectedSnippet() {
    const item = snippets.find(entry => entry.id === selectedSnippetId);
    const active = core.getActive();
    if (!item) return;
    if (!active || active.binary) { core.showToast('Select a text file before inserting a snippet.', true); return; }
    const editor = $('code');
    core.insertText(item.code, editor.selectionStart, editor.selectionEnd);
    core.showToast('Inserted ' + item.title);
    hide('snippetsModal');
  }
  const MAX_SCENE_OBJECTS = 500;
  function normalizeSceneObjects(items) {
    const seenIds = new Set();
    const allowedTypes = new Set(['rect', 'circle', 'text', 'image', 'tilemap']);
    const bounded = (value, fallback, minimum, maximum) => {
      const number = Number(value);
      return Number.isFinite(number) ? Math.max(minimum, Math.min(maximum, number)) : fallback;
    };
    return items.slice(0, MAX_SCENE_OBJECTS).map((item, index) => {
      if (!item || typeof item !== 'object' || !allowedTypes.has(item.type)) return null;
      let id = typeof item.id === 'string' ? item.id.slice(0, 100) : '';
      if (!id || seenIds.has(id)) id = 'scene-' + index + '-' + Math.random().toString(36).slice(2);
      seenIds.add(id);
      const type = item.type;
      const color = /^#[0-9a-f]{6}$/i.test(item.color) ? item.color : (type === 'text' ? '#f2f6ff' : '#3679a8');
      const object = {
        id,
        type,
        name: typeof item.name === 'string' ? item.name.slice(0, 80) : type + ' ' + (index + 1),
        x: bounded(item.x, 80, -3840, 3840),
        y: bounded(item.y, 80, -2160, 2160),
        w: bounded(item.w, type === 'text' ? 240 : 150, 1, 3840),
        h: bounded(item.h, type === 'text' ? 44 : 100, 1, 2160),
        color,
        text: typeof item.text === 'string' ? item.text.slice(0, 4000) : '',
        fontSize: bounded(item.fontSize, 28, 1, 256),
        assetPath: safeProjectPath(item.assetPath) || ''
      };
      if (type === 'tilemap') {
        object.columns = Math.round(bounded(item.columns, 16, 1, 64));
        object.rows = Math.round(bounded(item.rows, 8, 1, 64));
        object.cellSize = Math.round(bounded(item.cellSize, 32, 8, 128));
        const sourceTiles = Array.isArray(item.tiles) ? item.tiles : [];
        object.tiles = Array.from({ length: object.columns * object.rows }, (_, tile) => sourceTiles[tile] ? 1 : 0);
        object.w = object.columns * object.cellSize;
        object.h = object.rows * object.cellSize;
      }
      return object;
    }).filter(Boolean);
  }
  function openSceneDesigner() {
    const saved = allFiles().find(file => !file.binary && file.path === 'scene.json');
    if (saved) {
      try {
        if (saved.content.length > 4 * 1024 * 1024) throw new Error('The saved scene exceeds the 4 MB editor safety limit.');
        const parsed = JSON.parse(saved.content);
        if (parsed && Array.isArray(parsed.objects)) {
          scene.width = Math.max(320, Math.min(3840, Number(parsed.width) || 960));
          scene.height = Math.max(240, Math.min(2160, Number(parsed.height) || 540));
          scene.background = /^#[0-9a-f]{6}$/i.test(parsed.background) ? parsed.background : '#101827';
          scene.objects = normalizeSceneObjects(parsed.objects);
          if (parsed.objects.length > MAX_SCENE_OBJECTS) core.showToast('This scene was limited to ' + MAX_SCENE_OBJECTS + ' objects to keep editing responsive.', true);
        }
      } catch { core.showToast('The saved scene file could not be read.', true); }
    } else {
      scene.width = project.width; scene.height = project.height; scene.background = '#101827'; scene.objects = [];
    }
    $('sceneWidth').value = scene.width;
    $('sceneHeight').value = scene.height;
    $('sceneBackground').value = scene.background;
    selectedSceneId = scene.objects[0]?.id || null;
    renderScene();
    show('sceneModal');
  }
  function selectedSceneObject() { return scene.objects.find(item => item.id === selectedSceneId) || null; }
  function addSceneObject(type) {
    if (scene.objects.length >= MAX_SCENE_OBJECTS) { core.showToast('A scene can contain up to ' + MAX_SCENE_OBJECTS + ' objects.', true); return; }
    const count = scene.objects.filter(item => item.type === type).length + 1;
    const object = {
      id: window.crypto?.randomUUID?.() || 'scene-' + Date.now() + '-' + Math.random().toString(36).slice(2),
      type,
      name: (type === 'rect' ? 'Rectangle ' : type === 'circle' ? 'Circle ' : type === 'text' ? 'Text ' : 'Image ') + count,
      x: 100 + (count - 1) * 24,
      y: 90 + (count - 1) * 20,
      w: type === 'circle' ? 90 : type === 'text' ? 240 : 150,
      h: type === 'circle' ? 90 : type === 'text' ? 44 : 100,
      color: type === 'text' ? '#f2f6ff' : type === 'circle' ? '#66b9ee' : '#3679a8',
      text: type === 'text' ? 'Your text' : '',
      fontSize: 28,
      assetPath: ''
    };
    if (type === 'image') {
      const image = assets().find(file => classifyAsset(file) === 'image');
      if (!image) { hide('sceneModal'); core.showToast('Import an image before adding a sprite.', true); openAssetBrowser(); return; }
      object.assetPath = image.path;
    }
    scene.objects.push(object);
    selectedSceneId = object.id;
    renderScene();
  }
  function addTilemapObject() {
    if (scene.objects.length >= MAX_SCENE_OBJECTS) { core.showToast('A scene can contain up to ' + MAX_SCENE_OBJECTS + ' objects.', true); return; }
    const columns = 16, rows = 8, cellSize = 32;
    const object = {
      id: window.crypto?.randomUUID?.() || 'scene-tilemap-' + Date.now(),
      type: 'tilemap',
      name: 'Tilemap ' + (scene.objects.filter(item => item.type === 'tilemap').length + 1),
      x: 80, y: 80, columns, rows, cellSize,
      w: columns * cellSize, h: rows * cellSize,
      color: '#4b91b6',
      tiles: new Array(columns * rows).fill(0)
    };
    scene.objects.push(object); selectedSceneId = object.id; renderScene();
  }
  function renderSceneLayers() {
    const list = $('sceneLayers');
    list.replaceChildren();
    [...scene.objects].reverse().forEach(object => {
      const button = document.createElement('button');
      button.type = 'button'; button.className = 'scene-layer' + (object.id === selectedSceneId ? ' selected' : '');
      button.textContent = (object.type === 'rect' ? '▰ ' : object.type === 'circle' ? '● ' : object.type === 'image' ? '▧ ' : object.type === 'tilemap' ? '▦ ' : 'T ') + object.name;
      button.addEventListener('click', () => { selectedSceneId = object.id; renderScene(); });
      list.append(button);
    });
    if (!scene.objects.length) {
      const empty = document.createElement('span'); empty.className = 'muted-copy'; empty.textContent = 'No objects yet. Add a shape or text.'; list.append(empty);
    }
  }
  function renderSceneInspector() {
    const panel = $('sceneInspector');
    panel.replaceChildren();
    const object = selectedSceneObject();
    if (!object) {
      const hint = document.createElement('span'); hint.className = 'muted-copy'; hint.textContent = 'Select an object to edit its properties.'; panel.append(hint); return;
    }
    const addField = (label, key, type, value) => {
      const wrapper = document.createElement('label'); wrapper.textContent = label;
      const input = document.createElement(type === 'textarea' ? 'textarea' : 'input');
      if (type !== 'textarea') input.type = type;
      input.value = value ?? '';
      input.addEventListener('input', () => {
        if (type === 'number') object[key] = key === 'fontSize' ? Math.max(1, Math.min(256, Number(input.value) || 1)) : Number(input.value) || 0;
        else object[key] = key === 'name' ? input.value.slice(0, 80) : key === 'text' ? input.value.slice(0, 4000) : input.value;
        drawSceneCanvas();
      });
      wrapper.append(input); panel.append(wrapper);
    };
    addField('Name', 'name', 'text', object.name);
    panel.insertAdjacentHTML('beforeend', '<div class="field-pair"></div>');
    const pair = panel.lastElementChild;
    (object.type === 'tilemap' ? ['x', 'y'] : ['x', 'y', 'w', 'h']).forEach(key => {
      const label = document.createElement('label'); label.textContent = key.toUpperCase();
      const input = document.createElement('input'); input.type = 'number'; input.min = key === 'w' || key === 'h' ? '1' : '-3840'; input.max = key === 'w' ? '3840' : key === 'h' ? '2160' : '3840'; input.value = Math.round(Number(object[key]) || 0);
      input.addEventListener('input', () => { const value = Number(input.value) || 0; object[key] = key === 'w' || key === 'h' ? Math.max(1, value) : Math.max(-3840, Math.min(3840, value)); drawSceneCanvas(); });
      label.append(input); pair.append(label);
    });
    if (object.type !== 'image') addField('Color', 'color', 'color', object.color || '#ffffff');
    if (object.type === 'text') {
      addField('Text', 'text', 'textarea', object.text || '');
      addField('Font size', 'fontSize', 'number', object.fontSize || 28);
    }
    if (object.type === 'tilemap') {
      const addTileSetting = (labelText, key, minimum, maximum) => {
        const label = document.createElement('label'); label.textContent = labelText;
        const input = document.createElement('input'); input.type = 'number'; input.min = minimum; input.max = maximum; input.value = object[key];
        input.addEventListener('change', () => {
          const oldColumns = object.columns, oldRows = object.rows, oldTiles = object.tiles || [];
          object[key] = Math.max(minimum, Math.min(maximum, Number(input.value) || minimum));
          const next = new Array(object.columns * object.rows).fill(0);
          for (let row = 0; row < Math.min(oldRows, object.rows); row++) {
            for (let column = 0; column < Math.min(oldColumns, object.columns); column++) next[row * object.columns + column] = oldTiles[row * oldColumns + column] || 0;
          }
          object.tiles = next; object.w = object.columns * object.cellSize; object.h = object.rows * object.cellSize; renderScene();
        });
        label.append(input); panel.append(label);
      };
      addTileSetting('Cell size', 'cellSize', 8, 128);
      addTileSetting('Columns', 'columns', 1, 64);
      addTileSetting('Rows', 'rows', 1, 64);
    }
    if (object.type === 'image') {
      const label = document.createElement('label'); label.textContent = 'Image asset';
      const select = document.createElement('select');
      assets().filter(file => classifyAsset(file) === 'image').forEach(file => {
        const option = document.createElement('option'); option.value = file.path; option.textContent = file.path; select.append(option);
      });
      select.value = object.assetPath || '';
      select.addEventListener('change', () => { object.assetPath = select.value; drawSceneCanvas(); });
      label.append(select); panel.append(label);
    }
  }
  function drawSceneCanvas() {
    const canvas = $('sceneCanvas');
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = scene.background; ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.save();
    ctx.strokeStyle = '#ffffff12'; ctx.lineWidth = 1;
    for (let x = 0; x <= canvas.width; x += 32) { ctx.beginPath(); ctx.moveTo(x + .5, 0); ctx.lineTo(x + .5, canvas.height); ctx.stroke(); }
    for (let y = 0; y <= canvas.height; y += 32) { ctx.beginPath(); ctx.moveTo(0, y + .5); ctx.lineTo(canvas.width, y + .5); ctx.stroke(); }
    scene.objects.forEach(object => {
      const x = Number(object.x) || 0, y = Number(object.y) || 0, w = Number(object.w) || 0, h = Number(object.h) || 0;
      if (object.type === 'rect') { ctx.fillStyle = object.color || '#3679a8'; ctx.fillRect(x, y, w, h); }
      else if (object.type === 'circle') { ctx.fillStyle = object.color || '#66b9ee'; ctx.beginPath(); ctx.ellipse(x + w / 2, y + h / 2, Math.max(1, w / 2), Math.max(1, h / 2), 0, 0, Math.PI * 2); ctx.fill(); }
      else if (object.type === 'text') { ctx.fillStyle = object.color || '#f2f6ff'; ctx.font = '600 ' + (Number(object.fontSize) || 28) + 'px system-ui'; ctx.textBaseline = 'top'; ctx.fillText(object.text || 'Text', x, y, Math.max(w, 20)); }
      else if (object.type === 'tilemap') {
        const cell = Number(object.cellSize) || 32, columns = Number(object.columns) || 1, rows = Number(object.rows) || 1;
        ctx.strokeStyle = '#d5edff45'; ctx.lineWidth = 1;
        for (let row = 0; row < rows; row++) {
          for (let column = 0; column < columns; column++) {
            const index = row * columns + column;
            if (object.tiles?.[index]) { ctx.fillStyle = object.color || '#4b91b6'; ctx.fillRect(x + column * cell, y + row * cell, cell, cell); }
            ctx.strokeRect(x + column * cell + .5, y + row * cell + .5, cell, cell);
          }
        }
      }
      else if (object.type === 'image') {
        const file = allFiles().find(item => item.path === object.assetPath);
        const source = assetSource(file);
        if (source) {
          const cacheKey = file.id + ':' + object.assetPath;
          let image = imageCache.get(cacheKey);
          if (!image) {
            image = new Image(); image.onload = drawSceneCanvas; image.src = source; imageCache.set(cacheKey, image);
          }
          if (image.complete && image.naturalWidth) ctx.drawImage(image, x, y, w, h);
          else { ctx.fillStyle = '#27445c'; ctx.fillRect(x, y, w, h); ctx.fillStyle = '#c9e4f8'; ctx.fillText('Loading image', x + 8, y + 8); }
        }
      }
      if (object.id === selectedSceneId) {
        ctx.save(); ctx.strokeStyle = '#a9e1ff'; ctx.lineWidth = 2; ctx.setLineDash([7, 4]);
        ctx.strokeRect(x - 3, y - 3, w + 6, h + 6); ctx.restore();
      }
    });
    ctx.restore();
  }
  function renderScene() {
    const canvas = $('sceneCanvas');
    canvas.width = scene.width; canvas.height = scene.height;
    $('sceneWidth').value = scene.width; $('sceneHeight').value = scene.height; $('sceneBackground').value = scene.background;
    renderSceneLayers(); renderSceneInspector(); drawSceneCanvas();
  }
  function sceneHit(object, x, y) {
    const ox = Number(object.x) || 0, oy = Number(object.y) || 0, w = Number(object.w) || 0, h = Number(object.h) || 0;
    if (object.type === 'circle') {
      const dx = (x - (ox + w / 2)) / Math.max(1, w / 2);
      const dy = (y - (oy + h / 2)) / Math.max(1, h / 2);
      return dx * dx + dy * dy <= 1;
    }
    return x >= ox && x <= ox + w && y >= oy && y <= oy + h;
  }
  function setupSceneCanvas() {
    const canvas = $('sceneCanvas');
    canvas.addEventListener('pointerdown', event => {
      const bounds = canvas.getBoundingClientRect();
      const x = (event.clientX - bounds.left) * canvas.width / bounds.width;
      const y = (event.clientY - bounds.top) * canvas.height / bounds.height;
      const hit = [...scene.objects].reverse().find(object => sceneHit(object, x, y));
      selectedSceneId = hit?.id || null;
      if (hit?.type === 'tilemap') {
        const cell = Number(hit.cellSize) || 32;
        const column = Math.floor((x - hit.x) / cell), row = Math.floor((y - hit.y) / cell);
        const index = row * hit.columns + column;
        if (column >= 0 && column < hit.columns && row >= 0 && row < hit.rows) {
          if (!Array.isArray(hit.tiles) || hit.tiles.length !== hit.columns * hit.rows) hit.tiles = Array.from({ length: hit.columns * hit.rows }, (_, index) => hit.tiles?.[index] ? 1 : 0);
          hit.tiles[index] = hit.tiles[index] ? 0 : 1;
          sceneDrag = { id: hit.id, paint: hit.tiles[index], lastIndex: index };
          canvas.setPointerCapture(event.pointerId);
        } else sceneDrag = null;
      } else {
        sceneDrag = hit ? { id: hit.id, dx: x - hit.x, dy: y - hit.y } : null;
        if (sceneDrag) canvas.setPointerCapture(event.pointerId);
      }
      renderScene();
    });
    canvas.addEventListener('pointermove', event => {
      if (!sceneDrag) return;
      const bounds = canvas.getBoundingClientRect();
      const x = (event.clientX - bounds.left) * canvas.width / bounds.width;
      const y = (event.clientY - bounds.top) * canvas.height / bounds.height;
      const object = selectedSceneObject();
      if (!object) return;
      if (object.type === 'tilemap' && Object.prototype.hasOwnProperty.call(sceneDrag, 'paint')) {
        const cell = Number(object.cellSize) || 32;
        const column = Math.floor((x - object.x) / cell), row = Math.floor((y - object.y) / cell);
        const index = row * object.columns + column;
        if (column >= 0 && column < object.columns && row >= 0 && row < object.rows && index !== sceneDrag.lastIndex) {
          object.tiles[index] = sceneDrag.paint; sceneDrag.lastIndex = index; drawSceneCanvas();
        }
        return;
      }
      object.x = Math.round(x - sceneDrag.dx); object.y = Math.round(y - sceneDrag.dy);
      renderSceneLayers(); renderSceneInspector(); drawSceneCanvas();
    });
    const stop = () => { sceneDrag = null; };
    canvas.addEventListener('pointerup', stop); canvas.addEventListener('pointercancel', stop);
  }
  function saveScene() {
    const content = JSON.stringify(scene, null, 2);
    let file = allFiles().find(item => !item.binary && item.path === 'scene.json');
    if (file) { file.content = content; file.savedContent = content; }
    else file = core.addFile('scene.json', content, { path: 'scene.json', quiet: true });
    core.syncExternalChanges();
    core.showToast('Scene saved to scene.json');
  }
  function generateSceneHTML() {
    const data = JSON.stringify(scene).replace(/</g, '\\u003c');
    const embeddedAssets = {};
    scene.objects.filter(object => object.type === 'image').forEach(object => {
      const file = allFiles().find(item => item.path === object.assetPath);
      const source = assetSource(file);
      if (source) embeddedAssets[object.assetPath] = source;
    });
    const images = JSON.stringify(embeddedAssets).replace(/</g, '\\u003c');
    const html = [
      '<!doctype html>',
      '<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' + escapeHTML(project.name) + ' - Scene</title>',
      '<style>*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;background:#0b1420;color:#eaf2ff;font-family:system-ui,sans-serif}main{width:min(100%,960px);padding:12px}canvas{display:block;width:100%;height:auto;background:#101827;border:1px solid #48627b;border-radius:8px}</style></head>',
      '<body><main><canvas id="scene" width="' + scene.width + '" height="' + scene.height + '" aria-label="Game scene"></canvas></main>',
      '<script>',
      'const sceneData = ' + data + ';',
      'const assets = ' + images + ';',
      'const canvas = document.querySelector("#scene"); const ctx = canvas.getContext("2d"); const loaded = new Map();',
      'function draw() {',
      '  ctx.fillStyle = sceneData.background; ctx.fillRect(0, 0, canvas.width, canvas.height);',
      '  for (const item of sceneData.objects) {',
      '    const x = item.x || 0, y = item.y || 0, w = item.w || 0, h = item.h || 0;',
      '    if (item.type === "rect") { ctx.fillStyle = item.color; ctx.fillRect(x, y, w, h); }',
      '    else if (item.type === "circle") { ctx.fillStyle = item.color; ctx.beginPath(); ctx.ellipse(x+w/2,y+h/2,w/2,h/2,0,0,Math.PI*2); ctx.fill(); }',
      '    else if (item.type === "text") { ctx.fillStyle = item.color; ctx.font = "600 " + (item.fontSize || 28) + "px system-ui"; ctx.textBaseline = "top"; ctx.fillText(item.text || "Text", x, y, w); }',
      '    else if (item.type === "tilemap") { const cell = item.cellSize || 32; ctx.strokeStyle = "#d5edff45"; for (let row = 0; row < item.rows; row++) for (let column = 0; column < item.columns; column++) { const index = row * item.columns + column; if (item.tiles && item.tiles[index]) { ctx.fillStyle = item.color; ctx.fillRect(x + column * cell, y + row * cell, cell, cell); } ctx.strokeRect(x + column * cell + .5, y + row * cell + .5, cell, cell); } }',
      '    else if (item.type === "image" && assets[item.assetPath]) { let image = loaded.get(item.assetPath); if (!image) { image = new Image(); image.onload = draw; image.src = assets[item.assetPath]; loaded.set(item.assetPath, image); } if (image.complete && image.naturalWidth) ctx.drawImage(image, x, y, w, h); }',
      '  }',
      '}',
      'draw();',
      '</script></body></html>'
    ].join('\n');
    let file = allFiles().find(item => !item.binary && item.path === 'scene-preview.html');
    if (file) { file.content = html; file.savedContent = html; }
    else file = core.addFile('scene-preview.html', html, { path: 'scene-preview.html', quiet: true });
    core.syncExternalChanges();
    core.activate(file.id);
    hide('sceneModal');
    core.showToast('Generated editable scene-preview.html');
  }
  function uniqueProjectPath(requested) {
    const existing = new Set(allFiles().map(file => file.path));
    if (!existing.has(requested)) return requested;
    const dot = requested.lastIndexOf('.');
    const base = dot > requested.lastIndexOf('/') ? requested.slice(0, dot) : requested;
    const suffix = dot > requested.lastIndexOf('/') ? requested.slice(dot) : '';
    let number = 2;
    while (existing.has(base + '-' + number + suffix)) number++;
    return base + '-' + number + suffix;
  }
  function addOrUpdateTextFile(path, content) {
    const existing = allFiles().find(item => item.path === path);
    if (existing?.binary) throw new Error('A binary asset already uses ' + path + '. Remove or rename it before generating this file.');
    let file = existing;
    if (file) { file.content = content; file.savedContent = content; }
    else file = core.addFile(path.split('/').pop(), content, { path, quiet: true });
    return file;
  }
  async function sliceSpriteSheet() {
    const file = allFiles().find(item => item.id === selectedAssetId);
    if (!file || classifyAsset(file) !== 'image') { core.showToast('Select a sprite sheet image first.', true); return; }
    const columns = Math.max(1, Math.min(32, Number($('spriteColumns').value) || 1));
    const rows = Math.max(1, Math.min(32, Number($('spriteRows').value) || 1));
    const margin = Math.max(0, Math.min(512, Number($('spriteMargin').value) || 0));
    const spacing = Math.max(0, Math.min(256, Number($('spriteSpacing').value) || 0));
    const count = columns * rows;
    if (count > 512) { core.showToast('Slice up to 512 frames at a time.', true); return; }
    const source = assetSource(file);
    if (!source) { core.showToast('The selected image is not available in browser storage.', true); return; }
    $('sliceSpritesBtn').disabled = true;
    $('spriteSliceInfo').textContent = 'Reading sprite sheet…';
    const createdIds = [];
    try {
      const image = new Image();
      await new Promise((resolve, reject) => {
        image.onload = resolve;
        image.onerror = () => reject(new Error('The image could not be decoded.'));
        image.src = source;
      });
      const frameWidth = Math.floor((image.naturalWidth - margin * 2 - spacing * (columns - 1)) / columns);
      const frameHeight = Math.floor((image.naturalHeight - margin * 2 - spacing * (rows - 1)) / rows);
      if (frameWidth < 1 || frameHeight < 1) throw new Error('Those grid settings do not fit inside this image.');
      const slash = file.path.lastIndexOf('/');
      const directory = slash >= 0 ? file.path.slice(0, slash + 1) : 'sprites/';
      const rawName = file.name.replace(/\.[^.]+$/, '');
      const base = safeSlug(rawName);
      const frames = [];
      let frameNumber = 0;
      for (let row = 0; row < rows; row++) {
        for (let column = 0; column < columns; column++) {
          frameNumber++;
          const x = margin + column * (frameWidth + spacing);
          const y = margin + row * (frameHeight + spacing);
          const canvas = document.createElement('canvas');
          canvas.width = frameWidth; canvas.height = frameHeight;
          const context = canvas.getContext('2d');
          context.drawImage(image, x, y, frameWidth, frameHeight, 0, 0, frameWidth, frameHeight);
          const data = canvas.toDataURL('image/png');
          const filename = base + '-frame-' + String(frameNumber).padStart(3, '0') + '.png';
          const path = uniqueProjectPath(directory + filename);
          const base64 = data.slice(data.indexOf(',') + 1);
          const byteSize = Math.max(0, Math.floor(base64.length * 3 / 4) - (base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0));
          await core.saveAsset({ path, name: filename, imageData: data, mimeType: 'image/png', byteSize });
          const created = core.addFile(filename, '', { path, binary: true, imageData: data, mimeType: 'image/png', byteSize, quiet: true });
          createdIds.push(created.id);
          frames.push({ name: filename, path, x, y, width: frameWidth, height: frameHeight, index: frameNumber - 1 });
        }
      }
      const metadataPath = directory + base + '.spritesheet.json';
      addOrUpdateTextFile(metadataPath, JSON.stringify({
        image: file.path,
        columns, rows, margin, spacing,
        frameWidth, frameHeight,
        frames
      }, null, 2));
      core.syncExternalChanges();
      renderAssetBrowser();
      $('spriteSliceInfo').textContent = 'Created ' + frames.length + ' PNG frames and ' + metadataPath;
      core.showToast('Sliced ' + frames.length + ' sprite frames');
    } catch (error) {
      await Promise.all(createdIds.map(id => core.removeFile(id).catch(() => false)));
      core.syncExternalChanges();
      renderAssetBrowser();
      $('spriteSliceInfo').textContent = error?.message || 'Sprite slicing failed.';
      core.showToast((error?.message || 'Sprite slicing failed.') + ' Any partially created frames were rolled back.', true);
    } finally {
      $('sliceSpritesBtn').disabled = false;
    }
  }

  function createServiceWorkerSource(projectName, appShell) {
    const cachePrefix = 'moonlight-' + safeSlug(projectName) + '-';
    return [
      'const CACHE_PREFIX = ' + JSON.stringify(cachePrefix) + ';',
      'const CACHE_NAME = CACHE_PREFIX + Date.now().toString(36);',
      'const APP_SHELL = ' + JSON.stringify(appShell) + ';',
      "self.addEventListener('install', event => {",
      '  event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(APP_SHELL).catch(error => console.warn("Some files could not be cached during install.", error))).then(() => self.skipWaiting()));',
      '});',
      "self.addEventListener('activate', event => {",
      '  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME).map(key => caches.delete(key)))).then(() => self.clients.claim()));',
      '});',
      "self.addEventListener('fetch', event => {",
      '  const request = event.request;',
      '  if (request.method !== "GET") return;',
      '  const url = new URL(request.url);',
      '  if (url.origin !== self.location.origin) return;',
      '  event.respondWith(caches.match(request).then(cached => cached || fetch(request).then(response => {',
      '    if (response && response.ok) { const copy = response.clone(); caches.open(CACHE_NAME).then(cache => cache.put(request, copy)); }',
      '    return response;',
      '  }).catch(error => { if (request.mode === "navigate") return caches.match("./offline.html"); throw error; })));',
      '});'
    ].join('\n');
  }
  async function generatePWA() {
    const startPath = safeProjectPath(project.startFile || 'index.html');
    if (!startPath) { core.showToast('Choose a valid starting page before creating PWA files.', true); return; }
    const startFile = allFiles().find(file => !file.binary && file.path === startPath);
    if (!startFile || !/\.html?$/i.test(startFile.name)) { core.showToast('The selected starting page is missing.', true); return; }
    const encodeProjectPath = path => path.split('/').map(encodeURIComponent).join('/');
    const appShell = ['./', './manifest.webmanifest', './pwa-icon.svg', './offline.html']
      .concat(allFiles().map(file => safeProjectPath(file.path)).filter(Boolean).map(path => './' + encodeProjectPath(path)));
    const manifest = {
      name: project.name,
      short_name: project.name.slice(0, 24),
      start_url: './' + encodeProjectPath(startPath),
      scope: './',
      display: 'standalone',
      orientation: 'any',
      background_color: '#0b1420',
      theme_color: '#155a96',
      icons: [{ src: 'pwa-icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' }]
    };
    const icon = [
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">',
      '<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#2585bd"/><stop offset="1" stop-color="#071321"/></linearGradient></defs>',
      '<rect width="512" height="512" rx="112" fill="url(#g)"/>',
      '<path d="M118 150h66v54l72-74 72 74v-54h66v212h-66V226l-72 74-72-74v136h-66z" fill="#eaf6ff"/>',
      '</svg>'
    ].join('');
    const offline = [
      '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Offline</title>',
      '<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#0b1420;color:#eaf2ff;font:16px system-ui,sans-serif;text-align:center;padding:24px}main{max-width:520px;padding:28px;border:1px solid #34536c;border-radius:16px;background:#13253a}p{color:#a8bfd2;line-height:1.6}</style></head>',
      '<body><main><h1>You are offline</h1><p>This game page is not available in the offline cache yet. Reconnect once and open the game again to cache its files.</p><a href="./" style="color:#91d4ff">Return to the game</a></main></body></html>'
    ].join('');
    const worker = createServiceWorkerSource(project.name, [...new Set(appShell)]);
    addOrUpdateTextFile('manifest.webmanifest', JSON.stringify(manifest, null, 2));
    addOrUpdateTextFile('pwa-icon.svg', icon);
    addOrUpdateTextFile('offline.html', offline);
    addOrUpdateTextFile('service-worker.js', worker);
    let page = startFile.content;
    const prefix = '../'.repeat(Math.max(0, startPath.split('/').length - 1));
    const linkTag = '<link rel="manifest" href="' + prefix + 'manifest.webmanifest">';
    if (/<link\b(?=[^>]*rel\s*=\s*['"]manifest['"])[^>]*>/i.test(page)) {
      page = page.replace(/<link\b(?=[^>]*rel\s*=\s*['"]manifest['"])[^>]*>/i, linkTag);
    } else if (/<\/head>/i.test(page)) {
      page = page.replace(/<\/head>/i, linkTag + '\n</head>');
    } else {
      page = linkTag + '\n' + page;
    }
    const themeTag = '<meta name="theme-color" content="#155a96">';
    if (/<meta\b(?=[^>]*name\s*=\s*['"]theme-color['"])[^>]*>/i.test(page)) {
      page = page.replace(/<meta\b(?=[^>]*name\s*=\s*['"]theme-color['"])[^>]*>/i, themeTag);
    } else {
      page = page.replace(/<head\b[^>]*>/i, match => match + '\n' + themeTag);
    }
    if (!page.includes('navigator.serviceWorker.register')) {
      const prefix = '../'.repeat(Math.max(0, startPath.split('/').length - 1));
      const registration = '<script>if ("serviceWorker" in navigator && location.protocol !== "file:") { window.addEventListener("load", () => navigator.serviceWorker.register("' + prefix + 'service-worker.js").catch(error => console.warn("Offline support could not be started.", error))); }</script>';
      if (/<\/body>/i.test(page)) page = page.replace(/<\/body>/i, registration + '\n</body>');
      else page += '\n' + registration;
    }
    startFile.content = page;
    startFile.savedContent = page;
    core.syncExternalChanges();
    updateProjectUI();
    core.showToast('Generated PWA files. Test on HTTPS or localhost.');
  }
  function openBuildTools() {
    updateProjectUI();
    show('buildModal');
  }
  function bind() {
    $('projectBtn').addEventListener('click', () => { updateProjectUI(); show('projectModal'); });
    $('toolsBtn').addEventListener('click', () => show('toolsModal'));
    $('createProjectBtn').addEventListener('click', createProject);
    $('openProjectBtn').addEventListener('click', () => $('projectInput').click());
    $('saveProjectBtn').addEventListener('click', saveProject);
    $('exportZipBtn').addEventListener('click', exportZip);
    $('projectInput').addEventListener('change', async event => {
      const file = event.target.files?.[0]; if (file) await openProjectFile(file); event.target.value = '';
    });
    $('projectName').addEventListener('input', () => { project.name = $('projectName').value.slice(0, 80) || 'Untitled Game'; saveProjectMeta(); });
    $('projectWidth').addEventListener('change', () => { project.width = Math.max(320, Math.min(7680, Number($('projectWidth').value) || 1280)); $('projectWidth').value = project.width; saveProjectMeta(); });
    $('projectHeight').addEventListener('change', () => { project.height = Math.max(240, Math.min(4320, Number($('projectHeight').value) || 720)); $('projectHeight').value = project.height; saveProjectMeta(); });
    $('projectStartFile').addEventListener('change', () => { project.startFile = $('projectStartFile').value; saveProjectMeta(); });
    $('projectTemplate').addEventListener('change', () => { project.template = $('projectTemplate').value; saveProjectMeta(); });
    $('runDiagnosticsBtn').addEventListener('click', openDiagnostics);
    $('assetImportBtn').addEventListener('click', () => $('assetInput').click());
    $('sliceSpritesBtn').addEventListener('click', sliceSpriteSheet);
    $('assetInput').addEventListener('change', async event => { await core.readInputs([...event.target.files]); event.target.value = ''; selectedAssetId = null; renderAssetBrowser(); updateProjectUI(); });
    $('assetSearch').addEventListener('input', renderAssetBrowser);
    $('assetFilter').addEventListener('change', renderAssetBrowser);
    $('sceneAddRect').addEventListener('click', () => addSceneObject('rect'));
    $('sceneAddCircle').addEventListener('click', () => addSceneObject('circle'));
    $('sceneAddText').addEventListener('click', () => addSceneObject('text'));
    $('sceneAddImage').addEventListener('click', () => addSceneObject('image'));
    $('sceneAddTilemap').addEventListener('click', addTilemapObject);
    $('sceneDuplicate').addEventListener('click', () => {
      const current = selectedSceneObject(); if (!current) return;
      if (scene.objects.length >= MAX_SCENE_OBJECTS) { core.showToast('A scene can contain up to ' + MAX_SCENE_OBJECTS + ' objects.', true); return; }
      const copy = Object.assign({}, current, { id: window.crypto?.randomUUID?.() || 'scene-' + Date.now(), name: current.name + ' copy', x: current.x + 20, y: current.y + 20 });
      if (Array.isArray(current.tiles)) copy.tiles = current.tiles.slice();
      scene.objects.push(copy); selectedSceneId = copy.id; renderScene();
    });
    $('sceneDelete').addEventListener('click', () => {
      const index = scene.objects.findIndex(item => item.id === selectedSceneId); if (index < 0) return;
      scene.objects.splice(index, 1); selectedSceneId = scene.objects[Math.max(0, index - 1)]?.id || null; renderScene();
    });
    $('sceneSave').addEventListener('click', saveScene);
    $('sceneGenerate').addEventListener('click', generateSceneHTML);
    $('sceneWidth').addEventListener('change', () => { scene.width = Math.max(320, Math.min(3840, Number($('sceneWidth').value) || 960)); renderScene(); });
    $('sceneHeight').addEventListener('change', () => { scene.height = Math.max(240, Math.min(2160, Number($('sceneHeight').value) || 540)); renderScene(); });
    $('sceneBackground').addEventListener('input', () => { scene.background = $('sceneBackground').value; drawSceneCanvas(); });
    $('diagnosticsRefresh').addEventListener('click', runDiagnostics);
    $('insertSnippetBtn').addEventListener('click', insertSelectedSnippet);
    $('snippetSearch').addEventListener('input', renderSnippets);
    $('buildSaveProject').addEventListener('click', saveProject);
    $('buildExportZip').addEventListener('click', exportZip);
    $('buildPwaBtn').addEventListener('click', () => generatePWA().catch(error => core.showToast(error?.message || 'Could not generate PWA files.', true)));
    $('buildRunChecks').addEventListener('click', () => { hide('buildModal'); openDiagnostics(); });
    document.querySelectorAll('[data-open-tool]').forEach(button => button.addEventListener('click', () => {
      hide('toolsModal');
      const tool = button.dataset.openTool;
      if (tool === 'assets') openAssetBrowser();
      else if (tool === 'sprites') window.MoonlightPixelEditor?.open();
      else if (tool === 'scene') openSceneDesigner();
      else if (tool === 'diagnostics') openDiagnostics();
      else if (tool === 'snippets') openSnippets();
      else if (tool === 'build') openBuildTools();
    }));
    document.querySelectorAll('[data-close-modal]').forEach(button => button.addEventListener('click', () => hide(button.dataset.closeModal)));
    document.querySelectorAll('.studio-modal').forEach(modal => {
      modal.addEventListener('pointerdown', event => { if (event.target === modal) hide(modal.id); });
    });
    const viewport = $('viewportPreset');
    const presets = {
      responsive: null,
      desktop: [1280, 720],
      laptop: [1366, 768],
      tablet: [768, 1024],
      mobile: [390, 844],
      small: [360, 800]
    };
    function applyViewport() {
      const preview = $('preview');
      const viewbox = $('viewbox');
      const size = presets[viewport.value] || null;
      if (!size) {
        preview.style.width = '100%'; preview.style.height = '100%'; preview.style.maxWidth = 'none'; preview.style.maxHeight = 'none'; preview.style.flex = '1 1 auto';
        viewbox.classList.remove('device-preview'); viewbox.style.overflow = 'hidden';
      } else {
        preview.style.width = size[0] + 'px'; preview.style.height = size[1] + 'px'; preview.style.maxWidth = 'none'; preview.style.maxHeight = 'none'; preview.style.flex = '0 0 auto';
        viewbox.classList.add('device-preview'); viewbox.style.overflow = 'auto';
      }
    }
    viewport.addEventListener('change', applyViewport);
    $('previewFullscreen').addEventListener('click', async () => {
      try {
        if (document.fullscreenElement) await document.exitFullscreen();
        else await $('viewbox').requestFullscreen();
      } catch { core.showToast('Fullscreen preview is not available in this browser.', true); }
    });
    setupSceneCanvas();
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape') {
        const open = [...document.querySelectorAll('.studio-modal.open')].pop();
        if (open) { hide(open.id); return; }
      }
      const mod = event.ctrlKey || event.metaKey;
      if (mod && event.shiftKey && event.key.toLowerCase() === 's') { event.preventDefault(); saveProject(); }
      else if (mod && event.shiftKey && event.key.toLowerCase() === 'e') { event.preventDefault(); exportZip(); }
      else if (mod && event.shiftKey && event.key.toLowerCase() === 'a') { event.preventDefault(); openAssetBrowser(); }
      else if (mod && event.shiftKey && event.key.toLowerCase() === 'p') { event.preventDefault(); show('toolsModal'); }
      else if (mod && event.shiftKey && event.key.toLowerCase() === 'l') { event.preventDefault(); openSceneDesigner(); }
      else if (event.key === 'Delete' && $('sceneModal').classList.contains('open') && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) $('sceneDelete').click();
    });
    applyViewport();
  }
  core.ready.then(() => {
    loadProjectMeta();
    bind();
    updateProjectUI();
  }).catch(error => console.error('Moonlight Game Studio tools failed to initialize:', error));
})();