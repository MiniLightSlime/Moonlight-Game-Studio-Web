import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const html = readFileSync('index.html', 'utf8');
const tools = readFileSync('studio-tools.js', 'utf8');
const spriteEditor = readFileSync('sprite-editor.js', 'utf8');
const core = readFileSync('studio-core.js', 'utf8');
const templatesSource = readFileSync('studio-templates.js', 'utf8');
const snippetsSource = readFileSync('studio-snippets.js', 'utf8');
const features = readFileSync('docs/FEATURES.md', 'utf8');
const version = readFileSync('VERSION', 'utf8').trim();
const changelog = readFileSync('CHANGELOG.md', 'utf8');
assert.match(version, /^\d+\.\d+\.\d+$/, 'VERSION must use standard major.minor.patch semantic versioning.');
const releaseHeading = '## [' + version + '] - ';
assert.ok(changelog.split('\n').some(line => line.startsWith(releaseHeading) && /^\d{4}-\d{2}-\d{2}$/.test(line.slice(releaseHeading.length))), 'CHANGELOG.md must contain a dated entry for VERSION.');
assert.ok(html.includes('<title>Moonlight Game Studio v' + version + '</title>'), 'Browser title must match VERSION.');
assert.ok(html.includes('id="app-version">v' + version + '</span>'), 'Visible app version must match VERSION.');
const studioCss = readFileSync('studio-tools.css', 'utf8');
const shellCss = readFileSync('studio-shell.css', 'utf8');

assert.match(html, /<script src=["']studio-core\.js["'] defer><\/script>/, 'The core editor should load as a separate deferred script.');
assert.doesNotMatch(html, /<script>\s*\(\(\)\s*=>/, 'The core editor should not be embedded in index.html.');
new vm.Script(core, { filename: 'studio-core.js' });
new vm.Script(templatesSource, { filename: 'studio-templates.js' });
new vm.Script(snippetsSource, { filename: 'studio-snippets.js' });
new vm.Script(tools, { filename: 'studio-tools.js' });
new vm.Script(spriteEditor, { filename: 'sprite-editor.js' });

assert.match(html, /href=["']studio-shell\.css["']/);
assert.match(html, /href=["']studio-tools\.css["']/);
assert.doesNotMatch(html, /<style\b/, 'The document shell should not carry a large inline stylesheet.');
assert.match(shellCss, /@media\s*\(max-width:\s*740px\)/, 'The extracted shell stylesheet must retain mobile layout rules.');
assert.match(html, /src=["']studio-tools\.js["']/);
assert.match(html, /src=["']sprite-editor\.js["']/);
assert.match(html, /id="pixelCanvas" width="16" height="16"/, 'The default sprite canvas must be 16 × 16.');
assert.match(html, /id="pixelGridCanvas" width="16" height="16"/, 'The pixel grid must start at 16 × 16.');
assert.match(html, /id="pixelHoverOutline" aria-hidden="true"/, 'The pixel editor must provide a non-exported cursor highlight overlay.');
assert.match(html, /id="pixelWidth" type="number" min="1" max="256" value="16"/);
assert.match(html, /id="pixelHeight" type="number" min="1" max="256" value="16"/);
assert.match(html, /id="pixelZoomFit"/, 'The sprite editor must expose a Fit control.');
const topbarMarkup = html.match(/<header class="topbar">([\s\S]*?)<\/header>/)?.[1] || '';
assert.ok(topbarMarkup, 'The main application top bar must exist.');
assert.match(topbarMarkup, /<div class="topbar-actions"[^>]*role="group"[^>]*aria-label="Main studio actions"/, 'The main project actions should remain a labeled group.');
for (const id of ['openBtn', 'saveBtn']) {
  assert.match(topbarMarkup, new RegExp('id="' + id + '"[^>]*aria-label='), id + ' needs an explicit accessible name.');
}
const topbarActions = topbarMarkup.split('<div class="topbar-actions"')[1]?.split('</header>')[0] || '';
for (const id of ['openBtn', 'saveBtn']) assert.match(topbarActions, new RegExp('id="' + id + '"'), id + ' should remain in the top bar.');
assert.equal((topbarActions.match(/class="[^"]*topbar-action/g) || []).length, 2, 'The top bar should contain only the direct file-open and save actions.');
assert.match(topbarActions, /class="btn primary topbar-action menu-caret" id="saveBtn"/, 'Save should keep its primary color treatment inside the dropdown.');
assert.doesNotMatch(topbarMarkup, /data-open-tool=/, 'Studio tools should no longer crowd the main action bar.');
const sideToolsMarkup = html.match(/<nav class="side-tools"[^>]*aria-label="Studio tools"[^>]*>([\s\S]*?)<\/nav>/)?.[1] || '';
assert.ok(sideToolsMarkup, 'The workspace sidebar must contain a dedicated studio-tools section.');
const sideTools = [...sideToolsMarkup.matchAll(/data-open-tool="(assets|sprites|diagnostics|snippets|build)"/g)].map(match => match[1]);
assert.deepEqual(sideTools, ['assets', 'sprites', 'diagnostics', 'snippets', 'build'], 'All five studio tools should appear in the sidebar in a predictable order.');
assert.match(sideToolsMarkup, /data-open-tool="assets"[^>]*aria-label=/, 'Tool launchers need explicit accessible names.');
assert.doesNotMatch(html, /id="sceneModal"|data-open-tool="scene"/, 'The 2D scene designer should be removed.');
assert.doesNotMatch(tools, /openSceneDesigner|normalizeSceneObjects|MAX_SCENE_OBJECTS|sceneModal|sceneCanvas|sceneAddTilemap/, 'The 2D scene designer implementation should be removed.');
assert.doesNotMatch(studioCss, /\.scene-|#sceneCanvas/, 'Scene-designer styles should be removed.');
assert.doesNotMatch(html, /id="toolsModal"/, 'The separate Tools submenu should be removed.');
const shellStyles = studioCss.slice(studioCss.lastIndexOf('/* Moonlight Studio workspace redesign. */'));
assert.match(shellStyles, /\.topbar-actions\s*\{[^}]*display:\s*flex/s, 'The redesigned header should use a compact flex action group.');
assert.match(shellStyles, /\.side-tools\s*\{[^}]*display:\s*flex/s, 'Studio tools should use a dedicated sidebar section.');
assert.match(shellStyles, /\.side-tool\s*\{/, 'Sidebar tool launchers should share a consistent control style.');
assert.doesNotMatch(studioCss, /repeat\(9,\s*minmax\(0,\s*1fr\)\)/, 'The old nine-slot action grid should be removed.');
assert.doesNotMatch(studioCss, /\.topbar-tools|\.topbar-tool\b/, 'The old separate tool-button group should be removed.');
assert.match(studioCss, /\.pixel-dialog\s*\{[^}]*width:\s*calc\(100vw - 16px\)/s, 'The sprite editor should use the available screen space.');
assert.match(studioCss, /\/\* Unified visual overhaul: one palette, type system, and control rhythm\. \*\//, 'The interface should have a single documented visual system.');
assert.match(studioCss, /--font-ui:\s*Inter, ui-sans-serif, system-ui/, 'The interface should use one shared Inter/system font stack.');
assert.match(studioCss, /--font-size-xs:\s*\.6875rem[\s\S]*--font-size-xl:\s*1\.25rem/, 'UI text should use the compact shared five-step type scale.');
assert.match(studioCss, /--text:\s*#e8edf5[\s\S]*--muted:\s*#a8b4c7[\s\S]*--danger:\s*#ff929f/, 'The interface should use the shared semantic text and status colors.');
assert.match(studioCss, /\.asset-selection-toolbar\s*\{/, 'The asset browser should provide a dedicated multi-select toolbar.');
assert.match(studioCss, /\.asset-delete-confirm, \.file-remove-check/, 'Removal checks should share the in-app confirmation style.');
assert.match(studioCss, /\.code-stack #code|#code, \.snippet-code/, 'Code surfaces should retain a dedicated monospace font.');
assert.match(studioCss, /--space-1:\s*\.25rem[\s\S]*--space-5:\s*1\.25rem/, 'The existing 4px spacing rhythm should be preserved.');
assert.match(studioCss, /--control-height:\s*2\.125rem[\s\S]*--control-height-sm:\s*1\.875rem/, 'Standard and compact controls should use shared heights.');
assert.match(studioCss, /body,\s*button,\s*input,\s*select,\s*textarea\s*\{[^}]*font-family:\s*var\(--font-ui\)/s, 'The UI should use one consistent font family.');
assert.match(studioCss, /\.btn\s*\{[^}]*height:\s*var\(--control-height\)/s, 'Buttons should share the standard control height.');
assert.match(studioCss, /\.studio-dialog\s*\{[^}]*background:\s*var\(--panel\)/s, 'Tool dialogs should use the shared panel palette.');
assert.match(studioCss, /\.pixel-panel-heading\s*\{[^}]*font:[^;]*var\(--font-ui\)/s, 'Pixel editor labels should use the shared UI font rather than a separate font.');
assert.match(studioCss, /\.pixel-canvas-wrap\s*\{[^}]*background-position:\s*0 0,\s*24px 24px;[^}]*background-size:\s*48px 48px;/s, 'The default transparency checkerboard should represent two sprite pixels per square at 12× zoom.');
assert.match(studioCss, /#pixelHoverOutline\s*\{[^}]*pointer-events:\s*none/s, 'The cursor highlight must not block drawing input.');
assert.match(spriteEditor, /checkerboardMetrics\(state\.zoom\)/, 'The transparency checkerboard must scale with the sprite canvas zoom.');
assert.match(spriteEditor, /function setHoveredPoint\(point\)/, 'The pixel editor must track the currently hovered sprite pixel.');
assert.match(spriteEditor, /canvas\.addEventListener\('pointerleave',\s*\(\)\s*=>\s*setHoveredPoint\(null\)\)/, 'The cursor highlight must clear when the pointer leaves the canvas.');
const ids = [...html.matchAll(/\bid=["']([^"']+)["']/g)].map(match => match[1]);
assert.equal(new Set(ids).size, ids.length, 'HTML contains duplicate element IDs.');
const idSet = new Set(ids);
const missingIds = [...new Set([...tools.matchAll(/\$\(['"]([^'"]+)['"]\)/g)].map(match => match[1]))]
  .filter(id => !idSet.has(id));
assert.deepEqual(missingIds, [], 'Tool JavaScript references missing HTML IDs.');
const missingSpriteIds = [...new Set([...spriteEditor.matchAll(/\$\(['"]([^'"]+)['"]\)/g)].map(match => match[1]))]
  .filter(id => !idSet.has(id));
assert.deepEqual(missingSpriteIds, [], 'Pixel sprite editor references missing HTML IDs.');
for (const id of ['saveMenu', 'saveFileChoice', 'saveStandaloneChoice', 'saveProjectChoice', 'projectModal', 'assetModal', 'diagnosticsModal', 'snippetsModal', 'buildModal', 'buildExportZip', 'sliceSpritesBtn', 'assetSelectAll', 'assetSelectionCount', 'assetRemoveSelectedBtn', 'assetDeleteConfirm', 'assetDeleteAcknowledge', 'assetCancelRemoveBtn', 'assetConfirmRemoveBtn', 'fileRemoveCheck', 'fileRemoveCheckText', 'fileRemoveCancel', 'fileRemoveConfirm', 'pixelEditorModal', 'pixelCanvas', 'pixelGridCanvas', 'pixelPalette', 'pixelSaveBtn', 'pixelDownloadBtn']) {
  assert.ok(idSet.has(id), 'Missing expected tool interface: ' + id);
assert.match(html, /Save as standalone HTML/, 'Save options should expose standalone HTML export.');
}
const projectMarkup = html.slice(html.indexOf('id="projectModal"'), html.indexOf('id="assetModal"'));
const buildMarkup = html.slice(html.indexOf('id="buildModal"'), html.indexOf('id="projectInput"'));
assert.match(projectMarkup, /id="createProjectBtn"/, 'Project should create and configure workspaces.');
assert.match(projectMarkup, /id="openProjectBtn"[\s\S]*id="saveProjectBtn"/, 'Project should own editable .mgsp open/save actions.');
assert.doesNotMatch(projectMarkup, /id="exportZipBtn"|id="runDiagnosticsBtn"/, 'Project should not duplicate web ZIP export or project checks.');
assert.match(buildMarkup, /id="buildExportZip"/, 'Build & export should own the deployable web ZIP action.');
assert.doesNotMatch(buildMarkup, /id="buildSaveProject"|id="buildPwaBtn"|id="buildRunChecks"|id="runDiagnosticsBtn"|Project checks|Generate offline|PWA|offline/i, 'Build & export should not duplicate project management or offer PWA generation.');
assert.doesNotMatch(tools, /generatePWA|createServiceWorkerSource|projectContentVersion|buildPwaBtn|buildSaveProject|buildRunChecks|exportZipBtn|runDiagnosticsBtn/,
  'Removed PWA generation and duplicate actions must not remain wired in the tool layer.');
assert.doesNotMatch(html, /Generate offline \/ PWA files|buildPwaBtn|buildSaveProject|buildRunChecks|exportZipBtn|runDiagnosticsBtn/,
  'Removed PWA and duplicate project/build actions must not remain in the interface.');
const activateBlock = extract(core, 'function activate(id){', 'function closeFile(id)');
assert.doesNotMatch(activateBlock, /schedulePreview|previewId/,
  'Changing the active editor file must not change or restart the live preview.');
assert.match(html, /id="fileInput"[^>]*multiple/, 'The native file picker should allow selecting multiple files.');
assert.match(html, /id="fileSelectionCount"/, 'Project files should show the current multi-selection count.');
assert.match(core, /const selectedFileIds=new Set\(\)/, 'Project files should maintain a multi-selection set.');
assert.match(core, /className='file-entry'/, 'Project file rows should expose independent selection controls.');
assert.match(html, /id="openBtn"[^>]*Open local files/, 'Open should launch the file picker directly.');
assert.match(html, /id="saveMenu"[\s\S]*id="saveFileChoice"[\s\S]*id="saveStandaloneChoice"[\s\S]*id="saveProjectChoice"/, 'Save should expose its options in an anchored dropdown.');
assert.doesNotMatch(html, /versionInput|versionStep|version-field|versioned save/i, 'Per-file automatic versioning controls should be removed.');
assert.doesNotMatch(core, /versionedName|nextVersion|versionInput|versionStep|Versioned file/, 'Per-file versioned export logic should be removed from the editor core.');
assert.doesNotMatch(topbarMarkup, /id="folderBtn"/, 'The separate Folder button should be removed.');
assert.doesNotMatch(core, /folderBtn/, 'The separate Folder button must not remain wired.');
assert.match(tools, /studio:save-project/, 'The Save menu should dispatch whole-project saving to the project manager.');
assert.match(html, /class="shortcut-arrow"/, 'The keyboard shortcuts disclosure should include its directional indicator.');
assert.match(core, /shortcutArrow\.textContent=shortcutDetails\.open\?'⌃':'⌄'/, 'The keyboard shortcuts arrow should change glyph direction when expanded.');
assert.match(core, /offline-html-studio-draft-v1/);
assert.match(core, /offline-html-studio-assets-v1/);
assert.match(core, /previewTokenStores/, 'Preview storage must be associated with a preview token.');
assert.match(core, /function flushPreviewStorage\(\)/, 'Preview page data must flush before a workspace is switched or replaced.');
assert.match(core, /STORE_PREFIX\+workspaceId\+':'\+f\.path/, 'Preview page localStorage must be isolated per project and file.');
assert.match(core, /cursorStart:els\.code\.selectionStart/, 'Workspace recovery must retain the active editor selection.');
assert.match(core, /viewportPreset:\$\('viewportPreset'\)/, 'Workspace recovery must retain preview device selection.');
assert.match(core, /expectedStoreKey/, 'Preview storage writes must match the token’s original page key.');
assert.match(core, /\.aac/);
assert.match(core, /\.flac/);
assert.match(core, /\.mov/);
assert.match(html, /id="fileRemoveCheck"[^>]*hidden[^>]*role="group"/, 'Project-file removal should use an in-app confirmation check.');
assert.match(html, /<main class="workspace">\s*<div class="file-remove-check"/s, 'The file-removal check must remain visible even when the sidebar is collapsed.');
assert.match(core, /Remove .* from this project/, 'The in-app project-file check should identify the file being removed.');
assert.match(core, /async function removePendingFile\(\)/, 'Project-file removal should only proceed from the in-app confirmation action.');
assert.match(core, /selectedFileIds\.delete\(id\)/, 'Individual file removal must clear stale multi-selection state.');
assert.match(core, /Asset cleanup failed in IndexedDB/, 'Asset deletion failures must be surfaced instead of silently ignored.');
assert.doesNotMatch(core, /confirm\(['"]Remove /, 'Removing project files must not use a browser confirmation popup.');
assert.match(html, /id="assetDeleteConfirm"[^>]*hidden[^>]*role="group"/, 'Asset removal should use an inline confirmation area.');
assert.match(html, /id="assetSelectAll"/, 'The asset browser should support selecting all visible assets.');
assert.match(tools, /const selectedAssetIds = new Set\(\)/, 'Asset selection should support multiple files.');
assert.match(tools, /function updateAssetSelectionUI\(/, 'Asset selection controls should stay synchronized with the filtered list.');
assert.match(tools, /await core\.removeFiles\(requestedIds\)/, 'Bulk asset removal should use the batch file-removal API.');
assert.doesNotMatch(tools, /confirm\(['"]Remove /, 'Asset removal must not use a browser confirmation popup.');
assert.match(spriteEditor, /state\.savedPath \|\| uniqueAssetPath/, 'Repeated sprite saves should reuse their saved path.');
const spritePathContext = vm.createContext({
  core: { getFiles: () => [{ path: 'Sprites/Hero.png' }, { path: 'sprites/hero-2.png' }] }
});
vm.runInContext(extract(spriteEditor, 'function uniqueAssetPath(', 'async function saveToProject(saveAs = false)') +
  '\nthis.uniqueAssetPath = uniqueAssetPath;', spritePathContext);
assert.equal(spritePathContext.uniqueAssetPath('sprites/hero.png'), 'sprites/hero-3.png',
  'Sprite paths must avoid case-insensitive collisions across project files.');
assert.match(spriteEditor, /await assertSafeImageSource\(source\)/, 'The sprite editor must inspect image dimensions before decoding.');
assert.match(spriteEditor, /pointercancel', cancelStroke/, 'Interrupted sprite strokes should be cancelled.');
assert.match(spriteEditor, /key === 's'.*saveToProject/s, 'Ctrl+S should save the open sprite.');
assert.match(tools, /MAX_PROJECT_FILE_BYTES = 32 \* 1024 \* 1024/);
assert.match(tools, /MAX_PROJECT_FILES = 512/);
assert.match(tools, /MAX_PROJECT_TOTAL_BYTES = 28 \* 1024 \* 1024/);
assert.match(tools, /MAX_PROJECT_ASSET_BYTES = 20 \* 1024 \* 1024/);
assert.match(tools, /contentBytes > MAX_PROJECT_TOTAL_BYTES/, 'Project and ZIP exports must enforce the same aggregate content limit.');
assert.match(tools, /Cannot save unsafe or case-conflicting project path/, 'Project exports must reject paths that cannot be safely reimported.');
assert.match(tools, /dialog\.setAttribute\('aria-modal', 'true'\)/, 'The modal dialog element itself must expose aria-modal.');
assert.match(tools, /core\.openModal = show/, 'The shared modal lifecycle must be available to integrated tools.');
assert.match(spriteEditor, /core\.openModal\('pixelEditorModal'\)/, 'The sprite editor must use the shared modal lifecycle.');
assert.match(tools, /setAttribute\('aria-modal', 'false'\)/, 'Closing a dialog must clear its modal state.');
assert.match(tools, /file\.size > MAX_PROJECT_FILE_BYTES/, 'Project import must check the file size before reading JSON.');
assert.match(tools, /WORKSPACE_DB='moonlight-studio-workspaces-v1'/, 'Each open project must have a durable IndexedDB workspace record.');
assert.match(core, /assetStorageKey=\(path,owner=workspaceId\)=>owner\+'::'\+path/, 'Binary asset keys must be namespaced by workspace to prevent same-path collisions.');
assert.match(tools, /createWorkspaceFromData\(/, 'Creating or importing a project must open an independent workspace instead of replacing the active one.');
assert.match(tools, /core\.restoreWorkspace\(record\.snapshot,nextId\)/, 'Switching projects must restore that project’s independent editor and preview state.');
assert.match(tools, /queueWorkspacePersist\(\)/, 'Workspace edits must be queued for automatic durable recovery.');
assert.match(tools, /ids:\[\.\.\.previousManifest\.ids,nextId\]/, 'New projects must remain open alongside existing workspaces.');
assert.match(tools, /Project recovery storage could not be read/, 'Workspace read failures must preserve the saved project manifest.');
assert.match(tools, /await writeWorkspace\(\{id:nextId/, 'New workspaces must be persisted before they are added to the open-project manifest.');
assert.match(tools, /await deleteWorkspaceRecord\(nextId\)/, 'Failed project creation must clean up its incomplete workspace record.');
assert.match(tools, /createProjectBtn'\)\.hidden=true/, 'Project settings must not expose the project creation action.');
assert.match(tools, /id="workspaceTabs"|workspace-tabs/, 'The interface must expose independent open-project tabs.');
assert.match(core, /files\.sort\(\(a,b\)=>a\.path\.localeCompare/, 'Project files should be sorted by full path.');
assert.match(core, /file-folder-row/, 'Project files should render their directory hierarchy.');
assert.match(core, /tabLabel\.textContent=f\.path/, 'Editor tabs should expose their folder path.');
assert.match(tools, /\+ New project/, 'Open workspaces should expose a direct new-project action.');
assert.match(tools, /async function closeWorkspace\(/, 'Open project tabs must support closing a workspace.');
assert.doesNotMatch(tools, /workspace-tab-settings/, 'Project tabs should not show a redundant settings gear.');
assert.doesNotMatch(html, /id="openFolderBtn"|id="folderInput"/, 'The redundant Folder button and its unused picker should be removed.');
assert.match(core, /tab\.draggable=true/, 'Code tabs should be rearrangeable with drag and drop.');
assert.match(core, /moonlight-file-browser-order-v1/, 'Project file ordering should persist per workspace.');
assert.match(core, /animateListReorder/, 'File and editor tab reordering should animate smoothly while dragging.');
assert.match(core, /row\.draggable=true/, 'Project files should support drag-and-drop reordering in the sidebar.');
assert.match(html, /Double-click the divider between Code and Preview to center it/, 'Keyboard shortcuts should explain how to center the editor and preview panes.');
assert.match(shellCss, /file-entry \.file-select\{flex:0 0 16px;width:14px;height:14px/, 'File-browser selection checkboxes should use compact dimensions.');
assert.match(core, /collapsed-folders-v1/, 'Project folder collapse state should persist per workspace.');
assert.match(core, /row\.hidden=parts\.some/, 'Collapsed project folders should hide their descendant files.');
assert.match(core, /!\/\^sprites/, 'Sprite files should remain in the sidebar but not appear in editor tabs.');
assert.match(core, /collapsed-folders-v1/, 'Project folder collapse state should be stored per workspace.');
assert.match(html, /class="shortcut-arrow"/, 'Keyboard shortcut disclosure should include a directional state indicator.');
assert.match(tools, /shell\.dataset\.workspaceId=id/, 'Project tabs must expose stable workspace identifiers for accessible automation and state tracking.');
assert.match(tools, /Reopen project…/, 'Closed workspaces must remain recoverable from the project tabs.');
assert.match(tools, /current project could not be saved/i, 'Project switching and creation must stop when workspace persistence fails.');
assert.match(core, /hasRestoreWarning:\(\)=>restoreWarning/, 'Workspace restoration must expose its recovery warning state to the project manager.');
assert.match(tools, /if\(!core\.hasRestoreWarning\?\.\(\)\)core\.showToast\('Switched to '/, 'A successful switch must not overwrite a missing-asset recovery warning.');
assert.match(tools, /await core\.restoreWorkspace\(previousSnapshot,previousId\)/, 'Failed workspace switches must restore the previous project.');
assert.match(tools, /initial project recovery snapshot could not be saved/i, 'The first workspace snapshot must be persisted before initialization is treated as successful.');
assert.doesNotMatch(core, /other\.content=other\.content\.split\(oldPath\)\.join\(nextPath\)/, 'File renaming must not rewrite arbitrary matching substrings in source files.');
assert.match(core, /studio:file-renamed/, 'File rename events must allow project metadata to stay synchronized.');
assert.match(core, /document\.dispatchEvent\(new CustomEvent\('studio:file-renamed'/, 'File rename events must reach the project manager listener.');
assert.match(tools, /project\.startFile===oldPath\)\{project\.startFile=nextPath/, 'Renaming a project start page must update project metadata.');
assert.match(tools, /find\(file=>!file\.binary&&\/\\\.html\?\$\/i\.test\(file\.name\)/, 'Project creation must correctly find an HTML fallback start page.');

assert.match(core, /function selectAllFiles\(/, 'Project file selection must support selecting all files.');
assert.match(core, /function removeSelectedFiles\(/, 'Project file selection must provide a bulk removal action.');
assert.match(html, /id="fileBulkRemoveCheck"/, 'Bulk file removal must use an in-app confirmation.');
assert.match(html, /id="fileSelectAll"/, 'Project files must expose a select-all action.');
assert.match(studioCss, /\.workspace-tab-close/, 'Project tabs must style a separate close control.');
assert.match(core, /projectedBytes-oldBytes\+newBytes/, 'Replacing an existing file must not double-count its previous size.');
assert.match(core, /Their file entries were kept/, 'Missing binary assets must remain visible during workspace restoration.');
assert.doesNotMatch(topbarMarkup, /id="projectBtn"/, 'The redundant Project button should be removed.');
assert.match(spriteEditor, /#F3F4F6/);

assert.doesNotMatch(tools, /saveAsset\([^;]+\)\.catch\(\(\) => \{\}\)/, 'Project import must not silently ignore asset storage failures.');
assert.match(tools, /document\.addEventListener\('keydown', event => \{\s*if \(event\.key !== 'Tab'\)/, 'Modal dialogs must trap keyboard focus.');
assert.match(tools, /sibling\.inert = true/, 'The page behind an open dialog must be inert.');
assert.match(tools, /returnTarget\.focus\(\)/, 'Closing a dialog must restore focus to its opener.');
assert.match(html, /Design dimensions are saved with the project/, 'Project design-size metadata must explain how preview sizing works.');
assert.match(core, /setPreview\(id\)/, 'The core editor must support selecting the preview page independently.');
assert.match(tools, /core\.setPreview\(start\.id\)/, 'The project start-page setting must update the live preview.');
assert.match(core, /const rewriteModuleSpecifiers/, 'The preview must rewrite project-relative ES module imports.');
assert.match(core, /type="importmap"/, 'The preview must provide a local module import map.');
assert.match(core, /deferredScripts\.push\(scriptMarkup\)/, 'Deferred external scripts must execute after the page body has been parsed.');
assert.match(core, /data-studio-page/, 'Local links to sibling HTML pages must be routed through the project preview.');
assert.match(core, /navigate:link\.getAttribute\('data-studio-page'\)/, 'The preview must notify the editor when a local HTML page is opened.');
assert.match(core, /MAX_WORKSPACE_IMPORT_BYTES=48\*1024\*1024/, 'Ordinary file imports must enforce an aggregate workspace limit.');
assert.match(core, /safeWorkspacePath\(rawPath\)/, 'Ordinary file imports must reject unsafe or case-conflicting paths.');
assert.match(core, /lastLongestLineColumns\*codeCharWidth\(\)/, 'Editor layout must use cached line metrics rather than rescanning the full file.');
assert.match(core, /maxLayoutWidth=12000/, 'A minified long line must not create an unbounded editor layout width.');
assert.match(core, /MAX_DRAFT_BACKUP_BYTES=2\*1024\*1024/, 'Large projects must not repeatedly serialize huge drafts into localStorage.');
assert.match(core, /Large draft stored in workspace recovery/, 'Users must be told when a project is too large for automatic draft backup.');
assert.match(tools, /toLocaleLowerCase\('en-US'\)/, 'Generated paths must be unique on case-insensitive file systems.');

function extract(source, startMarker, endMarker) {
  const start = source.indexOf(startMarker);
  const end = source.indexOf(endMarker, start);
  assert.ok(start >= 0 && end > start, 'Could not locate validation source block: ' + startMarker);
  return source.slice(start, end);
}


function fakePNG(width, height) {
  const bytes = new Uint8Array(24);
  bytes.set([0x89, 0x50, 0x4e, 0x47], 0);
  const view = new DataView(bytes.buffer);
  view.setUint32(16, width, false);
  view.setUint32(20, height, false);
  return bytes.buffer;
}
let imageBuffer = fakePNG(256, 256);
const imageGuardContext = vm.createContext({
  fetch: async () => ({ ok: true, arrayBuffer: async () => imageBuffer }),
  Uint8Array, DataView, TextDecoder,
  MAX_SOURCE_IMAGE_PIXELS: 12000000,
  MAX_SOURCE_IMAGE_DIMENSION: 8192
});
vm.runInContext(extract(tools, 'async function assertSafeImageSource(', 'async function sliceSpriteSheet()') + '\nthis.assertSafeImageSource = assertSafeImageSource;', imageGuardContext);
await imageGuardContext.assertSafeImageSource('mock-image');
imageBuffer = fakePNG(5000, 5000);
await assert.rejects(imageGuardContext.assertSafeImageSource('mock-image'), /too large to decode safely/, 'Oversized images must be rejected before canvas decoding.');
const fitContext = vm.createContext({});
vm.runInContext(extract(spriteEditor, 'function calculateFitZoom(', 'function fitCanvasToViewport()') + '\nthis.calculateFitZoom = calculateFitZoom;', fitContext);
assert.equal(fitContext.calculateFitZoom(640, 480, 16, 16), 30, '16 × 16 sprites should scale to fit the shorter workspace dimension.');
assert.equal(fitContext.calculateFitZoom(300, 200, 256, 128), 1, 'Large sprites should fit at a crisp minimum 1× scale.');
assert.equal(fitContext.calculateFitZoom(0, 200, 16, 16), 1, 'A hidden workspace should use a safe fallback scale.');

const checkerboardContext = vm.createContext({ Math });
vm.runInContext(extract(spriteEditor, 'function checkerboardMetrics(', 'function updateCanvasDisplay()') + '\nthis.checkerboardMetrics = checkerboardMetrics;', checkerboardContext);
assert.equal(checkerboardContext.checkerboardMetrics(1).squareSize, 2, 'At 1× zoom, one checkerboard square should span two sprite pixels.');
assert.equal(checkerboardContext.checkerboardMetrics(1).patternSize, 4);
assert.equal(checkerboardContext.checkerboardMetrics(12).squareSize, 24, 'At 12× zoom, one checkerboard square should still span two sprite pixels.');
assert.equal(checkerboardContext.checkerboardMetrics(12).patternSize, 48);
assert.equal(checkerboardContext.checkerboardMetrics(32).squareSize, 64, 'Checkerboard squares should grow with canvas zoom.');

const safeContext = vm.createContext({});
vm.runInContext(extract(tools, 'function safeProjectPath(', 'const escapeHTML') + '\nthis.safeProjectPath = safeProjectPath;', safeContext);
assert.equal(safeContext.safeProjectPath('assets/player.png'), 'assets/player.png');
assert.equal(safeContext.safeProjectPath('folder/./script.js'), 'folder/script.js');
assert.equal(safeContext.safeProjectPath('../outside.txt'), null);
assert.equal(safeContext.safeProjectPath('/absolute.txt'), null);
assert.equal(safeContext.safeProjectPath('C:\\outside.txt'), null);
assert.equal(safeContext.safeProjectPath('CON.txt'), null, 'Windows reserved device names must be rejected.');
assert.equal(safeContext.safeProjectPath('assets/bad:name.png'), null, 'Windows-invalid path characters must be rejected.');
assert.equal(safeContext.safeProjectPath('assets/trailing./file.png'), null, 'Windows trailing dots must be rejected.');
assert.equal(safeContext.safeProjectPath('assets/trailing /file.png'), null, 'Windows trailing spaces must be rejected.');
const uniquePathContext = vm.createContext({ allFiles: () => [{ path: 'Assets/player.png' }] });
vm.runInContext(extract(tools, 'function uniqueProjectPath(', 'function addOrUpdateTextFile(') + '\nthis.uniqueProjectPath = uniqueProjectPath;', uniquePathContext);
assert.equal(uniquePathContext.uniqueProjectPath('assets/player.png'), 'assets/player-2.png', 'Generated paths must avoid case-insensitive collisions.');
const workspacePathContext = vm.createContext({});
vm.runInContext(extract(core, 'function safeWorkspacePath(', 'async function readInputs(') + '\nthis.safeWorkspacePath = safeWorkspacePath;', workspacePathContext);
assert.equal(workspacePathContext.safeWorkspacePath('assets/player.png'), 'assets/player.png');
assert.equal(workspacePathContext.safeWorkspacePath('CON.txt'), null, 'Ordinary file imports must reject Windows device names.');
assert.equal(workspacePathContext.safeWorkspacePath('folder/bad:name.png'), null, 'Ordinary file imports must reject Windows-invalid characters.');

const templateContext = vm.createContext({ window: {} });
vm.runInContext(templatesSource, templateContext);
const makeTemplateFiles = templateContext.window.MoonlightStudioTemplates.makeFiles;
for (const name of ['blank', 'clicker', 'platformer', 'topdown', 'puzzle', 'visualnovel']) {
  const files = makeTemplateFiles(name, 'Validation Game');
  assert.equal(files.length, 3, name + ' template should create three starter files.');
  const page = files.find(file => file.name === 'index.html');
  const css = files.find(file => file.name === 'style.css');
  const game = files.find(file => file.name === 'game.js');
  assert.ok(page && css && game, name + ' template is missing a starter file.');
  new vm.Script(game.content, { filename: name + '/game.js' });
  if (name === 'clicker') {
    assert.match(game.content, /JSON\.stringify\(\{ \.\.\.state, costs \}\)/, 'Clicker saves must include upgrade prices.');
    assert.match(game.content, /savedCosts\.power/, 'Clicker must restore the saved power-upgrade price.');
    assert.match(game.content, /savedCosts\.auto/, 'Clicker must restore the saved auto-upgrade price.');
  }
}

const snippetContext = vm.createContext({ window: {} });
vm.runInContext(snippetsSource, snippetContext);
const snippets = snippetContext.window.MoonlightStudioSnippets;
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

assert.ok(tools.includes("const metadataPath = uniqueProjectPath(directory + base + '.spritesheet.json');"), 'Sprite metadata generation must not overwrite an existing project file.');
assert.match(tools, /createdIds\.map\(id => core\.removeFile\(id\)/, 'Sprite-sheet slicing should roll back partial exports.');

console.log('Moonlight Game Studio validation passed.');
console.log('Checked release version ' + version + ', 16 × 16 sprite defaults, fit math, two-pixel checkerboard scaling and cursor highlighting, persistent preview across file switches, distinct project and build workflows, core/tool/sprite-editor JavaScript, responsive navigation, interface IDs, project path safety, six templates, ' + snippets.length + ' snippets, and ZIP32 limits.');
