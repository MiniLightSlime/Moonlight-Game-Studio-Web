import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const html = readFileSync('index.html', 'utf8');
const tools = readFileSync('studio-tools.js', 'utf8');
const spriteEditor = readFileSync('sprite-editor.js', 'utf8');
const version = readFileSync('VERSION', 'utf8').trim();
const changelog = readFileSync('CHANGELOG.md', 'utf8');
assert.match(version, /^\d+\.\d+\.\d+$/, 'VERSION must use standard major.minor.patch semantic versioning.');
const releaseHeading = '## [' + version + '] - ';
assert.ok(changelog.split('\n').some(line => line.startsWith(releaseHeading) && /^\d{4}-\d{2}-\d{2}$/.test(line.slice(releaseHeading.length))), 'CHANGELOG.md must contain a dated entry for VERSION.');
assert.ok(html.includes('<title>Moonlight Game Studio v' + version + '</title>'), 'Browser title must match VERSION.');
assert.ok(html.includes('id="app-version">v' + version + '</span>'), 'Visible app version must match VERSION.');
const studioCss = readFileSync('studio-tools.css', 'utf8');

const inlineScripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
assert.equal(inlineScripts.length, 1, 'Expected one inline core editor script.');
new vm.Script(inlineScripts[0][1], { filename: 'index.html:inline-core' });
new vm.Script(tools, { filename: 'studio-tools.js' });
new vm.Script(spriteEditor, { filename: 'sprite-editor.js' });

assert.match(html, /href=["']studio-tools\.css["']/);
assert.match(html, /src=["']studio-tools\.js["']/);
assert.match(html, /src=["']sprite-editor\.js["']/);
assert.match(html, /id="pixelCanvas" width="16" height="16"/, 'The default sprite canvas must be 16 × 16.');
assert.match(html, /id="pixelGridCanvas" width="16" height="16"/, 'The pixel grid must start at 16 × 16.');
assert.match(html, /id="pixelWidth" type="number" min="1" max="256" value="16"/);
assert.match(html, /id="pixelHeight" type="number" min="1" max="256" value="16"/);
assert.match(html, /id="pixelZoomFit"/, 'The sprite editor must expose a Fit control.');
const topbarMarkup = html.match(/<header class="topbar">([\\s\\S]*?)<\\/header>/)?.[1] || '';
assert.ok(topbarMarkup, 'The main application top bar must exist.');
assert.match(topbarMarkup, /<div class="topbar-tools"[^>]*role="toolbar"[^>]*aria-label="Game design tools"/, 'Game design tools should be grouped in the main top bar.');
const topbarTools = [...topbarMarkup.matchAll(/data-open-tool="(assets|sprites|scene|diagnostics|snippets|build)"/g)].map(match => match[1]);
assert.deepEqual(topbarTools, ['assets', 'sprites', 'scene', 'diagnostics', 'snippets', 'build'], 'All six tools should have direct top-bar launchers in a predictable order.');
assert.doesNotMatch(html, /id="toolsModal"/, 'The separate Tools submenu should be removed.');
assert.match(studioCss, /\\.topbar-tools\\s*\\{[^}]*overflow-x:\\s*auto/s, 'The top-bar tool launchers should remain reachable on narrow screens.');
assert.match(studioCss, /\.pixel-dialog\s*\{[^}]*width:\s*calc\(100vw - 16px\)/s, 'The sprite editor should use the available screen space.');
assert.match(studioCss, /\.pixel-canvas-wrap\s*\{[^}]*background-position:\s*0 0,\s*48px 48px;[^}]*background-size:\s*96px 96px;/s, 'The default transparency checkerboard should represent four sprite pixels per square at 12× zoom.');
assert.match(spriteEditor, /checkerboardMetrics\(state\.zoom\)/, 'The transparency checkerboard must scale with the sprite canvas zoom.');
const ids = [...html.matchAll(/\bid=["']([^"']+)["']/g)].map(match => match[1]);
assert.equal(new Set(ids).size, ids.length, 'HTML contains duplicate element IDs.');
const idSet = new Set(ids);
const missingIds = [...new Set([...tools.matchAll(/\$\(['"]([^'"]+)['"]\)/g)].map(match => match[1]))]
  .filter(id => !idSet.has(id));
assert.deepEqual(missingIds, [], 'Tool JavaScript references missing HTML IDs.');
const missingSpriteIds = [...new Set([...spriteEditor.matchAll(/\$\(['"]([^'"]+)['"]\)/g)].map(match => match[1]))]
  .filter(id => !idSet.has(id));
assert.deepEqual(missingSpriteIds, [], 'Pixel sprite editor references missing HTML IDs.');
for (const id of ['projectModal', 'assetModal', 'sceneModal', 'diagnosticsModal', 'snippetsModal', 'buildModal', 'sceneAddTilemap', 'buildPwaBtn', 'sliceSpritesBtn', 'pixelEditorModal', 'pixelCanvas', 'pixelGridCanvas', 'pixelPalette', 'pixelSaveBtn', 'pixelDownloadBtn']) {
  assert.ok(idSet.has(id), 'Missing expected tool interface: ' + id);
}
assert.match(inlineScripts[0][1], /offline-html-studio-draft-v1/);
assert.match(inlineScripts[0][1], /offline-html-studio-assets-v1/);
assert.match(inlineScripts[0][1], /previewTokenStores/, 'Preview storage must be associated with a preview token.');
assert.match(inlineScripts[0][1], /expectedStoreKey/, 'Preview storage writes must match the token’s original page key.');
assert.match(inlineScripts[0][1], /\.aac/);
assert.match(inlineScripts[0][1], /\.flac/);
assert.match(inlineScripts[0][1], /\.mov/);
assert.match(inlineScripts[0][1], /Remove .* from this project/, 'Removing a project file must require an explicit confirmation.');
assert.match(spriteEditor, /state\.savedPath \|\| uniqueAssetPath/, 'Repeated sprite saves should reuse their saved path.');
assert.match(spriteEditor, /pointercancel', cancelStroke/, 'Interrupted sprite strokes should be cancelled.');
assert.match(spriteEditor, /key === 's'.*saveToProject/s, 'Ctrl+S should save the open sprite.');

function extract(source, startMarker, endMarker) {
  const start = source.indexOf(startMarker);
  const end = source.indexOf(endMarker, start);
  assert.ok(start >= 0 && end > start, 'Could not locate validation source block: ' + startMarker);
  return source.slice(start, end);
}

const fitContext = vm.createContext({});
vm.runInContext(extract(spriteEditor, 'function calculateFitZoom(', 'function fitCanvasToViewport()') + '\nthis.calculateFitZoom = calculateFitZoom;', fitContext);
assert.equal(fitContext.calculateFitZoom(640, 480, 16, 16), 30, '16 × 16 sprites should scale to fit the shorter workspace dimension.');
assert.equal(fitContext.calculateFitZoom(300, 200, 256, 128), 1, 'Large sprites should fit at a crisp minimum 1× scale.');
assert.equal(fitContext.calculateFitZoom(0, 200, 16, 16), 1, 'A hidden workspace should use a safe fallback scale.');

const checkerboardContext = vm.createContext({ Math });
vm.runInContext(extract(spriteEditor, 'function checkerboardMetrics(', 'function updateCanvasDisplay()') + '\nthis.checkerboardMetrics = checkerboardMetrics;', checkerboardContext);
assert.equal(checkerboardContext.checkerboardMetrics(1).squareSize, 4, 'At 1× zoom, one checkerboard square should span four sprite pixels.');
assert.equal(checkerboardContext.checkerboardMetrics(1).patternSize, 8);
assert.equal(checkerboardContext.checkerboardMetrics(12).squareSize, 48, 'At 12× zoom, one checkerboard square should still span four sprite pixels.');
assert.equal(checkerboardContext.checkerboardMetrics(12).patternSize, 96);
assert.equal(checkerboardContext.checkerboardMetrics(32).squareSize, 128, 'Checkerboard squares should grow with canvas zoom.');

const safeContext = vm.createContext({});
vm.runInContext(extract(tools, 'function safeProjectPath(', 'const escapeHTML') + '\nthis.safeProjectPath = safeProjectPath;', safeContext);
assert.equal(safeContext.safeProjectPath('assets/player.png'), 'assets/player.png');
assert.equal(safeContext.safeProjectPath('folder/./script.js'), 'folder/script.js');
assert.equal(safeContext.safeProjectPath('../outside.txt'), null);
assert.equal(safeContext.safeProjectPath('/absolute.txt'), null);
assert.equal(safeContext.safeProjectPath('C:\\outside.txt'), null);

const templateContext = vm.createContext({
  escapeHTML: value => String(value).replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[character]))
});
vm.runInContext(extract(tools, 'function makeTemplateFiles(', 'async function createProject()') + '\nthis.makeTemplateFiles = makeTemplateFiles;', templateContext);
for (const name of ['blank', 'clicker', 'platformer', 'topdown', 'puzzle', 'visualnovel']) {
  const files = templateContext.makeTemplateFiles(name, 'Validation Game');
  assert.equal(files.length, 3, name + ' template should create three starter files.');
  const page = files.find(file => file.name === 'index.html');
  const css = files.find(file => file.name === 'style.css');
  const game = files.find(file => file.name === 'game.js');
  assert.ok(page && css && game, name + ' template is missing a starter file.');
  new vm.Script(game.content, { filename: name + '/game.js' });
}

const snippetStart = tools.indexOf('const snippets = [') + 'const snippets = '.length;
const snippetEnd = tools.indexOf('function renderSnippets()', snippetStart);
assert.ok(snippetStart >= 0 && snippetEnd > snippetStart, 'Could not locate snippet library.');
const snippets = vm.runInNewContext(tools.slice(snippetStart, snippetEnd).trim().replace(/;\s*$/, ''));
assert.ok(snippets.length >= 10, 'Expected a useful starter snippet library.');
for (const snippet of snippets) new vm.Script(snippet.code, { filename: 'snippet:' + snippet.id });

const zipContext = vm.createContext({ TextEncoder, Blob, Uint8Array, DataView });
vm.runInContext(extract(tools, 'function crc32(', 'async function exportZip()') + '\nthis.zipStored = zipStored;', zipContext);
const archive = zipContext.zipStored([{ name: 'index.html', data: '<h1>validation</h1>' }]);
const archiveBytes = new Uint8Array(await archive.arrayBuffer());
const archiveView = new DataView(archiveBytes.buffer);
assert.equal(archiveView.getUint32(0, true), 0x04034b50, 'ZIP local-file header is invalid.');
assert.equal(archiveView.getUint32(archiveBytes.length - 22, true), 0x06054b50, 'ZIP end record is invalid.');
assert.throws(() => zipContext.zipStored(new Array(65536).fill({ name: 'x', data: '' })), /65,535/, 'ZIP32 must reject too many entries.');

const sceneContext = vm.createContext({ safeProjectPath: safeContext.safeProjectPath, MAX_SCENE_OBJECTS: 500, Math });
vm.runInContext(extract(tools, 'function normalizeSceneObjects(', 'function openSceneDesigner()') + '\nthis.normalizeSceneObjects = normalizeSceneObjects;', sceneContext);
const unsafeScene = sceneContext.normalizeSceneObjects([
  { id: 'same', type: 'tilemap', columns: 9999, rows: 9999, cellSize: 9999, tiles: 'not-an-array', x: 1e20 },
  { id: 'same', type: 'rect', w: -5, h: 0, text: '<unsafe>' },
  { type: 'unknown' }
]);
assert.equal(unsafeScene.length, 2, 'Unknown scene object types should be ignored.');
assert.equal(unsafeScene[0].columns, 64);
assert.equal(unsafeScene[0].rows, 64);
assert.equal(unsafeScene[0].cellSize, 128);
assert.equal(unsafeScene[0].tiles.length, 4096);
assert.equal(unsafeScene[0].x, 3840);
assert.ok(unsafeScene[1].w >= 1 && unsafeScene[1].h >= 1);
assert.notEqual(unsafeScene[0].id, unsafeScene[1].id, 'Scene object IDs should be unique.');

const pwaContext = vm.createContext({
  safeSlug: value => String(value || 'moonlight-game').trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'moonlight-game'
});
vm.runInContext(extract(tools, 'function createServiceWorkerSource(', 'async function generatePWA()') + '\nthis.createServiceWorkerSource = createServiceWorkerSource;', pwaContext);
const workerSource = pwaContext.createServiceWorkerSource('Validation Game', ['./', './index.html']);
new vm.Script(workerSource, { filename: 'service-worker.js' });
assert.match(workerSource, /CACHE_PREFIX/);
assert.match(workerSource, /offline\.html/);
assert.match(workerSource, /request\.mode === "navigate"/, 'Offline HTML should only replace failed navigation requests.');
assert.match(tools, /MAX_SCENE_OBJECTS = 500/);
assert.match(tools, /normalizeSceneObjects/);
assert.match(tools, /scene\.objects = normalizeSceneObjects\(parsed\.objects\)/);
assert.match(tools, /createdIds\.map\(id => core\.removeFile\(id\)/, 'Sprite-sheet slicing should roll back partial exports.');

console.log('Moonlight Game Studio validation passed.');
console.log('Checked release version ' + version + ', 16 × 16 sprite defaults, fit math, four-pixel checkerboard scaling, core/tool/sprite-editor JavaScript, interface IDs, project path safety, six templates, ' + snippets.length + ' snippets, ZIP32 limits, and PWA navigation fallback.');
