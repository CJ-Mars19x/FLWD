import { createPasswordHash } from "../server/auth.mjs";
import { writeFile,readFile } from "node:fs/promises";
import { resolve } from "node:path";
import readline from "node:readline";

function hiddenPrompt(question){
  if(!process.stdin.isTTY || typeof process.stdin.setRawMode!=="function")throw new Error("Run this command directly in a local terminal.");
  return new Promise((resolve,reject)=>{
    process.stdout.write(question);let value="";
    const stdin=process.stdin;stdin.setEncoding("utf8");readline.emitKeypressEvents(stdin);stdin.setRawMode(true);stdin.resume();
    const cleanup=()=>{stdin.setRawMode(false);stdin.removeListener("keypress",key);stdin.pause();process.stdout.write("\n");};
    function key(str,info){
      if(info?.ctrl&&info.name==="c"){cleanup();reject(new Error("Cancelled."));return;}
      if(info?.name==="return"||info?.name==="enter"){cleanup();resolve(value);return;}
      if(info?.name==="backspace"){value=Array.from(value).slice(0,-1).join("");return;}
      if(str&&!info?.ctrl&&!info?.meta&&Buffer.byteLength(value+str)<=512)value+=str;
    }
    stdin.on("keypress",key);
  });
}
try{
 const password=await hiddenPrompt("Choose a new FLWD owner password (12+ characters, hidden): ");
 const confirmation=await hiddenPrompt("Confirm your owner password: ");
 if(password!==confirmation)throw new Error("Passwords do not match.");
 const hash=await createPasswordHash(password);
 const path=resolve(".env.local");let old="";
 try{old=await readFile(path,"utf8");}catch(e){if(e.code!=="ENOENT")throw e;}
 const retained=old.split(/\r?\n/).filter(line=>!/^\s*(?:export\s+)?FLWD_ADMIN_PASSWORD(?:_HASH)?\s*=/.test(line)).join("\n").trimEnd();
 await writeFile(path,(retained?retained+"\n":"")+"FLWD_ADMIN_PASSWORD_HASH='"+hash+"'\n",{mode:0o600});
 console.log("Saved the salted password hash to .env.local. Your plaintext password was not saved. For Vercel, copy only the hash value into a Secret named FLWD_ADMIN_PASSWORD_HASH (without the surrounding quotes). Never commit .env.local.");
}catch(e){console.error(e.message);process.exitCode=1;}
