(() => {
  "use strict";
  const app=document.querySelector("#app"), dialog=document.querySelector("#editor"), toastBox=document.querySelector("#toast");
  const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const DEFAULT_DOWNLOAD_ICON="/assets/download-icon.png";
  // Use bundled raster icons instead of font-dependent glyphs.
  const icon=name=>'<img class="admin-icon" src="/assets/admin-'+name+'-icon.png" alt="" aria-hidden="true">';
  const NEWS_ICON='<img class="news-icon" src="/assets/news-icon.png" alt="">';
  const names={downloads:"Download Pages",news:"Updates & News",settings:"Site Settings"};
  let session=null, config=null,revision=0,tab="downloads",search="",busy=false,toastTimer;
  function toast(text,error=false){clearTimeout(toastTimer);toastBox.textContent=text;toastBox.className="toast"+(error?" error":"");toastTimer=setTimeout(()=>{toastBox.textContent="";toastBox.className="";},4800);}
  async function api(path,options={}){
    const h=new Headers(options.headers||{});if(options.method&&options.method!=="GET")h.set("x-flwd-request","1");
    if(options.json!==undefined){h.set("content-type","application/json");options.body=JSON.stringify(options.json);delete options.json;}
    const response=await fetch(path,{credentials:"same-origin",cache:"no-store",...options,headers:h});
    let data;try{data=await response.json();}catch{throw new Error("Unexpected server response.");}
    if(!response.ok)throw new Error(data.error||"The request failed.");return data;
  }
  function authView(s){
    const isPassword=s?.mode==="password";
    app.innerHTML='<div class="auth-view"><section class="auth-card"><img class="auth-mark" src="/assets/FLWD-logo.png" alt=""><h1>Owner sign in</h1><p>'+esc(s?.reason||"Only the website owner can change content.")+'</p>'+(isPassword?'<form id="login-form"><label class="field">Owner password<input name="password" type="password" required autocomplete="current-password" placeholder="Enter your password"></label><div class="form-error" role="alert"></div><button type="submit" class="btn primary wide">Sign in</button></form>':'<button class="btn primary wide" id="retry" type="button">Retry connection</button>')+'<a class="backsite" href="/">Return to download site</a></section></div>';
    const f=document.querySelector("#login-form");
    f?.addEventListener("submit",async e=>{e.preventDefault();const b=f.querySelector("button");b.disabled=true;b.textContent="Signing in…";try{await api("/api/login",{method:"POST",json:{password:f.elements.password.value}});f.elements.password.value="";await load();}catch(err){f.querySelector(".form-error").textContent=err.message;b.disabled=false;b.textContent="Sign in";}});
    document.querySelector("#retry")?.addEventListener("click",load);
  }
  async function load(){
    try{
      session=await api("/api/session");
      if(!session.authorized){authView(session);return;}
      const data=await api("/api/admin/config");config=data.config;revision=data.revision;
      shell();
    }catch(e){authView({reason:"Unable to connect to the owner panel. "+e.message});}
  }
  function shell(){
    app.innerHTML='<div class="shell"><aside class="sidebar"><a class="brand" href="/admin" aria-label="FLWD owner dashboard"><img src="/assets/FLWD-logo.png" alt=""><div><strong>FLWD</strong><span>Owner panel</span></div></a><p class="side-label">Manage website</p><nav class="side-nav" aria-label="Dashboard navigation">'+Object.entries(names).map(([k,v])=>'<button type="button" data-tab="'+k+'"><span class="side-icon" aria-hidden="true">'+icon(k==="downloads"?"download":k)+'</span>'+esc(v)+'</button>').join("")+'</nav><div class="sidebar-bottom"><a class="side-link" href="/" target="_blank" rel="noopener"><span class="side-icon" aria-hidden="true">'+icon("website")+'</span> View website</a>'+('<button type="button" class="side-link" id="logout"><span class="side-icon" aria-hidden="true">'+icon("signout")+'</span> Sign out</button>')+'</div></aside><main class="main" id="content" tabindex="-1"><header class="topbar"><span class="crumb" id="breadcrumb">Owner panel</span><span class="status">Owner access</span></header><div id="content-body" class="content"></div></main></div>';
    app.querySelectorAll("[data-tab]").forEach(b=>b.addEventListener("click",()=>{if(busy)return;tab=b.dataset.tab;search="";render();}));
    document.querySelector("#logout")?.addEventListener("click",async()=>{try{await api("/api/logout",{method:"POST",json:{}});config=null;await load();}catch(e){toast(e.message,true);}});
    render();
  }
  const content=()=>document.querySelector("#content-body");
  function pageTitle(title,desc,action=""){return '<div class="page-title"><div><h1>'+esc(title)+'</h1><p>'+esc(desc)+'</p></div>'+action+'</div>';}
  function empty(title,desc,action,art=icon("download")){return '<div class="empty"><div class="empty-icon" aria-hidden="true">'+art+'</div><h3>'+esc(title)+'</h3><p>'+esc(desc)+'</p>'+action+'</div>';}
  function stats(){return '<div class="stats"><div class="stat"><p>Download pages</p><strong>'+config.downloads.length+'</strong></div><div class="stat"><p>Download links</p><strong>'+config.downloads.reduce((n,d)=>n+d.links.length,0)+'</strong></div><div class="stat"><p>News posts</p><strong>'+config.news.length+'</strong></div></div>';}
  function render(){
    app.querySelectorAll("[data-tab]").forEach(b=>{b.classList.toggle("active",b.dataset.tab===tab);b.setAttribute("aria-current",b.dataset.tab===tab?"page":"false");});
    document.querySelector("#breadcrumb").textContent="Owner panel / "+names[tab];
    if(tab==="downloads")renderDownloads();else if(tab==="news")renderNews();else renderSettings();
  }
  function renderDownloads(){
    content().innerHTML=pageTitle("Download Pages","Manage your files, media and external download links.",'<button class="btn primary" id="add-download">'+icon("add")+'Add download</button>')+stats()+'<section class="panel"><header class="panel-head"><h2>All downloads</h2><input type="search" id="search-downloads" placeholder="Search download pages..." aria-label="Search download pages" value="'+esc(search)+'"></header><div id="download-results"></div></section>';
    document.querySelector("#add-download").onclick=()=>openDownload();
    document.querySelector("#search-downloads").oninput=e=>{search=e.target.value;updateDownloadRows();};
    updateDownloadRows();
  }
  function tagSummary(raw){
    const seen=new Set(), list=raw.map(t=>t.trim()).filter(t=>{
      const key=t.toLowerCase();if(!key||seen.has(key))return false;seen.add(key);return true;
    });
    if(!list.length)return '<span class="muted">—</span>';
    const chips=items=>items.map(t=>'<span class="tag">'+esc(t)+'</span>').join("");
    const extra=list.slice(3);
    return '<div class="tags">'+chips(list.slice(0,3))+'</div>'+(extra.length?'<details class="extra-tags"><summary>'+extra.length+' more '+(extra.length===1?"tag":"tags")+'</summary><div class="tags">'+chips(extra)+'</div></details>':'');
  }
  function updateDownloadRows(){
    const box=document.querySelector("#download-results"),q=search.trim().toLowerCase();
    const list=config.downloads.filter(d=>[d.title,d.id,...d.tags].join(" ").toLowerCase().includes(q));
    if(!config.downloads.length){box.innerHTML=empty("No download pages yet","Add your first file, project or release. You can link to your own files on Google Drive, GitHub and other hosts.",'<button class="btn primary" data-add>'+icon("add")+'Add your first download</button>');box.querySelector("[data-add]").onclick=()=>openDownload();return;}
    if(!list.length){box.innerHTML=empty("No matching downloads","Try a different search term.",'<button class="btn" data-clear>Clear search</button>');box.querySelector("[data-clear]").onclick=()=>{search="";document.querySelector("#search-downloads").value="";updateDownloadRows();};return;}
    box.innerHTML='<div class="table-wrap"><table><thead><tr><th>Download page</th><th>Tags</th><th>Links</th><th style="text-align:right">Actions</th></tr></thead><tbody>'+list.map(d=>'<tr><td><div class="item-cell"><div class="item-image"><img src="'+esc(d.icon||DEFAULT_DOWNLOAD_ICON)+'" alt="" loading="lazy"></div><div><div class="item-name">'+esc(d.title)+'</div><div class="item-detail">'+esc(d.id)+'</div></div></div></td><td class="tag-cell">'+tagSummary(d.tags)+'</td><td>'+d.links.length+'</td><td><div class="row-actions"><a class="btn small" href="/#download/'+encodeURIComponent(d.id)+'" target="_blank" rel="noopener">View</a><button class="btn small" data-edit="'+esc(d.id)+'">Edit</button><button class="btn small danger" data-delete="'+esc(d.id)+'">Delete</button></div></td></tr>').join("")+'</tbody></table></div>';
    box.querySelectorAll(".item-image img").forEach(img=>{
      const fail=()=>{
        const fallback=new URL(DEFAULT_DOWNLOAD_ICON,location.href).href;
        if(img.src!==fallback){img.addEventListener("error",()=>img.remove(),{once:true});img.src=fallback;}
        else img.remove();
      };
      if(img.complete&&img.naturalWidth===0)fail();else img.addEventListener("error",fail,{once:true});
    });
    box.querySelectorAll("[data-edit]").forEach(b=>b.onclick=()=>openDownload(b.dataset.edit));
    box.querySelectorAll("[data-delete]").forEach(b=>b.onclick=()=>deleteDownload(b.dataset.delete));
  }
  function renderNews(){
    content().innerHTML=pageTitle("Updates & News","Share announcements, releases and changes with visitors.",'<button class="btn primary" id="add-news">'+icon("add")+'Add news</button>')+'<section class="panel"><header class="panel-head"><h2>Published posts · '+config.news.length+'</h2></header>'+(!config.news.length?empty("No news posts yet","Your published updates will appear here and on the public news page.",'<button class="btn primary" id="first-news">'+icon("add")+'Add your first update</button>',NEWS_ICON):'<div class="table-wrap"><table><thead><tr><th>Title</th><th>Date</th><th style="text-align:right">Actions</th></tr></thead><tbody>'+config.news.map((n,i)=>'<tr><td><div class="item-name">'+esc(n.title)+'</div><div class="item-detail">'+esc(n.text)+'</div></td><td>'+esc(n.date||"—")+'</td><td><div class="row-actions"><button class="btn small" data-edit-news="'+i+'">Edit</button><button class="btn small danger" data-delete-news="'+i+'">Delete</button></div></td></tr>').join("")+'</tbody></table></div>')+'</section>';
    document.querySelector("#add-news").onclick=()=>openNews();document.querySelector("#first-news")?.addEventListener("click",()=>openNews());
    content().querySelectorAll("[data-edit-news]").forEach(b=>b.onclick=()=>openNews(Number(b.dataset.editNews)));
    content().querySelectorAll("[data-delete-news]").forEach(b=>b.onclick=()=>deleteNews(Number(b.dataset.deleteNews)));
  }
  function field(label,name,value="",opts={}){
    return '<label class="field '+(opts.full?"full":"")+'"><span>'+esc(label)+(opts.required?' <span aria-hidden="true">*</span>':'')+'</span>'+(opts.area?'<textarea name="'+name+'" rows="'+(opts.rows||5)+'" '+(opts.required?"required":"")+' placeholder="'+esc(opts.placeholder||"")+'">'+esc(value)+'</textarea>':'<input name="'+name+'" type="'+(opts.type||"text")+'" value="'+esc(value)+'" '+(opts.required?"required":"")+' placeholder="'+esc(opts.placeholder||"")+'" '+(opts.max?'maxlength="'+opts.max+'"':'')+'>')+(opts.hint?'<small>'+esc(opts.hint)+'</small>':'')+'</label>';
  }
  function linkRow(link={label:"",url:""}){
    return '<div class="link-row"><input class="link-label" aria-label="Link label" placeholder="e.g. Download on Google Drive" value="'+esc(link.label)+'"><input class="link-url" aria-label="Link URL" type="url" placeholder="https://..." value="'+esc(link.url)+'"><button class="remove" type="button" title="Remove link" aria-label="Remove link">'+icon("close")+'</button></div>';
  }
  function imageRow(label,value="",removable=false){
    const safeLabel=esc(label);
    return '<div class="upload-wrap"><div class="image-row '+(!removable?"single":"")+'"><input class="image-url" aria-label="'+safeLabel+' URL" value="'+esc(value)+'" placeholder="Image URL or upload a file"><label class="btn small upload-btn" tabindex="0" role="button">Upload<input class="image-file" type="file" accept="image/png,image/jpeg,image/webp,image/gif" aria-label="Upload '+safeLabel+'"></label>'+(removable?'<button type="button" class="remove" title="Remove image" aria-label="Remove image">'+icon("close")+'</button>':'')+'</div><img class="image-preview" alt="'+safeLabel+' preview" src="'+esc(value)+'"></div>';
  }
  function wireRows(scope){
    scope.querySelectorAll(".remove").forEach(b=>{if(!b.dataset.wired){b.dataset.wired="1";b.onclick=()=>b.closest(".link-row,.upload-wrap")?.remove();}});
    scope.querySelectorAll(".image-url").forEach(input=>{if(input.dataset.wired)return;input.dataset.wired="1";input.oninput=()=>{const img=input.closest(".upload-wrap").querySelector("img");if(/^(https?:\/\/|\/media\/|\/?assets\/)/i.test(input.value))img.src=input.value;else img.removeAttribute("src");};});
    scope.querySelectorAll(".image-preview").forEach(img=>{if(!img.dataset.wired){img.dataset.wired="1";img.addEventListener("error",()=>img.removeAttribute("src"));}});
    scope.querySelectorAll(".image-file").forEach(input=>{if(input.dataset.wired)return;input.dataset.wired="1";const label=input.closest("label");label.addEventListener("keydown",e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();input.click();}});input.addEventListener("change",async()=>{
      const file=input.files[0];if(!file)return;
      if(file.size>4*1024*1024){toast("Images must be 4 MB or smaller.",true);input.value="";return;}
      const row=input.closest(".upload-wrap"),url=row.querySelector(".image-url"),btn=label;
      const form=input.closest("form"),save=form?.querySelector('button[type="submit"]');input.disabled=true;if(save)save.disabled=true;btn.classList.add("uploading");btn.childNodes[0].textContent="Uploading…";
      try{const result=await api("/api/admin/image",{method:"POST",headers:{"Content-Type":file.type},body:file});url.value=result.url;url.dispatchEvent(new Event("input"));toast("Image uploaded.");}
      catch(e){toast(e.message,true);}finally{input.disabled=false;input.value="";btn.childNodes[0].textContent="Upload";btn.classList.remove("uploading");if(save)save.disabled=false;}
    });});
  }
  function appendLink(container){container.insertAdjacentHTML("beforeend",linkRow());wireRows(container);}
  function rowLinks(container){
    return [...container.querySelectorAll(".link-row")].map(r=>({label:r.querySelector(".link-label").value.trim(),url:r.querySelector(".link-url").value.trim()})).filter(l=>l.label||l.url);
  }
  function editor(title,subtitle,inner,submitLabel,onSubmit){
    dialog.innerHTML='<form class="editor-wrapper" id="editor-form"><div class="dialog-head"><div><h2 id="dialog-title">'+esc(title)+'</h2><p>'+esc(subtitle)+'</p></div><button type="button" class="close" data-close aria-label="Close editor">'+icon("close")+'</button></div><div class="editor-body">'+inner+'</div><div class="dialog-footer"><span class="form-error" role="alert"></span><button class="btn" type="button" data-close>Cancel</button><button type="submit" class="btn primary">'+esc(submitLabel)+'</button></div></form>';
    const f=dialog.querySelector("form");
    dialog.querySelectorAll("[data-close]").forEach(b=>b.onclick=()=>{if(!busy)dialog.close();});
    f.addEventListener("submit",async e=>{e.preventDefault();if(busy)return;const submit=f.querySelector('button[type="submit"]'),err=f.querySelector(".form-error");busy=true;submit.disabled=true;err.textContent="";const old=submit.textContent;submit.textContent="Saving…";try{await onSubmit(f);dialog.close();render();toast("Changes published.");}catch(error){err.textContent=error.message;toast(error.message,true);}finally{busy=false;submit.disabled=false;submit.textContent=old;}});
    wireRows(dialog);dialog.showModal();return f;
  }
  function slug(title){let s=title.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9]+/g,"-").replace(/^-+|-+$/g,"").slice(0,80)||"download";const base=s;let i=2;while(config.downloads.some(d=>d.id===s))s=base+"-"+i++;return s;}
  function openDownload(id){
    const old=id?config.downloads.find(d=>d.id===id):null;
    const d=old||{title:"",icon:"",mainImage:"",images:[],youtube:"",tags:[],links:[],description:""};
    const f=editor(old?"Edit download page":"New download page","Add your own files, project details and media.",'<section class="editor-section"><h3>Details</h3><div class="form-grid">'+field("Page title","title",d.title,{required:true,max:160,full:true})+field("Tags","tags",d.tags.join(", "),{full:true,hint:"Separate tags with commas. Use 1–3 relevant tags for a cleaner appearance."})+field("Description","description",d.description,{area:true,full:true,rows:5})+'</div></section><section class="editor-section"><h3>Media</h3><div class="form-grid"><div class="field" id="icon-row">Icon'+imageRow("Icon",d.icon)+'<small>Leave empty to use the default download icon.</small></div><div class="field" id="main-row">Main thumbnail'+imageRow("Main thumbnail",d.mainImage)+'</div>'+field("YouTube video","youtube",d.youtube,{full:true,placeholder:"YouTube link or video ID"})+'<div class="field full">Additional thumbnails<div id="gallery-list" class="gallery-list">'+d.images.map(v=>imageRow("Thumbnail",v,true)).join("")+'</div><button id="add-image" class="btn small" type="button">'+icon("add")+'Add image</button><small>Upload PNG, JPEG, GIF or WebP images up to 4 MB, or paste an image URL.</small></div></div></section><section class="editor-section"><h3>Download links</h3><div id="links-list" class="link-list">'+(d.links.length?d.links.map(linkRow).join(""):linkRow())+'</div><button type="button" id="add-link" class="btn small">'+icon("add")+'Add download link</button><label class="field-check"><input type="checkbox" name="ownership" '+(old?"checked":"")+'><span>I own these files or have permission to distribute them.</span></label></section>',"Save & publish",async form=>{
      const links=rowLinks(form.querySelector("#links-list"));if(links.some(l=>!l.label||!l.url))throw new Error("Fill in the label and URL for every download link.");
      if(links.length&&!form.elements.ownership.checked)throw new Error("Confirm that you own or have permission to distribute the linked files.");
      const title=form.elements.title.value.trim();
      const next={id:old?.id||slug(title),title,tags:form.elements.tags.value.split(",").map(t=>t.trim()).filter(Boolean),description:form.elements.description.value,
        icon:form.querySelector("#icon-row .image-url").value,mainImage:form.querySelector("#main-row .image-url").value,youtube:form.elements.youtube.value,
        images:[...form.querySelectorAll("#gallery-list .image-url")].map(i=>i.value).filter(Boolean),links};
      const c=structuredClone(config);if(old)c.downloads=c.downloads.map(x=>x.id===old.id?next:x);else c.downloads.unshift(next);await save(c);
    });
    f.querySelector("#add-link").onclick=()=>appendLink(f.querySelector("#links-list"));
    f.querySelector("#add-image").onclick=()=>{const box=f.querySelector("#gallery-list");box.insertAdjacentHTML("beforeend",imageRow("Thumbnail","",true));wireRows(box);};
  }
  function openNews(index){
    const old=Number.isInteger(index)?config.news[index]:null;
    const today=new Date();const localDate=today.getFullYear()+"-"+String(today.getMonth()+1).padStart(2,"0")+"-"+String(today.getDate()).padStart(2,"0");
    const n=old||{title:"",date:localDate,text:""};
    editor(old?"Edit news post":"New news post","Publish an announcement on Updates & News.",'<div class="form-grid">'+field("Title","title",n.title,{required:true,max:160,full:true})+field("Date","date",n.date,{type:"date",full:true})+field("Message","text",n.text,{area:true,full:true,rows:7,required:true})+'</div>',"Save & publish",async f=>{const next={title:f.elements.title.value,date:f.elements.date.value,text:f.elements.text.value};const c=structuredClone(config);if(old)c.news[index]=next;else c.news.unshift(next);await save(c);});
  }
  function deleteConfirm(title,description,action){
    dialog.innerHTML='<div class="editor-wrapper"><div class="dialog-head"><div><h2 id="dialog-title">'+esc(title)+'</h2></div><button class="close" id="cancel-x" aria-label="Close">'+icon("close")+'</button></div><div class="editor-body"><p>'+esc(description)+'</p><p class="form-error" role="alert"></p></div><div class="dialog-footer"><button class="btn" id="cancel-delete">Cancel</button><button class="btn danger" id="confirm-delete">Delete permanently</button></div></div>';
    dialog.querySelector("#cancel-x").onclick=dialog.querySelector("#cancel-delete").onclick=()=>{if(!busy)dialog.close();};
    dialog.querySelector("#confirm-delete").onclick=async e=>{if(busy)return;busy=true;e.target.disabled=true;try{await action();dialog.close();render();toast("Removed from the live website.");}catch(err){dialog.querySelector(".form-error").textContent=err.message;}finally{busy=false;e.target.disabled=false;}};
    dialog.showModal();
  }
  function deleteDownload(id){const d=config.downloads.find(x=>x.id===id);deleteConfirm("Delete download page?",'"'+d.title+'" will be removed from the website. Files on external hosts will not be deleted.',async()=>{const c=structuredClone(config);c.downloads=c.downloads.filter(x=>x.id!==id);await save(c);});}
  function deleteNews(i){deleteConfirm("Delete news post?",'"'+config.news[i].title+'" will be removed from Updates & News.',async()=>{const c=structuredClone(config);c.news.splice(i,1);await save(c);});}
  function renderSettings(){
    const c=config;
    content().innerHTML=pageTitle("Site Settings","Customize the public website and its About page.")+'<form id="settings-form"><section class="panel form-panel"><h2>Website identity</h2><div class="form-grid">'+field("Website title","siteTitle",c.siteTitle,{required:true,max:160,full:true})+field("Creator name","creatorName",c.creatorName,{max:100})+'<label class="field">Default theme<select name="defaultTheme"><option value="light">Light</option><option value="dark">Dark</option><option value="system">Follow device</option></select></label><label class="field full">Header color<div class="color-row"><input type="color" id="color-picker" aria-label="Header color picker" value="'+esc(c.headerColor)+'"><input name="headerColor" aria-label="Header color hex" required maxlength="7" value="'+esc(c.headerColor)+'" pattern="#[0-9A-Fa-f]{6}"></div></label><div id="header-preview" class="settings-preview field full"></div></div></section><section class="panel form-panel"><h2>About page</h2><div class="form-grid">'+field("About text","about",c.about,{area:true,full:true,rows:5})+'<div class="field full">Social media links<div id="social-list" class="link-list">'+c.socialLinks.map(linkRow).join("")+'</div><button class="btn small" type="button" id="add-social">'+icon("add")+'Add social link</button></div></div></section><div class="settings-actions"><span class="muted" id="settings-message">Changes are live after saving.</span><div class="action-row"><button class="btn" type="button" id="reset-settings">Reset</button><button type="submit" class="btn primary">Save settings</button></div></div></form>';
    const f=document.querySelector("#settings-form");f.elements.defaultTheme.value=c.defaultTheme;
    const prev=f.querySelector("#header-preview"), update=()=>{const color=f.elements.headerColor.value;prev.textContent=f.elements.siteTitle.value||"Website title";if(/^#[\da-f]{6}$/i.test(color)){prev.style.background=color;const x=color.slice(1).match(/../g).map(v=>parseInt(v,16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);prev.style.color=.2126*x[0]+.7152*x[1]+.0722*x[2]>.179?"#111827":"#ffffff";f.querySelector("#color-picker").value=color;}};
    f.querySelector("#color-picker").oninput=e=>{f.elements.headerColor.value=e.target.value;update();};f.elements.siteTitle.oninput=update;f.elements.headerColor.oninput=update;update();
    f.querySelector("#add-social").onclick=()=>appendLink(f.querySelector("#social-list"));f.querySelector("#reset-settings").onclick=renderSettings;wireRows(f);
    f.onsubmit=async e=>{e.preventDefault();if(busy)return;busy=true;const b=f.querySelector('button[type="submit"]');b.disabled=true;b.textContent="Saving…";try{const next=structuredClone(config);for(const k of ["siteTitle","creatorName","defaultTheme","headerColor","about"])next[k]=f.elements[k].value;next.socialLinks=rowLinks(f.querySelector("#social-list"));await save(next);renderSettings();toast("Site settings published.");}catch(e){f.querySelector("#settings-message").textContent=e.message;toast(e.message,true);}finally{busy=false;b.disabled=false;b.textContent="Save settings";}};
  }
  async function save(c){
    const result=await api("/api/admin/config",{method:"PUT",json:{config:c,revision}});
    config=result.config;revision=result.revision;
  }
  dialog.addEventListener("cancel",e=>{if(busy)e.preventDefault();});
  load();
})();
