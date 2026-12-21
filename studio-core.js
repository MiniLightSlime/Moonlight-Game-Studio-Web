(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const els = Object.fromEntries(['sidebar','fileList','fileTotal','tabs','split','code','codeWrap','codeViewport','lineNumbers','lineNumberContent','emptyEditor','activeFileName','language','preview','previewName','viewbox','console','consoleOutput','errorCount','fileSize','autoPreview','findbar','findInput','findCount','replaceInput','statusMessage','savedStatus','cursorStatus','charStatus','fileStatus','toast'].map(id => [id,$(id)]));
  const KEY='offline-html-studio-draft-v1';
  const ASSET_DB='offline-html-studio-assets-v1';
  const ASSET_STORE='assets';
  const ASSET_FALLBACK_PREFIX='offline-html-studio-asset-fallback-v1:';
  const ASSET_FALLBACK_LIMIT=1500000;
  const MAX_IMPORT_FILE_BYTES=15*1024*1024;
  const MAX_WORKSPACE_IMPORT_BYTES=48*1024*1024;
  const MAX_DRAFT_BACKUP_BYTES=2*1024*1024;
  let assetDBPromise=null;let workspaceId='legacy';
  const assetStorageKey=(path,owner=workspaceId)=>owner+'::'+path;
  const BINARY_ASSETS=/\.(png|jpe?g|gif|webp|ico|bmp|avif|woff2?|ttf|otf|eot|mp3|wav|ogg|m4a|aac|flac|mp4|webm|mov|pdf|wasm)$/i;
  const mime=name => /\.css$/i.test(name)?'text/css':/\.m?js$/i.test(name)?'text/javascript':/\.json$/i.test(name)?'application/json':/\.md$/i.test(name)?'text/markdown':/\.xml$/i.test(name)?'application/xml':/\.svg$/i.test(name)?'image/svg+xml':/\.png$/i.test(name)?'image/png':/\.jpe?g$/i.test(name)?'image/jpeg':/\.gif$/i.test(name)?'image/gif':/\.webp$/i.test(name)?'image/webp':/\.ico$/i.test(name)?'image/x-icon':/\.bmp$/i.test(name)?'image/bmp':/\.avif$/i.test(name)?'image/avif':/\.woff2$/i.test(name)?'font/woff2':/\.woff$/i.test(name)?'font/woff':/\.ttf$/i.test(name)?'font/ttf':/\.otf$/i.test(name)?'font/otf':/\.eot$/i.test(name)?'application/vnd.ms-fontobject':/\.mp3$/i.test(name)?'audio/mpeg':/\.wav$/i.test(name)?'audio/wav':/\.ogg$/i.test(name)?'audio/ogg':/\.m4a$/i.test(name)?'audio/mp4':/\.aac$/i.test(name)?'audio/aac':/\.flac$/i.test(name)?'audio/flac':/\.mp4$/i.test(name)?'video/mp4':/\.webm$/i.test(name)?'video/webm':/\.mov$/i.test(name)?'video/quicktime':/\.pdf$/i.test(name)?'application/pdf':/\.wasm$/i.test(name)?'application/wasm':/\.html?$/i.test(name)?'text/html':'text/plain';
  const starterHTML=`<!DOCTYPE html>\n<html lang="en">\n<head>\n  <meta charset="UTF-8">\n  <meta name="viewport" content="width=device-width, initial-scale=1">\n  <title>My Website</title>\n</head>\n<body>\n  <p>test</p>\n</body>\n</html>\n`;
  let files=[];let activeId=null;let previewId=null;const selectedFileIds=new Set();let pendingCloseFileId=null;let liveTimer=0;let draftTimer=0;let toastTimer=0;let scrollFrame=0;let lastLineCount=0;let lastLongestLineColumns=0;let draftWarningShown=false;let sessionKey=Math.random().toString(36).slice(2)+Date.now().toString(36);let logs=0;let logsSuppressed=false;let isLoading=false;let isRestoringDraft=false;let wordWrap=false;let currentView='editor';let restoreWarning=false;let activePreviewToken=null,activePreviewStorageKey=null,activePreviewLabel='the preview';const blockedPreviewTokens=new Set();const previewTokenStores=new Map();let previewFlushResolve=null;let previewRenderRequest=0;
  const measuringContext=document.createElement('canvas').getContext('2d');
  const active=()=>files.find(f=>f.id===activeId)||null;
  const pickPreview=()=>files.find(f=>f.id===previewId)||files.find(f=>/\.html?$/i.test(f.name))||null;
  const uid=()=>window.crypto?.randomUUID?.()||'f'+Date.now()+Math.random().toString(36).slice(2);
  const hasDirty=()=>files.some(f=>!f.binary&&f.content!==f.savedContent);
  const ext=name=>(name.split('.').pop()||'txt').toLowerCase();
  const typeName=name=>/\.html?$/i.test(name)?'HTML':/\.md$/i.test(name)?'Markdown':/\.css$/i.test(name)?'CSS':/\.m?js$/i.test(name)?'JavaScript':ext(name).toUpperCase();
  const esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
  const showToast=(message,error=false)=>{els.toast.textContent=message;els.toast.className='toast show'+(error?' error':'');clearTimeout(toastTimer);toastTimer=setTimeout(()=>els.toast.className='toast',3500);};
  const status=s=>els.statusMessage.textContent=s;
  function addFile(name,content='',opts={}) {
    const f={id:uid(),name,path:opts.path||name,content,binary:!!opts.binary,imageData:opts.imageData||null,mimeType:opts.mimeType||null,byteSize:opts.byteSize||0,savedContent:opts.isNew?null:content};
    if(f.binary)f.savedContent='';
    files.push(f);if(!activeId&&!f.binary)activeId=f.id;
    if(!previewId&&/\.html?$/i.test(name))previewId=f.id;
    renderFiles();if(!opts.quiet&&!f.binary)activate(f.id);scheduleDraft();schedulePreview();return f;
  }
  function uniqueName(requested){const existing=new Set(files.map(f=>f.name.toLowerCase()));if(!existing.has(requested.toLowerCase()))return requested;const i=requested.lastIndexOf('.');const base=i>=0?requested.slice(0,i):requested;const suffix=i>=0?requested.slice(i):'';let n=2;while(existing.has((base+'-'+n+suffix).toLowerCase()))n++;return base+'-'+n+suffix;}
  function animateListReorder(container,element,reference){
    if(!container||!element||element===reference||window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)return;
    const children=[...container.children],before=new Map(children.map(child=>[child,child.getBoundingClientRect()]));
    if(reference)container.insertBefore(element,reference);else container.append(element);
    for(const child of children){if(child===element||!child.isConnected)continue;const previous=before.get(child),next=child.getBoundingClientRect(),dx=previous.left-next.left,dy=previous.top-next.top;if(dx||dy)child.animate([{transform:'translate('+dx+'px,'+dy+'px)'},{transform:'translate(0,0)'}],{duration:160,easing:'cubic-bezier(.2,.75,.25,1)'});}
  }
  function renderFiles(){
    files.sort((a,b)=>a.path.localeCompare(b.path,'en',{numeric:true,sensitivity:'base'}));
    els.fileList.replaceChildren();els.tabs.replaceChildren();els.activeFileName.textContent=active()?.name||'';
    const tabOrderKey='moonlight-file-tab-order-v1:'+workspaceId,fileOrderKey='moonlight-file-browser-order-v1:'+workspaceId,collapsedKey='moonlight-collapsed-folders-v1:'+workspaceId;
    let tabOrder=[],fileOrder=[],collapsedFolders=[];
    try{tabOrder=JSON.parse(localStorage.getItem(tabOrderKey)||'[]');}catch{}
    try{fileOrder=JSON.parse(localStorage.getItem(fileOrderKey)||'[]');}catch{}
    try{collapsedFolders=JSON.parse(localStorage.getItem(collapsedKey)||'[]');}catch{}
    const orderedFiles=[...files].sort((a,b)=>{const ai=Array.isArray(fileOrder)?fileOrder.indexOf(a.path):-1,bi=Array.isArray(fileOrder)?fileOrder.indexOf(b.path):-1;return (ai<0?Number.MAX_SAFE_INTEGER:ai)-(bi<0?Number.MAX_SAFE_INTEGER:bi)||a.path.localeCompare(b.path,'en',{numeric:true,sensitivity:'base'});});
    const collapsed=new Set(Array.isArray(collapsedFolders)?collapsedFolders:[]);
    const announce=message=>{const live=$('a11yAnnouncements');if(!live)return;live.textContent='';requestAnimationFrame(()=>{live.textContent=message;});};
    const moveStoredOrder=(container,key,selector,path,direction,focusSelector,label)=>{
      const order=[...container.querySelectorAll(selector)].map(element=>element.dataset.filePath),index=order.indexOf(path),next=index+direction;
      if(index<0)return;
      if(next<0||next>=order.length){announce(label+' is already at the '+(direction<0?'top':'bottom')+'.');return;}
      order.splice(index,1);order.splice(next,0,path);
      try{localStorage.setItem(key,JSON.stringify(order));}catch{showToast('The new order could not be saved in browser storage.',true);return;}
      renderFiles();
      const target=container.querySelector(selector+'[data-file-path="'+CSS.escape(path)+'"] '+focusSelector);
      target?.focus();
      announce(label+' moved to position '+(next+1)+' of '+order.length+'.');
    };
    $('fileTotal').textContent=files.length+' file'+(files.length===1?'':'s');
    const renderedFolders=new Set(),folderRows=document.createDocumentFragment();let draggedFilePath='';
    for(const f of orderedFiles){
      const parts=f.path.split('/');parts.pop();let folderPath='';
      for(let depth=0;depth<parts.length;depth++){
        folderPath=folderPath?folderPath+'/'+parts[depth]:parts[depth];
        if(renderedFolders.has(folderPath))continue;
        renderedFolders.add(folderPath);
        const folder=document.createElement('button');folder.type='button';folder.className='file-folder-row';folder.style.setProperty('--folder-depth',depth);
        const isCollapsed=collapsed.has(folderPath);folder.setAttribute('aria-expanded',String(!isCollapsed));folder.setAttribute('aria-label',(isCollapsed?'Expand ':'Collapse ')+'folder '+folderPath);
        const icon=document.createElement('span');icon.className='file-folder-icon';icon.textContent=isCollapsed?'▸':'▾';
        const label=document.createElement('span');label.className='file-folder-name';label.textContent=parts[depth];
        folder.append(icon,label);folder.title=(isCollapsed?'Expand ':'Collapse ')+folderPath;
        const togglePath=folderPath;
        folder.addEventListener('click',()=>{if(collapsed.has(togglePath))collapsed.delete(togglePath);else collapsed.add(togglePath);try{localStorage.setItem(collapsedKey,JSON.stringify([...collapsed]));}catch{}renderFiles();});
        const parentHidden=parts.slice(0,depth).some((_,index)=>collapsed.has(parts.slice(0,index+1).join('/')));
        folder.hidden=parentHidden;folderRows.append(folder);
      }
      const isActive=f.id===activeId,dirty=!f.binary&&f.content!==f.savedContent;
      const row=document.createElement('div');row.className='file-entry'+(selectedFileIds.has(f.id)?' selected-for-action':'');row.dataset.filePath=f.path;row.style.setProperty('--file-depth',parts.length);row.draggable=true;row.setAttribute('role','group');row.setAttribute('aria-label',f.path);
      row.hidden=parts.some((_,index)=>collapsed.has(parts.slice(0,index+1).join('/')));
      const checkbox=document.createElement('input');checkbox.type='checkbox';checkbox.className='file-select';checkbox.checked=selectedFileIds.has(f.id);checkbox.setAttribute('aria-label','Select '+f.path);
      checkbox.addEventListener('click',event=>event.stopPropagation());
      checkbox.addEventListener('change',()=>{if(checkbox.checked)selectedFileIds.add(f.id);else selectedFileIds.delete(f.id);row.classList.toggle('selected-for-action',checkbox.checked);updateFileSelectionCount();});
      const item=document.createElement('button');item.type='button';item.className='file'+(isActive?' active':'');item.style.setProperty('--file-depth',parts.length);
      item.title=f.path+(dirty?' • unsaved changes':'');item.setAttribute('aria-label','Edit '+f.path);item.setAttribute('aria-keyshortcuts','Alt+ArrowUp Alt+ArrowDown');item.setAttribute('aria-describedby','fileReorderHelp');item.addEventListener('keydown',event=>{if(!event.altKey||event.ctrlKey||event.metaKey||event.shiftKey||!['ArrowUp','ArrowDown'].includes(event.key))return;event.preventDefault();moveStoredOrder(els.fileList,fileOrderKey,'.file-entry',f.path,event.key==='ArrowUp'?-1:1,'.file','File '+f.path);});
      const icon=document.createElement('span');icon.className='file-icon '+(/\.md$/i.test(f.name)?'md':/\.css$/i.test(f.name)?'css':/\.m?js$/i.test(f.name)?'js':/\.html?$/i.test(f.name)?'':f.binary?'asset':'other');
      icon.textContent=/\.html?$/i.test(f.name)?'HTML':/\.md$/i.test(f.name)?'MD':/\.css$/i.test(f.name)?'CSS':/\.m?js$/i.test(f.name)?'JS':f.binary?'ASSET':'FILE';
      const label=document.createElement('span');label.className='file-name';label.textContent=f.name;item.append(icon,label);
      if(dirty){const dot=document.createElement('span');dot.className='dirty-dot';item.append(dot);}
      item.addEventListener('click',()=>activate(f.id));item.addEventListener('dblclick',event=>{event.preventDefault();renameFile(f.id);});
      item.addEventListener('contextmenu',event=>{event.preventDefault();renameFile(f.id);});
      row.addEventListener('dragstart',event=>{draggedFilePath=f.path;event.dataTransfer.effectAllowed='move';event.dataTransfer.setData('text/plain',f.path);row.classList.add('dragging');});
      row.addEventListener('dragover',event=>{const from=draggedFilePath||event.dataTransfer.getData('text/plain');if(!from||from===f.path)return;event.preventDefault();event.dataTransfer.dropEffect='move';const rect=row.getBoundingClientRect(),after=event.clientY>rect.top+rect.height/2,reference=after?row.nextElementSibling:row;if(!reference||reference.classList.contains('file-entry')||reference.classList.contains('file-folder-row'))animateListReorder(els.fileList,els.fileList.querySelector('.file-entry[data-file-path="'+CSS.escape(from)+'"]'),reference);});
      row.addEventListener('drop',event=>{event.preventDefault();const order=[...els.fileList.querySelectorAll('.file-entry')].map(entry=>entry.dataset.filePath);try{localStorage.setItem(fileOrderKey,JSON.stringify(order));}catch{showToast('File order could not be saved in browser storage.',true);return;}renderFiles();});
      row.addEventListener('dragend',()=>{row.classList.remove('dragging');draggedFilePath='';});
      row.append(checkbox,item);els.fileList.append(row);
    }
    els.fileList.append(folderRows);
    const tabFiles=files.filter(file=>!file.binary&&!/^sprites(?:\/|$)/i.test(file.path));
    tabFiles.sort((a,b)=>{const ai=tabOrder.indexOf(a.path),bi=tabOrder.indexOf(b.path);return (ai<0?Number.MAX_SAFE_INTEGER:ai)-(bi<0?Number.MAX_SAFE_INTEGER:bi)||a.path.localeCompare(b.path,'en',{numeric:true,sensitivity:'base'});});
    let draggedPath='';
    for(const f of tabFiles){
      const isActive=f.id===activeId,dirty=f.content!==f.savedContent;
      const tab=document.createElement('div');tab.className='tab'+(isActive?' active':'');tab.title=f.path;tab.setAttribute('role','group');tab.setAttribute('aria-label',f.name+' tab');tab.draggable=true;tab.dataset.filePath=f.path;
      tab.addEventListener('dragstart',event=>{draggedPath=f.path;event.dataTransfer.effectAllowed='move';event.dataTransfer.setData('text/plain',f.path);tab.classList.add('dragging');});
      tab.addEventListener('dragend',()=>tab.classList.remove('dragging'));
      tab.addEventListener('dragover',event=>{const from=draggedPath||event.dataTransfer.getData('text/plain');if(!from||from===f.path)return;event.preventDefault();event.dataTransfer.dropEffect='move';const rect=tab.getBoundingClientRect(),after=event.clientX>rect.left+rect.width/2,reference=after?tab.nextElementSibling:tab;animateListReorder(els.tabs,els.tabs.querySelector('.tab[data-file-path="'+CSS.escape(from)+'"]'),reference);});
      tab.addEventListener('drop',event=>{event.preventDefault();const order=[...els.tabs.querySelectorAll('.tab')].map(element=>element.dataset.filePath);try{localStorage.setItem(tabOrderKey,JSON.stringify(order));}catch{showToast('Tab order could not be saved in browser storage.',true);return;}renderFiles();});
      const select=document.createElement('button');select.type='button';select.className='tab-main';select.setAttribute('aria-label','Select '+f.name);select.setAttribute('aria-keyshortcuts','Alt+ArrowUp Alt+ArrowDown');select.setAttribute('aria-describedby','tabReorderHelp');select.addEventListener('click',()=>activate(f.id));select.addEventListener('keydown',event=>{if(!event.altKey||event.ctrlKey||event.metaKey||event.shiftKey||!['ArrowUp','ArrowDown'].includes(event.key))return;event.preventDefault();moveStoredOrder(els.tabs,tabOrderKey,'.tab',f.path,event.key==='ArrowUp'?-1:1,'.tab-main','Tab '+f.path);});
      const tabLabel=document.createElement('span');tabLabel.className='tab-label';tabLabel.textContent=f.path;select.append(tabLabel);
      if(dirty){const dot=document.createElement('span');dot.className='dirty-dot';select.append(dot);}tab.append(select);
      const close=document.createElement('button');close.type='button';close.className='tab-close';close.textContent='×';close.setAttribute('aria-label','Remove '+f.name+' from project');close.title='Remove from project';close.addEventListener('click',()=>closeFile(f.id));tab.append(close);els.tabs.append(tab);
    }
    updateFileSelectionCount();
    els.codeWrap.style.display=active()&&!active().binary?'flex':'none';els.codeWrap.classList.toggle('wrapped',wordWrap);els.emptyEditor.style.display=active()&&!active().binary?'none':'flex';
    if(active()?.binary)els.emptyEditor.innerHTML='<strong>Binary asset</strong><span>Included for preview references. Binary assets are not edited as text.</span>';
    else els.emptyEditor.innerHTML='<strong>No file selected</strong><span>Open or create a file to start editing.</span>';
  }
  function updateFileSelectionCount(){
    for(const id of selectedFileIds)if(!files.some(file=>file.id===id))selectedFileIds.delete(id);
    const count=selectedFileIds.size, label=$('fileSelectionCount');
    if(label)label.textContent=count?count+' selected':'Select files';
    if(label)label.setAttribute('aria-label',count+' files selected');
    const actions=$('fileSelectionActions');if(actions)actions.hidden=count===0;
  }
  function selectAllFiles(){for(const file of files)selectedFileIds.add(file.id);renderFiles();}
  function clearFileSelection(){selectedFileIds.clear();renderFiles();}
  async function removeSelectedFiles(){
    const selected=files.filter(file=>selectedFileIds.has(file.id));if(!selected.length)return;
    const dirty=selected.filter(file=>!file.binary&&file.content!==file.savedContent).length;
    $('fileBulkRemoveText').textContent='Remove '+selected.length+' selected file'+(selected.length===1?'':'s')+'?'+(dirty?' '+dirty+' have unsaved changes that will be discarded.':'')+' This cannot be undone.';
    $('fileBulkRemoveCheck').hidden=false;$('fileBulkRemoveConfirm').focus();
  }
  async function confirmRemoveSelectedFiles(){
    const ids=[...selectedFileIds];$('fileBulkRemoveCheck').hidden=true;
    const removed=await window.MoonlightStudio.removeFiles(ids);
    const failed=ids.length-removed.length;
    if(removed.length)showToast('Removed '+removed.length+' file'+(removed.length===1?'':'s'));
    if(failed)showToast(failed+' file'+(failed===1?'':'s')+' could not be removed. Failed entries remain selected.',true);
  }
  function syncActive(){const f=active();if(!f||f.binary)return;f.content=els.code.value;renderStats();scheduleDraft();schedulePreview();renderFileDirty();}
  function renderFileDirty(){const rows=els.fileList.querySelectorAll('.file-entry');rows.forEach(node=>{const f=files.find(file=>file.path===node.dataset.filePath);if(!f)return;const dirty=!f.binary&&f.content!==f.savedContent,item=node.querySelector('.file'),exists=item?.querySelector('.dirty-dot');if(dirty&&!exists){const d=document.createElement('span');d.className='dirty-dot';item?.append(d);}else if(!dirty&&exists)exists.remove();});for(let i=0;i<els.tabs.children.length;i++){const tab=els.tabs.children[i],f=files.find(file=>file.path===tab.dataset.filePath);if(!f)continue;const dirty=!f.binary&&f.content!==f.savedContent;const dot=tab.querySelector('.dirty-dot');if(dirty&&!dot){const d=document.createElement('span');d.className='dirty-dot';tab.querySelector('.tab-main')?.append(d);}else if(!dirty&&dot)dot.remove();}els.savedStatus.textContent=hasDirty()?'Unsaved changes • backing up draft…':'All changes saved';}
  function activate(id){const f=files.find(x=>x.id===id);if(!f)return;activeId=f.id;isLoading=true;els.code.value=f.binary?'':f.content;els.codeViewport.scrollTop=0;els.codeViewport.scrollLeft=0;isLoading=false;els.language.textContent=typeName(f.name);els.fileStatus.textContent=typeName(f.name);renderFiles();renderStats();status('Editing '+f.name);if(!f.binary)els.code.focus();}
  function closeFile(id){
    const i=files.findIndex(f=>f.id===id);
    if(i<0)return;
    const f=files[i];
    const warning=!f.binary&&f.content!==f.savedContent?' It has unsaved changes that will be discarded.':'';
    pendingCloseFileId=id;
    $('fileRemoveCheckText').textContent='Remove '+f.path+' from this project?'+warning+' This cannot be undone.';
    $('fileRemoveCheck').hidden=false;
    $('fileRemoveConfirm').focus();
  }
  async function removePendingFile(){
    const id=pendingCloseFileId;
    if(id===null)return;
    const i=files.findIndex(f=>f.id===id);
    if(i<0){pendingCloseFileId=null;$('fileRemoveCheck').hidden=true;selectedFileIds.delete(id);return;}
    const f=files[i];
    if(f.binary){try{await deleteAsset(f.path);}catch(error){showToast('Could not remove '+f.path+': '+(error?.message||'asset storage cleanup failed'),true);return;}}
    pendingCloseFileId=null;
    $('fileRemoveCheck').hidden=true;
    files.splice(i,1);selectedFileIds.delete(id);
    if(activeId===id)activeId=(files[i]||files[i-1]||files.find(x=>!x.binary)||{}).id||null;
    const removedPreview=previewId===id;
    if(removedPreview)previewId=null;
    const next=active();
    if(next)activate(next.id);
    else{els.code.value='';renderFiles();renderStats();}
    if(removedPreview)schedulePreview();
    scheduleDraft();
  }
  function createNew(name,content=''){const f=addFile(uniqueName(name),content,{isNew:true});showToast('Created '+f.name);return f;}
  async function renameFile(id){
    const file=files.find(item=>item.id===id);if(!file)return false;
    const requested=prompt('Rename file (keep its folder path):',file.name);if(requested===null)return false;
    const clean=String(requested).trim();if(!clean||clean===file.name)return false;
    if(/[\\/:*?\"<>|\x00-\x1f]/.test(clean)||clean==='.'||clean==='..'||/[. ]$/.test(clean)){showToast('That filename is not supported.',true);return false;}
    const nextPath=file.path.includes('/')?file.path.slice(0,file.path.lastIndexOf('/')+1)+clean:clean;
    if(files.some(item=>item.id!==id&&item.path.toLocaleLowerCase('en-US')===nextPath.toLocaleLowerCase('en-US'))){showToast('A file with that path already exists.',true);return false;}
    const oldPath=file.path;
    try{
      if(file.binary){const stored=file.imageData?{imageData:file.imageData}:await readAsset(oldPath);if(!stored?.imageData)throw new Error('The asset could not be read before renaming.');await saveAsset({...stored,path:nextPath,name:clean});await deleteAsset(oldPath);file.imageData=stored.imageData;}
      else{
        const quotedDouble='"'+oldPath+'"',nextDouble='"'+nextPath+'"';
        const quotedSingle="'"+oldPath+"'",nextSingle="'"+nextPath+"'";
        for(const other of files){
          if(other.binary)continue;
          other.content=other.content.split(quotedDouble).join(nextDouble).split(quotedSingle).join(nextSingle);
        }
      }
      file.name=clean;file.path=nextPath;
      document.dispatchEvent(new CustomEvent('studio:file-renamed',{detail:{oldPath,nextPath}}));
      renderFiles();if(activeId===id)activate(id);scheduleDraft();schedulePreview();showToast('Renamed to '+nextPath);return true;
    }catch(error){showToast(error?.message||'Could not rename this file.',true);return false;}
  }
  const formatBytes=bytes=>bytes<1024?bytes+' B':bytes<1048576?(bytes/1024).toFixed(1)+' KB':(bytes/1048576).toFixed(2)+' MB';
  function measureEditorContent(value){
    let lines=1,columns=0,longest=0,bytes=0;
    for(let i=0;i<value.length;){
      const code=value.charCodeAt(i);
      if(code===10){lines++;if(columns>longest)longest=columns;columns=0;bytes++;i++;continue;}
      if(code===13){bytes++;i++;continue;}
      if(code===9){columns+=2-columns%2;bytes++;i++;continue;}
      if(code>=0xd800&&code<=0xdbff&&i+1<value.length){
        const next=value.charCodeAt(i+1);
        if(next>=0xdc00&&next<=0xdfff){columns++;bytes+=4;i+=2;continue;}
      }
      columns++;
      bytes+=code<=0x7f?1:code<=0x7ff?2:3;
      i++;
    }
    return {lines,longestLineColumns:Math.max(longest,columns),byteSize:bytes};
  }
  function renderStats(){
    scheduleHighlight();scheduleLint();
    const f=active(),content=els.code.value,metrics=measureEditorContent(content);
    if(metrics.lines!==lastLineCount){
      const numbers=[];for(let i=1;i<=metrics.lines;i++)numbers.push(String(i));
      els.lineNumberContent.textContent=numbers.join('\n');lastLineCount=metrics.lines;
    }
    lastLongestLineColumns=metrics.longestLineColumns;
    els.charStatus.textContent=content.length.toLocaleString()+' characters';
    els.fileSize.textContent=f?(f.binary?formatBytes(f.byteSize||0):formatBytes(metrics.byteSize)):'—';
    updateCursor();updateScrollLayout();
  }
  function visualColumns(text){let col=0;for(let i=0;i<text.length;i++){if(text[i]==='\t')col+=2-col%2;else if(text[i]!=='\r')col++;}return col;}
  function longestLineColumns(value){let max=0,col=0;for(let i=0;i<value.length;i++){const char=value[i];if(char==='\n'){if(col>max)max=col;col=0;}else if(char==='\t')col+=2-col%2;else if(char!=='\r')col++;}return Math.max(max,col);}
  function codeCharWidth(){const style=getComputedStyle(els.code);if(measuringContext){measuringContext.font=style.fontWeight+' '+style.fontSize+' '+style.fontFamily;return measuringContext.measureText('0').width;}return parseFloat(style.fontSize)*.6;}
  function revealCaret(){
    if(wordWrap)return;
    const viewport=els.codeViewport,code=els.code;
    const before=code.value.slice(0,code.selectionStart),line=before.slice(before.lastIndexOf('\n')+1);
    const x=els.lineNumbers.offsetWidth+visualColumns(line)*codeCharWidth()+(parseFloat(getComputedStyle(code).paddingLeft)||0);
    if(x<viewport.scrollLeft+12)viewport.scrollLeft=Math.max(0,x-24);
    else if(x>viewport.scrollLeft+viewport.clientWidth-32)viewport.scrollLeft=x-viewport.clientWidth+72;
  }
  function updateScrollLayout(){
    cancelAnimationFrame(scrollFrame);
    scrollFrame=requestAnimationFrame(()=>{
      const viewport=els.codeViewport,code=els.code;
      if(!viewport.clientWidth||!viewport.clientHeight)return;
      const style=getComputedStyle(code),start=parseFloat(style.paddingLeft)||0;
      const gutter=wordWrap?0:els.lineNumbers.offsetWidth;
      const availableWidth=Math.max(1,viewport.clientWidth-gutter);
      const runway=192; // 12rem at the normal UI size, guaranteed beyond the longest line.
      const maxLayoutWidth=12000;
      const textWidth=Math.min(maxLayoutWidth,lastLongestLineColumns*codeCharWidth()+start+runway+16);
      code.style.width=(wordWrap?availableWidth:Math.max(availableWidth,Math.ceil(textWidth)))+'px';
      // Keep minified or unusually long lines from creating a page-sized layout surface.
      if(!wordWrap&&code.scrollWidth>code.clientWidth)code.style.width=Math.min(maxLayoutWidth,code.scrollWidth+runway)+'px';
      const top=parseFloat(style.paddingTop)||0,bottom=parseFloat(style.paddingBottom)||0;
      if(wordWrap){
        const previousTop=viewport.scrollTop;
        code.style.height='auto';
        code.style.height=Math.ceil(Math.max(viewport.clientHeight,code.scrollHeight))+'px';
        viewport.scrollTop=previousTop;
      }else{
        const lineHeight=parseFloat(style.lineHeight)||22;
        code.style.height=Math.ceil(Math.max(viewport.clientHeight,lastLineCount*lineHeight+top+bottom+1))+'px';
      }
      revealCaret();
    });
  }
  function updateCursor(){const t=els.code,value=t.value,pos=t.selectionStart;let line=1,lastBreak=-1;for(let i=0;i<pos;i++)if(value.charCodeAt(i)===10){line++;lastBreak=i;}els.cursorStatus.textContent='Ln '+line+', Col '+(pos-lastBreak);updateMarks();}
  function openAssetDB(){
    if(!window.indexedDB)return Promise.reject(new Error('IndexedDB is unavailable'));
    if(!assetDBPromise)assetDBPromise=new Promise((resolve,reject)=>{
      const request=window.indexedDB.open(ASSET_DB,1);let settled=false;
      const fail=error=>{if(settled)return;settled=true;assetDBPromise=null;reject(error);};
      request.onupgradeneeded=()=>{const db=request.result;if(!db.objectStoreNames.contains(ASSET_STORE))db.createObjectStore(ASSET_STORE,{keyPath:'path'});};
      request.onsuccess=()=>{const db=request.result;if(settled){db.close();return;}settled=true;db.onversionchange=()=>{db.close();assetDBPromise=null;};resolve(db);};
      request.onerror=()=>fail(request.error||new Error('Could not open asset storage'));
      request.onblocked=()=>fail(new Error('Asset storage is blocked by another tab'));
    });
    return assetDBPromise;
  }
  async function saveAsset(asset){
    const owner=workspaceId,storageKey=assetStorageKey(asset.path,owner);
    try{
      const db=await openAssetDB();
      await new Promise((resolve,reject)=>{const tx=db.transaction(ASSET_STORE,'readwrite');tx.objectStore(ASSET_STORE).put({...asset,path:storageKey,originalPath:asset.path});tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error||new Error('Could not save asset'));tx.onabort=()=>reject(tx.error||new Error('Asset save was cancelled'));});
      return;
    }catch(error){
      if(typeof asset.imageData==='string'&&asset.imageData.length<=ASSET_FALLBACK_LIMIT){
        try{localStorage.setItem(ASSET_FALLBACK_PREFIX+encodeURIComponent(storageKey),JSON.stringify(asset));return;}catch{}
      }
      throw error;
    }
  }
  async function saveAssets(assets){
    if(!Array.isArray(assets)||!assets.length)return;
    const owner=workspaceId;
    try{
      const db=await openAssetDB();
      await new Promise((resolve,reject)=>{
        const tx=db.transaction(ASSET_STORE,'readwrite');
        const store=tx.objectStore(ASSET_STORE);
        for(const asset of assets)store.put({...asset,path:assetStorageKey(asset.path,owner),originalPath:asset.path});
        tx.oncomplete=resolve;
        tx.onerror=()=>reject(tx.error||new Error('Could not save imported assets'));
        tx.onabort=()=>reject(tx.error||new Error('Asset import was cancelled'));
      });
      return;
    }catch(error){
      const staged=[];
      try{
        for(const asset of assets){
          if(typeof asset.imageData!=='string'||asset.imageData.length>ASSET_FALLBACK_LIMIT)throw error;
          staged.push([ASSET_FALLBACK_PREFIX+encodeURIComponent(assetStorageKey(asset.path,owner)),JSON.stringify(asset)]);
        }
        for(const [key,value] of staged)localStorage.setItem(key,value);
      }catch(fallbackError){throw new Error('Could not save imported assets in browser storage: '+(fallbackError?.message||'storage unavailable'));}
    }
  }
  async function readAsset(path){
    const owner=workspaceId,storageKey=assetStorageKey(path,owner);
    try{
      const db=await openAssetDB();
      const stored=await new Promise((resolve,reject)=>{const tx=db.transaction(ASSET_STORE,'readonly'),request=tx.objectStore(ASSET_STORE).get(storageKey);request.onsuccess=()=>resolve(request.result?{...request.result,path}:null);request.onerror=()=>reject(request.error||new Error('Could not read asset'));});
      if(stored)return stored;
      if(owner==='legacy'){const legacy=await new Promise((resolve,reject)=>{const tx=db.transaction(ASSET_STORE,'readonly'),request=tx.objectStore(ASSET_STORE).get(path);request.onsuccess=()=>resolve(request.result||null);request.onerror=()=>reject(request.error);});if(legacy)return legacy;}
    }catch{}
    try{return JSON.parse(localStorage.getItem(ASSET_FALLBACK_PREFIX+encodeURIComponent(storageKey))|| (owner==='legacy'?localStorage.getItem(ASSET_FALLBACK_PREFIX+encodeURIComponent(path)):null) || 'null');}catch{return null;}
  }
  async function deleteAsset(path){
    const owner=workspaceId,storageKey=assetStorageKey(path,owner);
    let databaseError=null,fallbackError=null;
    try{const db=await openAssetDB();await new Promise((resolve,reject)=>{const tx=db.transaction(ASSET_STORE,'readwrite'),store=tx.objectStore(ASSET_STORE);store.delete(storageKey);if(owner==='legacy')store.delete(path);tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error||new Error('IndexedDB asset deletion failed'));tx.onabort=()=>reject(tx.error||new Error('IndexedDB asset deletion was aborted'));});}catch(error){databaseError=error;}
    try{localStorage.removeItem(ASSET_FALLBACK_PREFIX+encodeURIComponent(storageKey));if(owner==='legacy')localStorage.removeItem(ASSET_FALLBACK_PREFIX+encodeURIComponent(path));}catch(error){fallbackError=error;}
    if(databaseError)throw new Error('Asset cleanup failed in IndexedDB; stored data may remain. '+(databaseError.message||''));
    if(fallbackError)throw new Error('Asset cleanup failed in browser fallback storage. '+(fallbackError.message||''));
    return true;
  }
  function scheduleDraft(){
    if(isRestoringDraft)return;
    window.MoonlightProjectManager?.queuePersist?.();
    clearTimeout(draftTimer);
    const delay=(active()?.content?.length||0)>250000?1800:700;
    draftTimer=setTimeout(persistDraft,delay);
  }
  function persistDraft(){
    window.MoonlightProjectManager?.persistActiveWorkspace?.();
    try{
      const textFiles=files.filter(f=>!f.binary);
      let draftBytes=0;
      for(const file of textFiles){draftBytes+=utf8ByteLength(file.content||'');if(draftBytes>MAX_DRAFT_BACKUP_BYTES)break;}
      if(draftBytes>MAX_DRAFT_BACKUP_BYTES){
        els.savedStatus.textContent='Large draft stored in workspace recovery';
        if(!draftWarningShown){showToast('This project exceeds the 2 MB quick-draft limit. Its full workspace recovery is stored separately in browser storage; save the .mgsp file for a portable backup.',false);draftWarningShown=true;}
        return;
      }
      draftWarningShown=false;
      const payload={workspaceId,updatedAt:Date.now(),files:textFiles.map(f=>({name:f.name,path:f.path,content:f.content,savedContent:f.savedContent})),assets:files.filter(f=>f.binary).map(f=>({name:f.name,path:f.path,byteSize:f.byteSize||0,mimeType:f.mimeType||mime(f.name)})),activePath:active()?.path||null,activeName:active()?.name||null,previewPath:pickPreview()?.path||null,previewName:pickPreview()?.name||null,ratio:document.documentElement.style.getPropertyValue('--ratio')||'52%',wordWrap};
      localStorage.setItem(KEY+':'+workspaceId,JSON.stringify(payload));if(workspaceId==='legacy')localStorage.setItem(KEY,JSON.stringify(payload));els.savedStatus.textContent=hasDirty()?'Unsaved changes • draft backed up':'All changes saved';
    }catch(e){els.savedStatus.textContent='Draft backup unavailable';}
  }
  async function loadDraft(){
    restoreWarning=false;
    isRestoringDraft=true;
    try{
      const saved=JSON.parse(localStorage.getItem(KEY+':legacy')||localStorage.getItem(KEY)||'null');
      if(!saved)return false;
      const savedFiles=Array.isArray(saved.files)?saved.files:[],savedAssets=Array.isArray(saved.assets)?saved.assets:[];
      if(!savedFiles.length&&!savedAssets.length)return false;
      for(const item of savedFiles){
        if(typeof item.name!=='string'||typeof item.content!=='string')continue;
        const f=addFile(item.name,item.content,{quiet:true,path:item.path||item.name});
        f.savedContent=item.savedContent===undefined?item.content:item.savedContent;
      }
      let missingAssets=false;
      for(const item of savedAssets){
        if(typeof item.path!=='string')continue;
        try{const asset=await readAsset(item.path);if(asset?.imageData)addFile(asset.name||item.name||item.path.split('/').pop(),'',{binary:true,imageData:asset.imageData,mimeType:asset.mimeType||item.mimeType||mime(item.name||asset.name||item.path),byteSize:asset.byteSize||item.byteSize||0,path:item.path,quiet:true});else missingAssets=true;}
        catch{missingAssets=true;}
      }
      const needsStarter=!files.some(f=>!f.binary);if(needsStarter)addFile('index.html',starterHTML,{isNew:true});
      const requestedActive=files.find(f=>f.path===saved.activePath)||files.find(f=>f.name===saved.activeName)||null;
      const activeFile=needsStarter?files.find(f=>!f.binary):requestedActive||files.find(f=>!f.binary)||null;
      previewId=files.find(f=>f.path===saved.previewPath)?.id||files.find(f=>f.name===saved.previewName)?.id||previewId;
      const restoredRatio=Math.max(25,Math.min(75,parseFloat(saved.ratio)||52));document.documentElement.style.setProperty('--ratio',restoredRatio+'%');$('resize').setAttribute('aria-valuenow',String(Math.round(restoredRatio)));wordWrap=!!saved.wordWrap;els.code.classList.toggle('wrap',wordWrap);
      if(activeFile)activate(activeFile.id);else renderFiles();
      if(missingAssets){restoreWarning=true;showToast('Some saved binary assets could not be restored',true);}
      return true;
    }catch{return false;}
    finally{isRestoringDraft=false;if(files.length)scheduleDraft();}
  }

  const H=(c,t)=>t?'<span class="t-'+c+'">'+esc(t)+'</span>':'';
  const VOID=/^(area|base|br|col|embed|hr|img|input|link|meta|param|source|track|wbr)$/i;
  const JS_KEYWORDS=new Set('as async await break case catch class const continue debugger default delete do else export extends finally for from function get if import in instanceof let new of return set static super switch throw try typeof var void while with yield'.split(' '));
  const JS_CONSTANTS=new Set(['true','false','null','undefined','NaN','Infinity','this']);
  const CSS_AT_RULES=new Set(['@charset','@container','@font-face','@import','@keyframes','@layer','@media','@namespace','@page','@property','@supports']);
  const HTML_RAW_TEXT=/^(script|style|textarea|title|xmp|iframe|noembed|noframes|noscript|plaintext)$/i;
  function nextNonSpace(source,index){while(index<source.length&&/\s/.test(source[index]))index++;return source[index]||'';}
  function highlightJS(source,json=false){
    const tokens=[],re=/\s+|\/\/[^\n]*|\/\*[\s\S]*?(?:\*\/|$)|`(?:\\[\s\S]|[^`])*`|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|(?:0[xX][\da-fA-F]+|0[bB][01]+|0[oO][0-7]+|\d[\d_]*(?:\.\d[\d_]*)?(?:[eE][+-]?\d+)?n?)|[A-Za-z_$][\w$]*|[^\s]/g;
    let match;
    while((match=re.exec(source))){
      const value=match[0];let type='';
      if(/^\s+$/.test(value))type='';
      else if(value.startsWith('//')||value.startsWith('/*'))type='com';
      else if(json&&(value[0]==='"'||value[0]==="'")&&nextNonSpace(source,re.lastIndex)===':')type='attr';
      else if(value[0]==='"'||value[0]==="'"||value[0]==='`')type='str';
      else if(/^(?:0[xX]|0[bB]|0[oO]|\d)/.test(value))type='num';
      else if(/^[A-Za-z_$]/.test(value)){
        let previous='';for(let i=tokens.length-1;i>=0;i--)if(!/^\s+$/.test(tokens[i].value)){previous=tokens[i].value;break;}
        const after=nextNonSpace(source,re.lastIndex);
        if(json)type=after===':'?'attr':JS_CONSTANTS.has(value)?'const':'';
        else if(JS_KEYWORDS.has(value))type='kw';
        else if(JS_CONSTANTS.has(value))type='const';
        else if(previous==='class'||previous==='extends'||previous==='new')type='cls';
        else if(previous==='.')type='prop';
        else if(after==='(')type='fn';
        else if(/^[A-Z]/.test(value))type='cls';
      }
      tokens.push({value,type});
    }
    return tokens.map(token=>token.type?H(token.type,token.value):esc(token.value)).join('');
  }
  function highlightCSS(source){
    const re=/\/\*[\s\S]*?(?:\*\/|$)|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|#[\da-fA-F]{3,8}\b|--[\w-]+|[-+]?(?:\d*\.)?\d+(?:e[-+]?\d+)?(?:%|[a-zA-Z]+)?|@[\w-]+|[A-Za-z_-][\w-]*|\s+|[{}:;,()[\]>+~*]|./gi;
    let out='',match,inBlock=false;
    while((match=re.exec(source))){
      const value=match[0];let type='';
      if(value.startsWith('/*'))type='com';
      else if(value[0]==='"'||value[0]==="'")type='str';
      else if(value[0]==='#'&&/^#[\da-f]{3,8}$/i.test(value))type='num';
      else if(value.startsWith('--'))type='prop';
      else if(/^[-+]?\d/.test(value))type='num';
      else if(value[0]==='@')type=CSS_AT_RULES.has(value.toLowerCase())?'kw':'attr';
      else if(/^[A-Za-z_-]/.test(value)){
        const after=nextNonSpace(source,re.lastIndex);
        const before=source.slice(0,match.index).trimEnd().slice(-1);
        if(inBlock&&after===':')type='prop';
        else if(after==='(')type='fn';
        else if(!inBlock&&before==='.')type='cls';
        else if(value==='important')type='kw';
      }
      if(value==='{')inBlock=true;
      if(value==='}')inBlock=false;
      out+=type?H(type,value):esc(value);
    }
    return out;
  }
  function findMarkupEnd(source,start){
    let quote='';
    for(let i=start;i<source.length;i++){
      const char=source[i];
      if(quote){if(char===quote)quote='';}
      else if(char==='"'||char==="'")quote=char;
      else if(char==='>')return i;
    }
    return -1;
  }
  function highlightAttributes(source){
    let out='',i=0;
    while(i<source.length){
      if(/\s/.test(source[i])){let j=i+1;while(j<source.length&&/\s/.test(source[j]))j++;out+=esc(source.slice(i,j));i=j;continue;}
      if(source[i]==='/'){out+=H('punc','/');i++;continue;}
      const start=i;while(i<source.length&&!/[\s=/>]/.test(source[i]))i++;
      if(i===start){out+=esc(source[i++]);continue;}
      const name=source.slice(start,i),lower=name.toLowerCase();out+=H('attr',name);
      while(i<source.length&&/\s/.test(source[i]))out+=esc(source[i++]);
      if(source[i]!=='=')continue;
      out+=H('punc','=');i++;
      while(i<source.length&&/\s/.test(source[i]))out+=esc(source[i++]);
      if(i>=source.length)break;
      let value='',quote='';
      if(source[i]==='"'||source[i]==="'"){
        quote=source[i++];const valueStart=i;while(i<source.length&&source[i]!==quote)i++;value=source.slice(valueStart,i);if(i<source.length)i++;
      }else{const valueStart=i;while(i<source.length&&!/[\s>]/.test(source[i]))i++;value=source.slice(valueStart,i);}
      if(quote)out+=H('str',quote);
      if(lower==='style')out+=highlightCSS(value);
      else if(/^on/i.test(lower))out+=highlightJS(value);
      else out+=H('str',value);
      if(quote)out+=H('str',quote);
    }
    return out;
  }
  function highlightHTML(source){
    let out='',i=0;
    while(i<source.length){
      if(source.startsWith('<!--',i)){
        const end=source.indexOf('-->',i+4),stop=end<0?source.length:end+3;out+=H('com',source.slice(i,stop));i=stop;continue;
      }
      if(source[i]==='<'&&(source[i+1]==='!'||source[i+1]==='?')){
        const end=findMarkupEnd(source,i+2),stop=end<0?source.length:end+1;out+=H('kw',source.slice(i,stop));i=stop;continue;
      }
      if(source[i]==='<'&&(/^<\/?[A-Za-z]/.test(source.slice(i)))){
        const end=findMarkupEnd(source,i+1);
        if(end<0){out+=esc(source.slice(i));break;}
        const raw=source.slice(i,end+1),match=/^<(\/?)\s*([A-Za-z][\w:-]*)([\s\S]*?)>$/.exec(raw);
        if(!match){out+=esc(raw);i=end+1;continue;}
        const closing=!!match[1],name=match[2],attrs=match[3];
        out+=H('punc',closing?'</':'<')+H('tag',name)+highlightAttributes(attrs)+H('punc','>');
        i=end+1;
        if(!closing&&!/\/\s*$/.test(attrs)&&HTML_RAW_TEXT.test(name)){
          const closeRe=name.toLowerCase()==='plaintext'?null:new RegExp('</\\s*'+name+'\\s*>','ig');
          if(closeRe)closeRe.lastIndex=i;
          const close=closeRe&&closeRe.exec(source),stop=close?close.index:source.length;
          const body=source.slice(i,stop),lowerName=name.toLowerCase();
          const typeMatch=attrs.match(/\btype\s*=\s*(["'])(.*?)\1/i),scriptType=typeMatch?typeMatch[2].toLowerCase():'';
          if(lowerName==='script'&&/(?:json|ld\+json)/.test(scriptType))out+=highlightJS(body,true);
          else if(lowerName==='script')out+=scriptType&&!/(?:java|ecma)script|module/.test(scriptType)?esc(body):highlightJS(body);
          else if(lowerName==='style')out+=highlightCSS(body);
          else out+=esc(body);
          i=stop;
        }
        continue;
      }
      if(source[i]==='&'){
        const entity=/^&(?:#\d+|#x[\da-f]+|[a-z][\w]+);/i.exec(source.slice(i));
        if(entity){out+=H('const',entity[0]);i+=entity[0].length;continue;}
      }
      const next=source.indexOf('<',i),amp=source.indexOf('&',i);let stop=next<0?source.length:next;if(amp>=0&&amp<stop)stop=amp;if(stop===i)stop++;
      out+=esc(source.slice(i,stop));i=stop;
    }
    return out;
  }
  let highlightFrame=0,highlightTimer=0;
  function scheduleHighlight(){clearTimeout(highlightTimer);highlightTimer=setTimeout(()=>{highlightTimer=0;if(highlightFrame)cancelAnimationFrame(highlightFrame);highlightFrame=requestAnimationFrame(()=>{highlightFrame=0;renderHighlight();});},45);}
  function renderHighlight(){
    const f=active(),value=els.code.value,name=f?f.name:'',box=$('codeStack');
    if(!f||f.binary||value.length>250000){box.classList.add('plain');if(f&&!f.binary)status('Colors paused for large file');return;}
    const highlighter=/\.(html?|svg|xml)$/i.test(name)?highlightHTML:/\.css$/i.test(name)?highlightCSS:/\.(m?js|jsx|ts|tsx)$/i.test(name)?highlightJS:/\.json$/i.test(name)?source=>highlightJS(source,true):null;
    try{$('hl').innerHTML=(highlighter?highlighter(value):esc(value))+'\n';box.classList.remove('plain');}catch{box.classList.add('plain');}
  }
  function insertText(r,start,end,ns,ne){
    const t=els.code;t.focus();t.setSelectionRange(start,end);let ok=false;
    try{ok=r===''?document.execCommand('delete'):document.execCommand('insertText',false,r);}catch{}
    if(!ok){t.value=t.value.slice(0,start)+r+t.value.slice(end);syncActive();}
    const p=start+r.length;t.setSelectionRange(ns??p,ne??(ns!==undefined?ns:p));updateCursor();
  }
  function toggleComment(){
    const t=els.code,v=t.value,n=active()?.name||'';
    const first=v.lastIndexOf('\n',t.selectionStart-1)+1;let e=v.indexOf('\n',t.selectionEnd);if(e<0)e=v.length;
    const before=v.slice(0,first).toLowerCase(),inTag=t=>before.lastIndexOf('<'+t)>before.lastIndexOf('</'+t),html=/\.html?$/i.test(n),js=/\.(m?js|jsx|ts|tsx)$/i.test(n)||(html&&inTag('script')),css=/\.css$/i.test(n)||(html&&inTag('style')),[a,b]=js?['// ','']:css?['/* ',' */']:['<!-- ',' -->'];
    const lines=v.slice(first,e).split('\n'),done=lines.filter(l=>l.trim()).every(l=>l.trimStart().startsWith(a.trim()));
    const out=lines.map(l=>{if(!l.trim())return l;const ind=l.match(/^\s*/)[0],body=l.slice(ind.length);
      if(done){let r=body.slice(a.trim().length).replace(/^ /,'');if(b)r=r.replace(new RegExp('\\s?'+b.trim().replace(/[*\/]/g,'\\$&')+'$'),'');return ind+r;}
      return ind+a+body+b;}).join('\n');
    insertText(out,first,e,first,first+out.length);
  }
  let tabFree=false;
  function smartKeys(e){
    const k0=e.key;
    if(k0==='Escape'){tabFree=true;status('Tab now moves focus. Press any other key to indent again.');return false;}
    if(k0==='Tab'&&tabFree)return true;
    if(!['Shift','Tab','Control','Alt','Meta'].includes(k0))tabFree=false;
    const t=els.code,s=t.selectionStart,en=t.selectionEnd,v=t.value,k=e.key,mod=e.ctrlKey||e.metaKey,n=active()?.name||'';
    if(e.isComposing||e.altKey)return false;
    if(mod&&k==='/'){e.preventDefault();toggleComment();return true;}
    if(mod)return false;
    const code=/\.(html?|svg|xml|css|m?js|jsx|ts|tsx|json)$/i.test(n),isHtml=/\.(html?|svg|xml)$/i.test(n);
    const P={'(':')','[':']','{':'}','"':'"',"'":"'",'`':'`'},nx=v[en]||'',pv=v[s-1]||'';
    if(k==='Backspace'&&s===en&&code&&P[pv]&&P[pv]===nx){e.preventDefault();insertText('',s-1,s+1);return true;}
    if(k==='Enter'&&!e.shiftKey){
      e.preventDefault();const ls=v.lastIndexOf('\n',s-1)+1,ind=(v.slice(ls,s).match(/^[ \t]*/)||[''])[0];
      const between=code&&((P[pv]&&P[pv]===nx&&pv!=='"'&&pv!=="'"&&pv!=='`')||(pv==='>'&&v.slice(en,en+2)==='</'));
      if(between){const c=s+1+ind.length+2;insertText('\n'+ind+'  \n'+ind,s,en,c,c);}
      else insertText('\n'+ind+(code&&/[{\[(]/.test(pv)?'  ':''),s,en);
      return true;
    }
    if(!code||k.length!==1)return false;
    if(')]}"\'`'.includes(k)&&s===en&&nx===k){e.preventDefault();t.setSelectionRange(s+1,s+1);updateCursor();return true;}
    if(k==='>'&&isHtml){const m=/<([A-Za-z][\w:-]*)(?:\s[^<>]*)?$/.exec(v.slice(Math.max(0,s-300),s));
      if(m&&!VOID.test(m[1])&&!m[0].endsWith('/')){e.preventDefault();insertText('></'+m[1]+'>',s,en,s+1,s+1);return true;}}
    if(P[k]){
      const quote='"\'`'.includes(k);
      if(s!==en){e.preventDefault();insertText(k+v.slice(s,en)+P[k],s,en,s+1,en+1);return true;}
      if(quote?(!/[\w]/.test(pv)&&!/[\w]/.test(nx)):(!nx||/[\s)\]}>]/.test(nx))){e.preventDefault();insertText(k+P[k],s,s,s+1,s+1);return true;}
    }
    return false;
  }
  function updateMarks(){
    const t=els.code,cl=$('curLine'),A=$('brA'),B=$('brB'),f=active();
    cl.style.display=A.style.display=B.style.display='none';A.classList.remove('bad');
    if(wordWrap||!f||f.binary||t.selectionStart!==t.selectionEnd)return;
    const cs=getComputedStyle(t),pl=parseFloat(cs.paddingLeft),pt=parseFloat(cs.paddingTop),lh=parseFloat(cs.lineHeight),cw=codeCharWidth(),v=t.value,p=t.selectionStart;
    const at=i=>{const ls=v.lastIndexOf('\n',i-1)+1;return {x:pl+visualColumns(v.slice(ls,i))*cw,y:pt+(v.slice(0,i).split('\n').length-1)*lh};};
    const box=(el,i)=>{const q=at(i);el.style.cssText='display:block;left:'+q.x+'px;top:'+q.y+'px;width:'+cw+'px;height:'+lh+'px';};
    const here=at(p);cl.style.cssText='display:block;top:'+here.y+'px;height:'+lh+'px';
    const O='([{',C=')]}';let i=-1;
    for(const q of [p,p-1]){const ch=v[q];if(ch&&(O.includes(ch)||C.includes(ch))){i=q;break;}}
    if(i<0)return;
    const ch=v[i],o=O.indexOf(ch),open=o>=0,pair=open?C[o]:O[C.indexOf(ch)],step=open?1:-1;
    let d=0,m=-1;
    for(let j=i;j>=0&&j<v.length&&Math.abs(j-i)<20000;j+=step){const c=v[j];if(c===ch)d++;else if(c===pair&&--d===0){m=j;break;}}
    box(A,i);if(m>=0)box(B,m);else A.classList.add('bad');
  }
  // Map a line number in the preview document back to the file and line you typed.
  function buildSrcMap(doc,f){
    const lineAt=i=>doc.slice(0,i).split('\n').length,inj=doc.indexOf('/*@studio_'+sessionKey+'*/');
    if(inj<0)return null;
    const kn=(doc.slice(inj,doc.indexOf('<'+'/script',inj)).match(/\n/g)||[]).length;
    const rs=[];
    for(const r of regions){
      const i=doc.indexOf('/*@studio_'+sessionKey+'_r'+r.n+'*/');if(i<0)continue;
      const end=doc.indexOf(r.kind==='js'?'<'+'/script':'<'+'/style',i),S=lineAt(i),extra=(doc.slice(i,end).match(/\n/g)||[]).length;
      rs.push({...r,S,E:S+extra,extra});
    }
    return {fileId:f.id,injLine:lineAt(inj),kn,rs};
  }
  function locate(L){
    const m=srcMap;if(!m)return null;
    for(const r of m.rs)if(r.kind==='js'&&L>r.S&&L<=r.E){const g=files.find(x=>x.id===r.fileId)||files.find(x=>x.path===r.path);return g?{id:g.id,name:g.name,line:L-r.S}:null;}
    if(L<m.injLine+m.kn)return null;
    let line=L-m.kn;for(const r of m.rs)if(r.E<L)line-=r.extra;
    const f=files.find(x=>x.id===m.fileId);
    return f&&line>=1&&line<=f.content.split('\n').length?{id:f.id,name:f.name,line}:null;
  }
  function jumpTo(id,line){
    if(activeId!==id)activate(id);
    const t=els.code,v=t.value;let s=0;
    for(let i=1;i<line;i++){const n=v.indexOf('\n',s);if(n<0)break;s=n+1;}
    let e=v.indexOf('\n',s);if(e<0)e=v.length;
    t.focus();t.setSelectionRange(s,e);updateCursor();
    const lh=parseFloat(getComputedStyle(t).lineHeight)||22;
    requestAnimationFrame(()=>requestAnimationFrame(()=>{els.codeViewport.scrollTop=Math.max(0,(line-5)*lh);}));
    status('Jumped to line '+line);
  }
  // This checks common tag nesting errors; it is not a complete HTML conformance validator.
  let lintLine=0,lintTimer=0;
  const OPTIONAL_END=/^(html|head|body|p|li|dt|dd|tr|td|th|thead|tbody|tfoot|option|optgroup|colgroup|caption|rt|rp)$/i;
  const RAW_TEXT=/^(script|style|textarea|title|xmp|iframe|noembed|noframes|noscript|plaintext)$/i;
  function lintHTML(source){
    const issues=[],stack=[],lower=source.toLowerCase();
    const re=/<!--[\s\S]*?(?:-->|$)|<!\[[\s\S]*?\]\s*>|<![^>]*>|<\s*(\/?)\s*([A-Za-z][\w:-]*)\b((?:"[^"]*"|'[^']*'|[^'">])*)>/g;
    let match;
    const lineAt=index=>source.slice(0,index).split('\n').length;
    while((match=re.exec(source))){
      if(!match[2])continue;
      const closing=match[1]==='/',name=match[2].toLowerCase(),line=lineAt(match.index),attrs=match[3]||'';
      if(VOID.test(name)||OPTIONAL_END.test(name))continue;
      if(closing){
        let index=stack.length-1;while(index>=0&&stack[index].name!==name)index--;
        if(index<0){issues.push({line,msg:'</'+name+'> has no matching <'+name+'>'});continue;}
        for(let j=stack.length-1;j>index;j--)issues.push({line:stack[j].line,msg:'<'+stack[j].name+'> is not closed before </'+name+'> on line '+line});
        stack.length=index;
      }else if(name==='plaintext'){
        break;
      }else if(!/\/\s*$/.test(attrs)){
        stack.push({name,line});
        if(RAW_TEXT.test(name)){
          const closeRe=new RegExp('</\\s*'+name+'\\s*>','ig');closeRe.lastIndex=re.lastIndex;const close=closeRe.exec(lower);
          if(close)re.lastIndex=close.index;else break;
        }
      }
    }
    for(const tag of stack)issues.push({line:tag.line,msg:'<'+tag.name+'> is never closed'});
    return issues.sort((a,b)=>a.line-b.line);
  }
  function scheduleLint(){clearTimeout(lintTimer);lintTimer=setTimeout(runLint,350);}
  function runLint(){
    const f=active(),el=$('htmlIssues');lintLine=0;el.textContent='';el.className='';el.title='';
    if(!f||f.binary||!/\.html?$/i.test(f.name)||els.code.value.length>300000)return;
    const list=lintHTML(els.code.value);
    if(!list.length){el.textContent='✓ HTML structure looks balanced';el.className='lint-ok';return;}
    lintLine=list[0].line;el.className='lint-bad';el.title='Click to jump to this line';
    el.textContent='⚠ Line '+list[0].line+': '+list[0].msg+(list.length>1?' (+'+(list.length-1)+' more)':'');
  }
  $('htmlIssues').addEventListener('click',()=>{if(lintLine)jumpTo(activeId,lintLine);});
  els.code.addEventListener('blur',()=>{tabFree=false;});
  function schedulePreview(){if(isLoading)return;clearTimeout(liveTimer);if(els.autoPreview.checked)liveTimer=setTimeout(refreshPreview,400);else status('Preview paused • click Run');}
  function absolutePath(path,base){try{const clean=String(path).split(/[?#]/)[0];if(/^(?:[a-z][a-z0-9+.-]*:|\/\/|#|data:)/i.test(clean))return null;const filePath=String(base||'');const url=new URL(clean,'https://local.invalid/'+(filePath.includes('/')?filePath.slice(0,filePath.lastIndexOf('/')+1):''));return decodeURIComponent(url.pathname.slice(1));}catch{return null;}}
  function localFile(href,base){const target=absolutePath(href,base);if(!target)return null;return files.find(f=>f.path.replace(/^\/+/, '')===target)||null;}
  function assetURL(file){if(!file)return null;if(file.binary&&file.imageData)return file.imageData;if(/\.svg$/i.test(file.name)&&!file.binary)return 'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(file.content);return null;}
  let regions=[],srcMap=null;
  const STORE_PREFIX='offline-html-studio-page-data-v1:';
  function loadStore(key){try{return key?JSON.parse(localStorage.getItem(key)||'{}'):{};}catch{return {};}}
  function saveStore(key,obj){
    if(!key||!key.startsWith(STORE_PREFIX)||!obj||typeof obj!=='object')return;const clean=Object.create(null);
    for(const [k,v] of Object.entries(obj))if(typeof v==='string')clean[k]=v;
    try{localStorage.setItem(key,JSON.stringify(clean));}catch{showToast('Preview page data is too large to save',true);}
  }
  function buildHTML(f){
    regions=[];
    const mark=(kind,file)=>{const n=regions.length;regions.push({n,kind,fileId:file.id,path:file.path,name:file.name});return '/*@studio_'+sessionKey+'_r'+n+'*/'+(kind==='js'?'\n':'');};
    const readQuoted=(source,index)=>{
      const quote=source[index];let i=index+1;
      while(i<source.length){if(source[i]==='\\'){i+=2;continue;}if(source[i]===quote)return {value:source.slice(index+1,i),end:i+1};i++;}
      return {value:source.slice(index+1),end:source.length};
    };
    const replaceImageURLs=(source,base)=>{
      let out='',i=0;
      while(i<source.length){
        if(source.startsWith('/*',i)){const end=source.indexOf('*/',i+2);const stop=end<0?source.length:end+2;out+=source.slice(i,stop);i=stop;continue;}
        if(source[i]==='"'||source[i]==="'"){const q=readQuoted(source,i);out+=source.slice(i,q.end);i=q.end;continue;}
        if(source.slice(i,i+4).toLowerCase()==='url('&&(i===0||!/[\w-]/.test(source[i-1]))){
          let j=i+4;while(/\s/.test(source[j]||''))j++;
          let path='',valid=false;
          if(source[j]==='"'||source[j]==="'"){const q=readQuoted(source,j);path=q.value;j=q.end;while(/\s/.test(source[j]||''))j++;valid=source[j]===')';}
          else{const start=j;while(j<source.length&&source[j]!==')')j++;if(j<source.length){path=source.slice(start,j).trim();valid=true;}}
          if(valid){const image=assetURL(localFile(path,base));if(image){out+='url("'+image.replace(/\\/g,'\\\\').replace(/"/g,'\\"')+'")';i=j+1;continue;}out+=source.slice(i,j+1);i=j+1;continue;}
        }
        out+=source[i++];
      }
      return out;
    };
    const replaceCSSImports=(source,base,stack=new Set())=>{
      let out='',i=0;
      while(i<source.length){
        if(source.startsWith('/*',i)){const end=source.indexOf('*/',i+2);const stop=end<0?source.length:end+2;out+=source.slice(i,stop);i=stop;continue;}
        if(source[i]==='"'||source[i]==="'"){const q=readQuoted(source,i);out+=source.slice(i,q.end);i=q.end;continue;}
        if(source.slice(i,i+7).toLowerCase()==='@import'&&/\s/.test(source[i+7]||'')){
          const match=/^@import\s+(?:url\(\s*(?:(['"])(.*?)\1|([^)]+?))\s*\)|(['"])(.*?)\4|([^\s;]+))\s*([^;]*);/i.exec(source.slice(i));
          if(match){
            const statement=match[0],path=(match[2]??match[3]??match[5]??match[6]??'').trim(),media=(match[7]||'').trim(),imported=localFile(path,base);
            if(imported&&/\.css$/i.test(imported.name)&&stack.has(imported.path)){
              out+='/* Skipped cyclic local CSS import */';
            }else if(imported&&/\.css$/i.test(imported.name)){
              const nextStack=new Set(stack);nextStack.add(imported.path);
              let importedCSS=replaceImageURLs(replaceCSSImports(imported.content,imported.path,nextStack),imported.path);
              let remaining=media;
              const layer=/^layer(?:\(([^)]*)\))?\s*/i.exec(remaining);
              if(layer){importedCSS='@layer'+(layer[1]?' '+layer[1]:'')+'{'+importedCSS+'}';remaining=remaining.slice(layer[0].length);}
              const supports=/^supports\(([^)]*)\)\s*/i.exec(remaining);
              if(supports){importedCSS='@supports ('+supports[1]+'){'+importedCSS+'}';remaining=remaining.slice(supports[0].length);}
              if(remaining.trim())importedCSS='@media '+remaining.trim()+'{'+importedCSS+'}';
              out+=importedCSS;
            }else out+=statement;
            i+=statement.length;continue;
          }
        }
        out+=source[i++];
      }
      return out;
    };
    const getAttr=(tag,name)=>{
      const re=new RegExp('(?:^|\\s)'+name+'\\s*=\\s*(?:"([^"]*)"|\'([^\']*)\'|([^\\s>]+))','i'),m=re.exec(tag);
      return m?(m[1]??m[2]??m[3]??''):null;
    };
    const removeAttr=(tag,name)=>tag.replace(new RegExp('\\s+'+name+'\\s*=\\s*(?:"[^"]*"|\'[^\']*\'|[^\\s>]+)','i'),'');
    const replaceSrcset=(value,base)=>value.replace(/(^|,\s*)([^,\s]+)(?=\s|,|$)/g,(whole,prefix,url)=>prefix+(assetURL(localFile(url,base))||url));
    const rewriteTag=(tag,base)=>{
      let result=tag.replace(/(^|\s)(src|href|poster)(\s*=\s*)(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi,(whole,prefix,attr,equals,dq,sq,bare)=>{
        const value=dq??sq??bare,image=assetURL(localFile(value,base));
        return image?prefix+attr+equals+'"'+image.replace(/"/g,'&quot;')+'"':whole;
      });
      result=result.replace(/(^|\s)(srcset)(\s*=\s*)(["'])([\s\S]*?)\4/gi,(whole,prefix,attr,equals,q,value)=>prefix+attr+equals+q+replaceSrcset(value,base)+q);
      result=result.replace(/(^|\s)(style)(\s*=\s*)(["'])([\s\S]*?)\4/gi,(whole,prefix,attr,equals,q,value)=>prefix+attr+equals+q+replaceImageURLs(value,base)+q);
      if(/^<\s*a\b/i.test(tag)){
        result=result.replace(/(^|\s)href(\s*=\s*)(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i,(whole,prefix,equals,dq,sq,bare)=>{
          const value=dq??sq??bare,path=value.split(/[?#]/)[0],page=localFile(path,base);
          if(!page||page.binary||!/\.html?$/i.test(page.name))return whole;
          return prefix+'href="#studio-local-page" data-studio-page="'+esc(page.path)+'"';
        });
      }
      return result;
    };
    const rewriteModuleSpecifiers=(source,base)=>{
      const rewrite=(whole,prefix,quote,specifier)=>{
        const cleanSpecifier=specifier.split(/[?#]/)[0];
        const module=localFile(cleanSpecifier,base);
        if(!module||module.binary||!/\.m?js$/i.test(module.name))return whole;
        return prefix+quote+'moonlight-local:'+encodeURIComponent(module.path)+quote;
      };
      let output=source;
      output=output.replace(/(\b(?:import|export)\s+[^'";]*?\bfrom\s*)(["'])([^"']+)\2/g,rewrite);
      output=output.replace(/(\bimport\s*\(\s*)(["'])([^"']+)\2/g,rewrite);
      output=output.replace(/(\bimport\s*)(["'])([^"']+)\2/g,rewrite);
      return output;
    };
    const buildLocalModuleImportMap=()=>{
      const imports=Object.create(null),pending=[],seen=new Set();
      const addDependencies=(source,base)=>{
        const patterns=[
          /\b(?:import|export)\s+(?:[^'";]*?\bfrom\s*)?(["'])([^"']+)\1/g,
          /\bimport\s*\(\s*(["'])([^"']+)\1/g
        ];
        for(const pattern of patterns){
          let match;
          while((match=pattern.exec(source))){
            const specifier=match[2].split(/[?#]/)[0];
            if(!specifier.startsWith('.')&&!specifier.startsWith('/'))continue;
            const dependency=localFile(specifier,base);
            if(dependency&&!dependency.binary&&/\.m?js$/i.test(dependency.name)&&!seen.has(dependency.path))pending.push(dependency);
          }
        }
      };
      const scriptPattern=/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi;
      let script;
      while((script=scriptPattern.exec(f.content))){
        const tagEnd=script[0].indexOf('>'),tag=script[0].slice(0,tagEnd+1);
        if((getAttr(tag,'type')||'').toLowerCase()!=='module')continue;
        const src=getAttr(tag,'src');
        if(src){
          const entry=localFile(src,f.path);
          if(entry&&!entry.binary&&/\.m?js$/i.test(entry.name))pending.push(entry);
        }else addDependencies(script[0].slice(tagEnd+1,script[0].lastIndexOf('<\/script')),f.path);
      }
      while(pending.length){
        const module=pending.shift();
        if(seen.has(module.path))continue;
        seen.add(module.path);
        addDependencies(module.content,module.path);
        const source=rewriteModuleSpecifiers(module.content,module.path);
        imports['moonlight-local:'+encodeURIComponent(module.path)]='data:text/javascript;charset=utf-8,'+encodeURIComponent(source);
      }
      return Object.keys(imports).length?'<script type="importmap">'+JSON.stringify({imports})+'<\/script>':'';
    };
    const deferredScripts=[];
    const rawTags=/^(script|style|textarea|title|xmp|iframe|noembed|noframes|noscript|plaintext)$/i;
    let html='',i=0;
    while(i<f.content.length){
      if(f.content.startsWith('<!--',i)){const end=f.content.indexOf('-->',i+4),stop=end<0?f.content.length:end+3;html+=f.content.slice(i,stop);i=stop;continue;}
      if(f.content[i]==='<'&&f.content[i+1]==='!'){const end=findMarkupEnd(f.content,i+2),stop=end<0?f.content.length:end+1;html+=f.content.slice(i,stop);i=stop;continue;}
      if(f.content[i]==='<'&&/^<\s*\/?[A-Za-z]/.test(f.content.slice(i))){
        const end=findMarkupEnd(f.content,i+1);if(end<0){html+=f.content.slice(i);break;}
        const tag=f.content.slice(i,end+1),nameMatch=/^<\s*(\/?)([A-Za-z][\w:-]*)/.exec(tag);
        if(!nameMatch){html+=tag;i=end+1;continue;}
        const closing=!!nameMatch[1],name=nameMatch[2].toLowerCase();
        if(closing){html+=tag;i=end+1;continue;}
        if(name==='link'&&(getAttr(tag,'rel')||'').toLowerCase().split(/\s+/).includes('stylesheet')){
          const css=localFile(getAttr(tag,'href')||'',f.path);
          if(css&&/\.css$/i.test(css.name)){
            const styleAttrs=['media','title','id','class','nonce'].map(key=>{const value=getAttr(tag,key);return value!==null?' '+key+'="'+esc(value)+'"':'';}).join('');
            const cssText=replaceImageURLs(replaceCSSImports(css.content,css.path,new Set([css.path])),css.path).replace(/<\/style/gi,'<\\/style');
            html+='<style'+styleAttrs+'>'+mark('css',css)+cssText+'</style>';i=end+1;continue;
          }
        }
        if(rawTags.test(name)){
          const closeRe=name==='plaintext'?null:new RegExp('</\\s*'+name+'\\s*>','ig');if(closeRe)closeRe.lastIndex=end+1;
          const close=closeRe&&closeRe.exec(f.content),bodyEnd=close?close.index:f.content.length;
          const body=f.content.slice(end+1,bodyEnd),closeText=close?close[0]:'';
          if(name==='script'){
            const js=localFile(getAttr(tag,'src')||'',f.path);
            const moduleScript=(getAttr(tag,'type')||'').toLowerCase()==='module';
            if(js&&/\.m?js$/i.test(js.name)&&!body.trim()){
              const clean=removeAttr(tag.slice(0,-1),'src');
              const deferredClassic=!moduleScript&&/\sdefer(?:\s|=|>)/i.test(tag)&&!/\sasync(?:\s|=|>)/i.test(tag);
              const source=moduleScript?rewriteModuleSpecifiers(js.content,js.path):js.content;
              const scriptMarkup=clean+'>'+mark('js',js)+source.replace(/<\/script/gi,'<\\/script')+'</scr'+'ipt>';
              if(deferredClassic)deferredScripts.push(scriptMarkup);else html+=scriptMarkup;
            }else if(moduleScript)html+=tag+rewriteModuleSpecifiers(body,f.path)+closeText;
            else html+=tag+body+closeText;
          }else if(name==='style'){
            const cssText=replaceImageURLs(replaceCSSImports(body,f.path,new Set()),f.path).replace(/<\/style/gi,'<\\/style');
            html+=tag+cssText+closeText;
          }else html+=tag+body+closeText;
          i=close?close.index+closeText.length:f.content.length;continue;
        }
        html+=rewriteTag(tag,f.path);i=end+1;continue;
      }
      const next=f.content.indexOf('<',i),stop=next<0?f.content.length:next===i?i+1:next;html+=f.content.slice(i,stop);i=stop;
    }
    if(deferredScripts.length){
      const lowerHTML=html.toLowerCase();
      const bodyClose=lowerHTML.lastIndexOf('</body>');
      const htmlClose=lowerHTML.lastIndexOf('</html>');
      const insertAt=bodyClose>=0?bodyClose:htmlClose;
      if(insertAt>=0)html=html.slice(0,insertAt)+deferredScripts.join('')+html.slice(insertAt);
      else html+=deferredScripts.join('');
    }
    const importMap=buildLocalModuleImportMap();
    if(importMap){
      const headEnd=findOpeningTagEnd(html,'head');
      if(headEnd>=0)html=html.slice(0,headEnd)+importMap+html.slice(headEnd);
      else{
        const htmlEnd=findOpeningTagEnd(html,'html');
        if(htmlEnd>=0)html=html.slice(0,htmlEnd)+'<head>'+importMap+'</head>'+html.slice(htmlEnd);
        else html=importMap+html;
      }
    }
    return html;
  }
  function findOpeningTagEnd(source,target){
    let i=0;
    while(i<source.length){
      if(source.startsWith('<!--',i)){const end=source.indexOf('-->',i+4);i=end<0?source.length:end+3;continue;}
      if(source[i]==='<'&&/^<\s*\/?[A-Za-z]/.test(source.slice(i))){
        const end=findMarkupEnd(source,i+1);if(end<0)return -1;
        const tag=source.slice(i,end+1),match=/^<\s*(\/?)([A-Za-z][\w:-]*)/.exec(tag);
        if(match&&!match[1]&&match[2].toLowerCase()===target.toLowerCase())return end+1;
        if(match&&!match[1]&&HTML_RAW_TEXT.test(match[2])&&!/\/\s*>$/.test(tag)){
          const name=match[2],closeRe=name.toLowerCase()==='plaintext'?null:new RegExp('</\\s*'+name+'\\s*>','ig');
          if(!closeRe)return -1;closeRe.lastIndex=end+1;const close=closeRe.exec(source);i=close?close.index+close[0].length:source.length;continue;
        }
        i=end+1;continue;
      }
      i++;
    }
    return -1;
  }
  function findDoctypeEnd(source){
    let i=0;
    while(i<source.length){
      if(/\s/.test(source[i])){i++;continue;}
      if(source.startsWith('<!--',i)){const end=source.indexOf('-->',i+4);i=end<0?source.length:end+3;continue;}
      if(source.slice(i,i+9).toLowerCase()==='<!doctype'){
        const end=findMarkupEnd(source,i+2);return end<0?-1:end+1;
      }
      return -1;
    }
    return -1;
  }
  function instrumentPreview(html,store,storageId,previewToken,basePath){
    const script=`/*@studio_${sessionKey}*/(()=>{
      const k=${JSON.stringify(sessionKey)};
      const storageId=${JSON.stringify(storageId||'').replace(/</g,'\\u003c')};
      const p=${JSON.stringify(previewToken||'').replace(/</g,'\\u003c')};
      const resourceBase=${JSON.stringify(basePath||'').replace(/</g,'\\u003c')};
      const init=${JSON.stringify(store||{}).replace(/</g,'\\u003c')};
      /* The preview is sandboxed, so the browser blocks real storage. These stand-ins work the same way for your page; localStorage is saved by the editor, per file. */
      const mk=(seed,onChange)=>{const d=Object.assign(Object.create(null),seed);const m={getItem:q=>(q=String(q))in d?d[q]:null,setItem:(q,v)=>{d[String(q)]=String(v);onChange(d)},removeItem:q=>{delete d[String(q)];onChange(d)},clear:()=>{for(const q in d)delete d[q];onChange(d)},key:i=>Object.keys(d)[i]??null};return new Proxy(m,{get:(t,p)=>p==='length'?Object.keys(d).length:p in t?t[p]:typeof p==='string'?d[p]:undefined,set:(t,p,v)=>{if(typeof p==='string'){d[p]=String(v);onChange(d)}return true},deleteProperty:(t,p)=>{delete d[p];onChange(d);return true},has:(t,p)=>p in t||p in d,ownKeys:()=>Object.keys(d),getOwnPropertyDescriptor:(t,p)=>p in d?{value:d[p],enumerable:true,configurable:true,writable:true}:undefined})};
      let tm=0,pending=null;const flush=()=>{if(tm){clearTimeout(tm);tm=0}if(pending){try{parent.postMessage({__studio:k,previewToken:p,storeKey:storageId,store:Object.assign({},pending)},'*')}catch{}pending=null}try{parent.postMessage({__studio:k,previewToken:p,storeKey:storageId,flushed:true},'*')}catch{}};const save=d=>{pending=d;if(tm)clearTimeout(tm);tm=setTimeout(flush,80)};
      const local=mk(init,save),session=mk({},()=>{});
      const transparentAsset='data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs=';
      const pendingAssetRequests=new Map(),latestAssetRequest=new WeakMap();let nextAssetRequest=0;
      const resolveAssetPath=value=>{
        if(typeof value!=='string')return null;
        const raw=value.trim();
        if(!raw||/^(?:[a-z][a-z0-9+.-]*:|\\/\\/|#)/i.test(raw))return null;
        try{
          const folder=resourceBase.includes('/')?resourceBase.slice(0,resourceBase.lastIndexOf('/')+1):'';
          const url=new URL(raw,'https://local.invalid/'+folder);
          if(url.origin!=='https://local.invalid')return null;
          return decodeURIComponent(url.pathname.slice(1));
        }catch{return null;}
      };
      const requestLocalAsset=(element,value,apply)=>{
        const path=resolveAssetPath(String(value??''));
        if(path===null)return false;
        const requestId=++nextAssetRequest;
        const previousRequest=latestAssetRequest.get(element);
        if(previousRequest)pendingAssetRequests.delete(previousRequest);
        latestAssetRequest.set(element,requestId);
        pendingAssetRequests.set(requestId,{element,apply,value:String(value)});
        apply(transparentAsset);
        try{parent.postMessage({__studio:k,__studioAssetRequest:true,previewToken:p,assetRequestId:requestId,path},'*')}catch{}
        return true;
      };
      const resourceProperties=[
        [window.HTMLImageElement?.prototype,'src'],
        [window.HTMLMediaElement?.prototype,'src'],
        [window.HTMLSourceElement?.prototype,'src'],
        [window.HTMLTrackElement?.prototype,'src'],
        [window.HTMLVideoElement?.prototype,'poster']
      ];
      for(const [prototype,property] of resourceProperties){
        if(!prototype)continue;
        const descriptor=Object.getOwnPropertyDescriptor(prototype,property);
        if(!descriptor?.set||!descriptor.configurable)continue;
        Object.defineProperty(prototype,property,{...descriptor,set(value){
          if(!requestLocalAsset(this,value,resolved=>descriptor.set.call(this,resolved)))descriptor.set.call(this,value);
        }});
      }
      const nativeSetAttribute=Element.prototype.setAttribute;
      Element.prototype.setAttribute=function(name,value){
        const attribute=String(name).toLowerCase();
        const resourceElement=this instanceof HTMLImageElement||this instanceof HTMLMediaElement||this instanceof HTMLSourceElement||this instanceof HTMLTrackElement;
        const videoPoster=attribute==='poster'&&this instanceof HTMLVideoElement;
        if((attribute==='src'&&resourceElement||videoPoster)&&requestLocalAsset(this,value,resolved=>nativeSetAttribute.call(this,name,resolved)))return;
        return nativeSetAttribute.call(this,name,value);
      };
      window.addEventListener('pagehide',flush);window.addEventListener('beforeunload',flush);window.addEventListener('message',e=>{
        if(e.source!==parent)return;
        if(e.data?.__studioAssetResponse===k&&e.data.previewToken===p){
          const requestId=e.data.assetRequestId,pending=pendingAssetRequests.get(requestId);
          if(!pending||latestAssetRequest.get(pending.element)!==requestId)return;
          pendingAssetRequests.delete(requestId);
          const resolved=typeof e.data.url==='string'&&/^data:/i.test(e.data.url)?e.data.url:pending.value;
          pending.apply(resolved);
          return;
        }
        if(e.data?.__studioFlush===k)flush();
        if(e.data?.__studioClear===k&&e.data.storeKey===storageId&&e.data.previewToken===p){local.clear();flush();try{parent.postMessage({__studio:k,previewToken:p,storeKey:storageId,cleared:storageId},'*')}catch{}}
      });
      for(const [n,v] of [['localStorage',local],['sessionStorage',session]]){try{Object.defineProperty(window,n,{get:()=>v,configurable:true})}catch{}}
      const send=(level,args)=>{try{const lines=args.map(a=>{try{return typeof a==='string'?a:JSON.stringify(a)}catch{return String(a)}}).join(' ');parent.postMessage({__studio:k,previewToken:p,level,lines:lines.length>4000?lines.slice(0,4000)+'…':lines},'*')}catch{}};
      for(const level of ['log','info','warn','error','debug']){const prev=console[level].bind(console);console[level]=(...a)=>{send(level,a);prev(...a)}}
      window.addEventListener('error',e=>{try{parent.postMessage({__studio:k,previewToken:p,level:'error',lines:e.message,line:e.lineno},'*')}catch{}});
      window.addEventListener('unhandledrejection',e=>send('error',['Unhandled rejection:',String(e.reason)]));
      document.addEventListener('click',event=>{
        const link=event.target.closest?.('a[data-studio-page]');
        if(!link)return;
        event.preventDefault();
        parent.postMessage({__studio:k,previewToken:p,navigate:link.getAttribute('data-studio-page')},'*');
      });
    })();`;
    const injection='<script>'+script+'<\/script>';
    const headEnd=findOpeningTagEnd(html,'head');if(headEnd>=0)return html.slice(0,headEnd)+injection+html.slice(headEnd);
    const head='<head>'+injection+'</head>',htmlEnd=findOpeningTagEnd(html,'html');if(htmlEnd>=0)return html.slice(0,htmlEnd)+head+html.slice(htmlEnd);
    const doctypeEnd=findDoctypeEnd(html);if(doctypeEnd>=0)return html.slice(0,doctypeEnd)+head+html.slice(doctypeEnd);
    return head+html;
  }
  function emptyPreview(){return '<!DOCTYPE html><html><body style="font:14px system-ui,sans-serif;background:#f7f8fc;color:#70809a;display:grid;place-items:center;height:95vh;text-align:center"><div><div style="font-size:38px;margin-bottom:9px">◇</div><strong>Nothing to preview</strong><p>Open an HTML file to get started.</p></div></body></html>';}
  function flushPreviewStorage(){return new Promise(resolve=>{const token=activePreviewToken;if(!token||!els.preview.contentWindow){resolve();return;}let settled=false;const finish=()=>{if(settled)return;settled=true;if(previewFlushResolve===finish)previewFlushResolve=null;clearTimeout(timeout);resolve();};const timeout=setTimeout(finish,500);previewFlushResolve=finish;try{els.preview.contentWindow.postMessage({__studioFlush:sessionKey,previewToken:token},'*');}catch{finish();}});}
  function refreshPreview(){clearTimeout(liveTimer);const request=++previewRenderRequest;return flushPreviewStorage().then(()=>{if(request!==previewRenderRequest)return false;const f=pickPreview(),storageId=f?STORE_PREFIX+workspaceId+':'+f.path:null,previewToken=uid();activePreviewToken=previewToken;activePreviewStorageKey=storageId;previewTokenStores.set(previewToken,storageId||'');while(previewTokenStores.size>12){const oldest=previewTokenStores.keys().next().value;previewTokenStores.delete(oldest);blockedPreviewTokens.delete(oldest);}activePreviewLabel=f?.name||'the preview';els.previewName.textContent=f?.name||'';els.consoleOutput.replaceChildren();logs=0;logsSuppressed=false;els.errorCount.textContent='';let content=emptyPreview();if(f)content=buildHTML(f);const doc=instrumentPreview(content,loadStore(storageId),storageId,previewToken,f?.path||'');srcMap=f?buildSrcMap(doc,f):null;const loaded=new Promise(resolve=>{let timer;const finish=()=>{clearTimeout(timer);els.preview.removeEventListener('load',finish);resolve(true);};els.preview.addEventListener('load',finish,{once:true});timer=setTimeout(finish,1500);});els.preview.srcdoc=doc;status(f?'Preview updated':'Ready');return loaded;});}
  function addLog(level,message,line){
    if(logs>=500){if(!logsSuppressed){logsSuppressed=true;const limit=document.createElement('div');limit.className='log warn';limit.textContent='[warn] Console limit reached (500 messages). Further output is suppressed until the preview is run again.';els.consoleOutput.append(limit);}return;}
    if(logs===0)els.consoleOutput.replaceChildren();logs++;const div=document.createElement('div');div.className='log '+(level==='error'?'error':level==='warn'?'warn':level==='info'?'info':'');const safeMessage=String(message);div.textContent='['+level+'] '+(safeMessage.length>4000?safeMessage.slice(0,4000)+'…':safeMessage);
    const loc=level==='error'&&line?locate(line):null;
    if(loc){div.textContent+='  — '+loc.name+':'+loc.line;div.classList.add('jump');div.title='Click to jump to this line';div.addEventListener('click',()=>jumpTo(loc.id,loc.line));}els.consoleOutput.append(div);els.consoleOutput.scrollTop=els.consoleOutput.scrollHeight;if(level==='error'){els.errorCount.textContent='●';els.console.classList.add('visible');}}
  function utf8ByteLength(value){
    let bytes=0;
    for(let i=0;i<value.length;i++){
      const code=value.charCodeAt(i);
      if(code<=0x7f)bytes++;
      else if(code<=0x7ff)bytes+=2;
      else if(code>=0xd800&&code<=0xdbff&&i+1<value.length&&value.charCodeAt(i+1)>=0xdc00&&value.charCodeAt(i+1)<=0xdfff){bytes+=4;i++;}
      else bytes+=3;
    }
    return bytes;
  }
  function safeWorkspacePath(value){
    const normalized=String(value||'').normalize('NFC').replace(/\\/g,'/');
    if(!normalized||normalized.startsWith('/')||/^[a-z]:/i.test(normalized)||normalized.length>240||normalized.includes(String.fromCharCode(0)))return null;
    const parts=normalized.split('/').filter(part=>part&&part!=='.');
    if(!parts.length||parts.some(part=>part==='..'||/[<>:"|?*\x00-\x1f]/.test(part)||/[. ]$/.test(part)||/^(?:CON|PRN|AUX|NUL|COM[1-9¹²³]|LPT[1-9¹²³])(?:\..*)?$/i.test(part)))return null;
    return parts.join('/');
  }
  async function readInputs(inputFiles){
    let projectedBytes=files.reduce((sum,file)=>sum+(file.binary?(Number(file.byteSize)||0):utf8ByteLength(file.content||'')),0);
    let count=0,skipped=0;
    for(const file of inputFiles){
      if(file.size>MAX_IMPORT_FILE_BYTES){skipped++;showToast('Skipped '+file.name+': larger than 15 MB',true);continue;}
      try{
        const rawPath=file.webkitRelativePath||file.name,path=safeWorkspacePath(rawPath);
        if(!path)throw new Error('This file has an unsafe or unsupported path: '+rawPath);
        const old=files.find(x=>x.path.toLocaleLowerCase('en-US')===path.toLocaleLowerCase('en-US'));
        if(old&&old.path!==path)throw new Error('This file conflicts with an existing path on case-insensitive file systems: '+path);
        if(old&&(!old.binary&&old.content!==old.savedContent)&&!confirm('Replace unsaved changes in '+old.name+'?')){skipped++;continue;}
        let staged;
        if(BINARY_ASSETS.test(file.name)){
          const rawData=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(reader.error||new Error('File read failed'));reader.onabort=()=>reject(new Error('File read was cancelled'));reader.readAsDataURL(file);});
          const mimeType=file.type&&file.type!=='application/octet-stream'?file.type:mime(file.name),imageData=String(rawData).replace(/^data:[^;,]*/i,'data:'+mimeType);
          staged={binary:true,imageData,mimeType,byteSize:file.size};
        }else staged={binary:false,content:await file.text()};
        const oldBytes=old?(old.binary?(Number(old.byteSize)||0):utf8ByteLength(old.content||'')):0;
        const newBytes=staged.binary?staged.byteSize:utf8ByteLength(staged.content||'');
        if(projectedBytes-oldBytes+newBytes>MAX_WORKSPACE_IMPORT_BYTES){skipped++;showToast('Skipped '+file.name+': importing it would exceed the 48 MB workspace limit.',true);continue;}
        if(staged.binary)await saveAsset({path,name:file.name,imageData:staged.imageData,mimeType:staged.mimeType,byteSize:staged.byteSize});
        projectedBytes=projectedBytes-oldBytes+newBytes;
        if(old){
          files.splice(files.indexOf(old),1);
          if(old.binary&&!staged.binary)await deleteAsset(old.path);
          if(activeId===old.id)activeId=null;
          if(previewId===old.id)previewId=null;
        }
        const f=staged.binary
          ?addFile(file.name,'',{...staged,path,quiet:true})
          :addFile(file.name,staged.content,{path,quiet:true});
        count++;if(count===1&&!f.binary)activeId=f.id;
      }catch(error){skipped++;showToast('Could not open '+file.name+': '+(error?.message||'file read failed'),true);}
    }
    if(count){const target=active()||files.find(f=>!f.binary)||files[0];if(target)activate(target.id);renderFiles();schedulePreview();scheduleDraft();showToast('Opened '+count+' file'+(count===1?'':'s')+(skipped?'; skipped '+skipped:''));}
    else if(skipped)showToast('No files opened; skipped '+skipped+' file'+(skipped===1?'':'s'),true);
  }
  async function openFiles(){if('showOpenFilePicker' in window){try{const handles=await window.showOpenFilePicker({multiple:true});const inputFiles=await Promise.all(handles.map(h=>h.getFile()));await readInputs(inputFiles);return;}catch(e){if(e.name==='AbortError')return;}}
    $('fileInput').click();}
  function safeFilename(name){return name.replace(/[\\/:*?"<>|]/g,'-')||'untitled.html';}
  async function saveFile(){
    const f=active();if(!f||f.binary){showToast('Select a text file to save',true);return;}
    let savedToDisk=false,savedName=f.name;
    if('showSaveFilePicker' in window){
      try{
        const handle=await window.showSaveFilePicker({suggestedName:f.name,types:[{description:'Source file',accept:{[mime(f.name)]:['.'+ext(f.name)]}}]});
        const stream=await handle.createWritable();await stream.write(f.content);await stream.close();savedToDisk=true;savedName=handle.name;
      }catch(e){if(e.name==='AbortError')return;}
    }
    if(!savedToDisk){
      const blob=new Blob([f.content],{type:mime(f.name)+';charset=utf-8'}),url=URL.createObjectURL(blob);
      const link=document.createElement('a');link.href=url;link.download=f.name;document.body.append(link);link.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);
    }
    f.savedContent=f.content;renderFileDirty();scheduleDraft();
    showToast((savedToDisk?'Saved ':'Downloaded ')+savedName);status(savedToDisk?'File saved':'File downloaded');
  }
  function handleIndent(e){const t=els.code;const start=t.selectionStart,end=t.selectionEnd;if(e.key==='Tab'){e.preventDefault();if(start===end){insertText('  ',start,end);return;}const first=t.value.lastIndexOf('\n',start-1)+1;const selected=t.value.slice(first,end);const lines=selected.split('\n');let delta=0;const result=lines.map(line=>{if(e.shiftKey){const amount=line.startsWith('  ')?2:line.startsWith(' ')?1:line.startsWith('\t')?1:0;delta-=amount;return line.slice(amount);}delta+=2;return '  '+line;}).join('\n');insertText(result,first,end,start+(e.shiftKey?-Math.min(2,start-first):2),end+delta);return;}
  }
  function findMatches(){const query=els.findInput.value;if(!query){els.findCount.textContent='0 matches';return [];}const low=els.code.value.toLocaleLowerCase(),needle=query.toLocaleLowerCase();const hits=[];let pos=0;while((pos=low.indexOf(needle,pos))!==-1&&hits.length<50000){hits.push(pos);pos+=Math.max(needle.length,1);}els.findCount.textContent=hits.length+' match'+(hits.length===1?'':'es');return hits;}
  function moveFind(direction=1){const matches=findMatches();if(!matches.length)return;const selection=els.code.selectionStart;let idx=direction>0?matches.findIndex(p=>p>selection):matches.findLastIndex(p=>p<selection);if(idx<0)idx=direction>0?0:matches.length-1;const found=matches[idx];els.code.focus();els.code.setSelectionRange(found,found+els.findInput.value.length);const preceding=els.code.value.slice(0,found).split('\n').length;const lineHeight=parseFloat(getComputedStyle(els.code).lineHeight)||22;els.codeViewport.scrollTop=Math.max(0,(preceding-4)*lineHeight);updateCursor();revealCaret();}
  function replaceMatch(all=false){const f=active();const needle=els.findInput.value;if(!f||!needle)return;const replacement=els.replaceInput.value;const re=new RegExp(needle.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'),'gi');if(all){const next=f.content.replace(re,()=>replacement);if(next===f.content)return;insertText(next,0,els.code.value.length,0,0);findMatches();showToast('Replaced all matches');return;}const selected=els.code.value.slice(els.code.selectionStart,els.code.selectionEnd);if(selected.toLocaleLowerCase()===needle.toLocaleLowerCase()){insertText(replacement,els.code.selectionStart,els.code.selectionEnd);findMatches();}moveFind(1);}
  function toggleSearch(show){els.findbar.classList.toggle('show',show);if(show){els.findInput.focus();els.findInput.select();findMatches();}else els.code.focus();}
  function setSidebarHidden(hidden){
    els.sidebar.classList.toggle('hidden',hidden);
    document.querySelector('.app').classList.toggle('sidebar-collapsed',hidden);
    const toggle=$('sidebarToggle');
    toggle.setAttribute('aria-expanded',String(!hidden));
    toggle.setAttribute('aria-label',hidden?'Expand file sidebar':'Collapse file sidebar');
    toggle.title=hidden?'Expand file sidebar':'Collapse file sidebar';
    $('sidebarContent').inert=hidden;
  }
  let previousMobile=null;
  function syncMobileLayout(){
    const mobile=window.innerWidth<=740;
    if(previousMobile!==null&&mobile!==previousMobile)setSidebarHidden(mobile);
    previousMobile=mobile;
    els.split.classList.toggle('mobile-editor',mobile&&currentView==='editor');
    els.split.classList.toggle('mobile-preview',mobile&&currentView==='preview');
    for(const button of $('mobileTabs').querySelectorAll('button[data-view]')){const selected=button.dataset.view===currentView;button.classList.toggle('selected',selected);button.setAttribute('aria-pressed',String(selected));}
  }
  function setupResize(){
    const bar=$('resize');let dragging=false;
    const setRatio=pct=>{const value=Math.max(25,Math.min(75,pct));document.documentElement.style.setProperty('--ratio',value+'%');bar.setAttribute('aria-valuenow',String(Math.round(value)));return value;};
    const currentRatio=()=>parseFloat(document.documentElement.style.getPropertyValue('--ratio'))||52;
    bar.addEventListener('pointerdown',e=>{if(window.innerWidth<=740)return;dragging=true;bar.classList.add('dragging');bar.setPointerCapture(e.pointerId);});
    bar.addEventListener('pointermove',e=>{if(!dragging)return;const rect=els.split.getBoundingClientRect();setRatio((e.clientX-rect.left)/rect.width*100);});
    const stop=()=>{if(dragging){dragging=false;bar.classList.remove('dragging');scheduleDraft();}};
    bar.addEventListener('pointerup',stop);bar.addEventListener('pointercancel',stop);bar.addEventListener('lostpointercapture',stop);
    bar.addEventListener('keydown',e=>{if(window.innerWidth<=740)return;let next=currentRatio();if(e.key==='ArrowLeft')next-=2;else if(e.key==='ArrowRight')next+=2;else if(e.key==='Home')next=25;else if(e.key==='End')next=75;else return;e.preventDefault();setRatio(next);scheduleDraft();});
    bar.addEventListener('dblclick',()=>{setRatio(50);scheduleDraft();showToast('Editor and preview reset to equal widths');});
    setRatio(currentRatio());
  }
  async function setup(){
    const shortcutDetails=document.querySelector('.shortcut-details'),shortcutArrow=shortcutDetails?.querySelector('.shortcut-arrow');
    shortcutDetails?.addEventListener('toggle',()=>{if(shortcutArrow)shortcutArrow.textContent=shortcutDetails.open?'⌃':'⌄';});
    $('sidebarToggle').onclick=()=>setSidebarHidden(!els.sidebar.classList.contains('hidden'));$('openBtn').onclick=openFiles;$('fileInput').addEventListener('change',async e=>{await readInputs([...e.target.files]);e.target.value='';});$('saveFileChoice').onclick=()=>{$('saveMenu').open=false;saveFile();};
    $('newHtmlBtn').onclick=()=>createNew('index.html',starterHTML);
    $('fileRemoveCancel').addEventListener('click',()=>{pendingCloseFileId=null;$('fileRemoveCheck').hidden=true;});
    $('fileRemoveConfirm').addEventListener('click',removePendingFile);$('newFileBtn').onclick=()=>{const name=prompt('New file name (e.g. styles.css, script.js, notes.md):','styles.css');if(name){const valid=safeFilename(name.trim());if(valid)createNew(valid,'');}};
    els.code.addEventListener('input',syncActive);
    els.code.addEventListener('click',updateCursor);els.code.addEventListener('keyup',()=>{updateCursor();revealCaret();});els.code.addEventListener('keydown',e=>{if(!smartKeys(e))handleIndent(e);});
    $('undoBtn').onclick=()=>{els.code.focus();document.execCommand('undo');syncActive();};$('findToggle').onclick=()=>toggleSearch(!els.findbar.classList.contains('show'));$('findClose').onclick=()=>toggleSearch(false);$('findNext').onclick=()=>moveFind(1);$('findPrev').onclick=()=>moveFind(-1);$('replaceOne').onclick=()=>replaceMatch(false);$('replaceAll').onclick=()=>replaceMatch(true);els.findInput.addEventListener('input',findMatches);els.findInput.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();moveFind(e.shiftKey?-1:1);}if(e.key==='Escape')toggleSearch(false);});
    $('wrapToggle').onclick=()=>{wordWrap=!wordWrap;els.code.classList.toggle('wrap',wordWrap);els.codeWrap.classList.toggle('wrapped',wordWrap);if(wordWrap)els.codeViewport.scrollLeft=0;$('wrapToggle').classList.toggle('selected',wordWrap);updateScrollLayout();showToast('Word wrap '+(wordWrap?'enabled (line numbers hidden)':'disabled'));scheduleDraft();};
    els.autoPreview.addEventListener('change',()=>{if(els.autoPreview.checked)schedulePreview();else{clearTimeout(liveTimer);status('Auto preview off');}});$('refreshBtn').onclick=refreshPreview;
    $('consoleBtn').onclick=()=>els.console.classList.toggle('visible');$('clearStorage').onclick=()=>{const key=activePreviewStorageKey,token=activePreviewToken;if(!key){showToast('There is no preview page to clear',true);return;}if(token)blockedPreviewTokens.add(token);try{localStorage.removeItem(key);}catch{}try{els.preview.contentWindow?.postMessage({__studioClear:sessionKey,storeKey:key,previewToken:token},'*');}catch{}showToast('Cleared page data for '+activePreviewLabel);};$('clearConsole').onclick=()=>{els.consoleOutput.replaceChildren();logs=0;logsSuppressed=false;els.errorCount.textContent='';};
    $('mobileTabs').addEventListener('click',e=>{const btn=e.target.closest('button[data-view]');if(!btn)return;currentView=btn.dataset.view;syncMobileLayout();if(currentView==='preview')refreshPreview();});
    document.addEventListener('keydown',e=>{const mod=e.ctrlKey||e.metaKey;if(mod&&!e.shiftKey&&e.key.toLowerCase()==='s'&&$('pixelEditorModal').classList.contains('open'))return;if(mod&&!e.shiftKey&&e.key.toLowerCase()==='s'){e.preventDefault();saveFile();}else if(mod&&e.key.toLowerCase()==='o'){e.preventDefault();openFiles();}else if(mod&&e.key.toLowerCase()==='f'){e.preventDefault();toggleSearch(true);}else if(mod&&e.key==='Enter'){e.preventDefault();refreshPreview();}else if(e.key==='Escape'&&els.findbar.classList.contains('show'))toggleSearch(false);});
    window.addEventListener('message',e=>{
      if(e.source!==els.preview.contentWindow||!e.data||e.data.__studio!==sessionKey)return;
      const token=typeof e.data.previewToken==='string'?e.data.previewToken:null,key=typeof e.data.storeKey==='string'?e.data.storeKey:'';
      if(!token||!previewTokenStores.has(token))return;
      const expectedStoreKey=previewTokenStores.get(token);
      if(token===activePreviewToken&&e.data.__studioAssetRequest===true&&typeof e.data.path==='string'&&Number.isInteger(e.data.assetRequestId)){
        const asset=files.find(file=>file.path===e.data.path);
        const url=assetURL(asset);
        try{els.preview.contentWindow?.postMessage({__studioAssetResponse:sessionKey,previewToken:token,assetRequestId:e.data.assetRequestId,url},'*')}catch{}
        return;
      }
      if(token===activePreviewToken&&typeof e.data.navigate==='string'){
        const target=files.find(file=>file.path===e.data.navigate&&!file.binary&&/\.html?$/i.test(file.name));
        if(target){previewId=target.id;refreshPreview();}
        return;
      }
      if(blockedPreviewTokens.has(token)){
        if(e.data.cleared===key&&key===expectedStoreKey){saveStore(key,{});blockedPreviewTokens.delete(token);}
        return;
      }
      if(token===activePreviewToken&&typeof e.data.level==='string'&&typeof e.data.lines==='string')addLog(e.data.level,e.data.lines,typeof e.data.line==='number'?e.data.line:0);
      if(e.data.store&&typeof e.data.store==='object'&&key===expectedStoreKey)saveStore(key,e.data.store);if(e.data.flushed&&token===activePreviewToken&&previewFlushResolve){const resolve=previewFlushResolve;previewFlushResolve=null;resolve();}
    });
    window.addEventListener('beforeunload',e=>{persistDraft();if(hasDirty()){e.preventDefault();e.returnValue='';}});
    setupResize();syncMobileLayout();window.addEventListener('resize',()=>{syncMobileLayout();updateScrollLayout();});if('ResizeObserver' in window)new ResizeObserver(updateScrollLayout).observe(els.codeViewport);setSidebarHidden(window.innerWidth<=740);
    const restored=await loadDraft();if(!restored)createNew('index.html',starterHTML);else if(!restoreWarning)showToast('Restored your previous editing session');
    $('wrapToggle').classList.toggle('selected',wordWrap);renderFileDirty();renderHighlight();refreshPreview();
  }
  const studioReady=setup();
  $('fileSelectAll')?.addEventListener('click',selectAllFiles);
  $('fileClearSelection')?.addEventListener('click',clearFileSelection);
  $('fileRemoveSelected')?.addEventListener('click',removeSelectedFiles);
  $('fileBulkRemoveCancel')?.addEventListener('click',()=>{$('fileBulkRemoveCheck').hidden=true;});
  $('fileBulkRemoveConfirm')?.addEventListener('click',confirmRemoveSelectedFiles);
  window.MoonlightStudio={
    ready:studioReady,
    getFiles:()=>files,
    getWorkspaceId:()=>workspaceId,
    getAssetStorageKey:path=>assetStorageKey(path),
    hasRestoreWarning:()=>restoreWarning,
    setWorkspaceId(id){workspaceId=String(id||'legacy');return workspaceId;},
    captureWorkspace(){if(active()&&!active().binary)active().content=els.code.value;return {files:files.map(file=>({id:file.id,name:file.name,path:file.path,binary:!!file.binary,content:file.binary?undefined:file.content,savedContent:file.savedContent,mimeType:file.mimeType||null,byteSize:file.byteSize||0})),activePath:active()?.path||null,previewPath:pickPreview()?.path||null,cursorStart:els.code.selectionStart,cursorEnd:els.code.selectionEnd,editorScrollTop:els.codeViewport.scrollTop,editorScrollLeft:els.codeViewport.scrollLeft,viewportPreset:$('viewportPreset')?.value||'responsive',ratio:document.documentElement.style.getPropertyValue('--ratio')||'52%',wordWrap,autoPreview:els.autoPreview.checked,consoleVisible:els.console.classList.contains('visible'),currentView};},
    async restoreWorkspace(snapshot,id){
      restoreWarning=false;workspaceId=String(id||'legacy');
      clearTimeout(draftTimer);clearTimeout(liveTimer);files=[];selectedFileIds.clear();activeId=null;previewId=null;els.code.value='';
      const entries=Array.isArray(snapshot?.files)?snapshot.files:[];
      for(const item of entries){if(!item||typeof item.name!=='string'||typeof item.path!=='string')continue;
        if(item.binary){const stored=await readAsset(item.path).catch(()=>null);const candidate=stored?.imageData||item.imageData||null;const imageData=typeof candidate==='string'&&/^data:[^,]+,/i.test(candidate)?candidate:null;if(!imageData){addFile(item.name,'',{path:item.path,binary:true,mimeType:stored?.mimeType||item.mimeType,byteSize:stored?.byteSize||item.byteSize,quiet:true});restoreWarning=true;continue;}addFile(item.name,'',{path:item.path,binary:true,imageData,mimeType:stored?.mimeType||item.mimeType,byteSize:stored?.byteSize||item.byteSize,quiet:true});}
        else if(typeof item.content==='string'){const file=addFile(item.name,item.content,{path:item.path,quiet:true});file.id=typeof item.id==='string'?item.id:file.id;file.savedContent=item.savedContent===null?null:(typeof item.savedContent==='string'?item.savedContent:item.content);}
      }
      const activeFile=files.find(file=>file.path===snapshot?.activePath)||files.find(file=>!file.binary);
      previewId=files.find(file=>file.path===snapshot?.previewPath)?.id||files.find(file=>/\.html?$/i.test(file.name))?.id||null;
      const ratio=Math.max(25,Math.min(75,parseFloat(snapshot?.ratio)||52));document.documentElement.style.setProperty('--ratio',ratio+'%');$('resize').setAttribute('aria-valuenow',String(Math.round(ratio)));wordWrap=!!snapshot?.wordWrap;els.code.classList.toggle('wrap',wordWrap);els.autoPreview.checked=snapshot?.autoPreview!==false;els.console.classList.toggle('visible',!!snapshot?.consoleVisible);currentView=snapshot?.currentView||'editor';if($('viewportPreset'))$('viewportPreset').value=snapshot?.viewportPreset||'responsive';syncMobileLayout();
      if(restoreWarning)showToast('Some project assets are missing or unreadable. Their file entries were kept; re-import the affected assets.',true);if(activeFile){activate(activeFile.id);els.code.setSelectionRange(Math.min(snapshot?.cursorStart||0,els.code.value.length),Math.min(snapshot?.cursorEnd||snapshot?.cursorStart||0,els.code.value.length));els.codeViewport.scrollTop=snapshot?.editorScrollTop||0;els.codeViewport.scrollLeft=snapshot?.editorScrollLeft||0;}else{renderFiles();renderStats();}schedulePreview();scheduleDraft();return true;
    },
    getActive:()=>active(),
    getPreview:()=>pickPreview(),
    getFileByPath:path=>files.find(f=>f.path===path)||null,
    renameFile,
    addFile:(name,content,opts)=>addFile(name,content,opts||{}),
    setPreview(id){const file=files.find(item=>item.id===id&&!item.binary&&/\.html?$/i.test(item.name));if(!file)return false;previewId=file.id;schedulePreview();return true;},
    activate,
    createNew,
    renderFiles,
    selectAllFiles,clearFileSelection,
    scheduleDraft,
    schedulePreview,
    refreshPreview,
    flushPreviewStorage,
    saveAsset,
    saveAssets,
    readAsset,
    deleteAsset,
    readInputs,
    saveFile,
    insertText,
    jumpTo,
    lintHTML,
    showToast,
    setStatus:status,
    async clearFiles(options={}){
      const preserve=options.preserveAssetPaths instanceof Set?options.preserveAssetPaths:new Set();
      for(const f of files)if(f.binary&&!preserve.has(f.path))await deleteAsset(f.path);
      pendingCloseFileId=null;$('fileRemoveCheck').hidden=true;
      files=[];selectedFileIds.clear();activeId=null;previewId=null;els.code.value='';
      renderFiles();renderStats();scheduleDraft();schedulePreview();
    },
    async removeFile(id){
      const index=files.findIndex(f=>f.id===id);if(index<0)return false;
      const f=files[index];if(f.binary)await deleteAsset(f.path);files.splice(index,1);selectedFileIds.delete(id);
      selectedFileIds.delete(id);
      if(pendingCloseFileId===id){pendingCloseFileId=null;$('fileRemoveCheck').hidden=true;}
      if(activeId===id){const next=files.find(x=>!x.binary);if(next)activate(next.id);else{activeId=null;els.code.value='';renderFiles();renderStats();schedulePreview();}}
      else renderFiles();
      scheduleDraft();schedulePreview();return true;
    },
    async removeFiles(ids){
      const requested=new Set(Array.isArray(ids)?ids:[]);
      const removed=[];
      for(const file of files){
        if(!requested.has(file.id))continue;
        try{if(file.binary)await deleteAsset(file.path);removed.push(file);}catch(error){showToast('Could not remove '+file.path+': '+(error?.message||'asset storage cleanup failed'),true);}
      }
      if(!removed.length)return [];
      const removedIds=new Set(removed.map(file=>file.id));
      if(removedIds.has(pendingCloseFileId)){pendingCloseFileId=null;$('fileRemoveCheck').hidden=true;}
      files=files.filter(file=>!removedIds.has(file.id));for(const id of removedIds)selectedFileIds.delete(id);
      if(removedIds.has(previewId))previewId=null;
      if(removedIds.has(activeId)){
        const next=files.find(file=>!file.binary);
        if(next)activate(next.id);
        else{activeId=null;els.code.value='';renderFiles();renderStats();schedulePreview();}
      }else{renderFiles();renderStats();}
      scheduleDraft();schedulePreview();
      return [...removedIds];
    },
    syncExternalChanges(){renderFiles();renderFileDirty();renderStats();scheduleDraft();schedulePreview();}
  };
})();
