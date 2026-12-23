import { randomBytes, scrypt, timingSafeEqual, createHash } from "node:crypto";
import { promisify } from "node:util";
const derive=promisify(scrypt);
const PARAMS={N:32768,r:8,p:3,maxmem:64*1024*1024};
const PREFIX="scrypt$32768$8$3$";
const TOKEN=/^[A-Za-z0-9_-]{43}$/;
const hash=v=>createHash("sha256").update(v).digest("hex");
function parsePasswordHash(value) {
  if (typeof value!=="string" || !value.startsWith(PREFIX)) throw new Error("Set FLWD_ADMIN_PASSWORD_HASH using npm run setup:password.");
  const parts=value.split("$");
  if(parts.length!==6 || !/^[a-f0-9]{32}$/.test(parts[4]) || !/^[a-f0-9]{64}$/.test(parts[5])) throw new Error("Invalid FLWD_ADMIN_PASSWORD_HASH. Generate it with npm run setup:password.");
  return {salt:Buffer.from(parts[4],"hex"),digest:Buffer.from(parts[5],"hex"),version:hash(value)};
}
async function createPasswordHash(password) {
  if(typeof password!=="string" || password.length<12 || Buffer.byteLength(password)>512) throw new Error("Choose a unique password of 12 or more characters (up to 512 UTF-8 bytes).");
  const salt=randomBytes(16), digest=await derive(password,salt,32,PARAMS);
  return PREFIX+salt.toString("hex")+"$"+digest.toString("hex");
}
async function verifyPassword(password,credentials) {
  if(typeof password!=="string" || Buffer.byteLength(password)>512)return false;
  const candidate=await derive(password,credentials.salt,32,PARAMS);
  return timingSafeEqual(credentials.digest,candidate);
}
const SESSION_SECONDS=8*60*60;
const COOKIE_NAME="flwd_session";
const sessionToken=req=>req.headers.get("cookie")?.split(";").map(s=>s.trim()).find(s=>s.startsWith(COOKIE_NAME+"="))?.slice(COOKIE_NAME.length+1)||"";
const sessionKey=req=>{const v=sessionToken(req);return TOKEN.test(v)?hash(v):null;};
const tokenPair=()=>{const token=randomBytes(32).toString("base64url");return {token,digest:hash(token)};};
const cookie=(token,req,age,secure=false)=>COOKIE_NAME+"="+token+"; Path=/; HttpOnly; SameSite=Strict; Max-Age="+age+((secure||new URL(req.url).protocol==="https:")?"; Secure":"");
export {parsePasswordHash,createPasswordHash,verifyPassword,SESSION_SECONDS,sessionKey,tokenPair,cookie};
