// Test-only Chromium DevTools pipe client. Uses a separate profile, never a user's browser.
import {spawn} from 'node:child_process';
import {mkdir} from 'node:fs/promises';
import path from 'node:path';
export async function launchChromium({profile,executable=process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',args=[]}={}){
 await mkdir(profile,{recursive:true});
 const child=spawn(executable,['--headless=new','--remote-debugging-pipe','--no-first-run','--no-default-browser-check',`--user-data-dir=${path.resolve(profile)}`,'--window-size=1440,1000','--mute-audio',...args],{stdio:['ignore','ignore','pipe','pipe','pipe'],windowsHide:true});
 let next=0,buffer='',stderr='';const pending=new Map(),listeners=new Set();
 child.stderr.on('data',chunk=>{stderr=(stderr+chunk).slice(-6000);});
 child.stdio[4].on('data',chunk=>{buffer+=chunk.toString();let end;while((end=buffer.indexOf('\0'))>=0){const json=buffer.slice(0,end);buffer=buffer.slice(end+1);if(!json)continue;const message=JSON.parse(json);if(message.id){const task=pending.get(message.id);if(task){pending.delete(message.id);clearTimeout(task.timer);message.error?task.reject(Error(JSON.stringify(message.error))):task.resolve(message.result);}}else for(const fn of listeners)fn(message);}});
 const fail=error=>{for(const task of pending.values()){clearTimeout(task.timer);task.reject(error);}pending.clear();};child.on('error',fail);child.on('exit',code=>fail(Error(`Chromium closed (${code}): ${stderr}`)));
 function send(method,params={},sessionId){return new Promise((resolve,reject)=>{const id=++next,timer=setTimeout(()=>{pending.delete(id);reject(Error(`CDP timeout: ${method}\n${stderr}`));},30000);pending.set(id,{resolve,reject,timer});child.stdio[3].write(JSON.stringify({id,method,params,...(sessionId?{sessionId}:{})})+'\0');});}
 let version;try{version=await send('Browser.getVersion');}catch(error){child.kill();throw error;}
 return {send,version,on(fn){listeners.add(fn);return ()=>listeners.delete(fn);},async close(){try{await send('Browser.close');}catch{}if(child.exitCode===null)child.kill();},get stderr(){return stderr;}};
}
