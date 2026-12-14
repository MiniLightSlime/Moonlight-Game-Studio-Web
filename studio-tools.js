(() => {
  'use strict';
  const core = window.MoonlightStudio;
  if (!core) return;
  const $ = id => document.getElementById(id);
  const PROJECT_KEY = 'moonlight-game-studio-project-meta-v1';
  const MAX_PROJECT_FILE_BYTES = 32 * 1024 * 1024;
  const MAX_PROJECT_FILES = 512;
  const MAX_PROJECT_ASSET_BYTES = 20 * 1024 * 1024;
  const MAX_PROJECT_TEXT_BYTES = 8 * 1024 * 1024;
  const MAX_PROJECT_TOTAL_BYTES = 28 * 1024 * 1024;
  const MAX_SOURCE_IMAGE_PIXELS = 12000000;
  const MAX_SOURCE_IMAGE_DIMENSION = 8192;
  const project = { name: 'Untitled Game', width: 1280, height: 720, startFile: 'index.html', template: 'blank' };
  let selectedAssetId = null;
  let selectedSnippetId = null;
  let diagnostics = [];
  const ext = name => (String(name).split('.').pop() || '').toLowerCase();
  const allFiles = () => core.getFiles();
  const assets = () => allFiles().filter(file => file.binary || /\.svg$/i.test(file.name));
  const safeSlug = value => String(value || 'moonlight-game').trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'moonlight-game';
  function safeProjectPath(value) {
    const normalized = String(value || '').normalize('NFC').replace(/\\/g, '/');
    if (!normalized || normalized.startsWith('/') || /^[a-z]:/i.test(normalized) || normalized.length > 240 || normalized.includes(String.fromCharCode(0))) return null;
    const parts = normalized.split('/').filter(part => part && part !== '.');
    if (!parts.length || parts.some(part =>
      part === '..' ||
      /[<>:"|?*\x00-\x1f]/.test(part) ||
      /[. ]$/.test(part) ||
      /^(?:CON|PRN|AUX|NUL|COM[1-9¹²³]|LPT[1-9¹²³])(?:\..*)?$/i.test(part)
    )) return null;
    return parts.join('/');
  }
  function utf8ByteLength(value) {
    let bytes = 0;
    for (let i = 0; i < value.length; i++) {
      const code = value.charCodeAt(i);
      if (code <= 0x7f) bytes++;
      else if (code <= 0x7ff) bytes += 2;
      else if (code >= 0xd800 && code <= 0xdbff && i + 1 < value.length && value.charCodeAt(i + 1) >= 0xdc00 && value.charCodeAt(i + 1) <= 0xdfff) { bytes += 4; i++; }
      else bytes += 3;
    }
    return bytes;
  }
  const escapeHTML = value => String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  const modalFocusReturn = new WeakMap();
  const modalInertStates = new WeakMap();
  const modalFocusableSelector = 'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';
  document.addEventListener('keydown', event => {
    if (event.key !== 'Tab') return;
    const modal = [...document.querySelectorAll('.studio-modal.open')].pop();
    if (!modal) return;
    const items = [...modal.querySelectorAll(modalFocusableSelector)].filter(element =>
      !element.closest('[hidden],[inert]') && element.getClientRects().length > 0
    );
    if (!items.length) {
      event.preventDefault();
      modal.querySelector('[role="dialog"]')?.focus();
      return;
    }
    const first = items[0], last = items[items.length - 1];
    if (event.shiftKey && (document.activeElement === first || !modal.contains(document.activeElement))) {
      event.preventDefault(); last.focus();
    } else if (!event.shiftKey && (document.activeElement === last || !modal.contains(document.activeElement))) {
      event.preventDefault(); first.focus();
    }
  }, true);
  const show = id => {
    const modal = $(id);
    if (!modal) return;
    modalFocusReturn.set(modal, document.activeElement);
    const inertStates = new Map();
    for (const sibling of document.body.children) {
      if (sibling === modal) continue;
      inertStates.set(sibling, sibling.inert);
      sibling.inert = true;
    }
    modalInertStates.set(modal, inertStates);
    modal.classList.add('open');
    modal.setAttribute('aria-hidden', 'false');
    const dialog = modal.querySelector('[role="dialog"]');
    if (dialog) {
      dialog.setAttribute('aria-modal', 'true');
      if (!dialog.hasAttribute('tabindex')) dialog.setAttribute('tabindex', '-1');
    }
    requestAnimationFrame(() => {
      if (!modal.classList.contains('open')) return;
      const focusable = [...modal.querySelectorAll(modalFocusableSelector)].find(element => element.getClientRects().length > 0);
      (focusable || dialog || modal).focus();
    });
  };
  const hide = id => {
    const modal = $(id);
    if (!modal) return;
    modal.classList.remove('open');
    modal.setAttribute('aria-hidden', 'true');
    modal.querySelector('[role="dialog"]')?.setAttribute('aria-modal', 'false');
    const inertStates = modalInertStates.get(modal);
    if (inertStates) {
      for (const [element, wasInert] of inertStates) element.inert = wasInert;
      modalInertStates.delete(modal);
    }
    const returnTarget = modalFocusReturn.get(modal);
    modalFocusReturn.delete(modal);
    requestAnimationFrame(() => {
      if (returnTarget?.isConnected && typeof returnTarget.focus === 'function') returnTarget.focus();
    });
  };
  core.openModal = show;
  core.closeModal = hide;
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
    if (payload.files.length > MAX_PROJECT_FILES) {
      core.showToast('Projects are limited to 512 files. Remove some files before saving.', true);
      return;
    }
    const paths = new Set();
    let contentBytes = 0;
    for (const item of payload.files) {
      const safePath = safeProjectPath(item.path);
      const pathKey = safePath?.toLocaleLowerCase('en-US');
      if (!safePath || safePath !== item.path || paths.has(pathKey)) {
        core.showToast('Cannot save unsafe or case-conflicting project path: ' + item.path, true);
        return;
      }
      paths.add(pathKey);
      if (item.binary && !item.imageData) {
        const stored = await core.readAsset(item.path).catch(() => null);
        if (stored?.imageData) item.imageData = stored.imageData;
        else { core.showToast('Could not retrieve asset data for ' + item.path + '. Re-import that asset before saving.', true); return; }
      }
      if (item.binary) {
        if (item.imageData.length > MAX_PROJECT_ASSET_BYTES || (Number(item.byteSize) || 0) > 15 * 1024 * 1024) {
          core.showToast('Asset ' + item.path + ' exceeds the project asset limit.', true);
          return;
        }
        contentBytes += item.imageData.length;
      } else {
        const size = utf8ByteLength(item.content || '');
        if (size > MAX_PROJECT_TEXT_BYTES) {
          core.showToast('Text file ' + item.path + ' exceeds the 8 MB project-file limit.', true);
          return;
        }
        contentBytes += size;
      }
      if (contentBytes > MAX_PROJECT_TOTAL_BYTES) {
        core.showToast('This project exceeds the 28 MB combined content limit.', true);
        return;
      }
    }
    const text = JSON.stringify(payload, null, 2);
    if (utf8ByteLength(text) > MAX_PROJECT_FILE_BYTES) {
      core.showToast('This project is larger than the 32 MB project-file limit. Remove some assets or files before saving.', true);
      return;
    }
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
    if (data.files.length > MAX_PROJECT_FILES) throw new Error('The project contains more than 512 files and is too large to open safely.');
    const clean = [], seenPaths = new Set();
    let assetBytes = 0, textBytes = 0;
    for (const item of data.files) {
      if (!item || typeof item.path !== 'string' || typeof item.name !== 'string') {
        throw new Error('The project contains a malformed file entry. Nothing was imported.');
      }
      const safePath = safeProjectPath(item.path);
      if (!safePath) throw new Error('The project contains an unsafe or unsupported file path: ' + item.path);
      const pathKey = safePath.toLocaleLowerCase('en-US');
      if (seenPaths.has(pathKey)) throw new Error('The project contains duplicate or case-conflicting file paths: ' + safePath);
      seenPaths.add(pathKey);
      const name = safePath.split('/').pop();
      if (item.binary === true) {
        if (typeof item.imageData !== 'string' || !/^data:[^,]+,/i.test(item.imageData)) {
          throw new Error('The binary asset ' + safePath + ' is missing valid data. Nothing was imported.');
        }
        if (item.imageData.length > MAX_PROJECT_ASSET_BYTES) throw new Error('The asset ' + safePath + ' is larger than the 16 MB import limit.');
        const byteSize = Number(item.byteSize) || 0;
        if (byteSize > 15 * 1024 * 1024) throw new Error('The asset ' + safePath + ' is larger than the 15 MB decoded asset limit.');
        assetBytes += item.imageData.length;
        clean.push({ name, path: safePath, binary: true, imageData: item.imageData, mimeType: item.mimeType || '', byteSize });
      } else if (typeof item.content === 'string') {
        const size = utf8ByteLength(item.content);
        if (size > MAX_PROJECT_TEXT_BYTES) throw new Error(name + ' is larger than the 8 MB text-file import limit.');
        textBytes += size;
        clean.push({ name, path: safePath, binary: false, content: item.content });
      } else {
        throw new Error('The file ' + safePath + ' has no readable content. Nothing was imported.');
      }
      if (assetBytes + textBytes > MAX_PROJECT_TOTAL_BYTES) {
        throw new Error('The project exceeds the 28 MB combined content limit. Nothing was imported.');
      }
    }
    if (!clean.length) throw new Error('The project file does not contain any usable files.');
    if (allFiles().length && !confirm('Replace the current project? Files and unsaved edits in this workspace will be removed.')) return;
    const importedAssets = clean.filter(item => item.binary).map(item => ({
      path: item.path, name: item.name, imageData: item.imageData, mimeType: item.mimeType, byteSize: item.byteSize
    }));
    if (importedAssets.length) await core.saveAssets(importedAssets);
    await core.clearFiles({ preserveAssetPaths: new Set(importedAssets.map(asset => asset.path)) });
    selectedAssetId = null;
    for (const item of clean) {
      if (item.binary) {
        core.addFile(item.name, '', { path: item.path, binary: true, imageData: item.imageData, mimeType: item.mimeType, byteSize: item.byteSize, quiet: true });
      } else {
        core.addFile(item.name, item.content, { path: item.path, quiet: true });
      }
    }
    const incoming = data.project || {};
    project.name = typeof incoming.name === 'string' ? incoming.name.slice(0, 80) : 'Imported Game';
    project.width = Math.max(320, Math.min(7680, Number(incoming.width) || 1280));
    project.height = Math.max(240, Math.min(4320, Number(incoming.height) || 720));
    project.template = typeof incoming.template === 'string' ? incoming.template : 'blank';
    const requestedStart = safeProjectPath(incoming.startFile || '');
    const startFile = clean.find(file => !file.binary && file.path === requestedStart && /\.html?$/i.test(file.name))
      || clean.find(file => !file.binary && /\.html?$/i.test(file.name));
    project.startFile = startFile?.path || 'index.html';
    $('projectName').value = project.name;
    $('projectWidth').value = project.width;
    $('projectHeight').value = project.height;
    $('projectTemplate').value = project.template;
    saveProjectMeta();
    core.syncExternalChanges();
    const start = allFiles().find(file => file.path === project.startFile);
    if (start) core.activate(start.id);
    markProjectSaved();
    core.showToast('Opened ' + project.name);
    hide('projectModal');
  }
  async function openProjectFile(file) {
    try {
      if (file.size > MAX_PROJECT_FILE_BYTES) throw new Error('Project files are limited to 32 MB. The current project was not changed.');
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
          "function save() { try { localStorage.setItem(saveKey, JSON.stringify({ ...state, costs })); } catch (error) { console.warn('Save unavailable', error); } }",
          "try { const saved = JSON.parse(localStorage.getItem(saveKey) || '{}'); if (saved && typeof saved === 'object') { const { costs: savedCosts, ...savedState } = saved; Object.assign(state, savedState); if (savedCosts && Number.isFinite(savedCosts.power) && savedCosts.power >= 25) costs.power = Math.min(1000000000000, Math.ceil(savedCosts.power)); if (savedCosts && Number.isFinite(savedCosts.auto) && savedCosts.auto >= 100) costs.auto = Math.min(1000000000000, Math.ceil(savedCosts.auto)); } } catch {}",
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
    selectedAssetId = null;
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
      if (files.length > MAX_PROJECT_FILES) throw new Error('Projects are limited to 512 files.');
      const entries = [];
      const paths = new Set();
      let contentBytes = 0;
      for (const file of files) {
        const safePath = safeProjectPath(file.path);
        const pathKey = safePath?.toLocaleLowerCase('en-US');
        if (!safePath || safePath !== file.path) throw new Error('Cannot export unsafe project path: ' + file.path);
        if (paths.has(pathKey)) throw new Error('Case-conflicting project path cannot be exported: ' + safePath);
        paths.add(pathKey);
        if (file.binary) {
          let data = file.imageData;
          if (!data) {
            const stored = await core.readAsset(file.path).catch(() => null);
            data = stored?.imageData || '';
          }
          if (!data) throw new Error('Could not include asset ' + file.path + ' in the ZIP.');
          if (data.length > MAX_PROJECT_ASSET_BYTES || (Number(file.byteSize) || 0) > 15 * 1024 * 1024) throw new Error('Asset ' + file.path + ' exceeds the project asset limit.');
          contentBytes += data.length;
          entries.push({ name: safePath, data: bytesFromDataURL(data) });
        } else {
          const size = utf8ByteLength(file.content || '');
          if (size > MAX_PROJECT_TEXT_BYTES) throw new Error('Text file ' + file.path + ' exceeds the 8 MB project-file limit.');
          contentBytes += size;
          entries.push({ name: safePath, data: new TextEncoder().encode(file.content) });
        }
        if (contentBytes > MAX_PROJECT_TOTAL_BYTES) throw new Error('The project exceeds the 28 MB combined content limit.');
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
  function uniqueProjectPath(requested) {
    const existing = new Set(allFiles().map(file => file.path.toLocaleLowerCase('en-US')));
    if (!existing.has(requested.toLocaleLowerCase('en-US'))) return requested;
    const dot = requested.lastIndexOf('.');
    const base = dot > requested.lastIndexOf('/') ? requested.slice(0, dot) : requested;
    const suffix = dot > requested.lastIndexOf('/') ? requested.slice(dot) : '';
    let number = 2;
    while (existing.has((base + '-' + number + suffix).toLocaleLowerCase('en-US'))) number++;
    return base + '-' + number + suffix;
  }
  function addOrUpdateTextFile(path, content, allowOverwrite = false) {
    const existing = allFiles().find(item => item.path.toLocaleLowerCase('en-US') === path.toLocaleLowerCase('en-US'));
    if (existing && existing.path !== path) throw new Error('A file already uses the case-insensitive path ' + path + ' as ' + existing.path + '. Rename it before generating this file.');
    if (existing?.binary) throw new Error('A binary asset already uses ' + path + '. Remove or rename it before generating this file.');
    if (existing && !allowOverwrite) throw new Error('A file already exists at ' + path + '. Choose another name or explicitly confirm replacement first.');
    let file = existing;
    if (file) { file.content = content; file.savedContent = content; }
    else file = core.addFile(path.split('/').pop(), content, { path, quiet: true });
    return file;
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
      await assertSafeImageSource(source);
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
      const metadataPath = uniqueProjectPath(directory + base + '.spritesheet.json');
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

  function projectContentVersion(files) {
    let hash = 2166136261;
    const update = value => {
      const text = String(value || '');
      for (let i = 0; i < text.length; i++) { hash ^= text.charCodeAt(i); hash = Math.imul(hash, 16777619); }
      hash ^= 255; hash = Math.imul(hash, 16777619);
    };
    for (const file of [...files].sort((a, b) => a.path.localeCompare(b.path))) {
      update(file.path);
      update(file.binary ? file.imageData || '' : file.content || '');
    }
    return (hash >>> 0).toString(36);
  }
  function createServiceWorkerSource(projectName, appShell, version) {
    const cachePrefix = 'moonlight-' + safeSlug(projectName) + '-';
    const cacheName = cachePrefix + String(version || '1');
    return [
      'const CACHE_PREFIX = ' + JSON.stringify(cachePrefix) + ';',
      'const CACHE_NAME = ' + JSON.stringify(cacheName) + ';',
      'const APP_SHELL = ' + JSON.stringify(appShell) + ';',
      'const OFFLINE_URL = new URL("./offline.html", self.registration.scope).href;',
      "self.addEventListener('install', event => {",
      '  event.waitUntil((async () => {',
      '    const cache = await caches.open(CACHE_NAME);',
      '    await Promise.all(APP_SHELL.map(async path => {',
      '      try { await cache.add(new Request(new URL(path, self.registration.scope).href, { cache: "reload" })); }',
      '      catch (error) { console.warn("Could not precache " + path, error); }',
      '    }));',
      '    await self.skipWaiting();',
      '  })());',
      '});',
      "self.addEventListener('activate', event => {",
      '  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME).map(key => caches.delete(key)))).then(() => self.clients.claim()));',
      '});',
      "self.addEventListener('fetch', event => {",
      '  const request = event.request;',
      '  if (request.method !== "GET") return;',
      '  const url = new URL(request.url);',
      '  if (url.origin !== self.location.origin) return;',
      '  event.respondWith((async () => {',
      '    const cache = await caches.open(CACHE_NAME);',
      '    try {',
      '      const response = await fetch(request, { cache: "no-cache" });',
      '      if (response && response.ok && response.type !== "opaque") await cache.put(request, response.clone()).catch(error => console.warn("Cache update failed.", error));',
      '      return response;',
      '    } catch (error) {',
      '      const cached = await cache.match(request);',
      '      if (cached) return cached;',
      '      if (request.mode === "navigate") return (await cache.match(OFFLINE_URL)) || Response.error();',
      '      throw error;',
      '    }',
      '  })());',
      '});'
    ].join('\n');
  }
  async function generatePWA() {
    const startPath = safeProjectPath(project.startFile || 'index.html');
    if (!startPath) { core.showToast('Choose a valid starting page before creating PWA files.', true); return; }
    const startFile = allFiles().find(file => !file.binary && file.path === startPath);
    if (!startFile || !/\.html?$/i.test(startFile.name)) { core.showToast('The selected starting page is missing.', true); return; }
    const encodeProjectPath = path => path.split('/').map(encodeURIComponent).join('/');
    const appShell = ['./manifest.webmanifest', './pwa-icon.svg', './offline.html', './' + encodeProjectPath(startPath)]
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
    const generatedPaths = ['manifest.webmanifest', 'pwa-icon.svg', 'offline.html', 'service-worker.js'];
    const hashFiles = [];
    for (const file of allFiles()) {
      if (generatedPaths.includes(file.path)) continue;
      if (file.binary && !file.imageData) {
        const stored = await core.readAsset(file.path);
        if (!stored?.imageData) {
          core.showToast('Cannot read ' + file.path + ' from browser storage. Repair or reimport the asset before generating offline files.', true);
          return;
        }
        hashFiles.push({ ...file, imageData: stored.imageData });
      } else hashFiles.push(file);
    }
    const workerVersion = projectContentVersion(hashFiles);
    const worker = createServiceWorkerSource(project.name, [...new Set(appShell)], workerVersion);
    const generatedFiles = allFiles();
    const generatedConflicts = generatedPaths.map(path => ({
      path,
      file: generatedFiles.find(file => file.path.toLocaleLowerCase('en-US') === path.toLocaleLowerCase('en-US'))
    })).filter(item => item.file);
    const caseConflict = generatedConflicts.find(item => item.file.path !== item.path);
    if (caseConflict) {
      core.showToast('Rename ' + caseConflict.file.path + ' to ' + caseConflict.path + ' before generating PWA files.', true);
      return;
    }
    const binaryConflict = generatedConflicts.find(item => item.file.binary);
    if (binaryConflict) {
      core.showToast('Remove or rename the binary asset ' + binaryConflict.path + ' before generating PWA files.', true);
      return;
    }
    const existingGenerated = generatedPaths.filter(path => generatedFiles.some(file => file.path === path));
    const alreadyRegistered = /navigator\.serviceWorker\.register/.test(startFile.content);
    const alreadyLinked = /<link\b(?=[^>]*rel\s*=\s*['"]manifest['"])/i.test(startFile.content);
    if ((existingGenerated.length || alreadyRegistered || alreadyLinked) &&
        !confirm('Replace existing PWA files or PWA setup in the starting page? Existing generated files will be overwritten.')) return;
    addOrUpdateTextFile('manifest.webmanifest', JSON.stringify(manifest, null, 2), true);
    addOrUpdateTextFile('pwa-icon.svg', icon, true);
    addOrUpdateTextFile('offline.html', offline, true);
    addOrUpdateTextFile('service-worker.js', worker, true);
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
    $('projectStartFile').addEventListener('change', () => {
      project.startFile = $('projectStartFile').value;
      const start = allFiles().find(file => !file.binary && file.path === project.startFile);
      if (start) core.setPreview(start.id);
      saveProjectMeta();
    });
    $('projectTemplate').addEventListener('change', () => { project.template = $('projectTemplate').value; saveProjectMeta(); });
    $('runDiagnosticsBtn').addEventListener('click', openDiagnostics);
    $('assetImportBtn').addEventListener('click', () => $('assetInput').click());
    $('sliceSpritesBtn').addEventListener('click', sliceSpriteSheet);
    $('assetInput').addEventListener('change', async event => { await core.readInputs([...event.target.files]); event.target.value = ''; selectedAssetId = null; renderAssetBrowser(); updateProjectUI(); });
    $('assetSearch').addEventListener('input', renderAssetBrowser);
    $('assetFilter').addEventListener('change', renderAssetBrowser);
    $('diagnosticsRefresh').addEventListener('click', runDiagnostics);
    $('insertSnippetBtn').addEventListener('click', insertSelectedSnippet);
    $('snippetSearch').addEventListener('input', renderSnippets);
    $('buildSaveProject').addEventListener('click', saveProject);
    $('buildExportZip').addEventListener('click', exportZip);
    $('buildPwaBtn').addEventListener('click', () => generatePWA().catch(error => core.showToast(error?.message || 'Could not generate PWA files.', true)));
    $('buildRunChecks').addEventListener('click', () => { hide('buildModal'); openDiagnostics(); });
    document.querySelectorAll('[data-open-tool]').forEach(button => button.addEventListener('click', () => {
      const tool = button.dataset.openTool;
      if (tool === 'assets') openAssetBrowser();
      else if (tool === 'sprites') window.MoonlightPixelEditor?.open();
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
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape') {
        const open = [...document.querySelectorAll('.studio-modal.open')].pop();
        if (open) { hide(open.id); return; }
      }
      const mod = event.ctrlKey || event.metaKey;
      if (mod && event.shiftKey && event.key.toLowerCase() === 's') { event.preventDefault(); saveProject(); }
      else if (mod && event.shiftKey && event.key.toLowerCase() === 'e') { event.preventDefault(); exportZip(); }
      else if (mod && event.shiftKey && event.key.toLowerCase() === 'a') { event.preventDefault(); openAssetBrowser(); }
    });
    applyViewport();
  }
  core.ready.then(() => {
    loadProjectMeta();
    bind();
    updateProjectUI();
    const start = allFiles().find(file => !file.binary && file.path === project.startFile);
    if (start) core.setPreview(start.id);
  }).catch(error => console.error('Moonlight Game Studio tools failed to initialize:', error));
})();