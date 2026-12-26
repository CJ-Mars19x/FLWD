(async () => {
  "use strict";
  let config = window.FLWD_CONFIG || {}, configUnavailable = false;
  try {
    const response = await fetch("/api/config", {cache: "no-store"});
    if (!response.ok) throw new Error("Catalog unavailable");
    config = (await response.json()).config || config;
  } catch { configUnavailable = true; }
  const main = document.querySelector("#main");
  const root = document.documentElement;
  const demo = new URLSearchParams(location.search).get("preview") === "demo";
  const sampleDownloads = [{
    id: "example-project", title: "Example Project", icon: "",
    mainImage: "", images: [], youtube: "", tags: ["example", "demo"],
    links: [{label: "Download on Google Drive", url: ""}, {label: "Download on GitHub", url: ""}],
    description: "This is an example of a download page. Add your own project description, images, tags and external download links through your owner panel.\n\nExample download buttons are disabled because no actual files have been configured."
  }];
  const sampleNews = [{ title: "Example update", date: "2026-12-23", text: "This is where you can announce new releases, bug fixes and improvements to your projects." }];
  const arr = v => Array.isArray(v) ? v : [];
  const str = v => typeof v === "string" ? v : "";
  const esc = v => str(v).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const downloadList = (demo ? sampleDownloads : arr(config.downloads)).filter(d => d && str(d.id) && str(d.title));
  const news = (demo ? sampleNews : arr(config.news)).filter(n => n && str(n.title));
  const state = { search: "", tag: "", media: 0, playing: false };
  function safeURL(raw, relative = false) {
    if (!str(raw).trim()) return "";
    try {
      const u = new URL(raw, location.href);
      if (!["https:", "http:"].includes(u.protocol)) return "";
      if (!relative && !/^https?:\/\//i.test(raw.trim())) return "";
      return u.href;
    } catch { return ""; }
  }
  function youtubeID(raw) {
    const value = str(raw).trim();
    if (/^[\w-]{11}$/.test(value)) return value;
    try {
      const u = new URL(value), host = u.hostname.replace(/^www\./,"");
      let id = "";
      if (host === "youtu.be") id = u.pathname.split("/")[1];
      else if (["youtube.com","m.youtube.com","youtube-nocookie.com"].includes(host)) {
        id = u.searchParams.get("v") || (["embed","shorts","live"].includes(u.pathname.split("/")[1]) ? u.pathname.split("/")[2] : "");
      }
      return /^[\w-]{11}$/.test(id || "") ? id : "";
    } catch { return ""; }
  }
  function ytImage(id) { return "https://i.ytimg.com/vi/" + id + "/hqdefault.jpg"; }
  function renderImage(url, alt) {
    const u = safeURL(url, true);
    return u ? '<img src="' + esc(u) + '" alt="' + esc(alt) + '" loading="lazy" decoding="async">' : "";
  }
  const folder = '<div class="empty-art" aria-hidden="true"><span class="folder-icon"></span></div>';
  const newspaper = '<div class="empty-art" aria-hidden="true"><img class="news-icon" src="/assets/news-icon.png" alt=""></div>';
  const DEFAULT_DOWNLOAD_ICON = "/assets/download-icon.png";
  const brand = '<img class="brand-mark" src="/assets/FLWD-logo.png" alt="">';
  const TAG_PREVIEW_LIMIT = 3;
  const tagKey = t => t.trim().toLowerCase();
  function tags(d) {
    const seen = new Set();
    return arr(d.tags).filter(t => typeof t === "string").map(t => t.trim()).filter(t => {
      const key = tagKey(t);
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }
  function tagBadges(list) { return list.map(t => '<span class="tag">'+esc(t)+'</span>').join(""); }
  function tagMarkup(d, expandable = false) {
    const list = tags(d);
    if (!list.length) return "";
    const visible = list.slice(0,TAG_PREVIEW_LIMIT), extra = list.slice(TAG_PREVIEW_LIMIT);
    const count = extra.length && !expandable ? '<span class="tag tag-count">+'+extra.length+' more</span>' : "";
    const details = extra.length && expandable ? '<details class="extra-tags"><summary>'+extra.length+' more '+(extra.length===1?"tag":"tags")+'</summary><div class="tags">'+tagBadges(extra)+'</div></details>' : "";
    return '<div class="tags">'+tagBadges(visible)+count+'</div>'+details;
  }
  function itemIcon(d) { return '<span class="item-icon" aria-hidden="true">'+(renderImage(d.icon,"") || renderImage(DEFAULT_DOWNLOAD_ICON,""))+'</span>'; }
  function externalLink(label, url, cls = "secondary-button") {
    const u = safeURL(url);
    return u ? '<a class="'+cls+'" href="'+esc(u)+'" target="_blank" rel="noopener noreferrer">'+esc(label)+'</a>' : '<button type="button" class="'+cls+' disabled-link" disabled title="Link not configured">'+esc(label)+'</button>';
  }
  function exitDemoURL() { const u = new URL(location.href); u.searchParams.delete("preview"); u.hash = "downloads"; return u.href; }
  function enterDemoURL() { const u = new URL(location.href); u.searchParams.set("preview","demo"); u.hash="downloads"; return u.href; }
  function notice() { return demo ? '<div class="demo-notice"><span>Example preview — no real downloads are listed.</span><a href="'+esc(exitDemoURL())+'">Return to live site</a></div>' : ""; }
  function frame(content) { return '<div class="wrap">'+notice()+content+'</div>'; }
  function empty(title, desc = "", action = "", art = folder) {
    return '<div class="empty-state">'+art+'<h3>'+esc(title)+'</h3>'+ (desc ? '<p>'+esc(desc)+'</p>' : '')+action+'</div>';
  }
  function titleText() { return str(config.siteTitle) || "User's File Link Web Download"; }
  function hero() {
    return '<section class="hero"><div class="hero-copy"><p class="hero-kicker">File Link Web Download</p><h1>'+esc(titleText())+'</h1><p>Find files, projects and releases from '+esc(str(config.creatorName)&&config.creatorName!=="User"?config.creatorName:"this creator")+'.</p></div></section>';
  }
  function heading(title, subtitle) { return '<div class="page-heading"><h1>'+esc(title)+'</h1>'+(subtitle?'<p>'+esc(subtitle)+'</p>':'')+'</div>'; }
  function card(d) {
    const vid = youtubeID(d.youtube);
    const coverUrl = safeURL(d.mainImage, true) || (vid ? ytImage(vid) : "");
    return '<a class="download-card" href="#download/'+encodeURIComponent(d.id)+'" aria-label="View '+esc(d.title)+'"><div class="cover">'+folder+renderImage(coverUrl,d.title+' thumbnail')+(vid && !safeURL(d.mainImage,true)?'<span class="play-badge">▶ Video</span>':'')+'</div><div class="card-body"><div class="card-title">'+itemIcon(d)+'<h3>'+esc(d.title)+'</h3></div>'+tagMarkup(d)+(str(d.description)?'<p class="card-desc">'+esc(d.description)+'</p>':'')+'</div></a>';
  }
  function filtered() {
    const q = state.search.trim().toLowerCase();
    return downloadList.filter(d => (!state.tag || tags(d).some(t=>tagKey(t)===state.tag)) && (!q || [d.title,d.description,...tags(d)].map(str).join(" ").toLowerCase().includes(q)));
  }
  function updateCards() {
    const list = filtered(), results = document.querySelector("#results"), count = document.querySelector("#result-count");
    if (!results || !count) return;
    count.textContent = list.length+" download "+(list.length === 1 ? "page" : "pages");
    if (!downloadList.length) {
      results.innerHTML = empty("There are no Download Pages from this website","Check back when the creator publishes new files.", '<a class="secondary-button" href="'+esc(enterDemoURL())+'">Preview an example</a>');
    } else if (!list.length) {
      results.innerHTML = empty("No matching download pages","Try a different search or clear your filters.",'<button id="clear-search" class="secondary-button" type="button">Clear filters</button>');
      document.querySelector("#clear-search").addEventListener("click",() => { state.tag=""; state.search=""; renderDownloads(); document.querySelector("#search-input").focus();});
    } else results.innerHTML = '<div class="cards">'+list.map(card).join("")+'</div>';
    attachImages(results);
  }
  function attachImages(scope = document) {
    scope.querySelectorAll("img").forEach(img => {
      const fail = () => {
        const fallback = new URL(DEFAULT_DOWNLOAD_ICON, location.href).href;
        if (img.closest(".item-icon") && img.src !== fallback) {
          img.addEventListener("error", () => img.remove(), {once:true});
          img.src = fallback;
        } else img.remove();
      };
      if (img.complete && img.naturalWidth === 0) fail();
      else img.addEventListener("error",fail,{once:true});
    });
  }
  function renderDownloads() {
    const tagOptions = new Map();
    for (const t of downloadList.flatMap(tags)) if (!tagOptions.has(tagKey(t))) tagOptions.set(tagKey(t),t);
    const allTags = [...tagOptions].sort((a,b)=>a[1].localeCompare(b[1]));
    main.innerHTML = frame(hero()+'<section class="catalog" aria-labelledby="catalog-title"><div class="section-heading"><div><h2 id="catalog-title">Download Pages</h2><p id="result-count" aria-live="polite"></p></div><form class="search-form" id="search-form" role="search"><label class="search-wrap"><span class="search-icon" aria-hidden="true"></span><input id="search-input" class="search-field" type="search" placeholder="Search downloads..." aria-label="Search downloads" value="'+esc(state.search)+'"></label><button class="primary-button" type="submit">Search</button></form></div>' + (allTags.length?'<div class="filters"><label for="tag-filter">Filter by tag</label><select id="tag-filter" class="tag-select"><option value="">All tags</option>'+allTags.map(([key,label])=>'<option value="'+esc(key)+'"'+(state.tag===key?' selected':'')+'>'+esc(label)+'</option>').join("")+'</select></div>':'') + '<div id="results"></div></section>');
    const input = document.querySelector("#search-input");
    input.addEventListener("input",() => { state.search=input.value; updateCards(); });
    document.querySelector("#search-form").addEventListener("submit", e=>{e.preventDefault();state.search=input.value;updateCards();});
    const filter = document.querySelector("#tag-filter");
    filter?.addEventListener("change",()=>{state.tag=filter.value;updateCards();});
    updateCards();
  }
  function mediaFor(d) {
    const list = [], vid = youtubeID(d.youtube);
    if (vid) list.push({type:"video",id:vid,url:ytImage(vid),label:"YouTube video"});
    const seen = new Set();
    for (const [i,raw] of [d.mainImage,...arr(d.images)].entries()) {
      const u = safeURL(raw,true); if (!u || seen.has(u)) continue;
      seen.add(u); list.push({type:"image",url:u,label:i===0?"Main image":"Image "+i});
    }
    return list;
  }
  function renderMedia(list, title) {
    if (!list.length) return;
    const gallery = document.querySelector("#detail-gallery");
    const selected = list[state.media] || list[0];
    const feature = selected.type === "video" && state.playing ? '<iframe title="'+esc(title)+' YouTube video" src="https://www.youtube-nocookie.com/embed/'+selected.id+'?autoplay=1" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe>' : renderImage(selected.url,title+" — "+selected.label)+(selected.type==="video" ? '<button class="media-play" type="button">▶ Play video</button>':'');
    gallery.innerHTML = '<div class="media-feature">'+feature+'</div>'+(list.length>1?'<div class="media-thumbs" aria-label="Select media">'+list.map((m,i)=>'<button class="media-thumb" data-index="'+i+'" type="button" aria-label="'+esc(m.label)+'" aria-pressed="'+(i===state.media)+'">'+renderImage(m.url,m.label)+(m.type==="video"?'<span>▶ Video</span>':'')+'</button>').join("")+'</div>':'');
    gallery.querySelector(".media-play")?.addEventListener("click",()=>{state.playing=true;renderMedia(list,title);});
    gallery.querySelectorAll(".media-thumb").forEach(b=>b.addEventListener("click",()=>{state.media=Number(b.dataset.index);state.playing=false;renderMedia(list,title);gallery.querySelector('[data-index="'+state.media+'"]')?.focus();}));
    attachImages(gallery);
  }
  function renderDetail(id) {
    const d = downloadList.find(x=>x.id===id);
    if (!d) { main.innerHTML=frame(empty("Download page not found","This page may have been removed.",'<a class="secondary-button" href="#downloads">Back to downloads</a>')); return; }
    const media=mediaFor(d), links=arr(d.links).filter(l=>l && str(l.label));
    state.media=0;state.playing=false;
    main.innerHTML=frame('<div class="detail-nav"><a class="back" href="#downloads">‹ Back to Download Pages</a></div><div class="detail-layout '+(!media.length?'no-media':'')+'"><section id="detail-gallery" class="detail-gallery" aria-label="Project media"></section><section class="detail-panel"><div class="detail-title">'+itemIcon(d)+'<h1>'+esc(d.title)+'</h1></div>'+tagMarkup(d,true)+(links.length?'<div class="download-actions">'+links.map(l=>externalLink(l.label,l.url,"primary-button")).join("")+'</div>':'')+(links.some(l=>safeURL(l.url))?'<p class="external-note">Download links open the original hosting website in a new tab.</p>':'')+'</section></div>'+(str(d.description)?'<section class="description-panel"><h2>Description</h2><p class="prose">'+esc(d.description)+'</p></section>':''));
    renderMedia(media,d.title);attachImages(main);
  }
  function formattedDate(date) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(str(date))) return str(date);
    const d = new Date(date+"T12:00:00Z"); return isNaN(d.getTime()) ? date : new Intl.DateTimeFormat(undefined,{year:"numeric",month:"long",day:"numeric",timeZone:"UTC"}).format(d);
  }
  function renderNews() {
    main.innerHTML=frame(heading("Updates & News","Latest announcements and changes.")+(news.length?'<div class="news-list">'+news.map(n=>'<article class="news-item">'+(str(n.date)?'<time class="news-date" datetime="'+esc(n.date)+'">'+esc(formattedDate(n.date))+'</time>':'')+'<h2>'+esc(n.title)+'</h2>'+(str(n.text)?'<p class="prose">'+esc(n.text)+'</p>':'')+'</article>').join("")+'</div>':empty("There are no Updates & News messages from this website", "", "", newspaper)));
  }
  function renderAbout() {
    const socials=arr(config.socialLinks).filter(s=>s && str(s.label) && safeURL(s.url));
    main.innerHTML=frame(heading("About","")+'<section class="about-card">'+(str(config.about)?'<p class="prose">'+esc(config.about)+'</p>':'')+(socials.length?'<h2>Social Media Links</h2><div class="socials">'+socials.map(s=>externalLink(s.label,s.url)).join("")+'</div>':'')+'<div class="about-project"><div class="about-logo">'+brand+'<div><h2>File Link Web Download</h2><p>Open-source download hub</p></div></div><div class="button-row">'+externalLink("View on GitHub","https://github.com/CJ-Mars19x/FLWD")+'<a class="secondary-button" href="/flwd-source.zip" download>Download source code</a></div></div>'+'</section>');
  }
  function route(scroll = true) {
    if (configUnavailable && !demo && location.hash !== "#about") {
      main.innerHTML=frame(empty("Website content is temporarily unavailable","The server could not load the catalog. Try again in a moment.",'<button class="secondary-button" type="button" id="retry-catalog">Retry</button>',location.hash==="#news"?newspaper:folder));
      document.querySelector("#retry-catalog").onclick=()=>location.reload();
      return;
    }
    let hash = location.hash.slice(1);
    let section = hash.startsWith("download/") ? "downloads" : (["news","about"].includes(hash)?hash:"downloads");
    document.querySelectorAll("[data-nav]").forEach(a=>{if(a.dataset.nav===section)a.setAttribute("aria-current","page");else a.removeAttribute("aria-current");});
    if (hash.startsWith("download/")) {
      try { renderDetail(decodeURIComponent(hash.slice(9))); } catch { renderDetail(""); }
    } else if(section==="news") renderNews();
    else if(section==="about") renderAbout();
    else renderDownloads();
    if (scroll) { window.scrollTo(0,0); main.focus({preventScroll:true}); }
  }
  function storageGet() { try{return localStorage.getItem("flwd-theme");}catch{return null;} }
  function applyTheme(theme) {
    root.dataset.theme=theme;
    const toggle=document.querySelector("#theme-toggle"), dark=theme==="dark";
    toggle.setAttribute("aria-label", dark?"Switch to light mode":"Switch to dark mode");
    toggle.title=dark?"Switch to light mode":"Switch to dark mode";
    document.querySelector("#theme-label").textContent=dark?"Light mode":"Dark mode";
    document.querySelector("#theme-icon").src=dark?"/assets/sun-icon.png":"/assets/moon-icon.png";
  }
  const pref = storageGet(), initial = ["light","dark"].includes(pref)?pref : config.defaultTheme === "system" ? (matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light") : config.defaultTheme === "dark" ? "dark":"light";
  applyTheme(initial);
  document.querySelector("#theme-toggle").addEventListener("click",()=>{
    const next=root.dataset.theme==="dark"?"light":"dark";applyTheme(next);
    try{localStorage.setItem("flwd-theme",next);}catch{}
  });
  if (/^#[0-9a-fA-F]{6}$/.test(str(config.headerColor))) {
    const c=config.headerColor;
    root.style.setProperty("--hero",c);
    const values=c.slice(1).match(/../g).map(s=>parseInt(s,16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);
    const luminosity=.2126*values[0]+.7152*values[1]+.0722*values[2];
    root.style.setProperty("--hero-text",luminosity>.179?"#111827":"#ffffff");
  }
  document.title=titleText()+" | FLWD";
  addEventListener("hashchange",()=>route());
  route(false);
})();
