const PROJECT_GITHUB = "https://github.com/CJ-Mars19x/FLWD";
const DEFAULT_CONFIG = Object.freeze({
  siteTitle: "User's File Link Web Download", creatorName: "User", headerColor: "#243a6e",
  defaultTheme: "light", about: "", github: PROJECT_GITHUB,
  socialLinks: [], downloads: [], news: []
});
const IMAGE_TYPES = {"image/png":"png", "image/jpeg":"jpg", "image/webp":"webp", "image/gif":"gif"};
const MAX_IMAGE = 4 * 1024 * 1024, MAX_JSON = 1024 * 1024;
const safeText = (v,n=1000) => typeof v === "string" ? v.trim().slice(0,n) : "";
const list = (v,max) => Array.isArray(v) ? v.slice(0,max) : [];
class InputError extends Error {}
const httpsURL = value => {
  const s=safeText(value,2048); if(!s) return "";
  try {const u=new URL(s); if(["http:","https:"].includes(u.protocol) && !u.username && !u.password) return u.href;}catch{}
  throw new InputError("Use a valid http:// or https:// link.");
};
const validMediaKey = key => /^[a-f\d-]{36}\.(png|jpg|webp|gif)$/.test(key);
function imageURL(value){
  const v=safeText(value,2048);if(!v)return "";
  if(v.startsWith("/media/") && validMediaKey(v.slice(7)))return v;
  if(/^\/?assets\/[\w./-]+$/.test(v) && !v.includes(".."))return v.startsWith("/")?v:"/"+v;
  return httpsURL(v);
}
function links(value,max=20){
  return list(value,max).map(x=>{
    if(!x || typeof x!=="object")throw new InputError("Each link needs a label and URL.");
    const label=safeText(x.label,100),url=httpsURL(x.url);
    if(!label||!url)throw new InputError("Each link needs a label and URL.");
    return {label,url};
  });
}
function validateConfig(value){
  if(!value || typeof value!=="object" || Array.isArray(value))throw new InputError("Invalid configuration.");
  const siteTitle=safeText(value.siteTitle,160); if(!siteTitle)throw new InputError("Website title is required.");
  const color=safeText(value.headerColor,7); if(!/^#[\da-f]{6}$/i.test(color))throw new InputError("Use a six-digit hex header color.");
  const ids=new Set();
  const downloads=list(value.downloads,300).map(d=>{
    if(!d || typeof d!=="object")throw new InputError("Invalid download page.");
    const title=safeText(d.title,160),id=safeText(d.id,100);
    if(!title || !/^[a-z0-9][a-z0-9-]{0,99}$/.test(id) || ids.has(id))throw new InputError("Each download needs a title and unique page ID (lowercase letters, numbers and hyphens).");
    ids.add(id);
    let youtube=safeText(d.youtube,2048);
    if(youtube && !/^[\w-]{11}$/.test(youtube)){
      youtube=httpsURL(youtube);
      const host=new URL(youtube).hostname.replace(/^www\./,"");
      if(!["youtube.com","m.youtube.com","youtu.be","youtube-nocookie.com"].includes(host))throw new InputError("Use a YouTube URL or video ID.");
    }
    return {id,title,icon:imageURL(d.icon),mainImage:imageURL(d.mainImage),
      images:list(d.images,30).map(imageURL).filter(Boolean),
      youtube,tags:[...new Set(list(d.tags,30).map(t=>safeText(t,40)).filter(Boolean))],
      links:links(d.links),description:safeText(d.description,30000)};
  });
  const news=list(value.news,300).map(n=>{
    if(!n || !safeText(n.title,160))throw new InputError("Every news message needs a title.");
    const date=safeText(n.date,10);
    if(date&&!/^\d{4}-\d{2}-\d{2}$/.test(date))throw new InputError("Use YYYY-MM-DD for news dates.");
    return {title:safeText(n.title,160),date,text:safeText(n.text,20000)};
  });
  return {siteTitle,creatorName:safeText(value.creatorName,100),headerColor:color,
    defaultTheme:["light","dark","system"].includes(value.defaultTheme)?value.defaultTheme:"light",
    about:safeText(value.about,30000),github:PROJECT_GITHUB,socialLinks:links(value.socialLinks),
    downloads,news};
}
function isImage(bytes,type){
  const b=bytes, ascii=(s,e)=>String.fromCharCode(...b.slice(s,e));
  if(type==="image/png")return b.length>=8&&[137,80,78,71,13,10,26,10].every((v,i)=>b[i]===v);
  if(type==="image/jpeg")return b.length>=3&&b[0]===255&&b[1]===216&&b[2]===255;
  if(type==="image/gif")return ["GIF87a","GIF89a"].includes(ascii(0,6));
  if(type==="image/webp")return b.length>=12&&ascii(0,4)==="RIFF"&&ascii(8,12)==="WEBP";
  return false;
}
const SEC_HEADERS = {
  "X-Content-Type-Options":"nosniff","Referrer-Policy":"strict-origin-when-cross-origin",
  "X-Frame-Options":"SAMEORIGIN","Permissions-Policy":"camera=(), microphone=(), geolocation=()"
};
function json(data,status=200,headers={}){
  return new Response(JSON.stringify(data),{status,headers:{...SEC_HEADERS,"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store",...headers}});
}
function sameOrigin(req){
  const origin=req.headers.get("origin");
  // All mutations must carry the same-site Origin and request header.
  return origin === new URL(req.url).origin && req.headers.get("x-flwd-request")==="1";
}
async function limitedBody(req,limit){
  if(Number(req.headers.get("content-length")||0)>limit)throw new InputError("Request is too large.");
  if(!req.body)return new Uint8Array();
  const reader=req.body.getReader(),chunks=[];let length=0;
  try{while(true){const {done,value}=await reader.read();if(done)break;length+=value.byteLength;if(length>limit){await reader.cancel();throw new InputError("Request is too large.");}chunks.push(value);}}
  finally{reader.releaseLock();}
  const bytes=new Uint8Array(length);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength;}return bytes;
}
async function readJSON(req){
  if(!req.headers.get("content-type")?.startsWith("application/json"))throw new InputError("Expected JSON.");
  const body=await limitedBody(req,MAX_JSON);
  try{return JSON.parse(new TextDecoder().decode(body));}catch{throw new InputError("Invalid JSON.");}
}
async function publicConfig(adapter){const state=await adapter.getConfig();return {revision:state.revision,config:validateConfig(state.config)};}
function createHandler(adapter){
  return async function handle(req){
    const path=new URL(req.url).pathname, method=req.method;
    try{
      if(path==="/api/config"&&method==="GET")return json(await publicConfig(adapter));
      if(path==="/api/session"&&method==="GET"){
        const session=await adapter.session(req);
        return json({authorized:!!session.authorized,mode:adapter.mode,reason:session.reason||""});
      }
      if(path==="/api/login"&&method==="POST"){
        if(!sameOrigin(req))return json({error:"Invalid request origin."},403);
        if(adapter.mode!=="password")return json({error:"Password authentication is unavailable."},405);
        const data=await readJSON(req);
        return adapter.login(req,typeof data.password==="string"?data.password:"");
      }
      if(path==="/api/logout"&&method==="POST"){
        if(!sameOrigin(req))return json({error:"Invalid request origin."},403);
        return adapter.logout ? adapter.logout(req) : json({ok:true});
      }
      if(path.startsWith("/api/admin/")){
        const auth=await adapter.session(req);
        if(!auth.authorized)return json({error:auth.reason||"Owner access is required."},401);
        if(method!=="GET"&&!sameOrigin(req))return json({error:"Invalid request origin."},403);
        if(path==="/api/admin/config"&&method==="GET")return json(await publicConfig(adapter));
        if(path==="/api/admin/config"&&method==="PUT"){
          const body=await readJSON(req),config=validateConfig(body.config);
          if(!Number.isInteger(body.revision)||body.revision<0)throw new InputError("Invalid revision.");
          const saved=await adapter.saveConfig(config,body.revision);
          if(!saved)return json({error:"Someone saved a newer revision. Reload the dashboard before editing again."},409);
          return json(saved);
        }
        if(path==="/api/admin/image"&&method==="POST"){
          const type=req.headers.get("content-type")?.split(";")[0]||"";
          if(!IMAGE_TYPES[type])throw new InputError("Upload a PNG, JPEG, GIF or WebP image.");
          const bytes=await limitedBody(req,MAX_IMAGE);
          if(!isImage(bytes,type))throw new InputError("The file does not match its image format.");
          const key=crypto.randomUUID()+"."+IMAGE_TYPES[type];
          const uploaded = await adapter.putImage(key,bytes,type);
          return json({url:uploaded || "/media/"+key},201);
        }
        return json({error:"Not found."},404);
      }
      if(path.startsWith("/media/")&&["GET","HEAD"].includes(method)){
        const key=path.slice(7);if(!validMediaKey(key))return new Response("Not found",{status:404});
        const img=await adapter.getImage(key);
        if(!img)return new Response("Not found",{status:404});
        return new Response(method==="HEAD"?null:img.body,{headers:{...SEC_HEADERS,"Content-Type":img.type,"Cache-Control":"public, max-age=31536000, immutable"}});
      }
      if(path.startsWith("/api/"))return json({error:"Not found."},404);
      if(!["GET","HEAD"].includes(method))return new Response("Method not allowed",{status:405});
      return await adapter.asset(path,method);
    }catch(e){
      if(e instanceof InputError)return json({error:e.message},400);
      console.error("FLWD request failed:",e?.name);
      return json({error:"The server could not complete the request. Try again."},500);
    }
  };
}
export {PROJECT_GITHUB,DEFAULT_CONFIG,IMAGE_TYPES,createHandler,json,SEC_HEADERS,validateConfig};
