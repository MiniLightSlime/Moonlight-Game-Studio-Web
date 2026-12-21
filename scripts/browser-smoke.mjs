import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { chromium } from 'playwright';

const root = process.cwd();
const mimeTypes = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8'
};

const server = createServer(async (request, response) => {
  try {
    const pathname = decodeURIComponent(new URL(request.url || '/', 'http://127.0.0.1').pathname);
    const relative = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
    const filePath = resolve(root, relative);
    if (filePath !== root && !filePath.startsWith(root + sep)) {
      response.writeHead(403).end('Forbidden');
      return;
    }
    const data = await readFile(filePath);
    response.writeHead(200, { 'content-type': mimeTypes[extname(filePath)] || 'application/octet-stream' });
    response.end(data);
  } catch {
    response.writeHead(404).end('Not found');
  }
});

await new Promise(resolveListen => server.listen(0, '127.0.0.1', resolveListen));
const address = server.address();
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const pageErrors = [], consoleErrors = [], browserDialogs = [];
let acceptNextBeforeUnload = false;
page.on('dialog', async dialog => { browserDialogs.push(dialog.type()); if(dialog.type()==='beforeunload'&&acceptNextBeforeUnload){acceptNextBeforeUnload=false;await dialog.accept();}else await dialog.dismiss(); });
page.on('pageerror', error => pageErrors.push(error.stack || error.message));
page.on('console', message => { if (message.type() === 'error') consoleErrors.push(message.text()); });
async function waitForStudio() {
  try {
    await page.waitForFunction(() => Boolean(window.MoonlightStudio?.ready), null, { timeout: 10000 });
    await page.evaluate(() => window.MoonlightStudio.ready);
  } catch (error) {
    throw new Error('Studio did not initialize. Page errors: ' + pageErrors.join(' | ') + '. Console errors: ' + consoleErrors.join(' | ') + '. ' + error.message);
  }
}

try {
  await page.goto('http://127.0.0.1:' + address.port + '/');
  await waitForStudio();
  assert.equal(await page.locator('#viewbox').evaluate(el => getComputedStyle(el).overflowY), 'auto',
    'Responsive preview content should remain scrollable instead of being clipped.');
  const previewGeometry = async () => page.evaluate(() => {
    const frame = document.querySelector('#preview').getBoundingClientRect();
    const info = document.querySelector('.preview-info').getBoundingClientRect();
    return { frameBottom: frame.bottom, infoTop: info.top, overlap: frame.bottom > info.top + 1 };
  });
  assert.equal((await previewGeometry()).overlap, false, 'The preview status bar must not overlap the iframe.');
  await page.locator('#consoleBtn').click();
  await page.locator('#console').waitFor({ state: 'visible' });
  assert.equal((await previewGeometry()).overlap, false, 'Opening the console must not cause the preview status bar to cover the iframe.');
  assert.ok(await page.locator('#preview').evaluate(el => el.getBoundingClientRect().height) >= 160,
    'The preview should retain a useful visible height while the console is open.');
  await page.locator('#consoleBtn').click();
  assert.equal(await page.locator('#folderBtn').count(), 0, 'The separate Folder button should be removed.');
  assert.equal(await page.locator('#openChoiceModal').count(), 0, 'Open should no longer show a centered choice modal.');
  assert.equal(await page.locator('#fileInput').getAttribute('multiple'), '', 'The direct file picker should allow multiple files.');
  await page.evaluate(() => { window.showOpenFilePicker = undefined; });
  const initialProjectFileCount = await page.locator('#fileList .file-entry').count();
  const openChooserPromise = page.waitForEvent('filechooser');
  await page.locator('#openBtn').click();
  const openChooser = await openChooserPromise;
  await openChooser.setFiles([
    { name: 'opened-through-open.html', mimeType: 'text/html', buffer: Buffer.from('<!doctype html><title>Opened</title>') },
    { name: 'opened-style.css', mimeType: 'text/css', buffer: Buffer.from('body { color: navy; }') }
  ]);
  await page.waitForFunction(() => window.MoonlightStudio.getFileByPath('opened-through-open.html') && window.MoonlightStudio.getFileByPath('opened-style.css'));
  assert.equal(await page.locator('#fileList .file-entry').count(), initialProjectFileCount + 2, 'Opening multiple files should add each selected file without removing the starter file.');
  await page.locator('#fileList .file-select').nth(0).check();
  await page.locator('#fileList .file-select').nth(1).check();
  assert.equal(await page.locator('#fileSelectionCount').textContent(), '2 selected', 'Project files should support selecting multiple files at once.');
  assert.equal(await page.locator('#activeFileName').textContent(), 'opened-through-open.html', 'Selecting files should not switch the active editor file.');
  await page.locator('#fileList .file-select').nth(0).uncheck();
  assert.equal(await page.locator('#fileSelectionCount').textContent(), '1 selected');
  await page.locator('#fileList .file-select').nth(1).uncheck();
  assert.equal(await page.locator('#fileSelectionCount').textContent(), 'Select files');
  await page.evaluate(() => {
    const core = window.MoonlightStudio;
    core.addFile('alpha.html', '<!doctype html><title>Alpha</title>', { path: 'alpha.html', quiet: true });
    core.addFile('zeta.html', '<!doctype html><title>Zeta</title>', { path: 'zeta.html', quiet: true });
    core.addFile('sprite-notes.txt', 'sprite asset notes', { path: 'sprites/sprite-notes.txt', quiet: true });
    core.addFile('nested.txt', 'nested file', { path: 'assets/ui/nested.txt', quiet: true });
  });
  assert.equal(await page.locator('#tabs .tab[data-file-path="sprites/sprite-notes.txt"]').count(), 0,
    'Sprite files should remain in the sidebar without appearing in the editor tab strip.');
  assert.equal(await page.locator('#fileList .file-entry[data-file-path="sprites/sprite-notes.txt"]').count(), 1,
    'Sprite files should remain accessible in the sidebar finder.');
  const assetsFolder = page.locator('#fileList .file-folder-row[aria-label="Collapse folder assets"]').first();
  await assetsFolder.click();
  assert.equal(await page.locator('#fileList .file-entry[data-file-path="assets/ui/nested.txt"]').evaluate(element => element.hidden), true,
    'Collapsing a project folder should hide its nested files.');
  await page.locator('#fileList .file-folder-row[aria-label="Expand folder assets"]').first().click();
  const browserAlpha = page.locator('#fileList .file-entry[data-file-path="alpha.html"]');
  const browserZeta = page.locator('#fileList .file-entry[data-file-path="zeta.html"]');
  await browserZeta.dragTo(browserAlpha);
  const reorderedBrowserFiles = await page.locator('#fileList .file-entry').evaluateAll(elements => elements.map(element => element.dataset.filePath));
  assert.ok(reorderedBrowserFiles.indexOf('zeta.html') < reorderedBrowserFiles.indexOf('alpha.html'),
    'Project files should be rearrangeable in the sidebar.');
  const browserRows = await page.locator('#fileList').evaluate(element => [...element.children].map(child => child.classList.contains('file-folder-row') ? 'folder' : 'file'));
  assert.ok(browserRows.lastIndexOf('file') < browserRows.indexOf('folder'),
    'Project folders should be grouped after files in the sidebar.');
  const checkboxSize = await page.locator('#fileList .file-select').first().evaluate(element => ({ width: getComputedStyle(element).width, height: getComputedStyle(element).height }));
  assert.ok(parseFloat(checkboxSize.width) <= 16 && parseFloat(checkboxSize.height) <= 16,
    'File-browser selection checkboxes should be compact.');
  const alphaTab = page.locator('#tabs .tab[data-file-path="alpha.html"]');
  const zetaTab = page.locator('#tabs .tab[data-file-path="zeta.html"]');
  await zetaTab.dragTo(alphaTab);
  const reorderedTabs = await page.locator('#tabs .tab').evaluateAll(elements => elements.map(element => element.dataset.filePath));
  assert.ok(reorderedTabs.indexOf('zeta.html') < reorderedTabs.indexOf('alpha.html'),
    'Editor tabs should be rearrangeable by dragging one tab before another.');
  const alphaFileControl = page.locator('#fileList .file-entry[data-file-path="alpha.html"] .file');
  await alphaFileControl.focus();
  await alphaFileControl.press('Alt+ArrowUp');
  const keyboardFileOrder = await page.locator('#fileList .file-entry').evaluateAll(elements => elements.map(element => element.dataset.filePath));
  assert.ok(keyboardFileOrder.indexOf('alpha.html') < keyboardFileOrder.indexOf('zeta.html'),
    'Project files should be reorderable with Alt+Up when their Edit control is focused.');
  await page.waitForFunction(() => /File alpha\.html moved to position/.test(document.querySelector('#a11yAnnouncements')?.textContent || ''));
  assert.match(await page.locator('#a11yAnnouncements').textContent(), /File alpha\.html moved to position/,
    'Keyboard file reordering should be announced to assistive technology.');
  const alphaTabControl = page.locator('#tabs .tab[data-file-path="alpha.html"] .tab-main');
  await alphaTabControl.focus();
  await alphaTabControl.press('Alt+ArrowUp');
  const keyboardTabOrder = await page.locator('#tabs .tab').evaluateAll(elements => elements.map(element => element.dataset.filePath));
  assert.ok(keyboardTabOrder.indexOf('alpha.html') < keyboardTabOrder.indexOf('zeta.html'),
    'Editor tabs should be reorderable with Alt+Up when their Select button is focused.');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.evaluate(() => {
    window.__reorderAnimationCalls = 0;
    window.__originalElementAnimate = Element.prototype.animate;
    Element.prototype.animate = function (...args) {
      window.__reorderAnimationCalls++;
      return window.__originalElementAnimate.apply(this, args);
    };
  });
  await page.locator('#tabs .tab[data-file-path="zeta.html"]').dragTo(page.locator('#tabs .tab[data-file-path="alpha.html"]'));
  assert.equal(await page.evaluate(() => window.__reorderAnimationCalls), 0,
    'Live reorder animations should be skipped when reduced motion is requested.');
  const reducedMotionDuration = await page.locator('#tabs .tab').first().evaluate(element => getComputedStyle(element).transitionDuration);
  assert.ok(parseFloat(reducedMotionDuration) <= 0.01,
    'The tab strip should use effectively disabled transitions when reduced motion is enabled.');
  await page.evaluate(() => {
    Element.prototype.animate = window.__originalElementAnimate;
    delete window.__originalElementAnimate;
    delete window.__reorderAnimationCalls;
  });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  assert.equal(await page.locator('#workspaceTabs .workspace-tab-settings').count(), 0,
    'Project tabs should not render a redundant settings gear.');
  assert.equal(await page.locator('#openFolderBtn').count(), 0, 'The redundant Folder button should not be present.');
  assert.equal(await page.locator('#openFolderBtn').count(), 0, 'The redundant Folder button should not be present.');
  assert.equal(await page.locator('#folderInput').count(), 0, 'The removed Folder action should not leave an unused picker behind.');
  assert.equal(await page.locator('#openMenu').count(), 0, 'The Open dropdown should be removed.');
  await page.locator('#saveBtn').click();
  assert.equal(await page.locator('#saveMenu').getAttribute('open'), '');
  assert.equal(await page.locator('#saveFileChoice').isVisible(), true);
  assert.equal(await page.locator('#saveProjectChoice').isVisible(), true, 'Save should offer the complete editable project.');
  assert.equal(await page.locator('#saveStandaloneChoice').isVisible(), true, 'Save should offer standalone HTML export.');
  await page.evaluate(() => {
    window.__savedFilePickerOptions = null;
    window.showSaveFilePicker = async options => {
      window.__savedFilePickerOptions = options;
      return { name: options.suggestedName, createWritable: async () => ({ write: async () => {}, close: async () => {} }) };
    };
  });
  await page.locator('#saveFileChoice').click();
  await page.waitForFunction(() => Boolean(window.__savedFilePickerOptions));
  assert.equal(await page.evaluate(() => window.__savedFilePickerOptions.suggestedName), 'opened-through-open.html',
    'Saving a source file should preserve its normal filename instead of adding an automatic version suffix.');
  await page.evaluate(async () => {
    const core = window.MoonlightStudio;
    await core.clearFiles();
    window.__dynamicAssetLoads = 0;
    window.__dynamicAssetRequests = 0;
    window.addEventListener('message', event => {
      if (event.data?.__studioAssetRequest === true) window.__dynamicAssetRequests++;
      if (event.data?.__dynamicAssetLoaded === 1) window.__dynamicAssetLoads++;
    });
    core.addFile('index.html', '<!doctype html><html><head><link rel="stylesheet" href="css/game.css"></head><body><img id="hero" src="assets/hero.png"><img id="runtime-property"><img id="runtime-attribute"><script>const propertyImage=document.getElementById("runtime-property");const attributeImage=document.getElementById("runtime-attribute");propertyImage.onload=()=>{if(propertyImage.currentSrc.startsWith("data:image/png"))parent.postMessage({__dynamicAssetLoaded:propertyImage.naturalWidth},"*")};attributeImage.onload=()=>{if(attributeImage.currentSrc.startsWith("data:image/png"))parent.postMessage({__dynamicAssetLoaded:attributeImage.naturalWidth},"*")};propertyImage.src="sprites/player.png";attributeImage.setAttribute("src","./sprites/player.png");</script><h1>Standalone game</h1><script src="js/game.js"></script></body></html>', { path: 'index.html', quiet: true });
    core.addFile('game.css', 'body { background: rgb(1, 2, 3); }', { path: 'css/game.css', quiet: true });
    core.addFile('game.js', 'window.standaloneBundleLoaded = true;', { path: 'js/game.js', quiet: true });
    core.addFile('hero.png', '', { path: 'assets/hero.png', binary: true, imageData: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/5h8AAAAASUVORK5CYII=', mimeType: 'image/png', byteSize: 68, quiet: true });
    core.addFile('player.png', '', { path: 'sprites/player.png', binary: true, imageData: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/5h8AAAAASUVORK5CYII=', mimeType: 'image/png', byteSize: 68, quiet: true });
    core.setPreview(core.getFileByPath('index.html').id);
    await core.refreshPreview();
  });
  try {
    await page.waitForFunction(() => window.__dynamicAssetLoads === 2, null, { timeout: 10000 });
  } catch (error) {
    const diagnostics = await page.evaluate(() => ({
      requests: window.__dynamicAssetRequests,
      loads: window.__dynamicAssetLoads,
      previewConsole: document.querySelector('#consoleOutput')?.innerText || ''
    }));
    throw new Error('Dynamic project asset loading failed: ' + JSON.stringify(diagnostics) + '. ' + error.message);
  }
  assert.equal(await page.evaluate(() => window.__dynamicAssetLoads), 2,
    'Dynamically assigned image src properties and setAttribute paths should resolve project assets in the preview.');
  await page.locator('[data-open-tool="assets"]').click();
  await page.locator('#assetModal').waitFor({ state: 'visible' });
  assert.equal(await page.locator('#assetFolderInput').count(), 1, 'The asset browser should support importing complete folders.');
  await page.locator('#assetInput').setInputFiles([{
    name: 'imported-image.png',
    mimeType: 'image/png',
    buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/5h8AAAAASUVORK5CYII=', 'base64')
  }]);
  await page.waitForFunction(() => window.MoonlightStudio.getFiles().some(file => file.path === 'sprites/imported-image.png'));
  assert.equal(await page.evaluate(() => window.MoonlightStudio.getFiles().some(file => file.path === 'sprites/imported-image.png')), true,
    'Images imported through + Files should be stored under sprites/.');
  await page.getByRole('button', { name: 'Open folder sprites' }).click();
  assert.equal(await page.locator('#assetList .asset-row-open').count(), 2, 'Opening a folder should show only its direct assets.');
  assert.match(await page.locator('#assetList').textContent(), /player\.png/, 'Folder navigation should preserve the asset filename.');
  await page.locator('#assetBreadcrumbs').getByRole('button', { name: 'Project assets' }).click();
  await page.locator('[data-close-modal="assetModal"]').click();
  await page.locator('#saveBtn').click();
  const standaloneDownloadPromise = page.waitForEvent('download', { timeout: 10000 });
  await page.locator('#saveStandaloneChoice').click();
  const standaloneDownload = await standaloneDownloadPromise;
  assert.match(standaloneDownload.suggestedFilename(), /\.html$/i, 'Standalone export should download an HTML file.');
  const standalonePath = await standaloneDownload.path();
  const standaloneHtml = await readFile(standalonePath, 'utf8');
  assert.match(standaloneHtml, /background: rgb\(1, 2, 3\)/, 'Standalone export should inline local CSS.');
  assert.match(standaloneHtml, /standaloneBundleLoaded/, 'Standalone export should inline local JavaScript.');
  assert.match(standaloneHtml, /data:image\/png;base64,/, 'Standalone export should embed local image assets.');
  assert.doesNotMatch(standaloneHtml, /href="css\/game\.css"|src="js\/game\.js"/, 'Standalone export should not retain bundled local stylesheet or script paths.');
  async function expectStandaloneExportError(files, expectedMessage) {
    await page.evaluate(async filesToAdd => {
      const core = window.MoonlightStudio;
      await core.clearFiles();
      for (const file of filesToAdd) core.addFile(file.name, file.content, { path: file.path || file.name, quiet: true });
      core.setPreview(core.getFileByPath('index.html').id);
    }, files);
    await page.locator('#saveBtn').click();
    const toastMessage = page.waitForFunction(expected => {
      const toast = document.getElementById('toast');
      return toast?.classList.contains('show') && toast.textContent.includes(expected);
    }, expectedMessage, { timeout: 5000 });
    await page.locator('#saveStandaloneChoice').click();
    await toastMessage;
    assert.ok((await page.locator('#toast').textContent()).includes(expectedMessage), 'Expected export error: ' + expectedMessage);
  }
  await expectStandaloneExportError([
    { name: 'index.html', content: '<!doctype html><script type="module">import("./game.js");</script>' },
    { name: 'game.js', content: 'window.moduleLoaded = true;' }
  ], 'does not support JavaScript module scripts');
  await expectStandaloneExportError([
    { name: 'index.html', content: '<!doctype html><img src="hero.png" srcset="hero@2x.png 2x">' },
    { name: 'hero.png', content: 'data:image/png;base64,AA==' },
    { name: 'hero@2x.png', content: 'data:image/png;base64,AA==' }
  ], 'does not support srcset');
  await expectStandaloneExportError([
    { name: 'index.html', content: '<!doctype html><link rel="stylesheet" href="game.css">' },
    { name: 'game.css', content: '@import url("theme.css"); body { color: white; }' },
    { name: 'theme.css', content: 'body { background: black; }' }
  ], 'cannot bundle CSS @import');

  assert.equal(await page.locator('#resize').evaluate(element => getComputedStyle(element, '::before').content !== 'none' && getComputedStyle(element, '::before').content !== 'normal'), true,
    'The editor/preview divider should have one visible handle.');
  assert.equal(await page.locator('#resize').evaluate(element => getComputedStyle(element, '::after').content), 'none',
    'The editor/preview divider should not render a second handle.');
  const shortcutDisclosure = page.locator('.shortcut-details');
  const shortcutArrow = shortcutDisclosure.locator('.shortcut-arrow');
  assert.equal(await shortcutArrow.textContent(), '⌄', 'The keyboard-shortcuts arrow should point down while the menu is closed.');
  await shortcutDisclosure.locator('summary').click();
  await page.waitForFunction(() => document.querySelector('.shortcut-details')?.open === true);
  await page.waitForFunction(() => document.querySelector('.shortcut-arrow')?.textContent === '⌃');
  assert.equal(await shortcutArrow.textContent(), '⌃', 'The keyboard-shortcuts arrow should point up while the menu is open.');
  await shortcutDisclosure.locator('summary').click();
  await page.waitForFunction(() => document.querySelector('.shortcut-details')?.open === false && document.querySelector('.shortcut-arrow')?.textContent === '⌄');
  assert.equal(await shortcutArrow.textContent(), '⌄', 'The keyboard-shortcuts arrow should point down again when the menu closes.');
  await page.getByRole('group', { name: 'Main studio actions' }).waitFor();
  await page.setViewportSize({ width: 390, height: 900 });
  await page.getByRole('group', { name: 'Workspace view' }).waitFor();
  async function assertAccessibleNames(scope = 'body') {
    const unnamed = await page.locator(scope).evaluate(root => [...root.querySelectorAll('button, input:not([type="hidden"]), select, textarea, [role="button"]')]
      .filter(element => {
        if (element.getClientRects().length === 0 || element.closest('[inert],[hidden]')) return false;
        const labelledBy = element.getAttribute('aria-labelledby');
        const referencedText = labelledBy ? labelledBy.split(/\\s+/).map(id => document.getElementById(id)?.textContent || '').join(' ').trim() : '';
        const wrappedLabel = element.closest('label')?.textContent?.trim() || '';
        const explicitLabel = [...(element.labels || [])].map(label => label.textContent.trim()).join(' ');
        const name = element.getAttribute('aria-label') || referencedText || explicitLabel || wrappedLabel ||
          (element.tagName === 'BUTTON' ? element.innerText.trim() : '') || element.getAttribute('title') || '';
        return !name.trim();
      }).map(element => ({ tag: element.tagName, id: element.id, type: element.type || '', text: (element.innerText || '').trim().slice(0, 60) })));
    assert.deepEqual(unnamed, [], 'Visible controls must have accessible names in ' + scope + ': ' + JSON.stringify(unnamed));
  }
  await assertAccessibleNames();
  const mobileViewGroup = page.getByRole('group', { name: 'Workspace view' });
  await page.getByRole('button', { name: 'Preview', exact: true }).click();
  assert.equal(await page.locator('#mobileTabs [data-view="preview"]').getAttribute('aria-pressed'), 'true');
  assert.equal(await page.locator('#mobileTabs [data-view="editor"]').getAttribute('aria-pressed'), 'false');
  await page.getByRole('button', { name: 'Code', exact: true }).click();
  assert.equal(await page.locator('#mobileTabs [data-view="editor"]').getAttribute('aria-pressed'), 'true');

  for (const label of ['Open local files']) {
    assert.equal(await page.getByRole('button', { name: label }).count(), 1, 'Missing accessible action: ' + label);
  }
  assert.equal(await page.locator('#saveBtn').getAttribute('aria-label'), 'Save options', 'The Save dropdown must have an explicit accessible name.');

  async function assertNoHorizontalOverflow(context) {
    const report = await page.evaluate(() => {
      const selectors = [
        '.topbar', '.topbar-actions', '.brand', '.brand-heading', '.side-tools', '.side-tool', '.side-actions',
        '.tabbar', '.tab-actions', '.pane-toolbar', '.findbar',
        '.preview-info', '.info-row', '.studio-dialog', '.studio-dialog-header',
        '.studio-dialog-body', '.project-layout', '.field-pair', '.project-stat-grid',
        '.tool-grid', '.tool-card', '.asset-layout', '.asset-filters', '.asset-selection-toolbar', '.asset-delete-confirm', '.file-remove-check',
        '.diagnostics-toolbar', '.diagnostic-item', '.snippets-layout',
        '.build-actions', '.pixel-dialog-header', '.pixel-toolbar',
        '.pixel-editor-layout', '.pixel-stage-toolbar', '.pixel-statusbar'
      ];
      const overflow = [];
      for (const selector of selectors) {
        for (const element of document.querySelectorAll(selector)) {
          if (getComputedStyle(element).display === 'none' || element.clientWidth === 0) continue;
          if (element.scrollWidth > element.clientWidth + 2) {
            overflow.push({
              selector,
              id: element.id || '',
              width: element.clientWidth,
              scrollWidth: element.scrollWidth,
              text: (element.innerText || '').trim().slice(0, 70)
            });
          }
        }
      }
      const app = document.querySelector('.app');
      const appStyle = app ? getComputedStyle(app) : null;
      const actionBar = document.querySelector('.topbar-actions');
      const actionStyle = actionBar ? getComputedStyle(actionBar) : null;
      return {
        viewport: window.innerWidth,
        media740: matchMedia('(max-width: 740px)').matches,
        appClass: app?.className || '',
        sidebarWidth: appStyle?.getPropertyValue('--sidebar-width').trim() || '',
        appGridColumns: appStyle?.gridTemplateColumns || '',
        documentWidth: document.documentElement.scrollWidth,
        appWidth: app?.clientWidth || 0,
        appScrollWidth: app?.scrollWidth || 0,
        actionGrid: actionBar ? {
          width: actionBar.clientWidth,
          scrollWidth: actionBar.scrollWidth,
          display: actionStyle.display,
          gap: actionStyle.gap,
          columns: actionStyle.gridTemplateColumns,
          children: [...actionBar.children].map(element => ({
            width: Math.round(element.getBoundingClientRect().width),
            scrollWidth: element.scrollWidth,
            padding: getComputedStyle(element).padding,
            text: (element.innerText || '').trim()
          }))
        } : null,
        overflow
      };
    });
    assert.ok(report.documentWidth <= report.viewport + 1, context + ': page exceeds viewport: ' + JSON.stringify(report));
    assert.ok(report.appScrollWidth <= report.appWidth + 1, context + ': application exceeds viewport: ' + JSON.stringify(report));
    assert.deepEqual(report.overflow, [], context + ': UI content escaped its container: ' + JSON.stringify(report));
  }

  for (const width of [1440, 1024, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    await page.waitForTimeout(180);
    await assertNoHorizontalOverflow('Main workspace at ' + width + 'px');
  }

  const modalCases = [
    ['#workspaceTabs .workspace-tab-new', '#projectModal'],
    ['[data-open-tool="assets"]', '#assetModal'],
    ['[data-open-tool="diagnostics"]', '#diagnosticsModal'],
    ['[data-open-tool="snippets"]', '#snippetsModal'],
    ['[data-open-tool="build"]', '#buildModal'],
    ['[data-open-tool="sprites"]', '#pixelEditorModal']
  ];
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    await page.waitForTimeout(180);
    for (const [trigger, modal] of modalCases) {
      const isToolLauncher = trigger.startsWith('[data-open-tool=');
      const sidebarHidden = await page.locator('#sidebar').evaluate(element => element.classList.contains('hidden'));
      if (isToolLauncher && sidebarHidden) await page.locator('#sidebarToggle').click();
      if (!isToolLauncher && !sidebarHidden) await page.locator('#sidebarToggle').click();
      if (isToolLauncher) await page.locator('.side-tools').waitFor({ state: 'visible' });
      await page.locator(trigger).click();
      await page.locator(modal).waitFor({ state: 'visible' });
      await assertNoHorizontalOverflow(modal + ' at ' + width + 'px');
      await assertAccessibleNames(modal);
      await page.locator(modal).evaluate(element => {
        const focusable = [...element.querySelectorAll('a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled])')]
          .filter(node => node.getClientRects().length > 0);
        focusable[0]?.focus();
      });
      await page.keyboard.press('Shift+Tab');
      assert.equal(await page.locator(modal).evaluate(element => element.contains(document.activeElement)),
        true, modal + ' must keep keyboard focus inside the dialog.');
      await page.keyboard.press('Escape');
      await page.locator(modal).waitFor({ state: 'hidden' });
      await page.waitForFunction(selector => document.activeElement === document.querySelector(selector), trigger);
    }
  }
  await page.setViewportSize({ width: 1440, height: 900 });

  const originalSpriteData = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/5h8AAAAASUVORK5CYII=';
  await page.evaluate(async imageData => {
    const core = window.MoonlightStudio;
    await core.saveAsset({ path: 'sprites/original.png', name: 'original.png', imageData, mimeType: 'image/png', byteSize: 68 });
    core.addFile('original.png', '', { path: 'sprites/original.png', binary: true, imageData, mimeType: 'image/png', byteSize: 68, quiet: true });
    await core.saveAsset({ path: 'sprites/recovered.png', name: 'recovered.png', imageData, mimeType: 'image/png', byteSize: 68 });
    core.addFile('recovered.png', '', { path: 'sprites/recovered.png', binary: true, imageData: 'data:image/png;base64,not-valid', mimeType: 'image/png', byteSize: 68, quiet: true });
  }, originalSpriteData);
  const spriteButton = page.getByRole('button', { name: 'Open pixel sprite editor' });
  await spriteButton.click();
  await page.waitForFunction(() => {
    const modal = document.querySelector('#pixelEditorModal');
    const dialog = modal?.querySelector('[role="dialog"]');
    return modal?.getAttribute('aria-hidden') === 'false' &&
      dialog?.getAttribute('aria-modal') === 'true' &&
      document.querySelector('.app')?.inert === true &&
      modal.contains(document.activeElement);
  });
  assert.equal(await page.locator('#pixelSaveAsBtn').count(), 1, 'The sprite editor should expose a separate Save As action.');
  await page.locator('#pixelAssetSelect').selectOption('sprites/recovered.png');
  await page.locator('#pixelOpenAssetBtn').click();
  await page.waitForFunction(() => document.querySelector('#pixelCanvasInfo')?.textContent === '1 × 1 px');
  assert.match(await page.locator('#pixelStatus').textContent(), /Imported 1 × 1 px/,
    'The sprite editor should fall back to the valid stored image when the in-memory image data is stale.');
  await page.locator('#pixelAssetSelect').selectOption('sprites/original.png');
  await page.locator('#pixelOpenAssetBtn').click();
  await page.waitForFunction(() => document.querySelector('#pixelCanvasInfo')?.textContent === '1 × 1 px');
  const pixelCanvas = page.locator('#pixelCanvas');
  const pixelBounds = await pixelCanvas.boundingBox();
  assert.ok(pixelBounds?.width > 0 && pixelBounds?.height > 0, 'The sprite canvas should be visible when its editor opens.');
  const canvasDimensions = await pixelCanvas.evaluate(canvas => ({ width: canvas.width, height: canvas.height }));
  const hoverX = 0, hoverY = 0;
  await page.mouse.move(
    pixelBounds.x + pixelBounds.width * (hoverX + 0.5) / canvasDimensions.width,
    pixelBounds.y + pixelBounds.height * (hoverY + 0.5) / canvasDimensions.height
  );
  const hoverState = await page.evaluate(() => {
    const canvas = document.querySelector('#pixelCanvas');
    const outline = document.querySelector('#pixelHoverOutline');
    const rect = canvas.getBoundingClientRect();
    return {
      display: getComputedStyle(outline).display,
      left: Number.parseFloat(outline.style.left),
      top: Number.parseFloat(outline.style.top),
      width: Number.parseFloat(outline.style.width),
      height: Number.parseFloat(outline.style.height),
      zoom: rect.width / canvas.width,
      borderWidth: Number.parseFloat(outline.style.borderWidth),
      coordinates: document.querySelector('#pixelCoords').textContent
    };
  });
  assert.equal(hoverState.display, 'block', 'Hovering a sprite pixel should show its outline.');
  assert.equal(hoverState.coordinates, 'X: 3 · Y: 4', 'Hovering a sprite pixel should update its coordinates.');
  assert.ok(Math.abs(hoverState.left - hoverX * hoverState.zoom) < 0.5, 'The cursor outline should align to the hovered pixel column.');
  assert.ok(Math.abs(hoverState.top - hoverY * hoverState.zoom) < 0.5, 'The cursor outline should align to the hovered pixel row.');
  assert.ok(hoverState.width > 0 && hoverState.height > 0 && hoverState.borderWidth >= 1,
    'The cursor outline should have a visible, zoom-aware border.');
  await page.mouse.move(pixelBounds.x - 8, pixelBounds.y - 8);
  assert.equal(await page.locator('#pixelHoverOutline').evaluate(element => getComputedStyle(element).display),
    'none', 'The cursor outline should hide when the pointer leaves the sprite canvas.');
  assert.equal(await page.locator('#pixelCoords').textContent(), 'X: — · Y: —',
    'Pixel coordinates should reset when the pointer leaves the sprite canvas.');
  await page.locator('#pixelSpriteName').fill('original');
  await page.locator('#pixelSaveAsBtn').click();
  await page.waitForFunction(() => Boolean(window.MoonlightStudio.getFileByPath('sprites/original-2.png')));
  const duplicateInitial = await page.evaluate(() => ({
    original: window.MoonlightStudio.getFileByPath('sprites/original.png')?.imageData,
    duplicate: window.MoonlightStudio.getFileByPath('sprites/original-2.png')?.imageData
  }));
  assert.equal(duplicateInitial.original, originalSpriteData, 'Save As must leave the source sprite untouched.');
  assert.equal(duplicateInitial.duplicate, originalSpriteData, 'Save As must create a pixel-identical copy under a separate asset path.');
  await page.locator('#pixelColor').fill('#000000');
  const editedBounds = await pixelCanvas.boundingBox();
  await page.mouse.click(editedBounds.x + editedBounds.width / 2, editedBounds.y + editedBounds.height / 2);
  await page.locator('#pixelSaveBtn').click();
  await page.waitForFunction(() => {
    const original = window.MoonlightStudio.getFileByPath('sprites/original.png');
    const duplicate = window.MoonlightStudio.getFileByPath('sprites/original-2.png');
    return original && duplicate && original.imageData !== duplicate.imageData;
  });
  const duplicateAfterEdit = await page.evaluate(() => ({
    original: window.MoonlightStudio.getFileByPath('sprites/original.png')?.imageData,
    duplicate: window.MoonlightStudio.getFileByPath('sprites/original-2.png')?.imageData
  }));
  assert.equal(duplicateAfterEdit.original, originalSpriteData, 'Saving edits after Save As must not overwrite the original asset.');
  assert.notEqual(duplicateAfterEdit.duplicate, originalSpriteData, 'Normal Save should update the newly created copy.');
  await page.locator('#pixelSpriteName').focus();
  await page.keyboard.press('Shift+Tab');
  assert.equal(await page.locator('#pixelEditorModal').evaluate(element => element.contains(document.activeElement)),
    true, 'Sprite editor focus must remain inside the modal.');
  await page.locator('#pixelEditorModal [data-close-modal]').click();
  await page.waitForFunction(() => document.activeElement?.dataset.openTool === 'sprites');
  assert.equal(await page.locator('#pixelEditorModal [role="dialog"]').getAttribute('aria-modal'), 'false');

  const projectButton = page.locator('#workspaceTabs .workspace-tab-new');
  await projectButton.click();
  await page.waitForFunction(() => {
    const modal = document.querySelector('#projectModal');
    return modal?.getAttribute('aria-hidden') === 'false' && modal.contains(document.activeElement);
  });
  assert.equal(await page.locator('#projectModal [role="dialog"]').getAttribute('aria-modal'), 'true');
  assert.equal(await page.locator('.app').evaluate(element => element.inert), true, 'Background content should be inert while the project dialog is open.');
  assert.equal(await page.locator('#openProjectBtn').count(), 1, 'Project should open editable project files.');
  assert.equal(await page.locator('#saveProjectBtn').count(), 1, 'Project should save editable project files.');
  assert.equal(await page.locator('#exportZipBtn').count(), 0, 'Project should not duplicate web ZIP export.');
  assert.equal(await page.locator('#runDiagnosticsBtn').count(), 0, 'Project should not duplicate the dedicated checks tool.');
  await page.keyboard.press('Shift+Tab');
  assert.equal(await page.locator('#projectModal').evaluate(element => element.contains(document.activeElement)), true, 'Keyboard focus must stay inside the dialog.');
  await page.getByRole('button', { name: 'Close project manager' }).click();
  await page.waitForFunction(() => document.activeElement?.classList.contains('workspace-tab-new'));

  await page.evaluate(async () => {
    const core = window.MoonlightStudio;
    await core.clearFiles();
    core.addFile('index.html', '<!doctype html><html><body><h1>Asset removal test</h1></body></html>', { path: 'index.html', quiet: true });
    core.addFile('hero.png', '', { path: 'assets/hero.png', binary: true, imageData: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/5h8AAAAASUVORK5CYII=', mimeType: 'image/png', byteSize: 68, quiet: true });
    core.addFile('theme.ogg', '', { path: 'assets/theme.ogg', binary: true, imageData: 'data:audio/ogg;base64,T2dnUw==', mimeType: 'audio/ogg', byteSize: 6, quiet: true });
    core.addFile('logo.svg', '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"></svg>', { path: 'assets/logo.svg', quiet: true });
  });
  await page.locator('[data-open-tool="assets"]').click();
  await page.locator('#assetModal').waitFor({ state: 'visible' });
  await page.waitForFunction(() => document.querySelector('#assetSummary')?.textContent === '3 assets in this project');
  await page.getByRole('button', { name: 'Open folder assets' }).click();
  assert.equal(await page.locator('#assetList .asset-row').count(), 3, 'The asset browser should list the selected folder contents.');
  await assertAccessibleNames('#assetModal');
  const assetCheckboxes = page.locator('#assetList .asset-select input');
  await assetCheckboxes.nth(0).check();
  await assetCheckboxes.nth(1).check();
  assert.equal(await page.locator('#assetSelectionCount').textContent(), '2 selected');
  assert.equal(await page.locator('#assetSelectAll').evaluate(element => element.indeterminate), true,
    'Select visible should expose a partial-selection state.');
  const expectedRemainingAsset = await page.locator('#assetList .asset-row').evaluateAll(rows => rows.find(row => !row.querySelector('.asset-select input')?.checked)?.textContent?.trim() || '');
  await page.locator('#assetRemoveSelectedBtn').click();
  await page.locator('#assetDeleteConfirm').waitFor({ state: 'visible' });
  assert.match(await page.locator('#assetDeleteSummary').textContent(), /Remove 2 selected assets/);
  assert.equal(await page.locator('#assetConfirmRemoveBtn').isDisabled(), true,
    'Bulk removal must stay disabled until the in-app acknowledgement is checked.');
  await page.locator('#assetDeleteAcknowledge').check();
  assert.equal(await page.locator('#assetConfirmRemoveBtn').isDisabled(), false);
  const dialogsBeforeAssetRemoval = browserDialogs.length;
  await page.locator('#assetConfirmRemoveBtn').click();
  await page.waitForFunction(() => document.querySelector('#assetSummary')?.textContent === '1 asset in this project');
  assert.equal(await page.locator('#assetList .asset-row').count(), 1);
  assert.equal((await page.locator('#assetList .asset-row').first().textContent()).trim(), expectedRemainingAsset,
    'The exact unselected asset should remain in the project.');
  assert.equal(browserDialogs.length, dialogsBeforeAssetRemoval,
    'Bulk asset removal should use the in-app check instead of a browser dialog.');
  await page.locator('#assetSelectAll').check();
  assert.equal(await page.locator('#assetSelectionCount').textContent(), '1 selected',
    'Select visible should select the remaining filtered asset.');
  await page.locator('#assetRemoveSelectedBtn').click();
  await page.locator('#assetDeleteConfirm').waitFor({ state: 'visible' });
  await page.locator('#assetDeleteAcknowledge').check();
  await page.locator('#assetConfirmRemoveBtn').click();
  await page.waitForFunction(() => document.querySelector('#assetSummary')?.textContent === '0 assets in this project');
  assert.equal(await page.locator('#assetList .asset-row').count(), 0);
  assert.equal(await page.locator('#assetSelectionCount').textContent(), '0 selected');
  assert.equal(browserDialogs.length, dialogsBeforeAssetRemoval,
    'Select-visible removal should not open a browser dialog.');
  await page.getByRole('button', { name: 'Close asset browser' }).click();

  await page.evaluate(async () => {
    const core = window.MoonlightStudio;
    await core.clearFiles();
    const file = core.addFile('remove-me.html', '<!doctype html><html><body>Unsaved page</body></html>', { path: 'remove-me.html', isNew: true, quiet: true });
    core.activate(file.id);
  });
  await page.locator('#tabs button[aria-label="Remove remove-me.html from project"]').click();
  await page.locator('#fileRemoveCheck').waitFor({ state: 'visible' });
  assert.match(await page.locator('#fileRemoveCheckText').textContent(), /unsaved changes that will be discarded/,
    'The in-app file-removal check should warn about unsaved edits.');
  await assertAccessibleNames('#fileRemoveCheck');
  const dialogsBeforeFileRemoval = browserDialogs.length;
  await page.locator('#fileRemoveConfirm').click();
  await page.waitForFunction(() => window.MoonlightStudio.getFileByPath('remove-me.html') === null);
  assert.equal(browserDialogs.length, dialogsBeforeFileRemoval,
    'Project-file removal should use the in-app check instead of a browser dialog.');
  assert.equal(await page.locator('#fileRemoveCheck').isVisible(), false);
  await page.evaluate(() => window.MoonlightStudio.addFile('bulk-remove.txt', 'temporary', { path: 'bulk-remove.txt', isNew: true, quiet: true }));
  await page.locator('#fileList .file-select[aria-label="Select bulk-remove.txt"]').check();
  await page.locator('#fileRemoveSelected').click();
  await page.locator('#fileBulkRemoveCheck').waitFor({ state: 'visible' });
  assert.match(await page.locator('#fileBulkRemoveText').textContent(), /unsaved changes that will be discarded/,
    'Bulk removal must warn when selected files contain unsaved edits.');
  await page.locator('#fileBulkRemoveConfirm').click();
  await page.waitForFunction(() => window.MoonlightStudio.getFileByPath('bulk-remove.txt') === null);
  assert.equal(await page.locator('#fileSelectionCount').textContent(), 'Select files');

  await page.setViewportSize({ width: 390, height: 900 });
  await page.evaluate(async () => {
    const core = window.MoonlightStudio;
    await core.clearFiles();
    const file = core.addFile('mobile-remove.html', '<!doctype html><html><body>Mobile removal</body></html>', { path: 'mobile-remove.html', isNew: true, quiet: true });
    core.activate(file.id);
  });
  await page.locator('#tabs button[aria-label="Remove mobile-remove.html from project"]').click();
  await page.locator('#fileRemoveCheck').waitFor({ state: 'visible' });
  await assertNoHorizontalOverflow('In-app file removal check at 390px');
  await page.locator('#fileRemoveCancel').click();
  assert.equal(await page.locator('#fileRemoveCheck').isVisible(), false);
  await page.setViewportSize({ width: 1440, height: 900 });

  await page.evaluate(async () => {
    const core = window.MoonlightStudio;
    await core.clearFiles();
    const first = core.addFile('index.html', `<!doctype html><html><body>
      <button id="advance">Advance</button><p id="runtime-state">0</p>
      <script>
        window.__studioBootToken = Math.random().toString(36).slice(2);
        window.__studioCount = 0;
        document.getElementById('advance').addEventListener('click', () => {
          window.__studioCount += 1;
          document.getElementById('runtime-state').textContent = window.__studioCount;
        });
      </script>
    </body></html>`, { path: 'index.html', quiet: true });
    core.addFile('alt.html', '<!doctype html><html><body><p id="alternate-page">Alternate page</p></body></html>', { path: 'alt.html', quiet: true });
    core.addFile('styles.css', 'body { color: navy; }', { path: 'styles.css', quiet: true });
    core.addFile('main.js', 'window.editorFileLoaded = true;', { path: 'main.js', quiet: true });
    core.setPreview(first.id);
    core.refreshPreview();
  });
  const runningPreview = page.frameLocator('#preview');
  await runningPreview.locator('#advance').waitFor();
  await runningPreview.locator('#advance').click();
  const previewBootToken = await runningPreview.locator('body').evaluate(body => body.ownerDocument.defaultView.__studioBootToken);
  assert.equal(await runningPreview.locator('#runtime-state').textContent(), '1');
  await page.getByRole('button', { name: 'Edit styles.css' }).click();
  await page.getByRole('button', { name: 'Edit alt.html' }).click();
  await page.getByRole('button', { name: 'Edit main.js' }).click();
  await page.waitForTimeout(500);
  assert.equal(await page.locator('#previewName').textContent(), 'index.html',
    'Changing the active editor file must not change the running preview page.');
  assert.equal(await runningPreview.locator('body').evaluate(body => body.ownerDocument.defaultView.__studioBootToken), previewBootToken,
    'Changing the active editor file must not reload the running program.');
  assert.equal(await runningPreview.locator('#runtime-state').textContent(), '1',
    'Runtime state must survive switching between HTML, CSS, and JavaScript editor files.');
  await page.locator('#workspaceTabs .workspace-tab-shell:has(.workspace-tab.active) .workspace-tab').dblclick();
  await page.locator('#projectStartFile').selectOption('alt.html');
  await page.waitForFunction(() => document.querySelector('#previewName')?.textContent === 'alt.html');
  await page.frameLocator('#preview').locator('#alternate-page').waitFor();
  await page.getByRole('button', { name: 'Close project manager' }).click();

  await page.evaluate(async () => {
    const core = window.MoonlightStudio;
    await core.clearFiles();
    const first = core.addFile('index.html', '<!doctype html><html><body><a href="other.html">Open next page</a></body></html>', { path: 'index.html', quiet: true });
    core.addFile('other.html', '<!doctype html><html><body><h1 id="next-page">Next page loaded</h1></body></html>', { path: 'other.html', quiet: true });
    core.setPreview(first.id);
    core.refreshPreview();
  });
  await page.frameLocator('#preview').getByRole('link', { name: 'Open next page' }).click();
  await page.frameLocator('#preview').locator('#next-page').waitFor({ timeout: 10000 });

  await page.evaluate(async () => {
    const core = window.MoonlightStudio;
    await core.clearFiles();
    const first = core.addFile('index.html', '<!doctype html><html><head></head><body><script type="module" src="main.js"></script></body></html>', { path: 'index.html', quiet: true });
    core.addFile('main.js', "import { answer } from './helper.js'; document.body.insertAdjacentHTML('beforeend', '<p id=\"module-result\">' + answer + '</p>');", { path: 'main.js', quiet: true });
    core.addFile('helper.js', 'export const answer = 42;', { path: 'helper.js', quiet: true });
    core.setPreview(first.id);
    core.refreshPreview();
  });
  await page.frameLocator('#preview').locator('#module-result').waitFor({ timeout: 10000 });
  assert.equal(await page.frameLocator('#preview').locator('#module-result').textContent(), '42', 'Project-relative ES module imports should resolve inside the preview.');

  await page.evaluate(async () => window.MoonlightStudio.clearFiles());
  const projectData = {
    format: 'moonlight-game-studio-project',
    formatVersion: 1,
    project: { name: 'Storage test', width: 1280, height: 720, startFile: 'index.html' },
    files: [
      { name: 'index.html', path: 'index.html', binary: false, content: '<!doctype html><html><body><h1>Imported project</h1></body></html>' },
      { name: 'pixel.png', path: 'assets/pixel.png', binary: true, imageData: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/5h8AAAAASUVORK5CYII=', mimeType: 'image/png', byteSize: 68 }
    ]
  };
  await page.locator('#projectInput').setInputFiles({
    name: 'storage-test.mgsp',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(projectData))
  });
  await page.waitForFunction(() => window.MoonlightStudio.getFileByPath('assets/pixel.png')?.binary === true);
  const storedAsset = await page.evaluate(() => window.MoonlightStudio.readAsset('assets/pixel.png'));
  assert.ok(storedAsset?.imageData?.startsWith('data:image/png'), 'Imported binary assets should be committed to IndexedDB.');
  await page.waitForTimeout(900);
  await page.reload();
  await waitForStudio();
  await page.waitForFunction(() => window.MoonlightStudio.getFileByPath('assets/pixel.png')?.imageData?.startsWith('data:image/png'));
  const restoredAsset = await page.evaluate(() => window.MoonlightStudio.readAsset('assets/pixel.png'));
  assert.ok(restoredAsset?.imageData?.startsWith('data:image/png'), 'Imported binary assets should remain available after a reload.');

  await page.locator('#projectInput').setInputFiles({
    name: 'invalid-project.mgsp',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({
      format: 'moonlight-game-studio-project',
      formatVersion: 1,
      files: [{ name: 'outside.txt', path: '../outside.txt', binary: false, content: 'unsafe' }]
    }))
  });
  await page.waitForFunction(() => document.querySelector('#toast')?.textContent?.includes('unsafe'));
  assert.ok(await page.evaluate(() => window.MoonlightStudio.getFileByPath('index.html')?.content.includes('Imported project')), 'A rejected project must not clear the existing workspace.');

  await page.evaluate(async () => window.MoonlightStudio.clearFiles());
  await projectButton.click();
  await page.locator('#projectTemplate').selectOption('clicker');
  await page.getByRole('button', { name: 'Create project from template' }).click();
  const preview = page.frameLocator('#preview');
  await preview.locator('#clickButton').waitFor();
  await page.waitForTimeout(150);
  const currency = preview.locator('#currency');
  for (let i = 0; i < 40; i++) {
    if (Number(await currency.textContent()) >= 25) break;
    await preview.locator('#clickButton').click();
  }
  assert.ok(Number(await currency.textContent()) >= 25, 'Clicker input should be ready before the upgrade test.');
  await preview.locator('#powerUpgrade').click();
  assert.equal(await preview.locator('#powerUpgrade span').textContent(), 'Cost: 42');
  await page.waitForTimeout(300);
  await page.reload();
  await waitForStudio();
  await page.waitForFunction(() => document.querySelector('#previewName')?.textContent === 'index.html');
  const restoredPrice = page.frameLocator('#preview').locator('#powerUpgrade span');
  await restoredPrice.waitFor();
  assert.equal(await restoredPrice.textContent(), 'Cost: 42', 'Clicker upgrade prices should survive a page reload.');

  // Projects must keep identical paths, binary assets, editor drafts, and preview storage separate.
  await page.frameLocator('#preview').locator('body').waitFor();
  await page.frameLocator('#preview').locator('body').evaluate(() => localStorage.setItem('workspace-marker', 'project-a'));
  const workspaceA = await page.evaluate(async () => {
    const core = window.MoonlightStudio;
    const id = core.getWorkspaceId();
    if (window.MoonlightProjectManager.getWorkspaceId() !== id) throw new Error('Project manager and editor workspace IDs differ before saving project A.');
    core.addFile('note.txt', 'Unsaved draft from project A', { path: 'shared/note.txt', isNew: true, quiet: true });
    const asset = 'data:image/png;base64,QUFBQQ==';
    await core.saveAsset({ path: 'shared/sprite.png', name: 'sprite.png', imageData: asset, mimeType: 'image/png', byteSize: 4 });
    core.addFile('sprite.png', '', { path: 'shared/sprite.png', binary: true, imageData: asset, mimeType: 'image/png', byteSize: 4, quiet: true });
    const storedAsset = await core.readAsset('shared/sprite.png');
    await window.MoonlightProjectManager.persistActiveWorkspace();
    return { id, asset: storedAsset?.imageData, key: core.getAssetStorageKey('shared/sprite.png') };
  });
  await projectButton.click();
  await page.locator('#projectName').fill('Isolation Project B');
  await page.getByRole('button', { name: 'Create project from template' }).click();
  await page.waitForFunction(previousId => {
    const id = window.MoonlightProjectManager.getWorkspaceId();
    const frame = document.querySelector('#preview');
    return id !== previousId && document.querySelector('#projectName')?.value === 'Isolation Project B' &&
      frame?.srcdoc.includes('offline-html-studio-page-data-v1:' + id + ':index.html');
  }, workspaceA.id);
  await page.frameLocator('#preview').locator('body').waitFor();
  await page.frameLocator('#preview').locator('body').evaluate(() => localStorage.setItem('workspace-marker', 'project-b'));
  assert.equal(workspaceA.asset, 'data:image/png;base64,QUFBQQ==', 'Project A must be able to read its asset immediately after saving it.');
  const workspaceB = await page.evaluate(async () => {
    const core = window.MoonlightStudio;
    core.addFile('note.txt', 'Unsaved draft from project B', { path: 'shared/note.txt', isNew: true, quiet: true });
    const asset = 'data:image/png;base64,QkJCQg==';
    await core.saveAsset({ path: 'shared/sprite.png', name: 'sprite.png', imageData: asset, mimeType: 'image/png', byteSize: 4 });
    core.addFile('sprite.png', '', { path: 'shared/sprite.png', binary: true, imageData: asset, mimeType: 'image/png', byteSize: 4, quiet: true });
    const storedAsset = await core.readAsset('shared/sprite.png');
    await window.MoonlightProjectManager.persistActiveWorkspace();
    return { id: core.getWorkspaceId(), asset: storedAsset?.imageData, key: core.getAssetStorageKey('shared/sprite.png') };
  });
  assert.equal(workspaceB.asset, 'data:image/png;base64,QkJCQg==', 'Project B must be able to read its asset immediately after saving it.');
  assert.notEqual(workspaceA.id, workspaceB.id, 'Each project must receive a distinct workspace identity.');
  const failedSaveSwitch = await page.evaluate(async targetId => {
    const originalPut = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function () { throw new DOMException('Simulated storage quota failure', 'QuotaExceededError'); };
    try { await window.MoonlightProjectManager.switchWorkspace(targetId); return { activeId: window.MoonlightProjectManager.getWorkspaceId(), error: null }; }
    catch (error) { return { activeId: window.MoonlightProjectManager.getWorkspaceId(), error: error.message }; }
    finally { IDBObjectStore.prototype.put = originalPut; }
  }, workspaceA.id);
  assert.equal(failedSaveSwitch.activeId, workspaceB.id, 'A failed workspace save must prevent switching away from the active project.');
  assert.match(failedSaveSwitch.error, /could not be saved/i, 'A failed workspace save must explain why switching was cancelled.');
  const failedRestoreSwitch = await page.evaluate(async targetId => {
    const core = window.MoonlightStudio, originalRestore = core.restoreWorkspace;
    core.restoreWorkspace = async (snapshot, id) => {
      if (id === targetId) throw new Error('Simulated workspace restoration failure');
      return originalRestore(snapshot, id);
    };
    try {
      await window.MoonlightProjectManager.switchWorkspace(targetId);
      return { activeId: window.MoonlightProjectManager.getWorkspaceId(), error: null };
    } catch (error) {
      return { activeId: window.MoonlightProjectManager.getWorkspaceId(), error: error.message };
    } finally {
      core.restoreWorkspace = originalRestore;
    }
  }, workspaceA.id);
  assert.equal(failedRestoreSwitch.activeId, workspaceB.id, 'A failed workspace restore must roll back to the previous active project.');
  assert.match(failedRestoreSwitch.error, /Could not switch projects/i, 'A failed workspace restore must report that switching was cancelled.');
  assert.equal(await page.evaluate(() => window.MoonlightStudio.getFileByPath('shared/note.txt')?.content), 'Unsaved draft from project B',
    'A failed workspace restore must preserve the previous project contents.');

  const savedPreviewA = await page.evaluate(id => localStorage.getItem('offline-html-studio-page-data-v1:' + id + ':index.html'), workspaceA.id);
  assert.ok(savedPreviewA && JSON.parse(savedPreviewA)['workspace-marker'] === 'project-a',
    'The outgoing preview must flush its page storage before another project is opened: ' + String(savedPreviewA));

  assert.notEqual(workspaceA.key, workspaceB.key, 'Same-path assets must have different storage keys in different projects.');
  const assetRecords = await page.evaluate(async keys => {
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open('offline-html-studio-assets-v1', 1);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    return await new Promise((resolve, reject) => {
      const tx = db.transaction('assets', 'readonly'), store = tx.objectStore('assets');
      const a = store.get(keys.a), b = store.get(keys.b);
      tx.oncomplete = () => resolve({ a: a.result?.imageData || null, b: b.result?.imageData || null });
      tx.onerror = () => reject(tx.error);
    });
  }, { a: workspaceA.key, b: workspaceB.key });
  assert.deepEqual(assetRecords, { a: 'data:image/png;base64,QUFBQQ==', b: 'data:image/png;base64,QkJCQg==' },
    'IndexedDB must retain both project-scoped asset records independently.');

  assert.equal(await page.evaluate(() => window.MoonlightProjectManager.getWorkspaceId()), workspaceB.id, 'The project manager and editor must agree on the active workspace.');
  const savedAContent = await page.evaluate(async id => {
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open('moonlight-studio-workspaces-v1', 1);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    return await new Promise((resolve, reject) => {
      const tx = db.transaction('workspaces', 'readonly'), request = tx.objectStore('workspaces').get(id);
      request.onsuccess = () => resolve(request.result?.snapshot?.files?.find(file => file.path === 'shared/note.txt')?.content || null);
      request.onerror = () => reject(request.error);
    });
  }, workspaceA.id);
  assert.equal(savedAContent, 'Unsaved draft from project A', 'Project A must have its own durable workspace snapshot before switching away.');

  await page.evaluate(id => window.MoonlightProjectManager.switchWorkspace(id), workspaceA.id);
  assert.equal(await page.evaluate(() => window.MoonlightStudio.getWorkspaceId()), workspaceA.id, 'The editor must switch its asset namespace with the project tab.');
  assert.equal(await page.evaluate(() => window.MoonlightProjectManager.getWorkspaceId()), workspaceA.id, 'The project manager must switch to the selected workspace.');
  const restoredAFile = await page.evaluate(() => window.MoonlightStudio.getFileByPath('shared/note.txt'));
  assert.equal(restoredAFile?.content, 'Unsaved draft from project A', 'Switching back to A must restore its saved text file: ' + JSON.stringify(restoredAFile));
  assert.equal(await page.evaluate(async () => (await window.MoonlightStudio.readAsset('shared/sprite.png'))?.imageData), 'data:image/png;base64,QUFBQQ==',
    'Project A must retain its own binary asset even when another project uses the same path.');
  await page.waitForTimeout(700);
  const previewAState = await page.evaluate(() => ({ name: document.querySelector('#previewName')?.textContent, path: window.MoonlightStudio.getPreview()?.path, workspaceId: window.MoonlightStudio.getWorkspaceId(), srcdoc: document.querySelector('#preview')?.srcdoc.slice(0, 1800) }));
  assert.ok(previewAState.srcdoc?.includes('project-a'), 'Project A preview must reload its own page data: ' + JSON.stringify(previewAState));
  assert.equal(await page.frameLocator('#preview').locator('body').evaluate(() => localStorage.getItem('workspace-marker')), 'project-a',
    'Preview page storage must be isolated between projects.');
  await page.evaluate(id => window.MoonlightProjectManager.switchWorkspace(id), workspaceB.id);
  await page.waitForFunction(() => document.querySelector('#preview')?.srcdoc.includes('project-b'));
  await page.waitForFunction(() => window.MoonlightStudio.getFileByPath('shared/note.txt')?.content === 'Unsaved draft from project B');
  assert.equal(await page.evaluate(async () => (await window.MoonlightStudio.readAsset('shared/sprite.png'))?.imageData), 'data:image/png;base64,QkJCQg==',
    'Project B must retain its own binary asset at the same path.');
  await page.waitForFunction(() => document.querySelector('#preview')?.srcdoc.includes('project-b'));
  assert.equal(await page.frameLocator('#preview').locator('body').evaluate(() => localStorage.getItem('workspace-marker')), 'project-b',
    'Switching projects must restore the matching preview data.');
  await page.evaluate(() => window.MoonlightProjectManager.persistActiveWorkspace());
  acceptNextBeforeUnload = true;
  await page.reload({ waitUntil: 'domcontentloaded' });
  await waitForStudio();
  await page.waitForFunction(() => document.querySelectorAll('#workspaceTabs button').length >= 2 &&
    window.MoonlightStudio.getFileByPath('shared/note.txt')?.content === 'Unsaved draft from project B');
  await page.evaluate(id => window.MoonlightProjectManager.switchWorkspace(id), workspaceA.id);
  await page.waitForFunction(() => document.querySelector('#preview')?.srcdoc.includes('project-a'));
  await page.waitForFunction(() => window.MoonlightStudio.getFileByPath('shared/note.txt')?.content === 'Unsaved draft from project A',
    null, { timeout: 10000 });
  await page.evaluate(() => window.MoonlightProjectManager.persistActiveWorkspace());
  await page.evaluate(id => window.MoonlightProjectManager.switchWorkspace(id), workspaceB.id);
  await page.waitForFunction(() => window.MoonlightStudio.getFileByPath('shared/note.txt')?.content === 'Unsaved draft from project B');

  assert.ok(await page.locator('#workspaceTabs .workspace-tab-close').count() >= 2, 'Each open project tab should expose a close control.');
  const workspaceATab = page.locator('#workspaceTabs .workspace-tab-shell[data-workspace-id="' + workspaceA.id + '"]');
  await workspaceATab.locator('.workspace-tab').click();
  await page.waitForFunction(id => window.MoonlightProjectManager.getWorkspaceId() === id, workspaceA.id);
  await workspaceATab.locator('.workspace-tab').dblclick();
  await page.locator('#projectModal').waitFor({ state: 'visible' });
  assert.equal(await page.locator('#createProjectBtn').isVisible(), false, 'Project settings must not show the new-project creation action.');
  await page.getByRole('button', { name: 'Close project manager' }).click();
  await workspaceATab.locator('.workspace-tab-close').click();
  await page.waitForFunction(id => !document.querySelector('#workspaceTabs .workspace-tab-shell[data-workspace-id="' + id + '"]'), workspaceA.id);
  await page.locator('#workspaceTabs .workspace-reopen').selectOption(workspaceA.id);
  await page.waitForFunction(id => window.MoonlightProjectManager.getWorkspaceId() === id &&
    !!document.querySelector('#workspaceTabs .workspace-tab-shell[data-workspace-id="' + id + '"]'), workspaceA.id);
  const assetLossCheck = await page.evaluate(async key => {
    const db = await new Promise((resolve, reject) => { const request = indexedDB.open('offline-html-studio-assets-v1', 1); request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error); });
    await new Promise((resolve, reject) => { const tx = db.transaction('assets', 'readwrite'); tx.objectStore('assets').delete(key); tx.oncomplete = resolve; tx.onerror = () => reject(tx.error); });
    localStorage.removeItem('offline-html-studio-asset-fallback-v1:' + encodeURIComponent(key));
    return await window.MoonlightStudio.readAsset('shared/sprite.png');
  }, workspaceA.key);
  assert.equal(assetLossCheck, null, 'The missing-asset fixture must remove both IndexedDB and localStorage fallback copies.');
  await page.evaluate(id => window.MoonlightProjectManager.switchWorkspace(id), workspaceB.id);
  await page.evaluate(id => window.MoonlightProjectManager.switchWorkspace(id), workspaceA.id);
  const recoveryState = await page.evaluate(() => ({
    warning: window.MoonlightStudio.hasRestoreWarning(),
    toast: document.querySelector('#toast')?.textContent || '',
    asset: window.MoonlightStudio.getFileByPath('shared/sprite.png')?.binary
  }));
  assert.equal(recoveryState.warning, true,
    'Missing-asset recovery must remain observable after a project switch: ' + JSON.stringify(recoveryState));
  assert.match(recoveryState.toast, /file entries were kept/,
    'The missing-asset recovery message must remain visible after the project switch.');
  assert.equal(await page.evaluate(() => window.MoonlightStudio.getFileByPath('shared/sprite.png')?.binary), true, 'A missing binary asset must retain its project file entry after restoration.');
  await page.evaluate(async () => window.MoonlightStudio.saveAsset({ path: 'shared/sprite.png', name: 'sprite.png', imageData: 'data:image/png;base64,QUFBQQ==', mimeType: 'image/png', byteSize: 4 }));

  await page.locator('[data-open-tool="build"]').click();
  await page.locator('#buildModal').waitFor({ state: 'visible' });
  assert.equal(await page.locator('#buildExportZip').count(), 1, 'Build & export should provide the deployable web ZIP action.');
  assert.equal(await page.locator('#buildSaveProject').count(), 0, 'Build & export should not duplicate editable project saving.');
  assert.equal(await page.locator('#buildPwaBtn').count(), 0, 'PWA file generation should no longer be available.');
  assert.equal(await page.locator('#buildRunChecks').count(), 0, 'Project checks should remain in their dedicated tool.');
  const webZipDownloadPromise = page.waitForEvent('download');
  await page.locator('#buildExportZip').click();
  const webZipDownload = await webZipDownloadPromise;
  assert.match(webZipDownload.suggestedFilename(), /-web\.zip$/,
    'Build & export should download a deployable static website ZIP.');
  await page.getByRole('button', { name: 'Close build tools' }).click();

  const workspaceCountBeforeInvalidImport = await page.locator('#workspaceTabs .workspace-tab').count();
  await page.locator('#projectInput').setInputFiles({
    name: 'malformed-asset.mgsp',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({
      format: 'moonlight-game-studio-project',
      formatVersion: 1,
      project: { name: 'Invalid asset fixture' },
      files: [{ name: 'broken.png', path: 'broken.png', binary: true, imageData: 'data:image/png;base64,QU=FB', mimeType: 'image/png', byteSize: 4 }]
    }))
  });
  await page.waitForFunction(() => /invalid Base64/i.test(document.querySelector('#toast')?.textContent || ''));
  assert.equal(await page.locator('#workspaceTabs .workspace-tab').count(), workspaceCountBeforeInvalidImport,
    'Malformed binary project assets must be rejected before a new workspace is created.');
  const invalidAssetCases = [
    ['invalid-size-type.mgsp', 'data:image/png;base64,QUFBQQ==', 'image/png', 'not-a-number', /invalid declared size/i],
    ['mismatched-zero-size.mgsp', 'data:image/png;base64,QUFBQQ==', 'image/png', 0, /declared size that does not match/i],
    ['mismatched-size.mgsp', 'data:image/png;base64,QUFBQQ==', 'image/png', 5, /declared size that does not match/i],
    ['mismatched-mime.mgsp', 'data:image/png;base64,QUFBQQ==', 'image/jpeg', 4, /MIME type that does not match/i]
  ];
  for (const [name, imageData, mimeType, byteSize, expected] of invalidAssetCases) {
    await page.locator('#projectInput').setInputFiles({
      name,
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify({
        format: 'moonlight-game-studio-project',
        formatVersion: 1,
        project: { name: 'Invalid asset fixture' },
        files: [{ name: 'broken.png', path: 'broken.png', binary: true, imageData, mimeType, byteSize }]
      }))
    });
    await page.waitForFunction(pattern => new RegExp(pattern, 'i').test(document.querySelector('#toast')?.textContent || ''),
      expected.source);
    assert.equal(await page.locator('#workspaceTabs .workspace-tab').count(), workspaceCountBeforeInvalidImport,
      name + ' must be rejected without creating a workspace.');
  }
  assert.deepEqual(pageErrors, [], 'The application raised browser errors: ' + pageErrors.join('; '));
  console.log('Browser smoke tests passed: responsive overflow checks from 320px to desktop, six modal layouts on mobile, accessible control names, mobile view state announcements, sprite pixel hover alignment and dismissal, shared modal focus/inert behavior, persistent preview across editor-file switches, project start-page preview, static and dynamically assigned local assets, local HTML navigation, ES module imports, clicker save restoration, distinct project/build actions, and static web ZIP export.');
} finally {
  await browser.close();
  await new Promise(resolveClose => server.close(resolveClose));
}
