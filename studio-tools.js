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
  let assetFolder = '';
  const selectedAssetIds = new Set();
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
    if(workspaceId)queueWorkspacePersist();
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
  const WORKSPACE_DB='moonlight-studio-workspaces-v1';
  const WORKSPACE_STORE='workspaces';
  const WORKSPACE_MANIFEST='moonlight-studio-open-workspaces-v1';
  let workspaceId='legacy';
  let workspaceDbPromise=null;
  let workspacePersistTimer=0;
  let workspaceRestoring=false;
  let projectModalMode='create';
  let workspaceManifest={ids:['legacy'],activeId:'legacy'};
  let workspaceTabs=null;
  function openWorkspaceDB(){
    if(!window.indexedDB)return Promise.reject(new Error('IndexedDB is unavailable'));
    if(!workspaceDbPromise)workspaceDbPromise=new Promise((resolve,reject)=>{
      const request=indexedDB.open(WORKSPACE_DB,1);
      request.onupgradeneeded=()=>{const db=request.result;if(!db.objectStoreNames.contains(WORKSPACE_STORE))db.createObjectStore(WORKSPACE_STORE,{keyPath:'id'});};
      request.onsuccess=()=>{const db=request.result;db.onversionchange=()=>db.close();resolve(db);};
      request.onerror=()=>{workspaceDbPromise=null;reject(request.error||new Error('Could not open workspace storage'));};
    });
    return workspaceDbPromise;
  }
  async function writeWorkspace(record){
    const db=await openWorkspaceDB();
    await new Promise((resolve,reject)=>{const tx=db.transaction(WORKSPACE_STORE,'readwrite');tx.objectStore(WORKSPACE_STORE).put(record);tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error||new Error('Workspace backup failed'));tx.onabort=()=>reject(tx.error||new Error('Workspace backup was cancelled'));});
  }
  async function readWorkspace(id){
    const db=await openWorkspaceDB();
    return new Promise((resolve,reject)=>{const tx=db.transaction(WORKSPACE_STORE,'readonly'),request=tx.objectStore(WORKSPACE_STORE).get(id);request.onsuccess=()=>resolve(request.result||null);request.onerror=()=>reject(request.error||new Error('Could not restore workspace'));tx.onabort=()=>reject(tx.error||new Error('Workspace read was aborted'));});
  }
  async function deleteWorkspaceRecord(id){
    const db=await openWorkspaceDB();
    await new Promise((resolve,reject)=>{const tx=db.transaction(WORKSPACE_STORE,'readwrite');tx.objectStore(WORKSPACE_STORE).delete(id);tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error||new Error('Could not remove incomplete workspace'));tx.onabort=()=>reject(tx.error||new Error('Workspace cleanup was aborted'));});
  }
  function showNewProjectDialog(){
    projectModalMode='create';$('projectTitle').textContent='New project';$('createProjectBtn').hidden=false;
    $('projectName').value='Untitled Game';$('projectWidth').value=1280;$('projectHeight').value=720;$('projectTemplate').value='blank';
    show('projectModal');$('projectName').focus();
  }
  function showProjectSettingsDialog(){
    projectModalMode='settings';$('projectTitle').textContent='Project settings';$('createProjectBtn').hidden=true;
    $('projectName').value=project.name;$('projectWidth').value=project.width;$('projectHeight').value=project.height;$('projectTemplate').value=project.template;
    updateProjectUI();show('projectModal');$('projectName').focus();
  }
  function saveWorkspaceManifest(){
    workspaceManifest.activeId=workspaceId;
    try{localStorage.setItem(WORKSPACE_MANIFEST,JSON.stringify(workspaceManifest));renderWorkspaceTabs();return true;}
    catch(error){core.showToast('Project tabs could not be saved in browser storage. Keep this tab open and export an .mgsp backup.',true);renderWorkspaceTabs();return false;}
  }
  function renderWorkspaceTabs(){
    if(!workspaceTabs)return;
    workspaceTabs.replaceChildren();
    for(const id of workspaceManifest.ids){
      const recordName=workspaceManifest.names?.[id]|| (id==='legacy'?project.name:'Project');
      const shell=document.createElement('div');shell.className='workspace-tab-shell';shell.dataset.workspaceId=id;
      const tab=document.createElement('button');
      tab.type='button';tab.className='workspace-tab'+(id===workspaceId?' active':'');
      tab.textContent=recordName;tab.title=recordName;tab.setAttribute('aria-pressed',String(id===workspaceId));
      tab.title=recordName+' · double-click to edit project settings';
      tab.addEventListener('click',()=>switchWorkspace(id).catch(error=>core.showToast(error.message||'Could not switch project.',true)));
      tab.addEventListener('dblclick',event=>{event.preventDefault();if(id===workspaceId)showProjectSettingsDialog();});
      const close=document.createElement('button');close.type='button';close.className='workspace-tab-close';close.textContent='×';close.title='Close '+recordName;close.setAttribute('aria-label','Close project '+recordName);
      close.addEventListener('click',event=>{event.stopPropagation();closeWorkspace(id).catch(error=>core.showToast(error.message||'Could not close project.',true));});
      shell.append(tab,close);workspaceTabs.append(shell);
    }
    const createButton=document.createElement('button');
    createButton.type='button';createButton.className='workspace-tab workspace-tab-new';
    createButton.textContent='+ New project';createButton.title='Create another independent project';
    createButton.addEventListener('click',showNewProjectDialog);
    workspaceTabs.append(createButton);
    const closedIds=Array.isArray(workspaceManifest.closedIds)?workspaceManifest.closedIds:[];
    if(closedIds.length){
      const reopen=document.createElement('select');reopen.className='workspace-reopen';reopen.setAttribute('aria-label','Reopen a closed project');
      reopen.innerHTML='<option value="">Reopen project…</option>';
      for(const id of closedIds){const option=document.createElement('option');option.value=id;option.textContent=workspaceManifest.names?.[id]||'Closed project';reopen.append(option);}
      reopen.addEventListener('change',()=>{const id=reopen.value;if(id)switchWorkspace(id).then(()=>{const previousIds=[...workspaceManifest.ids],previousClosed=[...(workspaceManifest.closedIds||[])];if(!workspaceManifest.ids.includes(id))workspaceManifest.ids.push(id);workspaceManifest.closedIds=previousClosed.filter(value=>value!==id);if(!saveWorkspaceManifest()){workspaceManifest.ids=previousIds;workspaceManifest.closedIds=previousClosed;throw new Error('The project opened, but its tab could not be saved. Keep this tab open and export a backup.');}}).catch(error=>core.showToast(error.message||'Could not reopen project.',true));});
      workspaceTabs.append(reopen);
    }
  }
  async function persistActiveWorkspace(){
    const coreWorkspaceId=core.getWorkspaceId?.();
    if(coreWorkspaceId&&coreWorkspaceId!==workspaceId)workspaceId=coreWorkspaceId;
    if(!workspaceId)return;
    try{
      const snapshot=core.captureWorkspace();
      const record={id:workspaceId,project:{...project},snapshot,updatedAt:Date.now()};
      await writeWorkspace(record);
      workspaceManifest.names=workspaceManifest.names||{};
      workspaceManifest.names[workspaceId]=project.name;
      if(!saveWorkspaceManifest())throw new Error('The open-project list could not be saved.');
    }catch(error){core.showToast('Could not save workspace recovery data: '+(error?.message||'storage unavailable'),true);return false;}
    return true;
  }
  function queueWorkspacePersist(){
    if(workspaceRestoring)return;
    clearTimeout(workspacePersistTimer);
    workspacePersistTimer=setTimeout(()=>persistActiveWorkspace(),200);
  }
  async function switchWorkspace(nextId){
    if(!nextId||nextId===workspaceId)return;
    await core.flushPreviewStorage();
    if(!(await persistActiveWorkspace()))throw new Error('The current project could not be saved. Switching was cancelled so your edits remain open.');
    const record=await readWorkspace(nextId);
    if(!record?.snapshot)throw new Error('This project has no recoverable workspace data.');
    const previousId=workspaceId,previousProject={...project},previousSnapshot=core.captureWorkspace();
    const previousManifest=JSON.parse(JSON.stringify(workspaceManifest));
    workspaceId=nextId;core.setWorkspaceId(nextId);Object.assign(project,record.project||{});
    $('projectName').value=project.name;$('projectWidth').value=project.width;$('projectHeight').value=project.height;$('projectTemplate').value=project.template;
    try{
      workspaceRestoring=true;
      await core.restoreWorkspace(record.snapshot,nextId);
      await core.refreshPreview();
      workspaceRestoring=false;
      if(!saveWorkspaceManifest())throw new Error('The selected project was opened, but its active tab could not be saved.');
    }catch(error){
      workspaceRestoring=true;
      workspaceId=previousId;core.setWorkspaceId(previousId);Object.assign(project,previousProject);
      try{
        await core.restoreWorkspace(previousSnapshot,previousId);
        await core.refreshPreview();
      }catch(restoreError){
        core.showToast('Project switching failed and the previous workspace could not be fully restored: '+(restoreError?.message||'recovery error')+'. Keep this tab open and export an .mgsp backup.',true);
      }finally{workspaceRestoring=false;}
      workspaceManifest=previousManifest;
      saveWorkspaceManifest();
      $('projectName').value=project.name;$('projectWidth').value=project.width;$('projectHeight').value=project.height;$('projectTemplate').value=project.template;
      updateProjectUI();
      throw new Error('Could not switch projects: '+(error?.message||'workspace restoration failed'));
    }
    selectedAssetId=null;selectedAssetIds.clear();assetFolder='';resetAssetRemovalCheck();
    updateProjectUI();
    if(!core.hasRestoreWarning?.())core.showToast('Switched to '+project.name);
  }
  async function createWorkspaceFromData(nextProject,entries,message){
    await core.flushPreviewStorage();
    if(!(await persistActiveWorkspace()))throw new Error('The current project could not be saved. Creating another project was cancelled so your edits remain open.');
    const previousId=workspaceId,previousProject={...project},previousSnapshot=core.captureWorkspace();
    const previousManifest=JSON.parse(JSON.stringify(workspaceManifest));
    const nextId='project-'+(crypto.randomUUID?.()||Date.now().toString(36)+'-'+Math.random().toString(36).slice(2));
    const createdAssetPaths=[];
    try{
      workspaceId=nextId;
      Object.assign(project,{name:nextProject.name||'Untitled Game',width:nextProject.width||1280,height:nextProject.height||720,template:nextProject.template||'blank',startFile:nextProject.startFile||'index.html'});
      core.setWorkspaceId(nextId);
      workspaceRestoring=true;
      try{
        await core.restoreWorkspace({files:[]},nextId);
        for(const item of entries){
          if(item.binary){
            await core.saveAsset({path:item.path,name:item.name,imageData:item.imageData,mimeType:item.mimeType||'',byteSize:item.byteSize||0});
            createdAssetPaths.push(item.path);
            core.addFile(item.name,'',{path:item.path,binary:true,imageData:item.imageData,mimeType:item.mimeType||'',byteSize:item.byteSize||0,quiet:true});
          }else core.addFile(item.name,item.content,{path:item.path,quiet:true});
        }
        const start=allFiles().find(file=>file.path===project.startFile&&!file.binary)||allFiles().find(file=>!file.binary&&/\.html?$/i.test(file.name));
        if(start){project.startFile=start.path;core.setPreview(start.id);core.activate(start.id);}
      }finally{workspaceRestoring=false;}
      await core.refreshPreview();
      markProjectSaved();
      const snapshot=core.captureWorkspace();
      await writeWorkspace({id:nextId,project:{...project},snapshot,updatedAt:Date.now()});
      workspaceManifest={...previousManifest,ids:[...previousManifest.ids,nextId],closedIds:(previousManifest.closedIds||[]).filter(id=>id!==nextId),names:{...(previousManifest.names||{}),[nextId]:project.name},activeId:nextId};
      if(!saveWorkspaceManifest())throw new Error('The new project could not be added to the saved project-tab list.');
      selectedAssetId=null;selectedAssetIds.clear();assetFolder='';resetAssetRemovalCheck();
      updateProjectUI();hide('projectModal');core.showToast(message||('Opened '+project.name));
      return true;
    }catch(error){
      workspaceRestoring=true;
      try{
        workspaceId=nextId;core.setWorkspaceId(nextId);
        for(const path of createdAssetPaths){try{await core.deleteAsset(path);}catch(cleanupError){console.warn('Could not clean up incomplete project asset:',path,cleanupError);}}
        await deleteWorkspaceRecord(nextId).catch(cleanupError=>console.warn('Could not remove incomplete workspace record:',cleanupError));
        workspaceId=previousId;core.setWorkspaceId(previousId);Object.assign(project,previousProject);
        await core.restoreWorkspace(previousSnapshot,previousId);
      }catch(restoreError){
        core.showToast('Project creation failed and the previous workspace could not be fully restored: '+(restoreError?.message||'recovery error')+'. Keep this tab open and do not close it.',true);
      }finally{workspaceRestoring=false;}
      workspaceManifest=previousManifest;saveWorkspaceManifest();
      $('projectName').value=project.name;$('projectWidth').value=project.width;$('projectHeight').value=project.height;$('projectTemplate').value=project.template;
      throw new Error('Project creation/import was cancelled safely: '+(error?.message||'storage failure'));
    }
  }
  async function closeWorkspace(id){
    if(!workspaceManifest.ids.includes(id))return false;
    if(workspaceManifest.ids.length<=1)throw new Error('Keep at least one project open in the studio.');
    if(id===workspaceId){
      await core.flushPreviewStorage();
      if(!(await persistActiveWorkspace()))throw new Error('The project could not be saved. It remains open.');
      const index=workspaceManifest.ids.indexOf(id),next=workspaceManifest.ids[index+1]||workspaceManifest.ids[index-1];
      await switchWorkspace(next);
    }
    const previousIds=[...workspaceManifest.ids],previousClosed=[...(workspaceManifest.closedIds||[])];
    workspaceManifest.ids=workspaceManifest.ids.filter(value=>value!==id);
    workspaceManifest.closedIds=[...new Set([...previousClosed,id])];
    if(!saveWorkspaceManifest()){workspaceManifest.ids=previousIds;workspaceManifest.closedIds=previousClosed;throw new Error('The project could not be closed because the open-project list could not be saved.');}
    core.showToast('Closed project. You can reopen it from the project tabs.');
    return true;
  }
  async function initializeWorkspaceManager(){
    workspaceTabs=document.createElement('nav');
    workspaceTabs.id='workspaceTabs';workspaceTabs.className='workspace-tabs';workspaceTabs.setAttribute('aria-label','Open projects');
    document.querySelector('.topbar')?.insertBefore(workspaceTabs,document.querySelector('.top-spacer'));
    try{const saved=JSON.parse(localStorage.getItem(WORKSPACE_MANIFEST)||'null');if(saved&&Array.isArray(saved.ids)&&saved.ids.length)workspaceManifest={ids:[...new Set(saved.ids.filter(id=>typeof id==='string'))],activeId:typeof saved.activeId==='string'?saved.activeId:'legacy',names:saved.names||{},closedIds:Array.isArray(saved.closedIds)?saved.closedIds.filter(id=>typeof id==='string'):[]};}catch{}
    const records=new Map();
    try{for(const id of workspaceManifest.ids)records.set(id,await readWorkspace(id));}
    catch(error){throw new Error('Project recovery storage could not be read. Your saved project list was left untouched. Check browser storage permissions or available space, then reload. Details: '+(error?.message||'IndexedDB read failed'));}
    const validIds=workspaceManifest.ids.filter(id=>records.get(id)?.snapshot);
    workspaceManifest.ids=validIds;
    let activeId=workspaceManifest.activeId;
    if(!workspaceManifest.ids.includes(activeId))activeId=workspaceManifest.ids[workspaceManifest.ids.length-1]||'legacy';
    const stored=records.has(activeId)?records.get(activeId):await readWorkspace(activeId);
    if(stored?.snapshot){
      workspaceId=activeId;Object.assign(project,stored.project||{});
      core.setWorkspaceId(workspaceId);workspaceRestoring=true;try{await core.restoreWorkspace(stored.snapshot,workspaceId);}finally{workspaceRestoring=false;}
    }else{
      workspaceId='legacy';core.setWorkspaceId(workspaceId);
      if(!workspaceManifest.ids.includes('legacy'))workspaceManifest.ids.unshift('legacy');
      workspaceManifest.activeId='legacy';
      if(!(await persistActiveWorkspace()))throw new Error('The initial project recovery snapshot could not be saved. Keep this tab open and export an .mgsp backup before reloading.');
    }
    $('projectName').value=project.name;$('projectWidth').value=project.width;$('projectHeight').value=project.height;$('projectTemplate').value=project.template;
    saveWorkspaceManifest();updateProjectUI();
  }
  window.MoonlightProjectManager={queuePersist:queueWorkspacePersist,persistActiveWorkspace,switchWorkspace,closeWorkspace,getWorkspaceId:()=>workspaceId};
  function validateProjectAssetData(value, declaredMime, declaredBytes, path) {
    const fail=reason=>{throw new Error('The binary asset '+path+' '+reason+'. Nothing was imported.');};
    if(typeof value!=='string'||!value.startsWith('data:'))fail('is missing a valid data URL');
    const comma=value.indexOf(',');
    if(comma<0)fail('has a malformed data URL');
    const header=value.slice(5,comma),payload=value.slice(comma+1),parts=header.split(';');
    const mimeType=(parts.shift()||'text/plain').toLowerCase();
    if(!/^[a-z0-9!#$&^_.+-]+\/[a-z0-9!#$&^_.+-]+$/.test(mimeType))fail('has an invalid MIME type');
    const isBase64=parts.some(part=>part.toLowerCase()==='base64');
    if(parts.some(part=>part.toLowerCase()==='base64')&&parts[parts.length-1].toLowerCase()!=='base64')fail('has malformed Base64 metadata');
    let decodedBytes=0;
    try {
      if(isBase64) {
        if(!/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(payload))fail('contains invalid Base64 data');
        decodedBytes=atob(payload).length;
      } else {
        decodedBytes=new TextEncoder().encode(decodeURIComponent(payload)).length;
      }
    } catch(error) {
      if(error?.message?.includes('Nothing was imported'))throw error;
      fail('contains invalid encoded data');
    }
    if(decodedBytes>15*1024*1024)fail('is larger than the 15 MB decoded asset limit');
    const hasDeclaredSize=declaredBytes!==undefined&&declaredBytes!==null&&declaredBytes!=='';
    const declaredSize=hasDeclaredSize?Number(declaredBytes):0;
    if(hasDeclaredSize&&(declaredSize<0||!Number.isFinite(declaredSize)))fail('has an invalid declared size');
    if(hasDeclaredSize&&declaredSize!==decodedBytes)fail('has a declared size that does not match its decoded data');
    const expectedMime=String(declaredMime||'').split(';')[0].trim().toLowerCase();
    if(expectedMime&&expectedMime!==mimeType)fail('has a MIME type that does not match its data URL');
    return {mimeType,byteSize:decodedBytes};
  }
  async function importProjectObject(data) {
    if (!data || data.format !== 'moonlight-game-studio-project' || data.formatVersion !== 1 || !Array.isArray(data.files)) throw new Error('This is not a supported Moonlight Game Studio project file.');
    if (data.files.length > MAX_PROJECT_FILES) throw new Error('The project contains more than 512 files and is too large to open safely.');
    const clean=[],seenPaths=new Set();let assetBytes=0,textBytes=0;
    for(const item of data.files){
      if(!item||typeof item.path!=='string'||typeof item.name!=='string')throw new Error('The project contains a malformed file entry. Nothing was imported.');
      const safePath=safeProjectPath(item.path);if(!safePath)throw new Error('The project contains an unsafe or unsupported file path: '+item.path);
      const key=safePath.toLocaleLowerCase('en-US');if(seenPaths.has(key))throw new Error('The project contains duplicate or case-conflicting file paths: '+safePath);seenPaths.add(key);
      const name=safePath.split('/').pop();
      if(item.binary===true){
        if(typeof item.imageData!=='string'||item.imageData.length>MAX_PROJECT_ASSET_BYTES)throw new Error('The asset '+safePath+' is missing valid data or is larger than the 20 MB encoded import limit. Nothing was imported.');
        const validated=validateProjectAssetData(item.imageData,item.mimeType,item.byteSize,safePath);
        assetBytes+=item.imageData.length;clean.push({name,path:safePath,binary:true,imageData:item.imageData,mimeType:validated.mimeType,byteSize:validated.byteSize});
      }else if(typeof item.content==='string'){
        const size=utf8ByteLength(item.content);if(size>MAX_PROJECT_TEXT_BYTES)throw new Error(name+' is larger than the 8 MB text-file import limit.');
        textBytes+=size;clean.push({name,path:safePath,binary:false,content:item.content});
      }else throw new Error('The file '+safePath+' has no readable content. Nothing was imported.');
      if(assetBytes+textBytes>MAX_PROJECT_TOTAL_BYTES)throw new Error('The project exceeds the 28 MB combined content limit. Nothing was imported.');
    }
    if(!clean.length)throw new Error('The project file does not contain any usable files.');
    const incoming=data.project||{},requested=safeProjectPath(incoming.startFile||'');
    const start=clean.find(file=>!file.binary&&file.path===requested&&/\.html?$/i.test(file.name))||clean.find(file=>!file.binary&&/\.html?$/i.test(file.name));
    await createWorkspaceFromData({
      name:typeof incoming.name==='string'?incoming.name.slice(0,80):'Imported Game',
      width:Math.max(320,Math.min(7680,Number(incoming.width)||1280)),
      height:Math.max(240,Math.min(4320,Number(incoming.height)||720)),
      template:typeof incoming.template==='string'?incoming.template:'blank',
      startFile:start?.path||'index.html'
    },clean,'Opened '+(incoming.name||'project')+' in a new workspace');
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
  const makeTemplateFiles = window.MoonlightStudioTemplates.makeFiles;
  async function createProject() {
    const name=$('projectName').value.trim()||'Untitled Game';
    const width=Math.max(320,Math.min(7680,Number($('projectWidth').value)||1280));
    const height=Math.max(240,Math.min(4320,Number($('projectHeight').value)||720));
    const template=$('projectTemplate').value;
    const entries=makeTemplateFiles(template,name).map(file=>({name:file.name,path:file.path,binary:false,content:file.content}));
    await createWorkspaceFromData({name,width,height,template,startFile:'index.html'},entries,'Created '+name+' · '+template+' template');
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
  function resolveProjectReference(reference, fromPath) {
    const raw = String(reference || '').trim();
    if (!raw || /^(?:[a-z]+:|\/\/|#|data:|blob:)/i.test(raw)) return null;
    try {
      const base = new URL(fromPath, 'https://moonlight.invalid/');
      const resolved = new URL(raw, base);
      if (resolved.origin !== 'https://moonlight.invalid') return null;
      return decodeURIComponent(resolved.pathname.replace(/^\//, ''));
    } catch { return null; }
  }
  async function exportStandaloneHtml() {
    try {
      const htmlFile = allFiles().find(file => !file.binary && file.path === project.startFile && /\.html?$/i.test(file.name))
        || allFiles().find(file => !file.binary && /\.html?$/i.test(file.name));
      if (!htmlFile) throw new Error('Add an HTML starting page before saving as HTML.');
      const byPath = new Map(allFiles().map(file => [file.path, file]));
      const assetData = async file => {
        if (!file) return null;
        if (file.binary && file.imageData) return file.imageData;
        if (file.binary) return (await core.readAsset(file.path).catch(() => null))?.imageData || null;
        if (/\.svg$/i.test(file.name)) return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(file.content);
        return null;
      };
      const documentNode = new DOMParser().parseFromString(htmlFile.content, 'text/html');
      const hasModuleSyntax = source =>
        /\bimport\s*(?:\.meta|\(|[\w{*])|\bexport\s+(?:default|async|const|let|var|function|class|\{|\*)/m.test(source || '');
      if (documentNode.querySelector('script[type="module" i]')) {
        throw new Error('Standalone HTML export does not support JavaScript module scripts. Convert them to regular scripts first.');
      }
      if ([...documentNode.querySelectorAll('script:not([src])')].some(script => hasModuleSyntax(script.textContent))) {
        throw new Error('Standalone HTML export found module syntax or dynamic import in an inline script. Convert it to regular scripts first.');
      }
      if (documentNode.querySelector('[srcset]')) {
        throw new Error('Standalone HTML export does not support srcset image sources yet. Replace srcset with a single src before exporting.');
      }
      const cssFiles = [...documentNode.querySelectorAll('link[rel~="stylesheet"][href]')];
      for (const link of cssFiles) {
        const path = resolveProjectReference(link.getAttribute('href'), htmlFile.path);
        const file = path && byPath.get(path);
        if (!file || file.binary) throw new Error('Cannot bundle stylesheet: ' + (link.getAttribute('href') || path));
        let css = file.content;
        if (/@import\s+(?:url\()?/i.test(css)) {
          throw new Error('Standalone HTML export cannot bundle CSS @import rules yet. Combine imported stylesheets into one file first.');
        }
        const urls = [...css.matchAll(/url\(\s*(['"]?)([^'")]+)\1\s*\)/gi)];
        for (const match of urls.reverse()) {
          const assetPath = resolveProjectReference(match[2], file.path);
          if (!assetPath) continue;
          const asset = byPath.get(assetPath);
          if (!asset) throw new Error('Cannot bundle missing CSS asset: ' + assetPath);
          const data = await assetData(asset);
          if (!data) throw new Error('Cannot embed CSS asset: ' + assetPath);
          css = css.slice(0, match.index) + 'url("' + data.replace(/"/g, '%22') + '")' + css.slice(match.index + match[0].length);
        }
        const style = documentNode.createElement('style');
        style.textContent = css;
        link.replaceWith(style);
      }
      const scripts = [...documentNode.querySelectorAll('script[src]')];
      for (const script of scripts) {
        const path = resolveProjectReference(script.getAttribute('src'), htmlFile.path);
        const file = path && byPath.get(path);
        if (!file || file.binary) throw new Error('Cannot bundle script: ' + (script.getAttribute('src') || path));
        if (script.getAttribute('type')?.toLowerCase() === 'module' || hasModuleSyntax(file.content)) {
          throw new Error('Standalone HTML export cannot bundle JavaScript modules or dynamic imports yet. Convert them to regular scripts first.');
        }
        const inline = documentNode.createElement('script');
        for (const attribute of [...script.attributes]) if (attribute.name !== 'src') inline.setAttribute(attribute.name, attribute.value);
        inline.textContent = file.content;
        script.replaceWith(inline);
      }
      const resourceElements = [...documentNode.querySelectorAll('[src], [poster], link[rel~="icon"][href]')];
      for (const element of resourceElements) {
        const attribute = element.hasAttribute('src') ? 'src' : element.hasAttribute('poster') ? 'poster' : 'href';
        const path = resolveProjectReference(element.getAttribute(attribute), htmlFile.path);
        if (!path) continue;
        const file = byPath.get(path);
        if (!file) throw new Error('Cannot bundle missing local resource: ' + path);
        const data = await assetData(file);
        if (!data) throw new Error('Cannot embed local resource: ' + path);
        element.setAttribute(attribute, data);
      }
      const output = '<!doctype html>\n' + documentNode.documentElement.outerHTML;
      const blob = new Blob([output], { type: 'text/html;charset=utf-8' });
      download(blob, safeSlug(project.name) + '.html');
      core.showToast('Saved standalone HTML program');
    } catch (error) {
      core.showToast(error?.message || 'Could not save standalone HTML.', true);
    }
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
  function getVisibleAssets() {
    const query = $('assetSearch').value.trim().toLowerCase();
    const filter = $('assetFilter').value;
    return assets().filter(file => {
      const type = classifyAsset(file);
      const path = String(file.path || file.name).replace(/\\/g, '/');
      const directory = path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : '';
      const matchesQuery = !query || file.name.toLowerCase().includes(query) || path.toLowerCase().includes(query);
      const inFolder = query || directory === assetFolder;
      return (filter === 'all' || type === filter) && matchesQuery && inFolder;
    });
  }
  function resetAssetRemovalCheck() {
    $('assetDeleteConfirm').hidden = true;
    $('assetDeleteAcknowledge').checked = false;
    $('assetConfirmRemoveBtn').disabled = true;
  }
  function updateAssetSelectionUI(visible = getVisibleAssets()) {
    const currentIds = new Set(assets().map(file => file.id));
    for (const id of selectedAssetIds) if (!currentIds.has(id)) selectedAssetIds.delete(id);
    const selectedVisible = visible.filter(file => selectedAssetIds.has(file.id)).length;
    const count = selectedAssetIds.size;
    $('assetSelectionCount').textContent = count + ' selected';
    $('assetRemoveSelectedBtn').disabled = count === 0;
    const selectAll = $('assetSelectAll');
    selectAll.disabled = visible.length === 0;
    selectAll.checked = visible.length > 0 && selectedVisible === visible.length;
    selectAll.indeterminate = selectedVisible > 0 && selectedVisible < visible.length;
    if (!$('assetDeleteConfirm').hidden) {
      if (!count) resetAssetRemovalCheck();
      else {
        $('assetDeleteSummary').textContent = 'Remove ' + count + ' selected asset' + (count === 1 ? '' : 's') + ' from this project? This cannot be undone.';
        $('assetConfirmRemoveBtn').disabled = !$('assetDeleteAcknowledge').checked;
      }
    }
  }
  function renderAssetBrowser() {
    const list = $('assetList');
    const visible = getVisibleAssets();
    list.replaceChildren();
    const assetCount = assets().length;
    $('assetSummary').textContent = assetCount + ' asset' + (assetCount === 1 ? '' : 's') + ' in this project';
    const breadcrumbs = $('assetBreadcrumbs');
    breadcrumbs.replaceChildren();
    const addCrumb = (label, path) => {
      const button = document.createElement('button');
      button.type = 'button'; button.className = 'asset-crumb'; button.textContent = label;
      button.addEventListener('click', () => { assetFolder = path; $('assetSearch').value = ''; renderAssetBrowser(); });
      breadcrumbs.append(button);
    };
    addCrumb('Project assets', '');
    let accumulated = '';
    for (const part of assetFolder.split('/').filter(Boolean)) {
      accumulated = accumulated ? accumulated + '/' + part : part;
      addCrumb(part, accumulated);
    }
    const query = $('assetSearch').value.trim();
    if (!query) {
      const folders = new Map();
      for (const file of assets()) {
        const path = String(file.path || file.name).replace(/\\/g, '/');
        if (assetFolder && !path.startsWith(assetFolder + '/')) continue;
        const relative = assetFolder ? path.slice(assetFolder.length + 1) : path;
        const folderName = relative.includes('/') ? relative.slice(0, relative.indexOf('/')) : '';
        if (folderName) folders.set(folderName, (folders.get(folderName) || 0) + 1);
      }
      for (const [folderName, count] of [...folders].sort((a,b) => a[0].localeCompare(b[0]))) {
        const row = document.createElement('div'); row.className = 'asset-folder-row';
        const button = document.createElement('button'); button.type = 'button'; button.className = 'asset-folder-open';
        button.textContent = '📁  ' + folderName; button.setAttribute('aria-label', 'Open folder ' + folderName);
        const detail = document.createElement('small'); detail.textContent = count + ' item' + (count === 1 ? '' : 's');
        button.append(detail);
        button.addEventListener('click', () => { assetFolder = assetFolder ? assetFolder + '/' + folderName : folderName; renderAssetBrowser(); });
        row.append(button); list.append(row);
      }
    }
    visible.forEach(file => {
      const row = document.createElement('div');
      row.className = 'asset-row' +
        (file.id === selectedAssetId ? ' selected' : '') +
        (selectedAssetIds.has(file.id) ? ' selected-for-removal' : '');

      const selectLabel = document.createElement('label');
      selectLabel.className = 'asset-select';
      const selectInput = document.createElement('input');
      selectInput.type = 'checkbox';
      selectInput.checked = selectedAssetIds.has(file.id);
      selectInput.dataset.assetId = file.id;
      selectInput.setAttribute('aria-label', 'Select ' + file.path + ' for removal');
      const selectMark = document.createElement('span');
      selectMark.className = 'asset-select-mark';
      selectMark.setAttribute('aria-hidden', 'true');
      selectLabel.append(selectInput, selectMark);
      selectInput.addEventListener('change', () => {
        if (selectInput.checked) selectedAssetIds.add(file.id);
        else selectedAssetIds.delete(file.id);
        resetAssetRemovalCheck();
        row.classList.toggle('selected-for-removal', selectInput.checked);
        updateAssetSelectionUI(visible);
      });

      const choose = document.createElement('button');
      choose.type = 'button';
      choose.className = 'asset-row-open';
      choose.setAttribute('aria-label', 'Preview ' + file.name);
      choose.title = 'Preview ' + file.name;
      const thumb = document.createElement('span');
      thumb.className = 'asset-thumb';
      const source = assetSource(file);
      if (classifyAsset(file) === 'image' && source) {
        const img = document.createElement('img');
        img.src = source;
        img.alt = '';
        thumb.append(img);
      } else {
        thumb.textContent = ext(file.name).toUpperCase().slice(0, 5) || 'FILE';
      }
      const meta = document.createElement('span');
      meta.className = 'asset-row-copy';
      const name = document.createElement('strong');
      name.textContent = file.name;
      const detail = document.createElement('small');
      detail.textContent = (query ? file.path : file.name) + ' · ' + (file.byteSize ? formatSize(file.byteSize) : classifyAsset(file));
      meta.append(name, detail);
      choose.append(thumb, meta);
      choose.addEventListener('click', () => {
        selectedAssetId = file.id;
        renderAssetBrowser();
        showAssetPreview(file);
      });
      row.append(selectLabel, choose);
      list.append(row);
    });
    if (!visible.length) {
      const empty = document.createElement('p');
      empty.className = 'muted-copy';
      empty.textContent = $('assetSearch').value.trim()
        ? 'No assets match this search.'
        : 'No imported assets yet. Use Import to add images, audio, fonts, and other files.';
      list.append(empty);
    }
    updateAssetSelectionUI(visible);
  }
  function openAssetRemovalCheck() {
    if (!selectedAssetIds.size) return;
    const count = selectedAssetIds.size;
    $('assetDeleteSummary').textContent = 'Remove ' + count + ' selected asset' + (count === 1 ? '' : 's') + ' from this project? This cannot be undone.';
    $('assetDeleteAcknowledge').checked = false;
    $('assetConfirmRemoveBtn').disabled = true;
    $('assetDeleteConfirm').hidden = false;
    $('assetDeleteAcknowledge').focus();
  }
  async function removeSelectedAssets() {
    const requestedIds = [...selectedAssetIds];
    if (!requestedIds.length || !$('assetDeleteAcknowledge').checked) return;
    $('assetConfirmRemoveBtn').disabled = true;
    $('assetCancelRemoveBtn').disabled = true;
    try {
      const removedIds = new Set(await core.removeFiles(requestedIds));
      for (const id of removedIds) {
        selectedAssetIds.delete(id);
        if (selectedAssetId === id) selectedAssetId = null;
      }
      const failed = requestedIds.length - removedIds.size;
      if (removedIds.size) core.showToast('Removed ' + removedIds.size + ' asset' + (removedIds.size === 1 ? '' : 's'));
      if (failed) core.showToast(failed + ' asset' + (failed === 1 ? '' : 's') + ' could not be removed.', true);
    } finally {
      $('assetCancelRemoveBtn').disabled = false;
      resetAssetRemovalCheck();
      renderAssetBrowser();
      const previewFile = selectedAssetId ? allFiles().find(file => file.id === selectedAssetId) : null;
      if (previewFile) showAssetPreview(previewFile);
      else {
        selectedAssetId = null;
        $('assetPreview').innerHTML = '<strong>Select an asset</strong><span>Images, audio, and video can be previewed here.</span>';
        $('assetDetails').textContent = '';
        $('spriteSlicer').hidden = true;
      }
      updateProjectUI();
      if ($('assetRemoveSelectedBtn').disabled) $('assetSearch').focus();
      else $('assetRemoveSelectedBtn').focus();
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
  const snippets = window.MoonlightStudioSnippets;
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

  function openBuildTools() {
    updateProjectUI();
    show('buildModal');
  }
  function bind() {
    document.addEventListener('studio:file-renamed',event=>{
      const {oldPath,nextPath}=event.detail||{};
      if(typeof oldPath!=='string'||typeof nextPath!=='string')return;
      if(project.startFile===oldPath){project.startFile=nextPath;saveProjectMeta();}
    });
    $('saveProjectChoice').addEventListener('click', () => { $('saveMenu').open = false; document.dispatchEvent(new CustomEvent('studio:save-project')); });
    $('saveStandaloneChoice').addEventListener('click', () => { $('saveMenu').open = false; exportStandaloneHtml(); });
    document.addEventListener('click', event => {
      const menu = $('saveMenu');
      if (menu.open && !menu.contains(event.target)) menu.open = false;
    });
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape') $('saveMenu').open = false;
    });
    $('createProjectBtn').addEventListener('click',()=>{if(projectModalMode!=='create')return;createProject().catch(error=>core.showToast(error?.message||'Could not create project.',true));});
    $('openProjectBtn').addEventListener('click', () => $('projectInput').click());
    $('saveProjectBtn').addEventListener('click', saveProject);
    document.addEventListener('studio:save-project', saveProject);
    $('projectInput').addEventListener('change', async event => {
      const file = event.target.files?.[0]; if (file) await openProjectFile(file); event.target.value = '';
    });
    $('projectName').addEventListener('input', () => { if(projectModalMode!=='settings')return; project.name = $('projectName').value.slice(0, 80) || 'Untitled Game'; saveProjectMeta(); });
    $('projectWidth').addEventListener('change', () => { if(projectModalMode!=='settings')return; project.width = Math.max(320, Math.min(7680, Number($('projectWidth').value) || 1280)); $('projectWidth').value = project.width; saveProjectMeta(); });
    $('projectHeight').addEventListener('change', () => { if(projectModalMode!=='settings')return; project.height = Math.max(240, Math.min(4320, Number($('projectHeight').value) || 720)); $('projectHeight').value = project.height; saveProjectMeta(); });
    $('projectStartFile').addEventListener('change', () => {
      if(projectModalMode!=='settings')return;
      project.startFile = $('projectStartFile').value;
      const start = allFiles().find(file => !file.binary && file.path === project.startFile);
      if (start) core.setPreview(start.id);
      saveProjectMeta();
    });
    $('projectTemplate').addEventListener('change', () => { if(projectModalMode!=='settings')return; project.template = $('projectTemplate').value; saveProjectMeta(); });
    $('assetImportBtn').addEventListener('click', () => $('assetInput').click());
    $('assetImportFolderBtn').addEventListener('click', () => $('assetFolderInput').click());
    $('assetFolderInput').addEventListener('change', async event => {
      const selected = [...event.target.files];
      if (selected.length) {
        const root = selected[0].webkitRelativePath?.split('/')[0] || '';
        const normalized = selected.map(file => {
          const relative = (file.webkitRelativePath || file.name).split('/').slice(root ? 1 : 0).join('/');
          const copy = new File([file], file.name, { type: file.type, lastModified: file.lastModified });
          Object.defineProperty(copy, 'webkitRelativePath', { value: relative });
          return copy;
        });
        await core.readInputs(normalized);
      }
      event.target.value = '';
      selectedAssetId = null; selectedAssetIds.clear(); assetFolder = '';
      resetAssetRemovalCheck(); renderAssetBrowser(); updateProjectUI();
    });
    $('sliceSpritesBtn').addEventListener('click', sliceSpriteSheet);
    $('assetInput').addEventListener('change', async event => {
      const selected = [...event.target.files];
      const organized = selected.map(file => {
        if (classifyAsset(file) !== 'image' || file.webkitRelativePath) return file;
        const copy = new File([file], file.name, { type: file.type, lastModified: file.lastModified });
        Object.defineProperty(copy, 'webkitRelativePath', { value: 'sprites/' + file.name });
        return copy;
      });
      await core.readInputs(organized);
      event.target.value = '';
      selectedAssetId = null;
      selectedAssetIds.clear();
      resetAssetRemovalCheck();
      renderAssetBrowser();
      updateProjectUI();
    });
    $('assetSearch').addEventListener('input', () => { resetAssetRemovalCheck(); renderAssetBrowser(); });
    $('assetFilter').addEventListener('change', () => { resetAssetRemovalCheck(); renderAssetBrowser(); });
    $('assetSelectAll').addEventListener('change', () => {
      const visible = getVisibleAssets();
      for (const file of visible) {
        if ($('assetSelectAll').checked) selectedAssetIds.add(file.id);
        else selectedAssetIds.delete(file.id);
      }
      resetAssetRemovalCheck();
      for (const row of $('assetList').querySelectorAll('.asset-row')) {
        const checkbox = row.querySelector('.asset-select input');
        if (!checkbox) continue;
        checkbox.checked = selectedAssetIds.has(checkbox.dataset.assetId);
        row.classList.toggle('selected-for-removal', checkbox.checked);
      }
      updateAssetSelectionUI(visible);
    });
    $('assetRemoveSelectedBtn').addEventListener('click', openAssetRemovalCheck);
    $('assetDeleteAcknowledge').addEventListener('change', () => {
      $('assetConfirmRemoveBtn').disabled = !$('assetDeleteAcknowledge').checked || !selectedAssetIds.size;
    });
    $('assetCancelRemoveBtn').addEventListener('click', () => {
      resetAssetRemovalCheck();
      $('assetRemoveSelectedBtn').focus();
    });
    $('assetConfirmRemoveBtn').addEventListener('click', () => {
      removeSelectedAssets().catch(error => core.showToast(error?.message || 'Could not remove selected assets.', true));
    });
    $('diagnosticsRefresh').addEventListener('click', runDiagnostics);
    $('insertSnippetBtn').addEventListener('click', insertSelectedSnippet);
    $('snippetSearch').addEventListener('input', renderSnippets);
    $('buildExportZip').addEventListener('click', exportZip);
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
        viewbox.classList.remove('device-preview'); viewbox.style.overflow = 'auto';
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
  core.ready.then(async () => {
    loadProjectMeta();
    bind();
    await initializeWorkspaceManager();
    updateProjectUI();
    const start=allFiles().find(file=>!file.binary&&file.path===project.startFile);
    if(start)core.setPreview(start.id);
  }).catch(error=>{console.error('Moonlight Game Studio tools failed to initialize:',error);core.showToast(error?.message||'Project recovery could not initialize. Keep this tab open and reload after checking browser storage.',true);});
})();