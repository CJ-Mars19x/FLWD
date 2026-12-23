import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {createSupabaseHandler} from "../server/supabase.mjs";
import {createPasswordHash,parsePasswordHash,verifyPassword} from "../server/auth.mjs";
import {PROJECT_GITHUB} from "../server/core.mjs";

function fakeSupabase(){
  const db={catalog:null,sessions:new Map(),attempts:0,files:new Map()};
  // Mock PostgREST and Storage at the HTTP boundary (no live hosting account needed).
  async function fetcher(url,options){
    const path=url.pathname,method=options.method,q=url.searchParams,h=new Headers(options.headers);
    assert.equal(h.get("apikey"),"sb_secret_test_fixture");
    assert.equal(h.get("authorization"),null);
    const respond=(v,status=200)=>new Response(v===null&&status===204?null:JSON.stringify(v),{status});
    if(path==="/rest/v1/rpc/flwd_take_login_attempt"){db.attempts++;return respond(db.attempts<=20);}
    if(path==="/rest/v1/rpc/flwd_save_config"){
      const {p_config,p_revision}=JSON.parse(options.body);
      if((db.catalog?.revision||0)!==p_revision)return respond(null);
      db.catalog={config:p_config,revision:p_revision+1};return respond(db.catalog);
    }
    if(path==="/rest/v1/flwd_catalog"){assert.equal(method,"GET");return respond(db.catalog?[db.catalog]:[]);}
    if(path==="/rest/v1/flwd_sessions"){
      if(method==="POST"){const value=JSON.parse(options.body);assert.match(value.token_hash,/^[a-f0-9]{64}$/);db.sessions.set(value.token_hash,value);return respond(null,204);}
      const key=q.get("token_hash").slice(3);
      if(method==="DELETE"){db.sessions.delete(key);return respond(null,204);}
      const row=db.sessions.get(key);
      return respond(row && row.credential_version===q.get("credential_version").slice(3) && Date.parse(row.expires_at)>Date.now()?[{token_hash:key}]:[]);
    }
    if(path.startsWith("/storage/v1/object/flwd-images/")){
      assert.equal(method,"POST");assert.equal(h.get("content-type"),"image/png");
      db.files.set(path,options.body);return respond({Key:path});
    }
    throw new Error("Unexpected mocked request route "+path);
  }
  return {db,fetcher};
}
test("scrypt password setup stores a salted hash only",async()=>{
  const p="test password for FLWD";
  const a=await createPasswordHash(p), b=await createPasswordHash(p);
  assert.notEqual(a,b);assert.ok(!a.includes(p));
  assert.equal(await verifyPassword(p,parsePasswordHash(a)),true);
  assert.equal(await verifyPassword("wrong",parsePasswordHash(a)),false);
  assert.throws(()=>parsePasswordHash(p));
});
test("online Supabase adapter: durable sessions, owner-only writes, locked GitHub and storage",async()=>{
  const {db,fetcher}=fakeSupabase(),password="test owner password only";
  const passwordHash=await createPasswordHash(password);
  const configOpts={url:"https://flwd-test.example",secretKey:"sb_secret_test_fixture",passwordHash,fetcher};
  const newInstance=()=>createSupabaseHandler(configOpts);
  const origin="https://flwd.example",server=newInstance();
  const request=(handler,path,method="GET",body,cookie="",override={})=>handler(new Request(origin+path,{method,headers:{origin,cookie,"x-flwd-request":"1","content-type":"application/json",...override},...(body!==undefined?{body:body instanceof Uint8Array?body:JSON.stringify(body)}:{})}));
  const initial=await (await request(server,"/api/config")).json();assert.equal(initial.config.github,PROJECT_GITHUB);
  assert.equal((await request(server,"/api/admin/config","PUT",initial)).status,401);
  assert.equal((await request(server,"/api/admin/image","POST",new Uint8Array(8),"",{"content-type":"image/png"})).status,401);
  assert.equal((await request(server,"/api/login","POST",{password},"",{origin:"https://evil.invalid"})).status,403);
  assert.equal((await request(server,"/api/login","POST",{password:"incorrect"})).status,401);
  const login=await request(server,"/api/index?route=login","POST",{password});
  assert.equal(login.status,200);
  const raw=login.headers.get("set-cookie");assert.match(raw,/HttpOnly/);assert.match(raw,/Secure/);assert.match(raw,/SameSite=Strict/);
  const cookie=raw.split(";")[0];assert.equal(db.sessions.size,1);
  assert.ok(![...db.sessions.keys()][0].includes(cookie.split("=")[1]));
  // Independent function invocation shares database-backed owner session.
  const another=newInstance();
  assert.equal((await (await request(another,"/api/session","GET",undefined,cookie)).json()).authorized,true);
  assert.equal((await request(another,"/api/admin/config","PUT",initial,cookie,{origin:"https://evil.invalid"})).status,403);
  const data={revision:0,config:{...initial.config,siteTitle:"A new FLWD site",github:"https://example.invalid/forged",extraSecret:"do not expose"}};
  const saved=await request(another,"/api/index?route=admin-config","PUT",data,cookie);assert.equal(saved.status,200);
  const savedBody=await saved.json();
  assert.equal(savedBody.config.github,PROJECT_GITHUB);assert.equal(savedBody.config.extraSecret,undefined);
  assert.equal((await request(server,"/api/admin/config","PUT",data,cookie)).status,409);
  assert.equal((await (await request(server,"/api/config")).json()).config.siteTitle,"A new FLWD site");
  const img=new Uint8Array(await readFile(new URL("../public/assets/FLWD-logo.png",import.meta.url)));
  const upload=await request(server,"/api/admin/image","POST",img,cookie,{"content-type":"image/png"});
  assert.equal(upload.status,201);const uploadBody=await upload.json();assert.match(uploadBody.url,/^https:\/\/flwd-test\.example\/storage\/v1\/object\/public\/flwd-images\/[a-f0-9-]+\.png$/);
  assert.equal(db.files.size,1);
  assert.equal((await request(server,"/api/admin/image","POST",new Uint8Array(5*1024*1024),cookie,{"content-type":"image/png"})).status,400);
  const rotation=createSupabaseHandler({...configOpts,passwordHash:await createPasswordHash("another test-only password")});
  assert.equal((await request(rotation,"/api/admin/config","GET",undefined,cookie)).status,401);
  assert.equal((await request(another,"/api/logout","POST",{},cookie)).status,200);
  assert.equal((await request(server,"/api/admin/config","GET",undefined,cookie)).status,401);
  db.attempts=20;assert.equal((await request(server,"/api/login","POST",{password})).status,429);
});
