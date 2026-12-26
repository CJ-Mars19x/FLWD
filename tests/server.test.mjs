import test from "node:test";
import assert from "node:assert/strict";
import {mkdtemp,rm,readFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {createPasswordHash} from "../server/auth.mjs";
import {createNodeServer} from "../server/node-server.mjs";

test("owner authentication, durable catalog, media, revision and origin checks",async()=>{
  const dir=await mkdtemp(join(tmpdir(),"flwd-test-"));
  const password="test-only-owner-passphrase";
  const passwordHash=await createPasswordHash(password);
  let server,origin;
  async function start(){
    server=await createNodeServer({passwordHash,dataDirectory:dir});
    await new Promise(r=>server.listen(0,"127.0.0.1",r));origin="http://127.0.0.1:"+server.address().port;
  }
  const request=(path,options={})=>fetch(origin+path,options);
  const authHeaders=(cookie,extra={})=>({cookie,origin,"x-flwd-request":"1","content-type":"application/json",...extra});
  try{
    await start();
    assert.equal((await request("/")).status,200);
    assert.equal((await request("/admin")).status,200);
    const adminScript=await (await request("/admin.js")).text();
    assert.doesNotMatch(adminScript,/FLWD source repository|locked-link|CJ-Mars19x\/FLWD/);
    const publicScript=await (await request("/app.js")).text();
    assert.match(adminScript,/DEFAULT_DOWNLOAD_ICON="\/assets\/download-icon\.png"/);
    assert.match(publicScript,/DEFAULT_DOWNLOAD_ICON = "\/assets\/download-icon\.png"/);
    assert.match(publicScript,/renderImage\(d\.icon,""\) \|\| renderImage\(DEFAULT_DOWNLOAD_ICON,""\)/);
    assert.match(adminScript,/d\.icon\|\|DEFAULT_DOWNLOAD_ICON/);
    assert.match(publicScript,/View on GitHub/);
    const defaultIcon=await request("/assets/download-icon.png");
    assert.equal(defaultIcon.status,200);
    assert.equal(defaultIcon.headers.get("content-type"),"image/png");
    const iconBytes=Buffer.from(await defaultIcon.arrayBuffer());
    assert.deepEqual(iconBytes,await readFile(new URL("../public/assets/download-icon.png",import.meta.url)));
    assert.deepEqual(iconBytes.subarray(0,8),Buffer.from([137,80,78,71,13,10,26,10]));
    assert.notDeepEqual(iconBytes,await readFile(new URL("../public/assets/FLWD-logo.png",import.meta.url)));
    assert.equal((await request("/assets/FLWD-logo.png")).status,200);
    for(const name of ["news-icon.png","moon-icon.png","sun-icon.png",...["download","news","settings","website","signout","add","close"].map(n=>"admin-"+n+"-icon.png")]){
      const response=await request("/assets/"+name);
      assert.equal(response.status,200);
      assert.equal(response.headers.get("content-type"),"image/png");
      const bytes=Buffer.from(await response.arrayBuffer());
      assert.deepEqual(bytes,await readFile(new URL("../public/assets/"+name,import.meta.url)));
      assert.deepEqual(bytes.subarray(0,8),Buffer.from([137,80,78,71,13,10,26,10]));
    }
    assert.match(publicScript,/https:\/\/github\.com\/CJ-Mars19x\/FLWD/);
    const initial=await (await request("/api/config")).json();
    assert.equal(initial.config.github,"https://github.com/CJ-Mars19x/FLWD");
    assert.equal(initial.revision,0);
    assert.equal((await request("/api/admin/config")).status,401);
    assert.equal((await request("/api/admin/config",{method:"PUT",headers:authHeaders(""),body:JSON.stringify(initial)})).status,401);
    assert.equal((await request("/api/admin/image",{method:"POST",headers:{origin,"x-flwd-request":"1","content-type":"image/png"},body:new Uint8Array(12)})).status,401);
    assert.equal((await request("/api/login",{method:"POST",headers:authHeaders(""),body:JSON.stringify({password:"incorrect"})})).status,401);
    const login=await request("/api/login",{method:"POST",headers:authHeaders(""),body:JSON.stringify({password})});
    assert.equal(login.status,200);
    const raw=login.headers.get("set-cookie");
    assert.match(raw,/HttpOnly/);assert.match(raw,/SameSite=Strict/);
    const cookie=raw.split(";")[0];
    assert.equal((await request("/api/admin/config",{headers:{cookie}})).status,200);
    assert.equal((await request("/api/session",{headers:{cookie}})).status,200);
    const data={config:{...initial.config,github:"https://example.invalid/replace-link",downloads:[{id:"test-release",title:"Test release",description:"Test only",tags:["example"],links:[{label:"Download",url:"https://example.com/owned-file"}],icon:"",mainImage:"",images:[],youtube:""}],news:[{title:"Test announcement",date:"2026-12-23",text:"Test"}]},revision:0};
    assert.equal((await request("/api/admin/config",{method:"PUT",headers:authHeaders(cookie,{origin:"https://untrusted.invalid"}),body:JSON.stringify(data)})).status,403);
    const bad=structuredClone(data);bad.config.downloads[0].links[0].url="javascript:alert(1)";
    assert.equal((await request("/api/admin/config",{method:"PUT",headers:authHeaders(cookie),body:JSON.stringify(bad)})).status,400);
    const saved=await request("/api/admin/config",{method:"PUT",headers:authHeaders(cookie),body:JSON.stringify(data)});
    assert.equal(saved.status,200);const saveBody=await saved.json();assert.equal(saveBody.revision,1);assert.equal(saveBody.config.github,initial.config.github);
    assert.equal((await request("/api/admin/config",{method:"PUT",headers:authHeaders(cookie),body:JSON.stringify(data)})).status,409);
    assert.equal((await (await request("/api/config")).json()).config.downloads[0].title,"Test release");
    const image=await readFile(new URL("../public/assets/FLWD-logo.png",import.meta.url));
    const upload=await request("/api/admin/image",{method:"POST",headers:authHeaders(cookie,{"content-type":"image/png"}),body:image});
    assert.equal(upload.status,201);const {url}=await upload.json();
    const served=await request(url);assert.equal(served.status,200);assert.equal(served.headers.get("content-type"),"image/png");assert.deepEqual(Buffer.from(await served.arrayBuffer()),image);
    assert.equal((await request("/api/admin/image",{method:"POST",headers:authHeaders(cookie,{"content-type":"image/png"}),body:"not an image"})).status,400);
    const loggedOut=await request("/api/logout",{method:"POST",headers:authHeaders(cookie),body:"{}"});assert.equal(loggedOut.status,200);
    assert.equal((await request("/api/admin/config",{headers:{cookie}})).status,401);
    await new Promise(r=>server.close(r));await start();
    assert.equal((await (await request("/api/config")).json()).config.downloads[0].title,"Test release");
    assert.equal((await request(url)).status,200);
  }finally{if(server?.listening)await new Promise(r=>server.close(r));await rm(dir,{recursive:true,force:true});}
});
