import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import vm from "node:vm";

const script=await readFile(new URL("../public/app.js",import.meta.url),"utf8");
const index=await readFile(new URL("../public/index.html",import.meta.url),"utf8");
const admin=await readFile(new URL("../public/admin.js",import.meta.url),"utf8");

function mockElement(){
  return {innerHTML:"",textContent:"",src:"",title:"",dataset:{},attrs:{},handlers:{},style:{setProperty(){}},
    setAttribute(name,value){this.attrs[name]=value;},
    removeAttribute(name){delete this.attrs[name];},addEventListener(name,fn){this.handlers[name]=fn;},
    querySelectorAll(){return [];},focus(){}};
}
async function loadPublicPage({hash="#news",defaultTheme="light",saved=null,news=[],downloads=[],offline=false}={}){
  const ids=Object.fromEntries(["#main","#theme-toggle","#theme-label","#theme-icon","#search-input","#search-form","#results","#result-count","#retry-catalog","#tag-filter","#clear-search"].map(id=>[id,mockElement()]));
  const root=mockElement(), location={hash,href:"http://localhost:4173/"+hash,reload(){}}, window={FLWD_CONFIG:{},scrollTo(){}}, listeners={};
  const storage=new Map(saved?[["flwd-theme",saved]]:[]);
  const config={siteTitle:"FLWD test",creatorName:"User",defaultTheme,downloads,news};
  const context={document:{documentElement:root,querySelector:id=>ids[id],querySelectorAll:()=>[],title:""},
    window,location,URL,URLSearchParams,localStorage:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v)},
    matchMedia:()=>({matches:false}),fetch:async()=>({ok:!offline,json:async()=>({config})}),addEventListener:(event,fn)=>{listeners[event]=fn;}};
  await vm.runInNewContext(script,context);
  return {ids,root,storage,navigate(hash){location.hash=hash;location.href="http://localhost:4173/"+hash;listeners.hashchange();}};
}

test("news uses a newspaper; download pages keep their folder artwork",async()=>{
  const {ids,navigate}=await loadPublicPage();
  assert.match(ids["#main"].innerHTML,/class="news-icon" src="\/assets\/news-icon\.png"/);
  assert.doesNotMatch(ids["#main"].innerHTML,/folder-icon/);
  navigate("#downloads");
  assert.match(ids["#results"].innerHTML,/folder-icon/);
  assert.doesNotMatch(ids["#results"].innerHTML,/news-icon/);
  const existing=await loadPublicPage({news:[{title:"Release",text:"Version update"}]});
  assert.match(existing.ids["#main"].innerHTML,/Release/);
  assert.doesNotMatch(existing.ids["#main"].innerHTML,/class="empty-state"/);
  const unavailable=await loadPublicPage({offline:true});
  assert.match(unavailable.ids["#main"].innerHTML,/news-icon\.png/);
  assert.match(admin,/icon\(k==="downloads"\?"download":k\)/);
  assert.match(admin,/news-icon\.png/);
});

test("theme button uses the correct accessible label and PNG in both modes and remembers choice",async()=>{
  assert.match(index,/<img id="theme-icon" src="\/assets\/moon-icon\.png"[^>]*alt=""/);
  const {ids,root,storage}=await loadPublicPage();
  const toggle=ids["#theme-toggle"];
  assert.equal(root.dataset.theme,"light");
  assert.equal(ids["#theme-icon"].src,"/assets/moon-icon.png");
  assert.equal(ids["#theme-label"].textContent,"Dark mode");
  assert.equal(toggle.attrs["aria-label"],"Switch to dark mode");
  toggle.handlers.click();
  assert.equal(root.dataset.theme,"dark");
  assert.equal(ids["#theme-icon"].src,"/assets/sun-icon.png");
  assert.equal(ids["#theme-label"].textContent,"Light mode");
  assert.equal(toggle.attrs["aria-label"],"Switch to light mode");
  assert.equal(storage.get("flwd-theme"),"dark");
  const remembered=await loadPublicPage({saved:"dark"});
  assert.equal(remembered.root.dataset.theme,"dark");
  assert.equal(remembered.ids["#theme-icon"].src,"/assets/sun-icon.png");
  toggle.handlers.click();
  assert.equal(root.dataset.theme,"light");
  assert.equal(ids["#theme-icon"].src,"/assets/moon-icon.png");
  assert.equal(storage.get("flwd-theme"),"light");
});

async function loadOwnerPanel(downloads=[]){
  const nodes=new Map();
  const node=selector=>{
    if(!nodes.has(selector)){
      const e=mockElement();
      e.querySelector=node;
      e.classList={toggle(){}};
      e.showModal=()=>{e.open=true;};
      e.close=()=>{e.open=false;};
      nodes.set(selector,e);
    }
    return nodes.get(selector);
  };
  const tabs=["downloads","news","settings"].map(tab=>({...mockElement(),dataset:{tab},classList:{toggle(){}}}));
  const app=node("#app"),dialog=node("#editor");
  app.querySelectorAll=selector=>selector==="[data-tab]"?tabs:[];
  const config={downloads,news:[],siteTitle:"FLWD test",creatorName:"",defaultTheme:"light",headerColor:"#3553a5",about:"",socialLinks:[]};
  await vm.runInNewContext(admin,{document:{querySelector:node},Headers,fetch:async path=>({ok:true,json:async()=>path==="/api/session"?{authorized:true}:{config,revision:0}}),setTimeout,clearTimeout});
  await new Promise(resolve=>setImmediate(resolve));
  return {app,dialog,node,tabs};
}

test("owner panel renders PNG navigation, empty states, and editor actions",async()=>{
  const {app,dialog,node,tabs}=await loadOwnerPanel();
  for(const name of ["download","news","settings","website","signout"]){
    assert.match(app.innerHTML,new RegExp('src="/assets/admin-'+name+'-icon\\.png" alt="" aria-hidden="true"'));
  }
  assert.match(node("#download-results").innerHTML,/admin-download-icon\.png/);
  assert.match(node("#content-body").innerHTML,/admin-add-icon\.png/);
  // Add download and verify the actual rendered editor markup.
  node("#add-download").onclick();
  assert.equal(dialog.open,true);
  assert.match(dialog.innerHTML,/aria-label="Close editor"><img[^>]+admin-close-icon\.png/);
  assert.match(dialog.innerHTML,/aria-label="Remove link"><img[^>]+admin-close-icon\.png/);
  assert.match(dialog.innerHTML,/admin-add-icon\.png/);
  tabs[1].handlers.click();
  assert.match(node("#content-body").innerHTML,/news-icon\.png/);
  assert.match(node("#content-body").innerHTML,/admin-add-icon\.png/);
  node("#add-news").onclick();
  assert.match(dialog.innerHTML,/admin-close-icon\.png/);
  assert.doesNotMatch(admin,/[↓⚙⌂⏻×]|>\+ Add/);
});

const manyTags=["Games","Free","Windows","Linux","Version 3","games"," Linux ","<Tools>"];
const downloadWithTags={id:"example",title:"Example app",description:"One example",tags:manyTags,links:[],images:[],icon:"",mainImage:"",youtube:""};
const otherDownload={...downloadWithTags,id:"another",title:"Another app",tags:["GAMES","Other"]};
test("compact tags remain searchable and filterable without losing stored tags",async()=>{
  const {ids,navigate}=await loadPublicPage({hash:"#downloads",downloads:[downloadWithTags,otherDownload]});
  const main=ids["#main"],results=ids["#results"],filter=ids["#tag-filter"],input=ids["#search-input"];
  assert.match(main.innerHTML,/<label for="tag-filter">Filter by tag<\/label><select/);
  assert.equal((main.innerHTML.match(/value="games"/g)||[]).length,1);
  assert.match(main.innerHTML,/<option value="linux">Linux<\/option>/);
  assert.match(main.innerHTML,/&lt;Tools&gt;/);
  assert.match(results.innerHTML,/<span class="tag tag-count">\+3 more<\/span>/);
  assert.doesNotMatch(results.innerHTML,/<span class="tag">Linux<\/span>/);
  filter.value="linux";filter.handlers.change();
  assert.match(results.innerHTML,/Example app/);
  assert.doesNotMatch(results.innerHTML,/Another app/);
  filter.value="games";filter.handlers.change();
  assert.match(results.innerHTML,/Another app/);
  input.value="Version 3";input.handlers.input();
  assert.match(results.innerHTML,/Example app/);
  assert.doesNotMatch(results.innerHTML,/Another app/);
  input.value="nonexistent";input.handlers.input();
  assert.match(results.innerHTML,/No matching download pages/);
  ids["#clear-search"].handlers.click();
  assert.match(results.innerHTML,/Example app/);
  assert.match(results.innerHTML,/Another app/);
  assert.doesNotMatch(main.innerHTML,/ selected>/);
  navigate("#download/example");
  assert.match(main.innerHTML,/<details class="extra-tags"><summary>3 more tags<\/summary>/);
  assert.match(main.innerHTML,/<span class="tag">Linux<\/span>/);
  assert.match(main.innerHTML,/<span class="tag">&lt;Tools&gt;<\/span>/);
  assert.equal((main.innerHTML.match(/<span class="tag">Games<\/span>/g)||[]).length,1);
  assert.equal(downloadWithTags.tags.length,8);
});

test("owner table collapses additional tags but retains all tag search and editor input",async()=>{
  const {node,dialog}=await loadOwnerPanel([downloadWithTags,otherDownload]);
  const results=node("#download-results");
  assert.match(results.innerHTML,/<details class="extra-tags"><summary>3 more tags<\/summary>/);
  assert.match(results.innerHTML,/<span class="tag">&lt;Tools&gt;<\/span>/);
  node("#search-downloads").oninput({target:{value:"Version 3"}});
  assert.match(results.innerHTML,/Example app/);
  assert.doesNotMatch(results.innerHTML,/Another app/);
  // Capture an edit handler like the buttons rendered by the real table.
  const edit={dataset:{edit:"example"}};
  const originalQuery=results.querySelectorAll;
  results.querySelectorAll=selector=>selector==="[data-edit]"?[edit]:originalQuery(selector);
  node("#search-downloads").oninput({target:{value:""}});
  edit.onclick();
  assert.match(dialog.innerHTML,/name="tags" type="text" value="Games, Free, Windows, Linux, Version 3, games,  Linux , &lt;Tools&gt;"/);
  assert.match(dialog.innerHTML,/Use 1–3 relevant tags/);
  assert.equal(downloadWithTags.tags.length,8);
});
