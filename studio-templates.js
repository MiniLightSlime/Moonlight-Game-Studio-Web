(() => {
  'use strict';
  const escapeHTML = value => String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  function makeFiles(id, title) {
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
  window.MoonlightStudioTemplates = Object.freeze({ makeFiles });
})();
