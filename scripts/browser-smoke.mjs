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
const pageErrors = [], consoleErrors = [];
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
  await page.getByRole('group', { name: 'Main studio actions' }).waitFor();
  for (const label of ['Open project manager', 'Open local files', 'Load a folder and its related web files', 'Save a numbered copy']) {
    assert.equal(await page.getByRole('button', { name: label }).count(), 1, 'Missing accessible action: ' + label);
  }

  const projectButton = page.getByRole('button', { name: 'Open project manager' });
  await projectButton.click();
  await page.waitForFunction(() => {
    const modal = document.querySelector('#projectModal');
    return modal?.getAttribute('aria-hidden') === 'false' && modal.contains(document.activeElement);
  });
  assert.equal(await page.locator('#projectModal [role="dialog"]').getAttribute('aria-modal'), 'true');
  assert.equal(await page.locator('.app').evaluate(element => element.inert), true, 'Background content should be inert while the project dialog is open.');
  await page.keyboard.press('Shift+Tab');
  assert.equal(await page.locator('#projectModal').evaluate(element => element.contains(document.activeElement)), true, 'Keyboard focus must stay inside the dialog.');
  await page.getByRole('button', { name: 'Close project manager' }).click();
  await page.waitForFunction(() => document.activeElement?.id === 'projectBtn');

  await page.evaluate(async () => {
    const core = window.MoonlightStudio;
    await core.clearFiles();
    const first = core.addFile('index.html', '<!doctype html><html><body><p id="first-page">First page</p></body></html>', { path: 'index.html', quiet: true });
    core.addFile('alt.html', '<!doctype html><html><body><p id="alternate-page">Alternate page</p></body></html>', { path: 'alt.html', quiet: true });
    core.setPreview(first.id);
    core.refreshPreview();
  });
  await page.frameLocator('#preview').locator('#first-page').waitFor();
  await projectButton.click();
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

  assert.deepEqual(pageErrors, [], 'The application raised browser errors: ' + pageErrors.join('; '));
  console.log('Browser smoke tests passed: accessible action bar, modal focus management, project start-page preview, local HTML navigation, ES module imports, and clicker save restoration.');
} finally {
  await browser.close();
  await new Promise(resolveClose => server.close(resolveClose));
}
