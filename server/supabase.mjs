import { DEFAULT_CONFIG, createHandler, json } from "./core.mjs";
import { parsePasswordHash, verifyPassword, SESSION_SECONDS, sessionKey, tokenPair, cookie } from "./auth.mjs";
const BUCKET = "flwd-images";
const TOKEN_DIGEST = /^[a-f0-9]{64}$/;
const CONF = new Set(["/api/config","/api/session","/api/login","/api/logout","/api/admin/config","/api/admin/image"]);
const REWRITES = Object.freeze({"config":"/api/config","session":"/api/session","login":"/api/login","logout":"/api/logout","admin-config":"/api/admin/config","admin-image":"/api/admin/image"});
function createSupabaseHandler({url,secretKey,passwordHash,fetcher=fetch}){
  let base;
  try{base=new URL(url);if(base.protocol!=="https:"||base.username||base.password||base.pathname!=="/"||base.search||base.hash)throw new Error();}
  catch{throw new Error("Set SUPABASE_URL to your HTTPS project URL.");}
  if(typeof secretKey!=="string"||(!secretKey.startsWith("sb_secret_")&&secretKey.split(".").length!==3))
    throw new Error("Set a server-side SUPABASE_SECRET_KEY or legacy SUPABASE_SERVICE_ROLE_KEY.");
  const credentials=parsePasswordHash(passwordHash);
  const headersFor=extra=>({
    apikey:secretKey,
    ...(secretKey.startsWith("sb_secret_")?{}:{Authorization:"Bearer "+secretKey}),
    ...extra
  });
  async function request(path,{method="GET",params,body,contentType="application/json",raw=false,prefer}={}){
    const endpoint=new URL(path,base);
    if(params)for(const [key,value] of Object.entries(params))endpoint.searchParams.set(key,value);
    const response=await fetcher(endpoint,{method,headers:headersFor({
      ...(body!==undefined?{"Content-Type":contentType}:{}),...(prefer?{Prefer:prefer}:{}),
      "Accept":"application/json"
    }),...(body!==undefined?{body:raw?body:JSON.stringify(body)}:{}),cache:"no-store",redirect:"error"});
    if(!response.ok){console.error("Supabase operation failed",method,path.replace(/\/[a-f0-9-]{36}\.[a-z]+$/,"/image"),response.status);throw new Error("Supabase request failed.");}
    if(response.status===204)return null;
    const text=await response.text();return text?JSON.parse(text):null;
  }
  const rpc=(name,body={})=>request("/rest/v1/rpc/"+name,{method:"POST",body});
  const removeSession=async key=>{
    if(TOKEN_DIGEST.test(key||""))await request("/rest/v1/flwd_sessions",{method:"DELETE",params:{token_hash:"eq."+key},prefer:"return=minimal"});
  };
  const adapter={
    mode:"password",
    async session(req){
      const key=sessionKey(req);
      if(!key)return {authorized:false,reason:"Sign in with the owner password."};
      const rows=await request("/rest/v1/flwd_sessions",{params:{select:"token_hash",token_hash:"eq."+key,credential_version:"eq."+credentials.version,expires_at:"gt."+new Date().toISOString(),limit:"1"}});
      return {authorized:rows?.length===1,reason:rows?.length===1?"":"Your owner session has expired. Sign in again."};
    },
    async login(req,input){
      const allowed=await rpc("flwd_take_login_attempt");
      if(allowed!==true)return json({error:"Too many login attempts. Try again in 15 minutes."},429);
      if(!await verifyPassword(input,credentials))return json({error:"Incorrect owner password."},401);
      const {token,digest}=tokenPair();
      await removeSession(sessionKey(req));
      await request("/rest/v1/flwd_sessions",{method:"POST",body:{
        token_hash:digest,credential_version:credentials.version,expires_at:new Date(Date.now()+SESSION_SECONDS*1000).toISOString()
      },prefer:"return=minimal"});
      return json({authorized:true},200,{"Set-Cookie":cookie(token,req,SESSION_SECONDS,true)});
    },
    async logout(req){
      await removeSession(sessionKey(req));
      return json({ok:true},200,{"Set-Cookie":cookie("",req,0,true)});
    },
    async getConfig(){
      const rows=await request("/rest/v1/flwd_catalog",{params:{select:"config,revision",id:"eq.1",limit:"1"}});
      return rows?.length?rows[0]:{config:structuredClone(DEFAULT_CONFIG),revision:0};
    },
    async saveConfig(config,revision){return rpc("flwd_save_config",{p_revision:revision,p_config:config});},
    async putImage(key,bytes,type){
      await request("/storage/v1/object/"+BUCKET+"/"+key,{method:"POST",body:bytes,raw:true,contentType:type});
      return new URL("/storage/v1/object/public/"+BUCKET+"/"+key,base).href;
    },
    async getImage(){return null;},
    async asset(){return new Response("Not found",{status:404});}
  };
  const handle=createHandler(adapter);
  return async function route(req){
    const incoming=new URL(req.url);
    if(!CONF.has(incoming.pathname)){
      // Vercel may pass the original request pathname or the rewrite destination.
      // Accept only the literal application routes above.
      if(!["/api/index","/api/index.js"].includes(incoming.pathname))return json({error:"Not found."},404);
      const path=REWRITES[incoming.searchParams.get("route")];
      if(!path)return json({error:"Not found."},404);
      incoming.pathname=path;incoming.search="";
      req=new Request(incoming,{method:req.method,headers:req.headers,signal:req.signal,...(!["GET","HEAD"].includes(req.method)?{body:req.body,duplex:"half"}:{})});
    }
    return handle(req);
  };
}
export {createSupabaseHandler};
