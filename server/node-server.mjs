import http from "node:http";
import { randomBytes, webcrypto } from "node:crypto";
import { readFile, writeFile, mkdir, rename, stat } from "node:fs/promises";
import { resolve, extname, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { Readable } from "node:stream";
import { DEFAULT_CONFIG, createHandler, json, SEC_HEADERS } from "./core.mjs";
import {parsePasswordHash,verifyPassword,SESSION_SECONDS,sessionKey,tokenPair,cookie} from "./auth.mjs";
if (!globalThis.crypto) globalThis.crypto=webcrypto;
const ROOT=resolve(dirname(fileURLToPath(import.meta.url)),"..");
const MIME={".html":"text/html; charset=utf-8",".css":"text/css; charset=utf-8",".js":"text/javascript; charset=utf-8",".png":"image/png",".jpg":"image/jpeg",".gif":"image/gif",".webp":"image/webp",".zip":"application/zip"};
const PATHS=new Map([["/","index.html"],["/index.html","index.html"],["/admin","admin.html"],["/admin/","admin.html"],["/app.js","app.js"],["/config.js","config.js"],["/styles.css","styles.css"],["/admin.js","admin.js"],["/admin.css","admin.css"],["/assets/FLWD-logo.png","assets/FLWD-logo.png"],["/flwd-source.zip","flwd-source.zip"]]);
export async function createNodeServer({passwordHash,dataDirectory=resolve(ROOT,"data"),origin="",preview=false}={}){
  const credentials=parsePasswordHash(passwordHash);
  if(origin&&(!/^https?:\/\//.test(origin)||new URL(origin).origin!==origin))throw new Error("FLWD_ORIGIN must be an origin such as https://downloads.example.com (no trailing slash).");
  const data=resolve(dataDirectory),media=resolve(data,"media"),statePath=resolve(data,"config.json");
  await mkdir(media,{recursive:true,mode:0o700});
  
  let state;
  try{state=JSON.parse(await readFile(statePath,"utf8"));if(!state?.config||!Number.isInteger(state.revision))throw new Error("Invalid stored state.");}
  catch(e){if(e.code!=="ENOENT")throw e;state={config:structuredClone(DEFAULT_CONFIG),revision:0};}
  const sessions=new Map(),attempts=new Map();
  let saveQueue=Promise.resolve();

  const adapter={
    mode:"password",
    async session(req){const key=sessionKey(req),expires=sessions.get(key);if(expires&&expires>Date.now())return {authorized:true};if(expires)sessions.delete(key);return {authorized:false,reason:"Sign in with the owner password."};},
    async login(req,input){
      const client=req.headers.get("x-flwd-client")||"local";
      const now=Date.now();
      for(const [key,a] of attempts)if(now-a.start>900000)attempts.delete(key);
      for(const [key,expires] of sessions)if(expires<now)sessions.delete(key);
      const local=attempts.get(client)||{start:now,count:0};
      const global=attempts.get("*")||{start:now,count:0};
      if(local.count>=8||global.count>=40)return json({error:"Too many login attempts. Try again in 15 minutes."},429);
      local.count++;global.count++;attempts.set(client,local);attempts.set("*",global);
      if(!await verifyPassword(input,credentials))return json({error:"Incorrect owner password."},401);
      attempts.delete(client);const {token,digest}=tokenPair();sessions.delete(sessionKey(req));
      sessions.set(digest,now+SESSION_SECONDS*1000);
      return json({authorized:true},200,{"Set-Cookie":cookie(token,req,SESSION_SECONDS)});
    },
    async logout(req){sessions.delete(sessionKey(req));return json({ok:true},200,{"Set-Cookie":cookie("",req,0)});},
    async getConfig(){return structuredClone(state);},
    async saveConfig(config,revision){
      const task=saveQueue.then(async()=>{
        if(state.revision!==revision)return null;
        const next={config,revision:revision+1},tmp=statePath+"."+randomBytes(8).toString("hex")+".tmp";
        await writeFile(tmp,JSON.stringify(next,null,2),{mode:0o600,flag:"wx"});await rename(tmp,statePath);state=next;return structuredClone(next);
      });
      saveQueue=task.catch(()=>{});return task;
    },
    async putImage(key,bytes){await writeFile(resolve(media,key),bytes,{mode:0o600,flag:"wx"});},
    async getImage(key){try{return {body:new Uint8Array(await readFile(resolve(media,key))),type:MIME[extname(key)]};}catch(e){if(e.code==="ENOENT")return null;throw e;}},
    async asset(path,method){
      const relative=PATHS.get(path)||(/^\/assets\/[\w./-]+$/.test(path)&&!path.includes("..")?path.slice(1):"");
      if(!relative)return new Response("Not found",{status:404});
      const file=resolve(ROOT,"public",relative);
      try{
        const body=method==="HEAD"?null:new Uint8Array(await readFile(file));
        if(method==="HEAD")await stat(file);
        return new Response(body,{headers:{...SEC_HEADERS,"Content-Type":MIME[extname(relative)]||"application/octet-stream","Cache-Control":"no-cache",...(relative.endsWith(".zip")?{"Content-Disposition":"attachment; filename=flwd-source.zip"}:{}),"Content-Security-Policy":"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' https: http: data:; frame-src https://www.youtube-nocookie.com; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'"}});
      }catch(e){if(e.code==="ENOENT"||e.code==="EISDIR")return new Response("Not found",{status:404});throw e;}
    }
  };
  const handle=createHandler(adapter);
  return http.createServer(async(req,res)=>{
    try{
      const base=origin||("http://"+(req.headers.host||"localhost"));
      const url=new URL(req.url,base);
      if(url.origin!==new URL(base).origin){res.writeHead(400);res.end("Bad request");return;}
      const headers=new Headers();
      for(const [k,v] of Object.entries(req.headers))if(v!==undefined && k!=="x-flwd-client")headers.set(k,Array.isArray(v)?v.join(", "):v);
      headers.set("x-flwd-client",req.socket.remoteAddress||"local");
      const init={method:req.method,headers};
      if(!["GET","HEAD"].includes(req.method)){init.body=Readable.toWeb(req);init.duplex="half";}
      const response=await handle(new Request(url,init));
      res.statusCode=response.status;
      for(const [k,v] of response.headers.entries())res.setHeader(k,v);
      if(!response.body){res.end();return;}
      Readable.fromWeb(response.body).pipe(res);
    }catch{if(!res.headersSent)res.writeHead(500);res.end("Server error");}
  });
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  const preview=process.argv.includes("--preview");
  // Both local modes require a generated password hash.
  const passwordHash=process.env.FLWD_ADMIN_PASSWORD_HASH;
  const host=preview?"127.0.0.1":(process.env.FLWD_HOST||"127.0.0.1");
  const portArg=process.argv.indexOf("--port");
  const port=Number(portArg>=0?process.argv[portArg+1]:(process.env.PORT||4173));
  try{
    const server=await createNodeServer({passwordHash,dataDirectory:process.env.FLWD_DATA_DIR||resolve(ROOT,preview?"data/preview":"data"),origin:process.env.FLWD_ORIGIN||"",preview});
    server.listen(port,host,()=>console.log("FLWD listening on http://"+host+":"+port+(preview?" (local preview only)":"")));
  }catch(e){console.error(e.message);process.exit(1);}
}
