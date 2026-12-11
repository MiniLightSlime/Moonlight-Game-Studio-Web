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
const pageErrors = [];
page.on('pageerror', error => pageErrors.push(error.message));

async function replaceWorkspace(setup) {
  await page.evaluate(async callbackSource => {
    const core = window.MoonlightStudio;
    await core.clearFiles();
    const add = (name, source, path = name) => core.addFile(name, source, { path, quiet: true });
    const entry = await (new Function('core', 'add', callbackSource))(core, add);
    if (entry) core.setPreview(entry.id);
    core.refreshPreview();
  }, setup.toString().replace(/^async\s*\(\)\s*=>\s*\{?|\}$/g, ''));
}

try {
  await page.goto('http://127.0.0.1:' + address.port + '/');
  await page.evaluate(() => window.MoonlightStudio.ready);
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
  assert.equal(await page.locator('#app').evaluate(element => element.inert), true, 'Background content should be inert while the project dialog is open.');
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
  await projectButton.click();
  await page.locator('#projectTemplate').selectOption('clicker');
  await page.getByRole('button', { name: 'Create project from template' }).click();
  const preview = page.frameLocator('#preview');
  await preview.locator('#clickButton').waitFor();
  for (let i = 0; i < 25; i++) await preview.locator('#clickButton').click();
  await preview.locator('#powerUpgrade').click();
  await page.waitForFunction(() => document.querySelector('#preview')?.contentDocument?.querySelector('#powerUpgrade span')?.textContent === 'Cost: 42');
  await page.waitForTimeout(300);
  await page.reload();
  await page.evaluate(() => window.MoonlightStudio.ready);
  await page.frameLocator('#preview').locator('#powerUpgrade span').waitFor();
  await page.waitForFunction(() => document.querySelector('#preview')?.contentDocument?.querySelector('#powerUpgrade span')?.textContent === 'Cost: 42', { timeout: 10000 });

  assert.deepEqual(pageErrors, [], 'The application raised browser errors: ' + pageErrors.join('; '));
  console.log('Browser smoke tests passed: accessible action bar, modal focus management, project start-page preview, local HTML navigation, ES module imports, and clicker save restoration.');
} finally {
  await browser.close();
  await new Promise(resolveClose => server.close(resolveClose));
}
