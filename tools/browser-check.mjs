// Launch a fresh local server and headless Chromium. Run from any directory with Node 22+.
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { createReadStream, existsSync, mkdirSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve, join, sep, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
const root=fileURLToPath(new URL('..',import.meta.url));
const shots=join(root,'tools','previews');
mkdirSync(shots,{recursive:true});
const server=createServer((req,res)=>{
  const path=resolve(root,'.'+new URL(req.url,'http://localhost').pathname);
  if(!path.startsWith(root)||!existsSync(path)||path.endsWith(sep)){res.writeHead(404).end();return;}
  res.setHeader('Content-Type',({'.js':'text/javascript','.html':'text/html','.json':'application/json','.css':'text/css','.wasm':'application/wasm'})[extname(path)]||'application/octet-stream');
  createReadStream(path).pipe(res);
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const dir=mkdtempSync(join(tmpdir(),'anatomy-check-'));
const exe=process.env.CHROME||'C:/Program Files/Google/Chrome/Application/chrome.exe';
const chrome=spawn(exe,['--headless=new','--no-first-run','--no-default-browser-check','--disable-background-networking','--disable-extensions','--disable-sync','--remote-debugging-pipe','--user-data-dir='+dir,'--window-size=1280,900','about:blank'],{stdio:['ignore','ignore','pipe','pipe','pipe'],windowsHide:true});
let serial=0, pending=new Map(),buf='',sessionId;
const errors=[];
chrome.stderr.on('data',b=>{if(/FATAL|denied|error/i.test(String(b)))console.log(String(b).slice(0,300))});
chrome.on('exit',code=>{for(const [,p] of pending)p.reject(Error('Chrome exited with '+code));});
chrome.stdio[4].on('data',chunk=>{
  buf+=chunk.toString();
  for(let i;(i=buf.indexOf('\0'))!==-1;){
    const msg=JSON.parse(buf.slice(0,i));buf=buf.slice(i+1);
    const cb=pending.get(msg.id);
    if(cb){pending.delete(msg.id);if(msg.error)cb.reject(Error(msg.error.message));else cb.resolve(msg.result);}
    if(msg.method==='Runtime.exceptionThrown'){errors.push(msg.params.exceptionDetails.exception?.description); console.log(errors.at(-1));}
    if(msg.method==='Runtime.consoleAPICalled'&&['info','error','warning'].includes(msg.params.type)) console.log(msg.params.args.map(a=>a.value||a.description).join(' ').slice(0,350));
    if(msg.method==='Network.responseReceived'&&msg.params.response.status>=400)console.log('HTTP',msg.params.response.url);
  }
});
function send(method,params={},sid=sessionId){
  return new Promise((resolve,reject)=>{
    const id=++serial;pending.set(id,{resolve,reject});
    chrome.stdio[3].write(JSON.stringify({method,params,sessionId:sid,id})+'\0');
  });
}
const evaluate=async expression=>{
  const {result,exceptionDetails}=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
  if(exceptionDetails)throw Error(exceptionDetails.exception?.description);
  return result.value;
};
async function shot(name){
  await delay(650);
  const pic=await send('Page.captureScreenshot',{format:'png'});
  writeFileSync(join(shots,process.argv[2]?'custom.png':name+'.png'),Buffer.from(pic.data,'base64'));
}
const timer=setTimeout(()=>chrome.kill(),120000);
try{
  const {targetId}=await send('Target.createTarget',{url:'about:blank'});
  ({sessionId}=await send('Target.attachToTarget',{targetId,flatten:true}));
  await send('Runtime.enable');await send('Page.enable');await send('Network.enable');
  await send('Page.navigate',{url:'http://127.0.0.1:'+server.address().port+'/index.html?'+(process.argv[2]||'')});
  const start=Date.now();
  while(!await evaluate('!!window.anatomy')){
    if(errors.length||Date.now()-start>30000)throw Error('Boot failed: '+await evaluate('document.body.innerText.slice(-350)'));
    await delay(250);
  }
  console.log('boot ms',Date.now()-start,await evaluate('anatomy.meshes.length'));
  const fails=await evaluate('anatomy.selfTest().fails');
  if(fails.length)throw Error(fails.join(', '));
  await shot('front');
  if(!process.argv[2])await (await import('./views.mjs')).default(evaluate,shot,send,delay);
  if(errors.length)throw Error(errors.join(', '));
}finally{
  clearTimeout(timer);
  if(chrome.exitCode===null)chrome.kill();
  server.close();
  await delay(350);
  rmSync(dir,{recursive:true,force:true,maxRetries:5,retryDelay:100});
}
